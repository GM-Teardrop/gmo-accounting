# Default date range → This month

## Goal
Every report (Dashboard, Payment Gateway, Retohub API, Retohub Withdraws,
Retohub Vendor, Sales Breakdown, Monthly Summary, Memos) currently loads with
"Last month" pre-selected via the shared `getDefaultRange()` helper. The user
wants "This month" instead.

## Change
One line in `app/src/app/date-range-picker.tsx`:
- `getDefaultRange()` returns `getLastMonthRange()` → `getThisMonthRange()`.

Both helpers already exist in `app/src/lib/date-utils.ts`. Every page imports
`getDefaultRange` from `date-range-picker`, so the change propagates everywhere
without touching individual pages.

## Steps
1. [x] Swap `getLastMonthRange` → `getThisMonthRange` in `getDefaultRange` **and** the inline `defaults` in the picker component (both spots used `getLastMonthRange`).
2. [x] PROJECT.md changelog.
3. [x] Commit on `dev`.
