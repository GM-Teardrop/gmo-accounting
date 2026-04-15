# Plan: Withdraws A/P sign convention + withdraw-fee income card

## Goal

Two related fixes to the Accounts Payable section of the Withdraws report:

1. **Sign convention** — A/P is a liability from the platform's cash POV. The
   user wants it displayed as a negative number, with deltas signed
   accordingly:
   - **A/P Balance (closing)** — show as a negative (e.g. `-12,345.00`).
   - **Opening A/P** — show as a negative.
   - **Period Seller Payout** — show as `−amount` (each sale **increases** the
     liability, so it pulls A/P further negative).
   - **Period Withdraws Paid** — show as `+amount` (paying a withdraw
     **reduces** the liability, pulling it back toward zero).

   Math is unchanged: `A/P_close = A/P_open + sellerPayout − withdrawsPaid`.
   Only the display flips signs.

2. **Withdraw fee income card** — every successful withdraw charges a fee
   (`total_amount − amount`). That's platform income and isn't surfaced
   anywhere in the report. Add a new card showing the period total.

## Steps

1. [x] Read the current Withdraws + payables files for context.
2. [x] Add `fetchWithdrawFeeSum` helper in `retohub-payables.ts` and extend
       `fetchAccountsPayableSummary` with `periodWithdrawFeeIncome` (plus
       cumulative for parity with the other totals).
3. [x] Update `AccountsPayableSummary` type + the API route response.
4. [x] Update the page UI:
       - Negate display of opening + closing A/P balances.
       - Flip Seller Payout to `−` (rose) and Withdraws Paid to `+` (emerald).
       - Add a new "Period Withdraw Fee (income)" card in emerald.
5. [x] Typecheck.
6. [x] Update PROJECT.md notes.
7. [x] Commit on dev.

## Notes

- Underlying numbers in the API stay **non-negative magnitudes**. Only the
  UI applies the display sign convention. Keeps math/reconciliation easy to
  reason about and avoids flipping callers if a future report wants the raw
  number.
- Withdraw fee uses the same status filter as withdraw payouts (`success`)
  for consistency — only completed withdraws have actually earned the fee.
