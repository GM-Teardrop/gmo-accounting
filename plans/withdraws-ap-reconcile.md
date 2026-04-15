# Plan: Make A/P cards literally reconcile to closing

## Problem

User's expected reconciliation:

    opening(-57xxx) + seller_payout + period_withdraw + fee = closing(-50xxx)

All four cards should sum to the closing balance when added literally.

Current card signs don't reconcile:

- Opening A/P: raw value (can be negative)  ← OK
- Period Seller Payout: `−{periodPayout}`   ← wrong sign
- Period Withdraws: `+{periodWithdrawsGross}` ← wrong sign + wrong basis (gross double-counts fee)
- Period Withdraw Fee: `+{periodFee}`        ← wrong sign

If `periodPayout = 100`, `periodGross = 93` (of which `net = 90`, `fee = 3`),
raw delta `closing − opening = periodPayout − periodGross = 7`, so the four
displayed values need to sum to `+7`.

With current signs: `−100 + 93 + 3 = −4` ✗
With fixed signs + gross split: `+100 − 90 − 3 = +7` ✓

## Fix

Reframe A/P reconciliation as a cash-flow style ledger where the four
period numbers represent contributions to the balance:

| Card | Raw source | Sign | Reason |
|---|---|---|---|
| **Opening A/P** | `openingPayout − openingGrossWithdraws` | raw (as-is) | Signed opening balance |
| **Period Seller Payout** | `periodPayout` | **+** | New sales accrue payable — increases the balance value |
| **Period Withdraws** | `SUM(w.amount)` (**net**) | **−** | Cash actually paid out to the bank |
| **Period Withdraw Fee** | `SUM(total_amount − amount)` | **−** | Portion of withdraw retained as platform fee (also came out of wallet) |
| **Closing A/P** | `cumPayout − cumGrossWithdraws` | raw (as-is) | Signed closing balance |

Identity: `net + fee = gross`, so `payout − net − fee = payout − gross` —
which equals the raw delta between closing and opening. Reconciliation
holds: `opening + (+payout) + (−net) + (−fee) = closing` ✓.

The internal balance computation still uses **gross** (`total_amount`) for
opening/closing, because the wallet is decremented by `total_amount` when
the withdraw is created. Only the period withdraw *card* switches to net.

## Steps

1. [x] Re-derive the math and confirm the split-into-net+fee approach.
2. [x] Add `fetchWithdrawNetSum` in `retohub-payables.ts` (sums
       `w.amount`). Keep `fetchWithdrawGrossSum` for balance calculations
       and `fetchWithdrawFeeSum` unchanged.
3. [x] Update `fetchAccountsPayableSummary` to compute
       `periodWithdrawsPaid = net sum` (not gross). Keep opening/closing
       balances on gross.
4. [x] Flip sign prefixes + colors in the page UI:
       - Payout: `+` emerald
       - Withdraws: `−` rose
       - Fee: `−` rose (framed as the "fee portion of the withdraw")
5. [x] Update captions to explain what each card represents.
6. [x] Typecheck.
7. [x] Update PROJECT.md A/P section to reflect the split + signs.
8. [x] Commit on dev.

## Notes

- This supersedes my previous sign choices. The math dictates these
  signs; any alternative (like the user's earlier "payout−, withdraw+"
  suggestion) fails to reconcile against their actual raw data, which
  has `periodPayout > periodGrossWithdraws` in the period.
- Fee still represents platform income conceptually, but in this ledger
  view it appears as a deduction from A/P (because it was taken from the
  seller's wallet). The card caption makes that explicit.
