# Exclude credit-paid retohub-vendor transactions from Monthly Summary

## Problem
`fetchVendorSalesItems` (in `app/src/lib/db/retohub-vendor-items.ts`) feeds
**every** COMPLETED `partner_transactions` row into the Monthly Summary as a
sale (apart from the partner-ID exclusion list). But when the partner pays
using internal credit (`payment_method = 'credit'`), no real money flows in —
the credit was already counted when it was originally topped up. Including
these rows double-counts revenue.

## Fix
Add a SQL filter to `fetchVendorSalesItems`:

```sql
AND COALESCE(LOWER(pt.payment_method), '') <> 'credit'
```

`COALESCE` keeps rows with `NULL` payment_method (treated as non-credit). The
data-source page `/retohub-vendor` still shows everything (it's a transaction
log, not a sales report) — only the Monthly Summary feeder is filtered.

## Steps
1. [x] Add the filter to the WHERE clause in `fetchVendorSalesItems`.
2. [x] PROJECT.md changelog.
3. [x] Commit on `dev`.

## Verification
- Open `/reports/monthly-summary` for a date range that contains known
  credit-paid vendor transactions; the GMV / Commission for the matching
  vendor month drops by the sum of those credit-paid rows.
- The Reconciliation diffs shift by the same amount.
- The `/retohub-vendor` page shows the credit rows unchanged.
