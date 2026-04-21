# Partner Shares — extend from per-project to per-(project, item type)

## Goal
Allow the partner share percentage to vary by item type within a single project,
e.g.:
- I Love Burger + rav → 50%
- I Love Burger + express → 50%
- I Love Burger + official → 90%

Previously a single % applied to every type under a project.

## Data model
`PartnerShareEntry` gains an optional `itemType?: string`:
- `itemType: "express"` → applies only to the (project, express) pair.
- `itemType` empty/undefined → wildcard, applies to any type under that project
  not explicitly configured. Backward-compatible with existing entries.

Lookup order in `computeMonthlySummary`:
1. Exact `(project, type)` match.
2. Wildcard `(project, "")` match.
3. Default 0%.

## Calculation change
Move the partner-share calculation from project-level to type-level. Each item's
type maps to a `pct`; `pPartnerShare = Σ_type (typeCommission × pct/100)`. The
project's displayed `partnerSharePercent` becomes the blended effective rate
(`100 × pPartnerShare / pComm`), so a mixed-rate project shows e.g. "(60% share)".

## Files to change
- `src/lib/partner-shares.ts` — entry shape + composite-key map + lookup helper.
- `src/app/api/partner-shares/route.ts` — POST upsert key = (projectName, itemType).
- `src/app/settings/partner-shares/page.tsx` — add `Item Type` column + form input.
- `src/lib/db/retohub-api-items.ts` (`computeMonthlySummary`) — apply share at
  the type level; roll up sums to category & project; effective % at project.

## Steps
1. [x] Update `partner-shares.ts`: add `itemType?: string`, composite-key map, `getPartnerSharePercent(map, project, type)` helper.
2. [x] Update API route: POST upsert by `(projectName, itemType ?? "")`.
3. [x] Update Settings UI: add Item Type input + table column; pass through to POST.
4. [x] Update `computeMonthlySummary`: per-type partner share calc, blended % at project.
5. [x] Update PROJECT.md.
6. [x] Commit on `dev`.

## Out of scope
- Showing partner share at category/type sub-rows in the Monthly Summary table
  (currently empty there). Could be a follow-up if useful — the project-row
  display already conveys the blended rate.
- Migration script for existing entries — they keep working as wildcards.
