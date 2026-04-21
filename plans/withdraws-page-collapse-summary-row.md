# Retohub Withdraws — collapse 2nd summary row

## Goal
Simplify the Retohub Withdraws page header by removing the 2nd row of summary cards (Total Gross / Total Fee / Total Net) and moving only the Withdraws count into the 1st row (the A/P bar).

## Rationale
Total Gross / Total Net / Total Fee duplicate the Period Withdraws (+) and Period Withdraw Fee (+) cards already present in the A/P bar. The withdraws count is the only unique metric — keep it next to the A/P metrics.

## Steps
1. [x] Append a "Withdraws" count card to the A/P bar (1st row).
2. [x] Delete the entire 2nd summary bar.
3. [x] Remove now-unused state: `totalAmount`, `totalFee`, `totalNet` (and their setters in `fetchData`).
4. [x] Update PROJECT.md.
5. [x] Commit on `dev`.

## Notes
- The API endpoint still returns `totalAmount` / `totalFee` / `totalNet`. Leave those as-is — they're cheap and other consumers (or future code) might want them.
