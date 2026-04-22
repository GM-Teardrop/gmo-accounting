# Fix: cast payment_method enum to text in vendor credit filter

## Problem
The previous commit added
`AND COALESCE(LOWER(pt.payment_method), '') <> 'credit'` to
`fetchVendorSalesItems`, but `pt.payment_method` is a Postgres enum
(`payment_method_enum`) — `LOWER()` only works on text. Runtime error:
`function lower(payment_method_enum) does not exist`.

## Fix
Cast to text inside the comparison: `LOWER(pt.payment_method::text)`.
The existing data values (`credit`, `qrcode`, `creditcard`) are already
lowercase in the DB, but keeping `LOWER()` defends against future case drift.

## Steps
1. [x] Edit `app/src/lib/db/retohub-vendor-items.ts` — add `::text` cast.
2. [x] PROJECT.md changelog.
3. [x] Commit on `dev`.
