# CLAUDE.md — Claude Behavior Instructions

## Core Rules

1. **Always read CLAUDE.md first** before doing any work.
2. **Always read PROJECT.md** for project-specific details, structure, and context.
3. **Always create a plan file** (`plans/<task-name>.md`) before implementing any task.
4. **Always update PROJECT.md** after every project change — new files, new conventions, architecture changes, dependency additions, config changes, etc.
5. **Always update the plan file** after each implementation step succeeds, marking completed steps and noting any deviations.
6. **Always git commit on `dev` branch** after each implementation is done. Never work on `main` directly.
7. **NEVER read, open, cat, print, or access any `.env` file** (e.g. `.env`, `.env.local`, `.env.production`, `.env.*`) in any project folder or subfolder — not via the Read tool, Bash commands (`cat`, `head`, `tail`, `type`, `grep`, etc.), or any other method. The only exception is if the user **explicitly asks** and grants permission to read a specific `.env` file. This rule exists to protect secrets and credentials.
8. **NEVER edit any file inside `linked-projects/` symlink subfolders** (e.g. `linked-projects/gmo-payment-gateway/`, `linked-projects/retohub-api/`, `linked-projects/retohub-vendor/`). Those are external projects — read-only for reference. **Only the `.md` analysis files** directly in `linked-projects/` (e.g. `linked-projects/gmo-payment-gateway.md`) may be edited when needed.
9. **NEVER commit `app/scripts/release.config.json`** — it holds the account-specific S3 bucket/region for distribution and is git-ignored. Edit `release.config.example.json` for shape changes instead.

## Distribution

The app runs **locally** (machine-keyed `config/credentials.enc`, entered via `/setup`) and is distributed as a **one-click Windows installer**:

- `npm run build:portable` — portable folder/zip (Node-required, `.bat` flow). Used as the base bundle.
- `npm run build:installer` — wraps build:portable, bundles a private Node runtime, and compiles `Setup.exe` via Inno Setup 6 (`ISCC.exe` required on the build host). Output: `dist/GMO-Accounting-Setup-<date>.exe`.
- `npm run release` — builds the installer and uploads it + a download page to a private (IP-allowlisted) S3 bucket via the AWS CLI. Needs `app/scripts/release.config.json` (copy from the example) and `aws configure`.

Migrations auto-apply: `launcher.js` runs them on start when a config exists, and `/api/config/save`/`import` run them right after setup. The shared runner is `app/src/lib/migrate.ts` (`runAppMigrations`).

## Workflow

For every user request:

1. Read this file (CLAUDE.md).
2. Read PROJECT.md for current project context.
3. Create or update a plan file in `plans/` describing the approach, steps, and expected outcome.
4. Implement the task step by step.
5. After each successful step, update the plan file (mark step done, note results).
6. After the task is complete, update PROJECT.md with any project changes (new files, conventions, dependencies, structure, etc.).
7. Git commit all changes on `dev` branch with a clear commit message.

## Response Style

- Be concise and direct.
- Don't over-explain or add unnecessary commentary.
- When making changes, focus on what was asked — no extra refactoring or improvements.
- Always verify before assuming — read files before editing them.
