# Rename "Period Seller Payout" → "Period Seller Payable"

## Goal
Standardize the term "Seller Payable" across the app:
1. Retohub Withdraws data source — rename A/P card "Period Seller Payout (−)" → "Period Seller Payable (−)".
2. Monthly Summary report — surface the same "Period Seller Payable" label in the reconciliation panel (right card) so the same term appears in both pages.

## Scope
- `app/src/app/retohub-withdraws/page.tsx` — UI label only.
- `app/src/app/reports/monthly-summary/page.tsx` — rename "Seller Payable" row label → "Period Seller Payable" inside the reconciliation card. The underlying value (`totals.sellerPayout`) is already the period total of escrow `base_amount` on paid items, equivalent to `fetchSellerPayoutSum` used by the Retohub Withdraws card.
- Internal field names (`periodSellerPayout`, `sellerPayout`) stay unchanged — UI labels only.

## Steps
1. [x] Edit retohub-withdraws/page.tsx line 172 — change "Period Seller Payout (−)" → "Period Seller Payable (−)".
2. [x] Edit monthly-summary/page.tsx — change "Seller Payable" row label in the reconciliation card to "Period Seller Payable".
3. [x] Update PROJECT.md changelog.
4. [x] Commit on `dev`.
