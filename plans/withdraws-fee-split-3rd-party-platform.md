# Monthly Summary Withdraws — split Fee Income into 3rd Party + Platform

## Goal
On the Monthly Summary Withdraws table, replace the single "Fee Income" column with two columns reflecting the fixed fee split per withdraw transaction:
- **3rd Party Fee** = `8 × count` (paid to bank/processor; cost to platform)
- **Platform Fee Income** = `1 × count` (kept by platform)

Total fee per withdraw is assumed to be 9 THB (8 + 1) regardless of the actual `fee` field on the row.

## Approach
Client-side compute from `row.count` (and `withdrawTotals.count` for the totals row). Define module-level constants `THIRD_PARTY_FEE_PER_TX = 8` and `PLATFORM_FEE_INCOME_PER_TX = 1` so the rates are easy to change later.

## New column order
Period | Period Seller Payable | Gross | Net to Bank | 3rd Party Fee | Platform Fee Income | Count

## Steps
1. [x] Add per-tx fee constants in `monthly-summary/page.tsx`.
2. [x] Replace the `Fee Income` `<th>` with two new columns.
3. [x] Per-row body: compute `8 × count` and `1 × count` cells.
4. [x] Totals row: same.
5. [x] Update colspan: loading skeleton 6 → 7, empty state 6 → 7.
6. [x] Update PROJECT.md.
7. [x] Commit on `dev`.

## Out of scope
- Retohub Withdraws data source page — keeps the actual `fee` column.
- API/data layer — no change. The split is a UI presentation rule.
