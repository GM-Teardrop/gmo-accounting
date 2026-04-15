# Plan: Fix A/P reconciliation — use withdraw gross, drop status filter

## Problem

User reports the A/P math doesn't reconcile. Expected formula (using the
display sign convention where A/P shows as a negative):

    opening_ap − total_gross + seller_payout = closing_ap

Re-verified in raw positive numbers: `closing_raw = opening_raw + seller_payout − total_gross`.

The existing code uses **net** `amount` and only counts `status='success'`,
which is wrong for this report:

1. **Gross vs net** — when a user requests a withdraw, the Django code
   decrements `UsableBalance.balance` by `total_amount` (see
   `user/serializers/serializer_user_rating.py:223`). The seller's
   owed balance drops by the gross. The fee (`total_amount − amount`)
   becomes platform income, not an A/P delta. So A/P reduction per
   withdraw = `total_amount`, not `amount`.
2. **Status filter** — wallet is decremented at `status='pending'`
   (creation time), and no refund/reversal code exists in the
   codebase. So every withdraw row reduces A/P regardless of final
   status. Filtering to `success` only misses pending +
   waiting_confirmation rows whose wallets are already debited.

## Fix

In `retohub-payables.ts`:

- Rename `fetchWithdrawSuccessSum` → `fetchWithdrawGrossSum`. Sum
  `total_amount` (falling back to `amount` when `total_amount` column
  is absent on pre-0044 schemas). Drop the `AND w.status = 'success'`
  filter.
- `fetchWithdrawFeeSum` — drop the `status='success'` filter for
  consistency. Fee is recorded at creation time via
  `BusinessTransactionWithdrawFee`; there's no reversal code.
- `fetchAccountsPayableSummary` — wire the renamed helper through.
  Field names stay the same (`periodWithdrawsPaid`,
  `cumulativeWithdrawsPaid`) so the API + UI contract doesn't break.

In the page:

- Relabel "Period Withdraws Paid (+)" → "Period Withdraws (+)" with a
  "gross total_amount, all statuses" hint so it's clear which number is
  being shown.
- Update the small caption under Fee Income to drop the "success only"
  hint.

## Steps

1. [x] Read Django wallet logic to confirm wallet is debited at creation
       by `total_amount`, fee rows created at the same time, no refund
       code exists.
2. [x] Update `fetchWithdrawSuccessSum` → `fetchWithdrawGrossSum`: sum
       `total_amount` (fallback to `amount`), drop status filter.
3. [x] Update `fetchWithdrawFeeSum` to drop the status filter.
4. [x] Update `fetchAccountsPayableSummary` callers + comment the
       reconciliation formula.
5. [x] Update the page UI labels + captions.
6. [x] Typecheck.
7. [x] Update PROJECT.md (A/P section reconciliation + reasoning).
8. [x] Commit on dev.

## Reconciliation after fix

Raw positive numbers:

    closing = opening + period_seller_payout − period_withdraws_gross

Displayed (with liability sign convention):

    −closing = −opening − period_seller_payout + period_withdraws_gross

This matches the user's expected formula.
