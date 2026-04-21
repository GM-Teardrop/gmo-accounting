# Fix "Last 2 months" preset

## Problem
The current `getLast2MonthsRange` returns the previous **two full calendar months
ending at the previous month** (e.g. on April 21 → Feb 1 to Mar 31). The user
expected it to behave more like a true "last 2 months" window that includes the
current month.

## New definition
"Last 2 months" = **previous month + current month (full calendar ranges)**.
- On April 21 → from Mar 1 to Apr 30 (i.e., the 1st of last month → last day
  of this month).
- This gives a continuous 2-calendar-month window that ends with the current
  month, matching the most common BI-tool meaning of "last N months".

## Files
- `app/src/lib/date-utils.ts` — change `getLast2MonthsRange`.
- Plan note in PROJECT.md explaining the semantics so future readers know
  "Last 2 months" includes the current month here.

## Steps
1. [x] Update `getLast2MonthsRange` to span (previous month 1st) → (this month last day).
2. [x] PROJECT.md.
3. [x] Commit on `dev`.
