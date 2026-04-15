# Plan: Fix A/P double-minus display

## Problem

User sees `--57xxx.xx` in the Opening and Closing A/P cards. Happens when
the raw balance value is already negative: my UI prefixes `−` before the
formatted number, but `formatAmount()` already emits `-` for negative
values, so the displays compound into `--57xxx.xx`.

The underlying balance can legitimately be negative in this report —
`fetchWithdrawGrossSum` can exceed `fetchSellerPayoutSum` if the seller
wallet has credit sources we don't track (cashback, unlocks, legacy
balances, 3rd-party items, etc.). The raw value is already in the right
sign — we just shouldn't stack a second minus on top of it.

## Fix

In `app/src/app/retohub-withdraws/page.tsx`, drop the `−` prefix from the
**Opening A/P** and **A/P Balance (closing)** cards. Render
`formatAmount(value)` directly so the raw signed value shows with exactly
one sign:

- raw `−57,123.45` → `-57,123.45` ✓
- raw `+57,123.45` → `57,123.45`

The period delta cards (Seller Payout, Withdraws, Fee Income) keep their
explicit `+` / `−` prefixes — those values are always non-negative
magnitudes and the prefix indicates the direction of the delta, not the
value's own sign.

## Steps

1. [x] Confirm current prefix code path in the page.
2. [x] Remove `−` prefix from opening + closing card displays.
3. [x] Update the caption on the balance card to mention "can be negative
       when withdraws exceed tracked payouts" so the sign isn't surprising.
4. [x] Typecheck.
5. [x] Commit on dev.

## Notes

- Not touching the internal math — `fetchAccountsPayableSummary` still
  computes `payouts − withdraws`. Only the display changes.
- PROJECT.md's sign-convention notes already account for this since they
  describe the reconciliation in raw terms; no doc change needed.
