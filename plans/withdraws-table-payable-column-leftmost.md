# Move "Period Seller Payable" to leftmost amount column in Withdraws table

## Goal
In the Monthly Summary Withdraws table, move the "Period Seller Payable" column from after Fee Income to right after the Period column (leftmost amount column).

## New order
Period | Period Seller Payable | Gross | Net to Bank | Fee Income | Count

## Steps
1. [x] Reorder the `<th>` cells in the table header.
2. [x] Reorder the `<td>` cells in the per-row body and totals row.
3. [x] Update PROJECT.md.
4. [x] Commit on `dev`.

## Follow-up
Reconciliation panel "Withdraws vs Period Seller Payable" — change the
Diff line from `Gross − Payable` to `Net − Payable` (use Net to Bank,
not Gross). Rationale: matches the Retohub Withdraws A/P logic where
Period Withdraws Paid is `SUM(w.amount)` (net), and reflects what
actually left the wallet to the bank.

5. [x] Change diff calculation + label to use Net to Bank.
6. [x] Commit follow-up on `dev`.

