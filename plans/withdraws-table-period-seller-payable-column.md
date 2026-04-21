# Add "Period Seller Payable" column to Monthly Summary Withdraws table

## Goal
Show the per-month Seller Payable next to each Withdraws row in the Monthly Summary, so the user can compare withdrawal activity against the same-month seller payable in one glance.

## Approach
- Build a `month → sellerPayout` map from `data` (the Sales months).
- Insert a new "Period Seller Payable" column in the Withdraws table (after Fee Income, before Count).
- Show `0` (rendered as "—") when a withdraw month has no matching sales month.
- Update the totals row + colspan (5 → 6) for loading skeleton + empty state.

## Steps
1. [x] Build `payableByMonth` map and total in page.tsx.
2. [x] Add column header + per-row + totals cell.
3. [x] Update colspan in loading skeleton (5 → 6) and empty state.
4. [x] Update PROJECT.md.
5. [x] Commit on `dev`.

## Notes
- `data` covers months with sales activity; withdraws table is driven by `withdraws` rows. A withdraw-only month (no sales) shows "—".
- No API change needed — data is already available client-side.
