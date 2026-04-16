# Plan: Include retohub-vendor in Monthly Summary Sales table

## Goal

Include retohub-vendor `partner_transactions` in the Monthly Summary
Sales table. Some partner_transactions originate from retohub-api UID
items (same underlying purchase, already counted in Sales Breakdown) —
these must be excluded by `partner_id` via a configurable setting.

The remaining vendor transactions represent **direct vendor sales**
(not initiated through retohub-api), and should appear in the monthly
summary as 3rd-party items where:
- GMV = `amount`
- Commission = `amount` (100% to platform, same as other 3rd-party)
- Seller Payout = 0 (no seller, it's the platform's own inventory)

## Config

`config/vendor-exclude-partners.json` — list of partner IDs to exclude.
CRUD API at `/api/vendor-exclude-partners`. Settings UI at
`/settings/vendor-exclude-partners`.

```json
[
  { "id": "uuid", "partnerId": 1, "label": "retohub-api (UID)" }
]
```

Seeded on first access with the retohub-api partner ID (which the
user will need to fill in). Initially empty — user adds via UI.

## Architecture

1. **Config storage:** `src/lib/vendor-exclude-partners.ts` — same
   pattern as `partner-shares.ts` (JSON file, read/write/cache).

2. **Vendor items query:** `src/lib/db/retohub-vendor-items.ts` — new
   file that queries `partner_transactions` from the retohub-vendor DB,
   excluding the configured partner IDs, and returns
   `SalesBreakdownItem[]` so they merge directly into the existing
   `computeMonthlySummary` pipeline.

   Each vendor row maps to a SalesBreakdownItem:
   - `type` = vendor name from `vendor_transactions` (wepay, catsnsoup,
     kabasakal) or "vendor" if no vendor_transactions row
   - `category` = "vendor"
   - `project` = resolved via existing project mappings (by type or fallback)
   - `baseAmount` = `amount`, `retoFee` = 0
   - `gmv` = `amount`, `commission` = `amount` (100% to platform)
   - `sellerPayout` = 0
   - `paymentFee` / `paymentFeeDiscount` = 0 (no separate payment fees in vendor)
   - `paymentId` = negative `pt.id` (so deduplication in summary doesn't
     collide with retohub-api payment IDs)
   - `reportingDate` from `created_at` with same timezone handling
     (retohub-vendor uses `timestamp without time zone` stored in UTC
     — double AT TIME ZONE conversion like gmo-gateway)

3. **Monthly Summary API:** merge vendor items into the existing items
   array before calling `computeMonthlySummary`. This way project
   mappings, partner shares, rounding — everything works automatically.

4. **Settings page + API:** simple CRUD for excluded partner IDs.
   Add nav entry under Settings.

## Steps

1. [x] Explore retohub-vendor schema, query patterns, timestamp handling.
2. [x] Create `src/lib/vendor-exclude-partners.ts` (config storage).
3. [x] Create `src/app/api/vendor-exclude-partners/route.ts` (CRUD).
4. [x] Create `src/app/settings/vendor-exclude-partners/page.tsx` (UI).
5. [x] Add nav entry in `nav.tsx`.
6. [x] Create `src/lib/db/retohub-vendor-items.ts` — query vendor
       partner_transactions as SalesBreakdownItem[].
7. [x] Update `src/app/api/reports/monthly-summary/route.ts` to fetch
       vendor items and merge before computeMonthlySummary.
8. [x] Typecheck.
9. [x] Update PROJECT.md.
10. [x] Commit on dev.

## Notes

- retohub-vendor timestamps are `timestamp without time zone` stored
  in UTC → double AT TIME ZONE conversion (like gmo-gateway, unlike
  retohub-api which uses timestamptz).
- Status filter: only include `COMPLETED` (= paid) to match the
  sales table's default `status=paid` filter.
- The vendor category "vendor" is distinct from "3rd-party" and
  "escrow" — makes it visually clear in the monthly summary hierarchy
  which items come from the vendor system vs retohub-api.
