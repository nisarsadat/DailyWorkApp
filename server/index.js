/**
 * API between the phone app and Neon.
 *
 * The database password stays in this process. The app sends a bearer token
 * and never opens a Postgres connection itself.
 *
 * Run: npm run server
 */

const { createHash, randomBytes, scrypt, timingSafeEqual } = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { promisify } = require('util');
const { Pool } = require('pg');
const SCHEMA_SQL = require('./schema-sql');

const scryptAsync = promisify(scrypt);
const PORT = Number(process.env.PORT || 8787);
const SESSION_DAYS = 30;
const MAX_BODY_BYTES = 8 * 1024 * 1024;

const BOOLEAN_COLUMNS = new Set([
  'is_active',
  'notification_enabled',
  'is_completed',
  'is_base',
  'biometric_lock_enabled',
]);

const TABLES = {
  profiles: [
    'id', 'user_id', 'display_name', 'email', 'avatar', 'locale', 'theme_mode',
    'biometric_lock_enabled', 'created_at', 'updated_at', 'deleted_at',
  ],
  accounts: [
    'id', 'user_id', 'name', 'type', 'currency', 'balance_cents', 'icon',
    'sort_order', 'is_active', 'created_at', 'updated_at', 'deleted_at',
  ],
  categories: [
    'id', 'user_id', 'name', 'icon', 'color', 'parent_id', 'type', 'sort_order',
    'created_at', 'updated_at', 'deleted_at',
  ],
  transactions: [
    'id', 'user_id', 'amount_cents', 'type', 'account_id', 'category_id',
    'description', 'transaction_date', 'to_account_id', 'loan_id', 'receipt_path',
    'created_at', 'updated_at', 'deleted_at',
  ],
  people: [
    'id', 'user_id', 'name', 'phone', 'notes', 'created_at', 'updated_at', 'deleted_at',
  ],
  loans: [
    'id', 'user_id', 'contact_name', 'contact_phone', 'person_id', 'type',
    'principal_cents', 'paid_cents', 'interest_rate', 'currency', 'description',
    'loan_date', 'due_date', 'completed_at', 'account_id', 'created_at', 'updated_at',
    'deleted_at',
  ],
  loan_payments: [
    'id', 'user_id', 'loan_id', 'amount_cents', 'payment_date', 'account_id',
    'description', 'created_at', 'updated_at', 'deleted_at',
  ],
  reminders: [
    'id', 'user_id', 'title', 'description', 'reminder_date', 'reminder_time',
    'notification_enabled', 'repeat', 'is_completed', 'completed_at', 'notification_id',
    'created_at', 'updated_at', 'deleted_at',
  ],
  currencies: [
    'id', 'user_id', 'code', 'name', 'symbol', 'rate', 'is_active', 'is_base',
    'created_at', 'updated_at', 'deleted_at',
  ],
};

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function loadConnectionString() {
  const raw = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!raw) {
    throw new Error('DATABASE_URL is missing. Add it to .env in the project root.');
  }
  // node-postgres does not understand channel_binding; Neon still requires TLS.
  return raw.replace(/([?&])channel_binding=[^&]*&?/g, '$1').replace(/[?&]$/, '');
}

loadEnv(path.join(__dirname, '..', '.env'));

const pool = new Pool({
  connectionString: loadConnectionString(),
  max: 3,
  ssl: { rejectUnauthorized: true },
});

// Neon closes idle connections. Log that instead of crashing the process.
pool.on('error', (error) => {
  console.error('Idle database client error', error.message);
});

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, salt, 64);
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [scheme, salt, hex] = String(stored || '').split('$');
  if (scheme !== 'scrypt' || !salt || !hex) return false;
  const derived = await scryptAsync(password, salt, 64);
  const expected = Buffer.from(hex, 'hex');
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(expected, derived);
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function publicUser(row) {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name ?? '',
  };
}

async function createSession(userId) {
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await pool.query(
    `INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
    [userId, hashToken(token), expires],
  );
  return token;
}

async function userFromRequest(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;
  const result = await pool.query(
    `SELECT u.id, u.email, u.display_name
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  return result.rows[0] ?? null;
}

async function requireUser(req) {
  const user = await userFromRequest(req);
  if (!user) throw httpError(401, 'Not signed in');
  return user;
}

function tableColumns(name) {
  const columns = TABLES[name];
  if (!columns) throw httpError(404, 'Unknown table');
  return columns;
}

function assertColumn(table, column) {
  if (!tableColumns(table).includes(column)) {
    throw httpError(400, `Unknown column ${column}`);
  }
  return column;
}

function coerce(column, value) {
  if (value === undefined) return undefined;
  if (value === '' && (column.endsWith('_id') || column.endsWith('_at') || column === 'id')) {
    return null;
  }
  if (BOOLEAN_COLUMNS.has(column)) {
    if (value === null) return null;
    return value === true || value === 1 || value === '1';
  }
  return value;
}

function pickRow(table, row, { requireId = false } = {}) {
  if (!row || typeof row !== 'object') throw httpError(400, 'Expected a row object');
  const columns = tableColumns(table);
  const picked = {};
  for (const [key, value] of Object.entries(row)) {
    if (key === 'user_id' || key === 'sync_status') continue;
    if (!columns.includes(key)) continue;
    const coerced = coerce(key, value);
    if (coerced !== undefined) picked[key] = coerced;
  }
  if (requireId) {
    if (typeof row.id !== 'string' || row.id.length < 32) throw httpError(400, 'A valid id is required');
    picked.id = row.id;
  }
  return picked;
}

function placeholders(start, count) {
  return Array.from({ length: count }, (_, index) => `$${start + index}`).join(', ');
}

async function upsertRow(userId, table, row, onConflict) {
  tableColumns(table);
  if (onConflict !== 'id' && onConflict !== 'user_id') {
    throw httpError(400, 'onConflict must be id or user_id');
  }

  const picked = pickRow(table, row, { requireId: onConflict === 'id' });
  delete picked.user_id;

  // A delete marker must not insert a half-empty row for something that was
  // never uploaded. Update the existing row, or no-op when it is absent.
  if (onConflict === 'id' && picked.deleted_at) {
    const dataKeys = Object.keys(picked).filter((key) => key !== 'id');
    const deleteOnly = dataKeys.every((key) => key === 'deleted_at' || key === 'updated_at');
    if (deleteOnly) {
      await pool.query(
        `UPDATE ${table}
         SET deleted_at = $1, updated_at = $2
         WHERE id = $3 AND user_id = $4`,
        [picked.deleted_at, picked.updated_at ?? picked.deleted_at, picked.id, userId],
      );
      return;
    }
  }

  if (onConflict === 'user_id') {
    const keys = Object.keys(picked);
    const insertCols = ['user_id', ...keys];
    const values = [userId, ...keys.map((key) => picked[key])];
    const updates = keys.length
      ? keys.map((key) => `${key} = EXCLUDED.${key}`).join(', ')
      : 'updated_at = now()';
    await pool.query(
      `INSERT INTO ${table} (${insertCols.join(', ')})
       VALUES (${placeholders(1, insertCols.length)})
       ON CONFLICT (user_id) DO UPDATE SET ${updates}
       WHERE ${table}.user_id = EXCLUDED.user_id`,
      values,
    );
    return;
  }

  const keys = Object.keys(picked).filter((key) => key !== 'id');
  const insertCols = ['id', 'user_id', ...keys];
  const values = [picked.id, userId, ...keys.map((key) => picked[key])];
  const updates = keys.length
    ? keys.map((key) => `${key} = EXCLUDED.${key}`).join(', ')
    : 'updated_at = now()';
  await pool.query(
    `INSERT INTO ${table} (${insertCols.join(', ')})
     VALUES (${placeholders(1, insertCols.length)})
     ON CONFLICT (id) DO UPDATE SET ${updates}
     WHERE ${table}.user_id = EXCLUDED.user_id`,
    values,
  );
}

async function listRows(userId, table, query) {
  const columns = tableColumns(table);
  const requested = String(query.get('columns') || '')
    .split(',')
    .map((column) => column.trim())
    .filter(Boolean);
  const selected = (requested.length ? requested : columns).map((column) => assertColumn(table, column));
  const values = [userId];
  let sql = `SELECT ${selected.join(', ')} FROM ${table} WHERE user_id = $1`;

  if (query.get('id')) {
    values.push(query.get('id'));
    sql += ` AND id = $${values.length}`;
  }
  if (query.get('active') === '1') sql += ' AND deleted_at IS NULL';

  const order = query.get('order');
  if (order) {
    assertColumn(table, order);
    const direction = query.get('ascending') === '1' ? 'ASC' : 'DESC';
    sql += ` ORDER BY ${order} ${direction}`;
  }

  const limit = Number(query.get('limit') || 0);
  if (limit > 0) {
    values.push(Math.min(limit, 5000));
    sql += ` LIMIT $${values.length}`;
  }

  const result = await pool.query(sql, values);
  return result.rows;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(httpError(413, 'Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(httpError(400, 'Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function send(res, status, body) {
  const json = JSON.stringify(body ?? {});
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(json),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  });
  res.end(json);
}

function normalizeEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  if (!email.includes('@') || email.length > 320) throw httpError(400, 'Enter a valid email address');
  return email;
}

function normalizePassword(value) {
  const password = String(value || '');
  if (password.length < 8 || password.length > 128) {
    throw httpError(400, 'Password must be at least 8 characters');
  }
  return password;
}

async function handleAuth(req, res, pathname) {
  if (req.method === 'POST' && pathname === '/v1/auth/signup') {
    const body = await readBody(req);
    const email = normalizeEmail(body.email);
    const password = normalizePassword(body.password);
    const displayName = String(body.displayName || '').trim().slice(0, 80);
    const passwordHash = await hashPassword(password);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(
        `INSERT INTO users (email, password_hash, display_name)
         VALUES ($1, $2, $3)
         RETURNING id, email, display_name`,
        [email, passwordHash, displayName],
      );
      const user = inserted.rows[0];
      await client.query(
        `INSERT INTO profiles (user_id, email, display_name) VALUES ($1, $2, $3)`,
        [user.id, email, displayName],
      );
      await client.query('COMMIT');
      const accessToken = await createSession(user.id);
      send(res, 201, { accessToken, user: publicUser(user) });
    } catch (error) {
      await client.query('ROLLBACK');
      if (error.code === '23505') throw httpError(409, 'An account with this email already exists');
      throw error;
    } finally {
      client.release();
    }
    return;
  }

  if (req.method === 'POST' && pathname === '/v1/auth/signin') {
    const body = await readBody(req);
    const email = normalizeEmail(body.email);
    const password = String(body.password || '');
    const result = await pool.query(
      `SELECT id, email, display_name, password_hash FROM users WHERE email = $1`,
      [email],
    );
    const user = result.rows[0];
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      throw httpError(401, 'Invalid login credentials');
    }
    const accessToken = await createSession(user.id);
    send(res, 200, { accessToken, user: publicUser(user) });
    return;
  }

  if (req.method === 'POST' && pathname === '/v1/auth/signout') {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (token) {
      await pool.query(`DELETE FROM sessions WHERE token_hash = $1`, [hashToken(token)]);
    }
    send(res, 200, { ok: true });
    return;
  }

  if (req.method === 'GET' && pathname === '/v1/auth/session') {
    const user = await requireUser(req);
    send(res, 200, { user: publicUser(user) });
    return;
  }

  if (req.method === 'POST' && pathname === '/v1/auth/reauthenticate') {
    const user = await requireUser(req);
    const body = await readBody(req);
    const email = normalizeEmail(body.email);
    if (email !== user.email) throw httpError(401, 'Invalid login credentials');
    const result = await pool.query(`SELECT password_hash FROM users WHERE id = $1`, [user.id]);
    const ok = await verifyPassword(String(body.password || ''), result.rows[0]?.password_hash);
    if (!ok) throw httpError(401, 'Invalid login credentials');
    send(res, 200, { ok: true });
    return;
  }

  if (req.method === 'PATCH' && pathname === '/v1/auth/user') {
    const user = await requireUser(req);
    const body = await readBody(req);
    if (typeof body.displayName === 'string') {
      const displayName = body.displayName.trim().slice(0, 80);
      await pool.query(
        `UPDATE users SET display_name = $1, updated_at = now() WHERE id = $2`,
        [displayName, user.id],
      );
      await pool.query(
        `UPDATE profiles SET display_name = $1, updated_at = now() WHERE user_id = $2`,
        [displayName, user.id],
      );
    }
    if (typeof body.password === 'string') {
      const password = normalizePassword(body.password);
      const passwordHash = await hashPassword(password);
      await pool.query(
        `UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2`,
        [passwordHash, user.id],
      );
    }
    if (typeof body.displayName !== 'string' && typeof body.password !== 'string') {
      throw httpError(400, 'Nothing to update');
    }
    const fresh = await pool.query(
      `SELECT id, email, display_name FROM users WHERE id = $1`,
      [user.id],
    );
    send(res, 200, { user: publicUser(fresh.rows[0]) });
    return;
  }

  send(res, 404, { error: 'Not found' });
}

async function handleData(req, res, pathname, query) {
  const user = await requireUser(req);

  const countMatch = pathname.match(/^\/v1\/data\/([a-z_]+)\/count$/);
  if (req.method === 'GET' && countMatch) {
    const table = countMatch[1];
    tableColumns(table);
    const active = query.get('active') === '1' ? ' AND deleted_at IS NULL' : '';
    const result = await pool.query(
      `SELECT count(*)::int AS count FROM ${table} WHERE user_id = $1${active}`,
      [user.id],
    );
    send(res, 200, { count: result.rows[0].count });
    return;
  }

  const softMatch = pathname.match(/^\/v1\/data\/([a-z_]+)\/rows\/([^/]+)\/soft-delete$/);
  if (req.method === 'POST' && softMatch) {
    const table = softMatch[1];
    tableColumns(table);
    const now = new Date().toISOString();
    await pool.query(
      `UPDATE ${table}
       SET deleted_at = $1, updated_at = $1
       WHERE id = $2 AND user_id = $3`,
      [now, softMatch[2], user.id],
    );
    send(res, 200, { ok: true });
    return;
  }

  const rowMatch = pathname.match(/^\/v1\/data\/([a-z_]+)\/rows\/([^/]+)$/);
  if (rowMatch && req.method === 'PATCH') {
    const table = rowMatch[1];
    const body = await readBody(req);
    const picked = pickRow(table, body.updates || {});
    delete picked.id;
    const keys = Object.keys(picked);
    if (keys.length === 0) {
      const current = await listRows(user.id, table, new URLSearchParams({ id: rowMatch[2], active: '1' }));
      send(res, 200, { row: current[0] ?? null });
      return;
    }
    const assignments = keys.map((key, index) => `${key} = $${index + 1}`);
    const values = keys.map((key) => picked[key]);
    values.push(rowMatch[2], user.id);
    const active = body.requireActive ? ' AND deleted_at IS NULL' : '';
    const result = await pool.query(
      `UPDATE ${table}
       SET ${assignments.join(', ')}
       WHERE id = $${values.length - 1} AND user_id = $${values.length}${active}
       RETURNING *`,
      values,
    );
    send(res, 200, { row: result.rows[0] ?? null });
    return;
  }

  if (rowMatch && req.method === 'GET') {
    const rows = await listRows(user.id, rowMatch[1], new URLSearchParams({ id: rowMatch[2], active: '1' }));
    send(res, 200, { row: rows[0] ?? null });
    return;
  }

  const upsertMatch = pathname.match(/^\/v1\/data\/([a-z_]+)\/upsert$/);
  if (req.method === 'POST' && upsertMatch) {
    const body = await readBody(req);
    await upsertRow(user.id, upsertMatch[1], body.row, body.onConflict || 'id');
    send(res, 200, { ok: true });
    return;
  }

  const insertMatch = pathname.match(/^\/v1\/data\/([a-z_]+)\/rows$/);
  if (req.method === 'POST' && insertMatch) {
    const table = insertMatch[1];
    const body = await readBody(req);
    const picked = pickRow(table, body.row, { requireId: true });
    const keys = Object.keys(picked);
    const result = await pool.query(
      `INSERT INTO ${table} (${['user_id', ...keys].join(', ')})
       VALUES (${placeholders(1, keys.length + 1)})
       RETURNING *`,
      [user.id, ...keys.map((key) => picked[key])],
    );
    send(res, 201, { row: result.rows[0] });
    return;
  }

  const tableMatch = pathname.match(/^\/v1\/data\/([a-z_]+)$/);
  if (tableMatch && req.method === 'GET') {
    const rows = await listRows(user.id, tableMatch[1], query);
    send(res, 200, { rows });
    return;
  }

  if (tableMatch && req.method === 'DELETE') {
    const table = tableMatch[1];
    tableColumns(table);
    const result = await pool.query(
      `DELETE FROM ${table} WHERE user_id = $1 RETURNING id`,
      [user.id],
    );
    send(res, 200, { ids: result.rows.map((row) => row.id) });
    return;
  }

  send(res, 404, { error: 'Not found' });
}

async function handleRequest(req, res) {
  if (req.method === 'OPTIONS') {
    send(res, 204, {});
    return;
  }

  const url = new URL(req.url || '/', 'http://localhost');
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/health') {
    await pool.query('SELECT 1');
    send(res, 200, { ok: true });
    return;
  }

  if (req.method === 'GET' && pathname === '/v1/profile') {
    const user = await requireUser(req);
    const result = await pool.query(`SELECT * FROM profiles WHERE user_id = $1`, [user.id]);
    send(res, 200, { profile: result.rows[0] ?? null });
    return;
  }

  if (pathname.startsWith('/v1/auth/')) {
    await handleAuth(req, res, pathname);
    return;
  }

  if (pathname.startsWith('/v1/data/')) {
    await handleData(req, res, pathname, url.searchParams);
    return;
  }

  send(res, 404, { error: 'Not found' });
}

async function applySchema() {
  const statements = SCHEMA_SQL
    .split(';')
    .map((statement) => statement.trim())
    .filter((statement) =>
      statement.split('\n').some((line) => {
        const trimmed = line.trim();
        return trimmed.length > 0 && !trimmed.startsWith('--');
      }),
    );

  for (const statement of statements) {
    await pool.query(statement);
  }
}

let schemaReady;

function ensureSchema() {
  if (!schemaReady) {
    schemaReady = applySchema().catch((error) => {
      schemaReady = undefined;
      throw error;
    });
  }
  return schemaReady;
}

function headerMap(headers) {
  const mapped = {};
  headers.forEach((value, key) => {
    mapped[key.toLowerCase()] = value;
  });
  return mapped;
}

function createRequest(request, url, body) {
  const dataListeners = [];
  const endListeners = [];
  const errorListeners = [];
  let delivered = false;

  const req = {
    method: request.method,
    url: `${url.pathname}${url.search}`,
    headers: headerMap(request.headers),
    on(event, callback) {
      if (event === 'data') {
        dataListeners.push(callback);
        if (delivered && body.length > 0) callback(body);
      } else if (event === 'end') {
        endListeners.push(callback);
        if (delivered) callback();
      } else if (event === 'error') {
        errorListeners.push(callback);
      }
      return req;
    },
    destroy() {},
  };

  queueMicrotask(() => {
    delivered = true;
    if (body.length > 0) {
      for (const callback of dataListeners) callback(body);
    }
    for (const callback of endListeners) callback();
  });

  return req;
}

function createResponse() {
  let status = 200;
  let headers = {};
  let resolveResponse;
  const done = new Promise((resolve) => {
    resolveResponse = resolve;
  });
  const res = {
    headersSent: false,
    writeHead(code, responseHeaders) {
      status = code;
      headers = responseHeaders || {};
      this.headersSent = true;
    },
    end(payload = '') {
      this.headersSent = true;
      resolveResponse(new Response(payload, { status, headers }));
    },
  };
  return { res, done };
}

async function fetchHandler(request) {
  const url = new URL(request.url);
  const body = Buffer.from(await request.arrayBuffer());
  if (body.length > MAX_BODY_BYTES) {
    return new Response(JSON.stringify({ error: 'Payload too large' }), {
      status: 413,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const req = createRequest(request, url, body);
  const { res, done } = createResponse();

  try {
    await ensureSchema();
    await handleRequest(req, res);
  } catch (error) {
    const status = error.status || (error.code === '22P02' ? 400 : error.code === '23505' ? 409 : 500);
    if (status === 500) console.error(error);
    if (!res.headersSent) {
      send(res, status, { error: status === 500 ? 'Database error' : error.message });
    }
  }

  return done;
}

async function main() {
  await applySchema();
  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((error) => {
      const status = error.status || (error.code === '22P02' ? 400 : error.code === '23505' ? 409 : 500);
      if (status === 500) console.error(error);
      if (!res.headersSent) {
        const message = status === 500 ? 'Database error' : error.message;
        send(res, status, { error: message });
      }
    });
  });
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Cloud API listening on http://localhost:${PORT}`);
  });
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message || error);
    process.exit(1);
  });
}

module.exports = { fetch: fetchHandler };
