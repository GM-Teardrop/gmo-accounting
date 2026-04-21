# Date range — quick presets dropdown

## Goal
Add a "Quick range…" dropdown to the shared `DateRangePicker` so users can jump
to common ranges without typing dates:

- Today
- Yesterday
- This week (Mon–Sun)
- Last week
- This month
- Last month
- Last 2 months
- This quarter
- This year
- Last year

Selecting a preset both updates the date inputs and immediately calls
`onRangeChange` (no extra Apply click). All ranges return inclusive
`{ from, to }` calendar-date strings (`YYYY-MM-DD`), computed in UTC+7 to match
the rest of the app's date math (`getLastMonthRange` already follows this
convention).

## Files
- `app/src/lib/date-utils.ts` — add the missing range helpers (today, yesterday,
  this-week, last-week, this-month, last-2-months, this-quarter, this-year,
  last-year). `getLastMonthRange` already exists.
- `app/src/app/date-range-picker.tsx` — add a controlled `<select>` populated
  from a `PRESETS` array. On change: apply the range, fire `onRangeChange`,
  reset selection so it can be re-picked.

## Range definitions
- Today / Yesterday — single calendar day in UTC+7.
- This week (Mon–Sun) — Monday of the current week through the following
  Sunday (inclusive), even when Sunday is in the future.
- Last week — the prior Mon–Sun.
- This month — 1st through last day of the current month.
- Last 2 months — full previous 2 calendar months (NOT including the current
  month). E.g. on April 21: Feb 1 → Mar 31.
- This quarter — full current Jan-Mar / Apr-Jun / Jul-Sep / Oct-Dec.
- This year — Jan 1 to Dec 31 of the current year.
- Last year — Jan 1 to Dec 31 of the previous year.

These mirror `getLastMonthRange`'s "full period" semantics; users who want
"to-date" can still type a custom date.

## Steps
1. [x] Add range helpers to `date-utils.ts`.
2. [x] Add `PRESETS` + dropdown to `date-range-picker.tsx`; auto-apply on change.
3. [x] PROJECT.md.
4. [x] Commit on `dev`.
