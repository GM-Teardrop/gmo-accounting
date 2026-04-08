# CLAUDE.md — Project Instructions

## Core Rules

1. **Always read CLAUDE.md first** before doing any work.
2. **Always create a plan file** (`plans/<task-name>.md`) before implementing any task.
3. **Always update CLAUDE.md** after every project change — new files, new conventions, architecture changes, dependency additions, config changes, etc.
4. **Always update the plan file** after each implementation step succeeds, marking completed steps and noting any deviations.
5. **Always git commit on `dev` branch** after each implementation is done. Never work on `main` directly.

## Workflow

For every user request:

1. Read this file (CLAUDE.md).
2. Create or update a plan file in `plans/` describing the approach, steps, and expected outcome.
3. Implement the task step by step.
4. After each successful step, update the plan file (mark step done, note results).
5. After the task is complete, update CLAUDE.md with any project changes (new files, conventions, dependencies, structure, etc.).
6. Git commit all changes on `dev` branch with a clear commit message.

## Project Structure

```
gmo-accounting/
├── CLAUDE.md          # This file — project instructions and context
├── .gitignore         # Git ignore rules
├── .claude/           # Claude Code settings and hooks
├── plans/             # Task plan files
├── gmo-payment-gateway -> symlink (ignored by git)
├── retohub-api        -> symlink (ignored by git)
├── retohub-vendor     -> symlink (ignored by git)
└── ...                # Project files (updated as project grows)
```

## Git

- **Default branch:** `dev` (all work happens here)
- **`main`:** Protected — only merge from `dev` when ready
- Always commit after each completed implementation
- **`.gitignore` rules:**
  - All symlink folders (`gmo-payment-gateway`, `retohub-api`, `retohub-vendor`) are excluded
  - All environment files (`.env`, `.env.*`) are excluded

## Tech Stack

_(To be updated as the project develops)_

## Conventions

_(To be updated as conventions are established)_

## Dependencies

_(To be updated as dependencies are added)_

## Changelog

- 2026-04-08: Initial CLAUDE.md created with core workflow rules.
- 2026-04-08: Added git workflow — dev branch, commit after each implementation.
- 2026-04-08: Added .gitignore — exclude symlink folders and .env.* files.
