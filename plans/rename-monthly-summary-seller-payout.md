# Rename "Seller Payout" → "Seller Payable" in Monthly Summary

## Goal
Rename the column header "Seller Payout" to "Seller Payable" in the Monthly Summary report's Sales table.

## Scope
- File: `app/src/app/reports/monthly-summary/page.tsx`
- Line 254: `<th>` header in the Sales table.
- Sales Breakdown report keeps its "Seller Payout" label (out of scope).
- Internal data field name (`sellerPayout`) stays unchanged — UI label only.

## Steps
1. [x] Edit page.tsx line 254 — change "Seller Payout" to "Seller Payable".
2. [x] Update PROJECT.md (Monthly Summary columns list).
3. [x] Commit on `dev`.
