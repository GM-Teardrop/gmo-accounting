# Fix: apply memo migration to App DB

## Problem
After shipping the memo feature, `/memos` errored with
`relation "memos" does not exist` because the migration SQL
(`prisma/migrations/20260422_memo_adjustments/migration.sql`) was never
applied. Standard `npx prisma migrate deploy` can't be used because the
App DB URL isn't in `.env` — it's loaded from the encrypted
`config/credentials.enc` at runtime.

## Fix
New script `app/scripts/migrate-app.ts` that walks `prisma/migrations/*` in
order, splits each `migration.sql` on statement boundaries, and runs each via
`$executeRawUnsafe` against the App DB built from the same encrypted config the
app uses. All shipped migrations use `IF NOT EXISTS`, so re-running is safe.

Add `migrate:app` to `package.json` scripts so the user can run
`npm run migrate:app`.

## Steps
1. [x] Add `app/scripts/migrate-app.ts`.
2. [x] Add `migrate:app` script to `app/package.json`.
3. [x] Ran `npm run migrate:app` — both migrations applied.
4. [x] PROJECT.md note.
5. [x] Commit.

## Bug fixes after first run

The first runner had two issues uncovered after the user reported the
`relation "memos" does not exist` error returning:

- **Comment-line filter swallowed every statement.** Each migration chunk
  starts with a `-- CreateTable` annotation, so the
  `filter(s => !s.startsWith("--"))` line dropped the lot. Fixed: strip
  leading `--` lines from each chunk *before* checking emptiness, instead of
  rejecting whole chunks.
- **The role can't write to `public`.** Diagnostic: the `gmo_accounting`
  role has neither USAGE nor CREATE on `public`, but the default
  `search_path` is `"$user", public` and the role *can* create a schema
  named after itself. Fixed: the runner now does
  `CREATE SCHEMA IF NOT EXISTS "<current_user>"` before applying anything,
  so unqualified DDL/DML lands in the role's own schema and the runtime
  finds it via search_path automatically. Confirmed via diagnostic that the
  `memos` table now exists in schema `gmo_accounting` and is reachable via
  an unqualified `SELECT`.

6. [x] Re-commit the runner fix.
