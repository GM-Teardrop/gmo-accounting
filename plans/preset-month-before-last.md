# Date preset — replace "Last 2 months" with "Month before last"

## Goal
The intent was a **1-month-wide** preset covering the calendar month right
before "Last month" — i.e., 2 months back from the current month.

Example, today = April 21, 2026:
- "Last month" = Mar 1 → Mar 31
- "Month before last" = **Feb 1 → Feb 28**

## Changes
- `app/src/lib/date-utils.ts` — rename `getLast2MonthsRange` →
  `getMonthBeforeLastRange`. Range = 1st of `m-2` to last day of `m-2`
  (i.e. day 0 of `m-1`).
- `app/src/app/date-range-picker.tsx` — update the import + the PRESETS
  entry: key `month-before-last`, label `Month before last`.

## Steps
1. [x] Rename helper + update math.
2. [x] Update `date-range-picker.tsx` PRESETS entry.
3. [x] PROJECT.md.
4. [x] Commit on `dev`.
