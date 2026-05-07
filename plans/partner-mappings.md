# Plan — Partner Mappings (Summary section config)

## Goal

The "Summary" section on the Monthly Summary report currently hardcodes
two partners (GML → I Love Burger + withdraw request, ZenAll → CATS & SOUP).
Move this configuration into the App DB so it can be edited via the UI
and grow over time without code changes.

## Schema

```sql
CREATE TABLE partner_mappings (
  id            TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_name  TEXT NOT NULL,         -- e.g. "GML", "ZenAll"
  source_type   TEXT NOT NULL,         -- "project" | "withdraw_gross"
  source_value  TEXT,                  -- project name when source_type='project'; NULL for special sources
  sort_order    INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX partner_mappings_uniq
  ON partner_mappings (partner_name, source_type, COALESCE(source_value, ''));
```

Seed rows on first run:
- `GML | project        | I Love Burger`
- `GML | withdraw_gross | NULL`
- `ZenAll | project     | CATS & SOUP`

## API

`/api/partner-mappings`:
- `GET` — list all
- `POST` — upsert (by `id` if provided, else by natural key)
- `DELETE ?id=…` — remove

## Library helper

`src/lib/partner-mappings.ts`:
- `readPartnerMappings()`
- `upsertPartnerMapping(input)`
- `deletePartnerMapping(id)`
- `loadPartnerMappingGroups()` — returns `Map<partnerName, MappingRow[]>` already
  sorted by `sort_order`, ready for the Summary section.

## Settings UI

New page `/settings/partner-mappings` with three columns: Partner / Source
Type / Source Value. Source Type is a select (`project` or
`withdraw_gross`); Source Value text input becomes optional/disabled
when the type is `withdraw_gross`. Add nav link under Settings.

## Monthly Summary

- `/api/reports/monthly-summary` returns `partnerMappings` alongside the
  existing payload.
- Client groups by partner and sums the corresponding amount per row:
  - `project` → `partnerShare` for that project (across the period)
  - `withdraw_gross` → `withdrawTotals.gross`
- Renders one sub-header per partner; rows beneath it list each source.
- Net income still: row1 − Σ partner totals − GMO A/P.

## Steps

1. Plan file — done.
2. Migration `20260506_partner_mappings/migration.sql` + Prisma model — done. Seeds GML→{I Love Burger, withdraw_gross} and ZenAll→{CATS & SOUP}.
3. Helper module + API route — done.
4. Settings page + nav entry — done. Page at `/settings/partner-mappings`; nav link uses Users icon.
5. Wire mappings into the monthly-summary API + Summary section render — done.
6. Apply migration; type-check; smoke test — done. Migration applied; tsc clean; GET /api/partner-mappings returns the three seed rows.
7. Update PROJECT.md + commit on dev — done (initial scope).
8. Include the Summary table in the Excel export — done. Hoisted the
   `summaryItems` build to component scope so render and export share a
   single source of truth; export adds a "Summary" tab as the first sheet
   with bold/color/underline parity with the on-screen table.
9. Fix Summary export styling so it matches the rest of the workbook —
   dropped the custom dark-gray fill on sub-group headers, switched to the
   shared `highlightRows` style (bold + light-yellow fill, same as TOTAL
   rows on Withdraws/Sales), and replaced ORANGE_ARGB with AMBER_ARGB so
   the sub-group amount color matches Partner Share / 3rd-Party Fee
   elsewhere. — done.
10. Fix the on-screen Summary table to also use `text-amber-300` (matching
   Partner Share / 3rd Party Fee in Withdraws & Sales) instead of
   `text-orange-400`. Sub-group header amounts and the GMO A/P positive-
   value branch both updated; export still maps the `text-amber-300`
   sentinel to `AMBER_ARGB`. — done.
11. Restrict the export's amber/emerald accent to the **amount cell only**
   (matching the on-screen UI where the label stays default-colored).
   Added `cellFontColors: Record<rowIdx, Record<colIdx, argb>>` to the
   Excel helper; the Summary export now drives accents through it instead
   of `fontColorRows` (whole-row). — done.
12. Drop the yellow background fill from sub-group headers + headline +
   net-income rows in the Summary export (no `highlightRows`). Bold
   stays; amber/emerald font color stays on the amount cell only — same
   visual contract as Withdraws/Sales `columnStyles` accents. — done.
