# Plan — Move global settings from config files to App DB

## Goal

Project Mappings, Partner Shares, and Vendor Exclude Partners are
**global settings** and should live in `gmo_accounting` (the App DB),
not in JSON files under `app/config/`. Today:

| Setting | Storage today | Notes |
|---|---|---|
| Project Mappings | `config/project-mappings.json` (DB table exists in migration `20260410_add_project_mapping` but the code still uses the file) | Needs full DB cutover |
| Partner Shares | `config/partner-shares.json` | New table |
| Vendor Exclude Partners | `config/vendor-exclude-partners.json` | New table |

After this change, all three are read/written via `$queryRawUnsafe`
through `getAppClient()`, the JSON files are no longer touched, and the
existing JSON contents are imported once on first DB read.

## Schema

```sql
-- already exists, unchanged: project_mappings(id, match_type, match_value, project_name)

CREATE TABLE IF NOT EXISTS partner_shares (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
  project_name    TEXT    NOT NULL,
  item_type       TEXT,             -- NULL = wildcard for the project
  start_date      DATE,             -- NULL = effective from forever
  share_percent   NUMERIC(5,2) NOT NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMP NOT NULL DEFAULT NOW()
);
-- Uniqueness on (project, itemType, startDate). NULLs treated as same value
-- via COALESCE in a unique index.
CREATE UNIQUE INDEX IF NOT EXISTS partner_shares_uniq
  ON partner_shares (project_name, COALESCE(item_type, ''), COALESCE(start_date, '0001-01-01'::date));

CREATE TABLE IF NOT EXISTS vendor_exclude_partners (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id  INTEGER NOT NULL UNIQUE,
  label       TEXT NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);
```

`app.prisma` gets matching models so generated types are available, but
runtime continues to use raw SQL (consistent with `memos`).

## Library API surface

Keep the existing exported helpers — internal implementation switches to
DB. Consumers that imported sync helpers (`loadPartnerSharesMap`,
`loadExcludedPartnerIds`, `loadProjectMappings`) become **async**.

- `src/lib/partner-shares.ts` — replace `fs` with raw SQL.
  - `readPartnerShares(): Promise<PartnerShareEntry[]>`
  - `writePartnerShares(entries): Promise<void>` (full replace; used only
    on direct writes via API)
  - `loadPartnerSharesMap(): Promise<PartnerSharesMap>`
- `src/lib/vendor-exclude-partners.ts` — same shape, async.
- `src/lib/db/retohub-api-items.ts` — replace JSON helpers
  (`readMappingsFile`, `writeMappingsFile`, `getProjectMappings`) with
  DB-backed equivalents. `loadProjectMappings` is already async.

## Migration of existing JSON data

When a helper reads from an empty table for the first time, it imports
the JSON file (if present) into the table, then reads back. Idempotent:
once data exists in the table, the JSON is ignored. Files are not
deleted — they remain as a backup until the next manual cleanup.

## Steps

1. Plan file — done.
2. Add migration `20260506_settings_to_db/migration.sql`. Add Prisma
   models for `PartnerShare`, `VendorExcludePartner`, `ProjectMapping`. — done.
3. Replace fs-based helpers with DB-backed ones (preserve exports,
   convert sync → async). Implement first-read JSON import. — done.
4. Update all consumers to `await`. Update API routes. — done.
5. Run `npm run migrate:app`; type-check; spot-check the settings
   pages. — done. Migration applied; legacy JSON contents auto-imported on first read; all three GET endpoints return correct data.
6. Update PROJECT.md changelog, commit on `dev`.
