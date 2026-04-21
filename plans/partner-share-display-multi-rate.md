# Monthly Summary — show multi-rate partner share + per-type rate/amount

## Goal
After the per-type partner-share change, two display follow-ups:
1. **Project label**: when multiple distinct rates apply across a project's
   types, show all unique rates joined by commas, e.g. "(50%, 90% share)"
   instead of the blended "(62% share)".
2. **Type row**: show the partner share % next to the type name and the partner
   share amount in the Partner Share column (currently blank at sub-rows).

## Data model
- `MonthlySummaryType` gains `partnerSharePercent: number` and `partnerShare: number`.
- `MonthlySummaryProject` gains `partnerSharePercents: number[]` — sorted unique
  non-zero rates seen across the project's types. The existing
  `partnerSharePercent` (blended) stays for callers that want the single number.

## Display rules
- Project label: if `partnerSharePercents.length > 0`, render
  "(P% share)" (single rate) or "(P%, Q%, R% share)" (multiple).
- Type label: if `t.partnerSharePercent > 0`, render "(N% share)" after the
  type name.
- Type row Partner Share column: render `formatAmount(t.partnerShare)` (or "—" if 0).

## Steps
1. [x] Extend `MonthlySummaryType` and `MonthlySummaryProject` in `retohub-api-items.ts` with the new fields; populate in `computeMonthlySummary`.
2. [x] Mirror the new fields in the page-side interfaces.
3. [x] Update project-row label to render the comma-joined unique-rates list.
4. [x] Update type-row label + fill the Partner Share cell.
5. [x] PROJECT.md.
6. [x] Commit on `dev`.
