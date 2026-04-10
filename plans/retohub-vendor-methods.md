# Plan: Show all payment methods in Retohub Vendor

## Problem
The method filter defaults to `["qr_code"]`, hiding `credit` and `credit_card` transactions.

## Fix
Change default `methodFilter` from `["qr_code"]` to `[]` in `page.tsx` line 63.

## Steps
- [x] Identify the issue — default filter excludes credit and credit_card
- [x] Fix default methodFilter to empty array
- [ ] Commit
