# Plan — Partner Shares: per-rate start dates

## Goal

Allow the same `(project, itemType)` to have **different share %** over time by
attaching an optional `startDate` to each row in `config/partner-shares.json`.
When computing partner share for an item, pick the entry whose `startDate` is
the latest one ≤ the item's `reportingDate`. An entry with no `startDate` acts
as the "effective from forever" baseline (preserves current behavior for all
existing rows in the JSON).

## Behavior

- New field on each entry: `startDate?: string` in `YYYY-MM-DD` format.
- Lookup priority for an item with date `D`, project `P`, itemType `T`:
  1. Among entries with `projectName=P, itemType=T`, choose the one with the
     largest `startDate ≤ D` (treating missing/empty `startDate` as `-∞`).
  2. If none, fall back to the wildcard: entries with `projectName=P,
     itemType=undefined`, again choose the largest `startDate ≤ D`.
  3. Else 0%.
- Multiple entries with same `(project, itemType)` but different `startDate`
  are allowed. Equal `startDate` is the upsert key (latest write wins).

## Files touched

- `app/src/lib/partner-shares.ts` — change cached map to store sorted entries
  per `(project|itemType)` key. New `getPartnerSharePercent(map, project,
  itemType, itemDate)` signature. Add `startDate` to the entry interface.
- `app/src/app/api/partner-shares/route.ts` — POST accepts `startDate`. Upsert
  key becomes `(projectName, itemType, startDate)`. DELETE unchanged (by id).
- `app/src/lib/db/retohub-api-items.ts` — pass `item.reportingDate` (use the
  earliest reportingDate within a (project, type) group as a representative
  date — but since all items in computeMonthlySummary are already grouped per
  type within a single month, we can use any item's reportingDate from the
  group; pick the earliest for determinism).
- `app/src/lib/db/dashboard.ts` — pass `it.reportingDate` per item.
- `app/src/app/settings/partner-shares/page.tsx` — add Start Date input
  (date picker), new column. Save through API.
- `PROJECT.md` — changelog entry.

## Steps

1. Plan file — done.
2. Update `partner-shares.ts` (interface + new map shape + lookup) — done.
3. Update API route — accept and persist `startDate`, upsert by triple key — done. Also accepts `id` for direct row updates.
4. Update `retohub-api-items.ts` and `dashboard.ts` callers — done. Type-level rate is now blended per-item; rate is selected by item's reportingDate.
5. Update Settings UI — done. Added Start Date input + table column, sorted rows by project/itemType/startDate.
6. Update PROJECT.md + commit.
