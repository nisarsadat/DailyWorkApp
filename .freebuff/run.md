# Run doc — preview this Expo app

DailyWorkApp is an Expo (SDK 57) / expo-router React Native app. Its only target is
Android/iOS, so the Preview tab shows the **web build** of the same app.

## 1. Reproduce the artifacts a fresh checkout needs

1. **Install dependencies** (from the project root):
   ```bash
   npm install
   ```
2. **Copy the environment file.** `.env` is git-ignored, so a fresh checkout has none.
   Copy it from the main checkout (`D:\DailyWorkApp\.env`) — never symlink it — and make
   sure it defines the two `EXPO_PUBLIC_*` variables the app reads (see `.env.example`):
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
3. **Build the web export** that the preview server serves:
   ```bash
   npx expo export --platform web --clear
   ```
   This writes the static site to `dist/` (git-ignored). Re-run it after changing app code
   so the preview picks the change up.

## 2. Run the server

Serve `dist/` on the default Expo web port:

```bash
node .freebuff/preview-server.js 8081
```

Open <http://localhost:8081>.

`.freebuff/preview-server.js` is a dependency-free static server for `dist/`. It exists
because:

- **`npx expo start --web` cannot bundle this app.** Metro's dev-server serializer fails with
  `Worker chunk not found for: .../node_modules/expo-sqlite/web/worker.ts` (an
  `AssertionError` in `@expo/metro-config/build/serializer/serializeChunks.js`). The cause is
  `expo-sqlite`'s web module, which creates its worker with
  `new Worker(new URL('./worker', window.location.href))` — a base Metro's dev server cannot
  turn into a worker chunk. `expo export` bundles the same worker correctly, which is why the
  preview serves a static export instead of the dev server. `--no-dev` and a cleared cache do
  not help.
- **`npx expo serve` cannot run this app.** It sends no `Cross-Origin-Opener-Policy` /
  `Cross-Origin-Embedder-Policy` headers, so the page is not cross-origin isolated,
  `SharedArrayBuffer` is `undefined`, and expo-sqlite's wa-sqlite web worker fails — the
  database breaks after sign-in. `preview-server.js` adds those headers
  (`Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`).

Run it detached on Windows so it outlives the terminal session (stdout and stderr must go to
different files):

```bash
powershell -NoProfile -Command "(Start-Process -FilePath 'node.exe' -ArgumentList '.freebuff/preview-server.js','8081' -WorkingDirectory 'D:\DailyWorkApp' -RedirectStandardOutput 'D:\DailyWorkApp\.freebuff\preview.log' -RedirectStandardError 'D:\DailyWorkApp\.freebuff\preview.log.err' -WindowStyle Hidden -PassThru).Id"
```

Gotchas:

- **Use Node 22+.** The bare `node` on this machine is v14, which the Expo CLI rejects.
  In Git Bash, prefix the command with
  `export PATH="/c/Users/hp/AppData/Roaming/nvm/v22.23.2:$PATH"` before
  `npx expo export` / `npx eslint`.
- Do NOT pass `-RedirectStandardInput 'NUL'` — PowerShell 5 here rejects it (`FileNotFoundException`).
- From Git Bash, use the `-Command '...'` (single-quoted) form or bash mangles `$_` expressions.
- `Start-Process` can hold the invoking shell past the tool timeout even though the server
  started fine. Don't trust the exit code: verify with `Invoke-WebRequest http://127.0.0.1:8081`
  and `Get-Process -Name node`.

## 3. What the preview can and cannot do

- It renders the real app: auth screens, dashboard, accounts, transactions, loans, people,
  reminders, settings, all three languages and both themes (sign in with a real Supabase
  account to reach the authenticated screens).
- Web is a preview surface only. Notifications (`expo-notifications`) and biometrics
  (`expo-local-authentication`) have limited or no web support, and the real target is the
  Android APK built with `eas build --platform android --profile preview`.
- **On web the biometric lock unlocks with the account password.** `expo-local-authentication`
  has no web implementation, so the lock screen reports "no biometrics on this device" and
  offers the password field instead. Enabling the lock from Settings therefore cannot prompt
  successfully on web — flip it on an Android build to test the sensor path.
- **Deep links into a route group 404.** `expo export` writes the group name into the file
  path (`dist/(settings)/index.html`), but the URL expo-router would use strips it
  (`/settings`), so opening a grouped route directly hits "Unmatched Route". Reach those
  screens by navigating inside the app (drawer → Settings) instead.
