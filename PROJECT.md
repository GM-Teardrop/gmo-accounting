# PROJECT.md — Project Details & Context

## Project Structure

```
gmo-accounting/
├── CLAUDE.md          # Claude behavior instructions
├── PROJECT.md         # This file — project details and context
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

## Subproject Analysis Files

- `gmo-payment-gateway.md` — Payment gateway analysis (NestJS/TypeScript, 2C2P + SCB + Peak Account)
- `retohub-api.md` — Main API payment analysis (Django/Python, buyer checkout, multi-seller transactions)
- `retohub-vendor.md` — Vendor portal payment analysis (FastAPI + Next.js, partner purchases, credit/QR)

## Tech Stack

_(To be updated as the project develops)_

## Conventions

_(To be updated as conventions are established)_

## Dependencies

_(To be updated as dependencies are added)_

## Changelog

- 2026-04-08: Initial project setup with CLAUDE.md, hooks, and workflow rules.
- 2026-04-08: Added .gitignore — exclude symlink folders and .env.* files.
- 2026-04-08: Split CLAUDE.md into CLAUDE.md (behavior) and PROJECT.md (project details).
