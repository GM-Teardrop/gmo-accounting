# Monthly Summary — clear Gross Received at sub-rows

## Problem
At the month-level row, `Gross Received = GMV + Payment Fees`. Payment fees are
deduplicated per `payment_id`, so they can't be cleanly attributed to a single
project / category / type when one payment spans multiple items.

Today the project / category / type rows render `proj.gmv` (or equivalent) in
the Gross Received column, which is the same value as the GMV column on the
same row. That's misleading because:
- It implies Gross Received exists at sub-row granularity.
- It silently omits payment fees, so the values don't roll up to the month
  total.

## Fix
Render an empty cell in the Gross Received column for project / category / type
rows. Only the month row (and the grand total row) shows Gross Received.

## Steps
1. [x] Project row — replace the `proj.gmv` cell in the Gross Received column with an empty `<td>`.
2. [x] Category row — same: empty `<td>` for Gross Received.
3. [x] Type row — same: empty `<td>` for Gross Received.
4. [x] Update PROJECT.md.
5. [x] Commit on `dev`.

## Out of scope
The separate question of whether `grossReceived` itself misses
`base_amount_discount` (a payment-level discount field that the Retohub API
report uses). Worth a follow-up plan if confirmed — not addressed here because
the user's current ask is the per-row display, not the formula.
