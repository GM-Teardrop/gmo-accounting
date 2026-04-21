# Monthly Summary — show Platform Revenue at category & type rows

## Context
We now compute partner share at the type level and display it on both the type
row (per-type %) and project row (joined unique rates). The Platform Revenue
column was still blank at the category and type rows.

## Goal
Fill in Platform Revenue at category and type levels.

`platformRevenue = commission − partnerShare` is exact at sub-row levels
(payment fees only enter at the month level). It mirrors what's already shown
on the project row, just one level deeper.

## Data model
- `MonthlySummaryType` — add `platformRevenue: number`.
- `MonthlySummaryCategory` — add `partnerShare: number` and `platformRevenue: number`
  (we already have `cPartnerShare` mid-loop; just persist it).

## Steps
1. [x] Extend `MonthlySummaryType` and `MonthlySummaryCategory`; populate in `computeMonthlySummary`.
2. [x] Mirror new fields in page interfaces.
3. [x] Render Partner Share + Platform Revenue cells at category row.
4. [x] Render Platform Revenue cell at type row.
5. [x] PROJECT.md.
6. [x] Commit on `dev`.
