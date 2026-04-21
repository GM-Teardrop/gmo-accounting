# Monthly Summary — Reconciliation Section

## Goal
Add a "Reconciliation" section at the top of the Monthly Summary report showing two cross-source consistency checks for the selected period.

## Requirements
1. **Sales Received vs Payment Gateway**
   - Sales Gross Received (totals.grossReceived from this report's Sales table)
   - Payment Gateway total amount with default filter (status = paid) for the same date range
   - Show difference + match indicator
2. **Withdraws vs Seller Payable**
   - Withdraws Gross (totals from Withdraws table)
   - Net to Bank
   - Fee Income
   - Seller Payable (totals.sellerPayout from this report)
   - Show difference (Gross vs Seller Payable) + match indicator

## Design
- New "Reconciliation" section above the Withdraws and Sales tables.
- Two simple boxes side-by-side (or stacked on small screens).
- Each row: label + amount; bottom row shows Difference (color-coded: green if |diff| < 0.01, amber otherwise).

## Steps
1. [x] Extend `/api/reports/monthly-summary` route to also fetch gateway paid total via `fetchGmoGatewaySummary` and return `gatewayPaid`.
2. [x] Update `page.tsx`:
   - Add `gatewayPaid` to ApiResponse + state.
   - Render Reconciliation section above the Withdraws table.
3. [x] Update PROJECT.md (add Reconciliation to the Monthly Summary description).
4. [x] Commit on `dev`.

## Notes
- Gateway total uses **all merchants** (not just retohub-api). If different from sales gross, the diff itself is the diagnostic — don't try to filter merchants.
- Same date range + time mode are passed to gateway query so both are comparable.
