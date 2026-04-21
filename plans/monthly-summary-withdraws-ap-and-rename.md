# Monthly Summary — Opening/Closing A/P in Withdraws + Payable→A/P

## Goals
1. **Withdraws table** — add per-row Opening A/P and Closing A/P columns
   showing the running A/P balance through each month, plus Opening/Closing on
   the totals row for the whole period.
2. **Rename** every "Payable" label to "A/P" across the page (Sales table
   column header, Withdraws table column header, reconciliation panel labels).

## Approach for A/P balance
- API: call `fetchAccountsPayableSummary` and return its `openingBalance`
  alongside the existing data. (Only when a date range is set — required by
  the helper.)
- Page: compute a per-month running balance client-side using
  `apByMonth = Map<month, {opening, closing}>` over the **union of sales and
  withdraws months** in the period. This makes a sales-only month between two
  withdraw months still affect the next withdraw row's opening balance.
  Formula per month: `closing = opening − sellerPayout + net + fee` (matches
  the Retohub Withdraws A/P sign convention).
- Withdraws table renders the looked-up `opening` / `closing` for each
  withdraw row, and the totals row shows period opening (= `openingBalance`)
  and period closing (= last month's closing).

## Rename map
- "Period Seller Payable" → "Period Seller A/P"
- "Seller Payable" (Sales table column) → "Seller A/P"
- "Withdraws Period Seller Payable vs Sales Seller Payable" → "Withdraws Period Seller A/P vs Sales Seller A/P"
- "Withdraws → Period Seller Payable" → "Withdraws → Period Seller A/P"
- "Sales → Seller Payable" → "Sales → Seller A/P"

## New Withdraws column order
Period | Opening A/P | Period Seller A/P | Gross | Net to Bank | 3rd Party Fee | Platform Fee Income | Closing A/P | Count

(8 amount columns + Count = 9 total. Update colspan from 7 → 9 on loading + empty.)

## Steps
1. [x] API route — fetch + return `openingBalance` (when date range present).
2. [x] Page — add openingBalance state + apByMonth computation.
3. [x] Withdraws table — insert Opening A/P (after Period) and Closing A/P (before Count) columns; per-row + totals row.
4. [x] Update colspan in loading skeleton (7 → 9) and empty state.
5. [x] Rename all "Payable" labels to "A/P".
6. [x] PROJECT.md.
7. [x] Commit on `dev`.
