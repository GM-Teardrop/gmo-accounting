# Plan: 3rd-party Commission = 100% of GMV

## Goal

In Reto sales reports (Sales Breakdown + Monthly Summary), items in the **3rd-party**
category (kabasakal, wepay, uid, official) should report **commission = GMV** (100%),
instead of `commission = reto_fee`. 3rd-party items have no seller payout, so the
platform effectively keeps the full GMV — the report should reflect that.

Escrow items (express, middleman, rav, dbsync) are unchanged: `commission = reto_fee`.

## Scope

- `app/src/lib/db/retohub-api-items.ts` — compute per-item commission based on
  category, use it in summary + monthly aggregations.
- `app/src/app/reports/sales-breakdown/page.tsx` — display `item.commission` in the
  Commission column and update the `SalesItem` interface.
- Monthly summary page already reads `row.commission` / `cat.commission` etc., so no
  UI change needed there once the source field changes.

## Steps

1. [x] Read CLAUDE.md, PROJECT.md, relevant source files.
2. [x] Add `commission` field to `SalesBreakdownItem` type + computation
   (`ESCROW_TYPES.has(type) ? retoFee : baseAmount + retoFee`).
3. [x] Switch `computeSalesBreakdownSummary` and `aggregateGroup` / `computeMonthlySummary`
   to sum `item.commission` instead of `item.retoFee`.
4. [x] Update `SalesItem` interface in sales-breakdown page; render
   `item.commission` in the Commission column.
5. [x] Update PROJECT.md financial structure section to note 3rd-party commission = GMV.
6. [x] Git commit on dev.

## Expected Outcome

- Sales Breakdown rows for 3rd-party items show Commission == GMV.
- Sales Breakdown summary `totalCommission` and `platformRevenue` reflect the larger
  3rd-party share.
- Monthly Summary rows / category / project / type lines reflect the same.
- Escrow rows unchanged.
