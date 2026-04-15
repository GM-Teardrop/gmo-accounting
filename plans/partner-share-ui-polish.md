# Plan: Partner Share UI polish + 2-decimal precision

## Goal

Two small follow-ups on the partner-share feature:

1. **Show partner share % next to the project name** (inline, in the Period cell of the
   project row in Monthly Summary). Currently the `(xx%)` hint is tucked into the
   Partner Share cell — moving it to the project name makes it visible even when the
   row is collapsed and lines up with the setting ("per-project share").
2. **Round all computed amounts to 2 decimals** in `computeMonthlySummary` /
   `computeSalesBreakdownSummary`. Float arithmetic introduces long-tail digits
   (e.g., `0.1 + 0.2 → 0.30000000000000004`) which look right in the UI (formatter
   uses 2 decimals) but are wrong in totals and exports. Rounding at the compute step
   keeps every amount consistent at 2 decimals.

## Scope

- `app/src/lib/db/retohub-api-items.ts` — add `round2` helper, apply to every amount
  field the two compute functions produce (gmv, commission, sellerPayout, paymentFees,
  partnerShare, platformRevenue, grossReceived, at month + project + category + type
  + summary levels).
- `app/src/app/reports/monthly-summary/page.tsx` — move `(pct%)` out of the partner
  share cell and into the project-name cell (e.g. `"I Love Burger (50%)"`). Only
  show the `%` suffix when `partnerSharePercent > 0`.

## Steps

1. [x] Read CLAUDE.md + current files.
2. [x] Add `round2` helper in `retohub-api-items.ts`, apply to all compute functions.
3. [x] Move `(pct%)` to project-name cell in monthly-summary page.
4. [x] Typecheck.
5. [x] Update PROJECT.md changelog.
6. [x] Git commit on dev.

## Notes

- Rounding is applied at the **aggregation** layer, not at the raw item layer. Raw
  items still hold DB-precision values, but every value the UI consumes via the
  month/category/type/summary rows goes through `round2`.
- `round2(x) = Math.round(x * 100) / 100`. Adequate for the amounts we display
  (no currency subunits below cents).
