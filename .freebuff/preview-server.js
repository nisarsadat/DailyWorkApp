#!/usr/bin/env node
/**
 * Static preview server for the Expo web export in ./dist.
 *
 * Why this exists instead of `npx expo serve`:
 *   The app's local database uses expo-sqlite, whose web backend (wa-sqlite in a
 *   Web Worker) needs SharedArrayBuffer, which browsers only expose to
 *   cross-origin isolated documents. `expo serve` does not send the
 *   Cross-Origin-Opener-Policy / Cross-Origin-Embedder-Policy headers, so the
 *   database layer fails on web. This server serves the exact same static
 *   export with those headers added.
 *
 * Why a static export instead of `npx expo start --web`:
 *   Metro's dev-server serializer cannot place expo-sqlite's worker chunk and
 *   fails the bundle with "Worker chunk not found for: .../expo-sqlite/web/worker.ts".
 *   `expo export --platform web` bundles it correctly, so the preview serves
 *   that export instead.
 *
 * Usage: node .freebuff/preview-server.js [port]   (default port 8081)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.argv[2] || 8081);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

// Required for SharedArrayBuffer (expo-sqlite's wa-sqlite web worker).
const ISOLATION_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'cross-origin',
};

/** Map a URL path onto a file in dist/, mirroring how the static export is laid out. */
function resolveFile(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0]);
  const relative = clean.replace(/^\/+/, '');
  const candidates = relative
    ? [relative, `${relative}.html`, path.posix.join(relative, 'index.html')]
    : ['index.html'];

  for (const candidate of candidates) {
    const full = path.join(ROOT, path.normalize(candidate));
    if (!full.startsWith(ROOT)) continue; // path traversal guard
    try {
      if (fs.statSync(full).isFile()) return full;
    } catch {
      // try the next candidate
    }
  }
  return null;
}

const server = http.createServer((req, res) => {
  // SPA fallback: unknown routes render the app, which handles not-found itself.
  const file = resolveFile(req.url || '/') || path.join(ROOT, 'index.html');
  let body;
  try {
    body = fs.readFileSync(file);
  } catch {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('dist/ not found — run: npx expo export --platform web');
    return;
  }

  res.writeHead(200, {
    'Content-Type': MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...ISOLATION_HEADERS,
  });
  res.end(body);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Serving ${ROOT} at http://localhost:${PORT} (cross-origin isolated)`);
});
