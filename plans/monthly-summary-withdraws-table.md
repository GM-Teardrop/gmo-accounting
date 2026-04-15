# Plan: Monthly Summary — add withdraws table

## Goal

Include Retohub withdraw data in the Monthly Summary report as a second
table below the existing sales breakdown table. Shows per-month totals
for withdraws so the A/P picture (accruals on top, withdraws on bottom)
is visible on one page.

## Layout

The Monthly Summary page gets two tables stacked vertically:

1. **Sales Breakdown** (existing) — Gross Received, GMV, Commission,
   Payment Fees, Partner Share, Platform Revenue, Seller Payout,
   Transactions. Grouped month → project → category → type.
2. **Withdraws** (new) — single-level monthly grouping. Columns:
   - Period (month, e.g. "Mar 2026")
   - Gross (SUM `total_amount`)
   - Net to Bank (SUM `amount`)
   - Fee Income (SUM `total_amount − amount`)
   - Count (number of withdraw rows)
   - Grand total row when multiple months are present.

No cross-status filtering — show all withdraws for the period
(consistent with the A/P numbers on the Retohub Withdraws page).

## Architecture

- **DB layer:** add `computeMonthlyWithdraws(filter)` in
  `src/lib/db/retohub-withdraws.ts` (keeps withdraw queries together).
  Returns an array of monthly rows using the same `reportDateExpr`
  pattern so months line up with the sales table. SQL:

  ```sql
  SELECT
    TO_CHAR(DATE_TRUNC('month', reportDateExpr), 'YYYY-MM') AS month,
    COUNT(*) AS tx_count,
    SUM(total_amount) AS gross,
    SUM(amount) AS net,
    SUM(total_amount − amount) AS fee
  FROM user_wallettransaction w
  WHERE w.type = 'withdraw'
    AND reportDateExpr BETWEEN ... AND ...
  GROUP BY month
  ORDER BY month
  ```

  Uses the same `information_schema.columns` probe as the main withdraws
  query (via a cached helper) so older schemas without `total_amount`
  still work (fee = 0, gross = amount).

- **API route:** extend `src/app/api/reports/monthly-summary/route.ts`
  to call the new helper and return `{ data, withdraws }`. Keeps the
  existing sales breakdown shape unchanged.

- **Page:** extend `src/app/reports/monthly-summary/page.tsx` to pull
  the new `withdraws` field and render a second table below the
  existing one.

## Steps

1. [x] Confirm current monthly summary layout + API shape.
2. [x] Add `computeMonthlyWithdraws` helper in `retohub-withdraws.ts`
       with its own interface `MonthlyWithdrawRow`.
3. [x] Update `/api/reports/monthly-summary/route.ts` to return
       `withdraws` alongside `data`.
4. [x] Update `/reports/monthly-summary/page.tsx` to render a second
       table below the sales table.
5. [x] Typecheck.
6. [x] Update PROJECT.md Monthly Summary section.
7. [x] Commit on dev.

## Notes

- Kept separate from the sales aggregation on purpose — withdraws and
  sales are unrelated at the row level, and merging them into one
  hierarchy would be confusing.
- Matches the Retohub Withdraws page convention: all statuses included,
  gross uses `total_amount` with fallback to `amount` on pre-0044 schemas.
