# Launcher: app-mode browser window + dynamic port

## Problem
`start.bat` currently does `start "" http://localhost:3000` then `node server.js`. Two issues:
1. Opens in the default browser **with** address bar / tabs — feels like a web page, not a desktop app. The user wants a chrome-less window.
2. Hard-codes port 3000. If 3000 is busy (another dev server, a Slack call, etc.) the app silently fails to bind and the browser window shows a refused connection.

## Fix
A small Node launcher (`launcher.js`) shipped in the bundle root. The `.bat` just runs `node launcher.js`. Sequence:

1. Find a port: try 3000, if taken use the OS-assigned (`net.createServer().listen(0)`).
2. Spawn `node server.js` with `PORT=<chosen>` and `HOSTNAME=127.0.0.1`. Inherit stdio so the user sees the same logs.
3. Poll `http://127.0.0.1:<port>/` until it returns < 500 (or 30s timeout).
4. Locate Edge → Chrome from the standard install paths. First match wins.
5. If found: spawn `<browser> --app=http://localhost:<port> --user-data-dir=<tmp>` for a chrome-less window with its own profile (no clash with the user's daily browser session).
6. If neither found: fall back to the default browser via `start "" <url>` (with URL bar — at least the user can use the app).
7. When the launcher exits (e.g. user closes the cmd window or Ctrl+C), kill the server child.

## Files
- `app/scripts/launcher.js` — new, plain CommonJS so it runs on the target PC with bundled Node.
- `app/scripts/build-portable.ts` — copy `launcher.js` to `dist/gmo-accounting/launcher.js`; update the `start.bat` template to call `node launcher.js`.

## Steps
1. [x] Add `app/scripts/launcher.js`.
2. [x] Update `build-portable.ts`: copy launcher + new `start.bat` content.
3. [x] Re-ran `npm run build:portable` — bundle root now has `launcher.js`; `start.bat` reduced to `node launcher.js`.
4. [x] PROJECT.md changelog.
5. [x] Commit on `dev`.
