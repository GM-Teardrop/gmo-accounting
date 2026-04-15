# Plan: A/P closing as opening + signed period deltas

## Problem

User's math: `-57321.03 + (-14631) + 7745 + 198 = -64009.03`, but the
closing card shows `-50633.03` — the four visible cards don't
reconcile with the accounting sign convention they've chosen.

Why: `closingBalance` is computed as a second cumulative query
(`cumPayout − cumGross`). In the user's data, the period payouts
(14631) exceed the period gross withdraws (7943), so the raw
cumulative moves `−57321 → −50633` (raw value increases by 6688).
With the accounting sign convention `payout (−)`, `withdraw (+)`,
`fee (+)`, the user's expected delta is `−14631 + 7745 + 198 = −6688`,
which would land closing at `−64009.03`.

Put another way: with the user's chosen signs, the displayed delta
should equal `−payout + net + fee`, which for this data is `−6688`.
But the raw cumulative delta is `+6688` (opposite direction). The
cumulative query and the user's sign convention cannot simultaneously
be honored.

## Resolution

Make the closing balance a **derived** arithmetic value:

    closingBalance = openingBalance − periodPayout + periodWithdrawsNet + periodWithdrawFee

This makes the four A/P cards literally reconcile:

    Opening + (−SellerPayout) + (+Withdraws) + (+Fee) = Closing

Opening stays on the cumulative query (so the snapshot at the start
of the period is still based on real data). Closing is the opening
walked forward through the period using the user's sign convention —
which is what the user expects to see when they read the four cards
together.

The `cumulativeSellerPayout` and `cumulativeWithdrawsPaid` fields in
`AccountsPayableSummary` still come from their cumulative queries and
are kept unchanged (they're informational, not shown as primary cards).

## Steps

1. [x] Root-cause: match the expected `-64009` against the math and
       confirm the raw cumulative query is the source of the
       discrepancy.
2. [x] In `fetchAccountsPayableSummary` (`src/lib/db/retohub-payables.ts`),
       change `closingBalance` to
       `openingBalance − periodSellerPayout + periodWithdrawsNet + periodWithdrawFeeIncome`.
3. [x] Remove the now-unused `cumulativeWithdrawsGross` query call
       (opening still uses `fetchWithdrawGrossSum` with `to: dayBefore`).
       Keep `cumulativeSellerPayout` since it's still part of the
       returned summary.
4. [x] Typecheck.
5. [x] Update PROJECT.md A/P section to note the closing is a
       derived arithmetic value.
6. [x] Commit on dev.

## Notes

- Rounding: apply `round2` at the very end so accumulated float
  drift doesn't bite on the derived closing.
- Opening still uses `round2(openingPayout - openingWithdrawsGross)`
  so the displayed opening value is stable across calls.
