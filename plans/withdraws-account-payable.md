# Plan: Account Payable in Retohub Withdraws Report

## Goal

The Retohub Withdraws report should expose how much the platform still owes
sellers (account payable, A/P) — both for the period being viewed and as an
all-time accumulated balance.

Seller payout = `base_amount` per escrow `account_v2_transactionitem`
(express, middleman, rav, dbsync) where the parent payment status is `paid`.
3rd-party items contribute 0 (already encoded in `retohub-api-items.ts`).

Withdraws settle the A/P balance — every successful withdraw reduces the
balance.

## Numbers we need

For the date range `[from, to]` and timezone `mode` selected in the picker:

| Metric | Definition |
|---|---|
| **Period seller payout** | `SUM(base_amount)` for paid escrow items with reporting_date in `[from, to]` |
| **Period withdraws paid** | `SUM(amount)` for `success` withdraws with reporting_date in `[from, to]` (already in the existing rows but recomputed unfiltered by status) |
| **Cumulative seller payout** | Same sum but with `reporting_date <= to` (no lower bound) |
| **Cumulative withdraws paid** | Same but `reporting_date <= to` |
| **Accumulated A/P (closing balance)** | Cumulative seller payout − Cumulative withdraws paid |
| **Opening A/P balance** | Cumulative seller payout up to `from − 1` − cumulative withdraws up to `from − 1` |

Sanity check: `Opening + PeriodPayout − PeriodWithdraws = Closing`.

The report should display the closing accumulated A/P prominently plus a small
breakdown (opening, period payout, period withdraws, closing).

## Architecture

Reuse the same retohub-api Prisma client. Two small helpers live alongside
the existing withdraws code:

- `fetchSellerPayoutSum({ from?, to, timeMode })` — single SQL aggregate
  against `account_v2_transactionitem` joined to its parent payment, filtered
  to escrow item types and `payment.status = 'paid'`, with the same
  `reportDateExpr` pattern as `retohub-api-items.ts`.
- `fetchWithdrawSuccessSum({ from?, to, timeMode })` — single SQL aggregate
  against `user_wallettransaction` filtered to `type = 'withdraw' AND status = 'success'`.

The route `app/src/app/api/retohub-withdraws/route.ts` calls these three
times each:
1. Period: `(from, to)`
2. Cumulative: `(undefined, to)`
3. Opening: `(undefined, fromMinus1Day)` — only if `from` is set

…and returns the numbers in the JSON payload.

The page renders four new summary cards at the top of the existing summary
bar:
- **A/P Balance (closing)** — large, gold/amber accent
- **Opening A/P** — smaller
- **Period Seller Payout (+)**
- **Period Withdraws Paid (−)**

## Steps

1. [x] Read CLAUDE.md, PROJECT.md, existing withdraws + sales-breakdown DB
       modules to copy the timezone / SQL patterns.
2. [x] Add `fetchSellerPayoutSum` + `fetchWithdrawSuccessSum` helpers
       (probably in a new file `app/src/lib/db/retohub-payables.ts` so the
       withdraws module stays focused).
3. [x] Update `app/src/app/api/retohub-withdraws/route.ts` to compute
       accountsPayable numbers (period payout, cumulative payout, period
       withdraws paid, cumulative withdraws paid, opening balance, closing
       balance) and include them in the JSON.
4. [x] Update `app/src/app/retohub-withdraws/page.tsx` to render the four
       new summary cards.
5. [x] Typecheck.
6. [x] Update PROJECT.md.
7. [x] Commit on dev.

## Notes

- Seller payout is amount-only — it doesn't care about partner share. Partner
  share is a downstream split of platform revenue, not seller payout.
- Successful withdraws is the right reducer of A/P. Pending/waiting/reject/
  cancel withdraws don't actually move money out.
- All sums use the same `reportDateExpr` as the withdraws table so the period
  totals reconcile with the filtered table view.
- Probe-based column detection from the previous fix is reused — sums query
  fixed columns (`amount`, `status`, `type`, `created_at`) which are present
  on every migration since 0036.
