# Plan: Add payment method filter to Retohub API report

## Problem
Retohub API has multiple payment methods (qr_code, bank_transfer, credit_card) but the page has no method filter.

## Steps
- [x] Add server-side gateway + method filter to API route (same pattern as retohub-vendor)
- [x] Add method filter state + UI to page.tsx; move gateway filter to server-side too
- [ ] Commit
