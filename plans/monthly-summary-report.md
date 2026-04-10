# Plan: Monthly Summary Report

## Goal
New report at `/reports/monthly-summary` showing monthly aggregated sales data from retohub-api,
broken down by category (escrow / 3rd-party) and item type (express, middleman, etc.).
Will add retohub-vendor data later.

## Design
- Reuse `fetchSalesBreakdownItems` from `retohub-api-items.ts` and aggregate in a new function
- Group by month → category → type
- Show: GMV, Commission, Payment Fees, Platform Revenue, Seller Payout, Item Count per group
- Table: rows = months, expandable/nested by category then type

## Steps
- [x] 1. Add aggregation function in `app/src/lib/db/retohub-api-items.ts`
- [x] 2. Create API route `app/src/app/api/reports/monthly-summary/route.ts`
- [x] 3. Create page `app/src/app/reports/monthly-summary/page.tsx`
- [x] 4. Add to nav
- [x] 5. Update PROJECT.md, commit
