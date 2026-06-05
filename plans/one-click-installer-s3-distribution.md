# Plan — One-click Windows installer (Setup.exe) + S3 download page

> Full approved plan mirrored from the planning session. Tracks implementation status.

## Goal
Replace the "install Node + unzip + run 3 .bat files" flow with a single `Setup.exe`
(Inno Setup + bundled Node, per-user install, Desktop/Start-Menu shortcut). App keeps running
locally with the existing machine-keyed `config/credentials.enc` — no config-system changes.

## Update 2026-06-05 — S3 dropped
Distribution is now **manual via Google Drive** (upload the built `Setup.exe`). The S3 publish
pipeline was removed: `release.ts`, `download-page.html`, `release.config.example.json`, the
`npm run release` script, and the AWS/IP-allowlist setup are all gone. The installer build
(`npm run build:installer`) is the complete, final pipeline.

## Steps
- [x] A1. `launcher.js` — auto-migrate on start when `config/credentials.enc` exists
- [x] A2. Extract `src/lib/migrate.ts` (`runAppMigrations`); `migrate-app.ts` thin wrapper;
       run migrations after `/api/config/save` + `/api/config/import`; added migrate.ts to tsconfig.scripts
- [x] A3+A4+A5. `build-installer.ts` (bundle Node + ICO + ISCC) + `installer.iss` + `npm run build:installer`
- [x] B2+B3+B4. `release.ts` + `download-page.html` + `release.config.example.json` + `npm run release`
- [x] gitignore `release.config.json` + `.node-runtime/`
- [x] Update PROJECT.md + CLAUDE.md, commit on dev

## Verification done
- `tsc -p tsconfig.scripts.json --noEmit` → clean
- `tsc -p tsconfig.json --noEmit` (full app) → clean
- ICO generator byte math validated (4286 bytes, magic ok)

## Not runnable in this environment (needs build host)
- `npm run build:installer` requires Inno Setup 6 + network (Node runtime download)
- `npm run release` requires AWS CLI + `release.config.json` + S3 bucket
- One-time AWS setup (bucket + IP-allowlist policy) is manual

## One-time AWS (manual, documented)
S3 bucket, disable "Block public policy", IP-allowlist bucket policy on `s3:GetObject`,
record bucket+region → `release.config.json`.

See `C:\Users\Asus\.claude\plans\check-current-system-and-zazzy-kay.md` for full detail.
