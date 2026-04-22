# Launcher: prefer Chrome over Edge

## Change
Reorder the browser candidate list in `app/scripts/launcher.js` so Chrome
is checked first and Edge is the fallback. Keep the per-browser path
order (LOCALAPPDATA → ProgramFiles(x86) → ProgramFiles).

## Steps
1. [x] Reorder candidates in launcher.js (also flipped the doc comment + the not-found console message to match).
2. [x] Re-ran `npm run build:portable` — bundle ships the Chrome-first launcher.
3. [x] PROJECT.md changelog tweak.
4. [x] Commit on `dev`.
