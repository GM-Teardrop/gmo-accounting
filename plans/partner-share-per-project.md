# Plan: Per-Project Partner Share Setting

## Goal

Add a per-project "partner share" setting — a percentage (0–100) that represents how
much of the platform's commission is paid out to a partner for that project. Monthly
Summary report gains a new **Partner Share** column, and **Platform Revenue** is
recalculated as `commission + paymentFees - partnerShare`.

Seed defaults:
- **I Love Burger** → 50%
- **Reto Hub** → 0%
- Any project without an entry → 0%

Share basis: **commission only** (not payment fees). Partner gets a cut of the
platform's earned commission; payment fees stay with the platform.

## Data Model

Stored in a local JSON file `config/partner-shares.json`:

```json
[
  { "id": "uuid", "projectName": "I Love Burger", "sharePercent": 50 },
  { "id": "uuid", "projectName": "Reto Hub", "sharePercent": 0 }
]
```

Seeded on first access if the file does not exist.

## Steps

1. [x] Read CLAUDE.md, PROJECT.md, existing project-mappings implementation,
       monthly-summary UI + API.
2. [x] Add partner-shares storage module (`app/src/lib/partner-shares.ts`)
       with read/write/seed/load-cache helpers mirroring project mappings.
3. [x] Extend `computeMonthlySummary` in `retohub-api-items.ts` to:
       - Accept the partner-shares map.
       - Compute `partnerShare` per project = `round(project.commission * pct / 100)`.
       - Propagate project-level partner share up into the month row.
       - Recompute `platformRevenue = commission + paymentFees - partnerShare`.
4. [x] Add `partnerShare` fields to `MonthlySummaryRow` and `MonthlySummaryProject`.
5. [x] Add `/api/partner-shares` route (GET/POST/DELETE) — same shape as project-mappings.
6. [x] Update `/api/reports/monthly-summary` route to load partner shares and pass them
       to `computeMonthlySummary`.
7. [x] Add settings page `/settings/partner-shares/page.tsx`.
8. [x] Add nav entry under Settings → "Partner Shares".
9. [x] Update `/reports/monthly-summary/page.tsx` — add Partner Share column,
       render values at month + project rows, update grand total, update
       `platformRevenue` display to use the API-computed value.
10. [x] Update PROJECT.md: document partner-shares file, new settings page, column.
11. [x] Git commit on dev.

## Notes / Decisions

- Share is stored as an integer percent 0–100 for simplicity.
- Partner share is calculated at the **project** level (not item/type), because
  the setting is per-project. Category and type rows do not show a partner share
  value — only month totals and project totals do. Platform revenue is likewise
  only meaningful at month/project level in this report.
- Default entries are seeded exactly once. Users can edit via the settings page.
