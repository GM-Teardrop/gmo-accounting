# PROJECT.md — Project Details & Context

## Project Structure

```
gmo-accounting/
├── CLAUDE.md          # Claude behavior instructions
├── PROJECT.md         # This file — project details and context
├── .gitignore         # Git ignore rules
├── .claude/           # Claude Code settings and hooks
├── plans/             # Task plan files
├── app/               # Next.js reporting app
├── linked-projects/   # Symlinks + analysis docs (git-ignored except .md files)
│   ├── gmo-payment-gateway/   -> symlink (DO NOT edit contents)
│   ├── retohub-api/           -> symlink (DO NOT edit contents)
│   ├── retohub-vendor/        -> symlink (DO NOT edit contents)
│   ├── gmo-payment-gateway.md # Analysis doc (editable)
│   ├── retohub-api.md         # Analysis doc (editable)
│   └── retohub-vendor.md      # Analysis doc (editable)
└── ...                # Project files (updated as project grows)
```

## Git

- **Default branch:** `dev` (all work happens here)
- **`main`:** Protected — only merge from `dev` when ready
- Always commit after each completed implementation
- **`.gitignore` rules:**
  - `linked-projects/` folder (all symlinks) is excluded
  - All environment files (`.env`, `.env.*`) are excluded

## Linked Projects

All under `linked-projects/`. **NEVER edit any file inside the symlink subfolders** — those are external projects. Only the `.md` analysis files in `linked-projects/` are editable.

- `gmo-payment-gateway.md` — Payment gateway analysis (NestJS/TypeScript, 2C2P + SCB + Peak Account)
- `retohub-api.md` — Main API payment analysis (Django/Python, buyer checkout, multi-seller transactions)
- `retohub-vendor.md` — Vendor portal payment analysis (FastAPI + Next.js, partner purchases, credit/QR)

## Tech Stack

- **Framework:** Next.js 16.2.2 (App Router) + React 19 + TypeScript
- **ORM:** Prisma 6.x (multi-datasource — 4 PostgreSQL connections)
- **Styling:** Tailwind CSS 4
- **Charts:** Recharts 3 (planned for Phase 6)
- **Encryption:** Node.js built-in `crypto` (AES-256-GCM, PBKDF2)

## App Structure (`app/`)

```
app/
├── src/
│   ├── app/                    # Next.js App Router pages
│   │   ├── nav.tsx             # Sidebar navigation component
│   │   ├── page.tsx            # Dashboard (live summary data)
│   │   ├── transactions/page.tsx # Transaction table with filters/search/pagination
│   │   ├── setup/page.tsx      # First-time DB setup / import
│   │   ├── settings/page.tsx   # Connection status, export/import config
│   │   ├── api/summary/        # Summary data endpoint
│   │   ├── api/transactions/   # Transaction list endpoint (paginated, filterable)
│   │   └── api/config/         # Config save/export/import/status endpoints
│   ├── lib/
│   │   ├── crypto.ts           # AES-256-GCM + PBKDF2 + machine key
│   │   ├── config.ts           # Read/write credentials.enc + .config files
│   │   ├── types.ts            # UnifiedTransaction, SummaryData, filters
│   │   ├── hooks/              # useConfigCheck
│   │   └── db/
│   │       ├── clients.ts      # Prisma multi-client manager
│   │       ├── gmo-gateway.ts  # GMO Gateway queries + normalizer
│   │       ├── retohub-api.ts  # Retohub API queries + normalizer
│   │       ├── retohub-vendor.ts # Retohub Vendor queries + normalizer
│   │       ├── app.ts          # Memo queries + normalizer
│   │       └── unified.ts      # Aggregates all sources
│   └── proxy.ts                # Next 16 proxy (replaces middleware)
├── prisma/schema/
│   ├── app.prisma              # App DB (memos) — migrations here only
│   ├── gmo-gateway.prisma      # GMO Gateway DB (readonly)
│   ├── retohub-api.prisma      # Retohub API DB (readonly)
│   └── retohub-vendor.prisma   # Retohub Vendor DB (readonly)
├── scripts/setup.ts            # CLI credential setup
└── config/credentials.enc      # Encrypted local config (git-ignored)
```

## Conventions

- All DB credentials encrypted at rest (machine-key for local, password for portable)
- External DBs always readonly — no migrations run against them
- Next 16: uses `proxy.ts` instead of deprecated `middleware.ts`

## Dependencies

See `app/package.json`. Key: next, react, @prisma/client, prisma, recharts, zod, date-fns, lucide-react, prompts, tsx.

## Changelog

- 2026-04-08: Initial project setup with CLAUDE.md, hooks, and workflow rules.
- 2026-04-08: Added .gitignore — exclude symlink folders and .env.* files.
- 2026-04-08: Split CLAUDE.md into CLAUDE.md (behavior) and PROJECT.md (project details).
- 2026-04-08: Added subproject analysis files (gmo-payment-gateway.md, retohub-api.md, retohub-vendor.md).
- 2026-04-08: Created reporting app plan (plans/reporting-app.md).
- 2026-04-08: Implemented Phases 1-3: Next.js app, Prisma multi-DB, encrypted config system, data layer with unified normalizer.
- 2026-04-08: Phase 4 review: split unified `date` into `paidDate` (nullable) + `createdAt`; GMO Gateway reference uses `tx.id` as primary for cross-system joining.
- 2026-04-08: Phase 5 UI: API routes (/api/summary, /api/transactions), sidebar nav, dashboard with live summary, transactions page with table/filters/search/pagination.
