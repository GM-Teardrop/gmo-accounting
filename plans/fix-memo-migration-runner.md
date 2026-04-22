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
3. [x] Ran `npm run migrate:app` — both migrations applied (project_mappings was already there but `IF NOT EXISTS` made the no-op safe; memos table is now created).
4. [x] PROJECT.md note.
5. [x] Commit.
