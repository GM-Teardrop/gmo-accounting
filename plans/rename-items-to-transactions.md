# Plan: Rename "Items" column → "Transactions"

## Goal

Rename the report column header labelled **Items** to **Transactions** in:
- Monthly Summary report (`/reports/monthly-summary`) — column header.
- Sales Breakdown report (`/reports/sales-breakdown`) — summary card label.

Display label only — underlying field names (`itemCount`, `items`) stay unchanged
to avoid touching the API contract.

## Steps

1. [x] Grep for "Items" header occurrences.
2. [x] Update monthly-summary `<th>Items</th>` → `<th>Transactions</th>`.
3. [x] Update sales-breakdown summary card label `Items` → `Transactions`.
4. [x] Update PROJECT.md (Monthly Summary report column list).
5. [x] Git commit on dev.
