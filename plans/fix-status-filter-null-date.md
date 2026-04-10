# Plan: Fix status filter — pending/failed hidden by NULL paid_date

## Problem
`paid_date` / `paid_at` is NULL for non-paid records. The `reportDateExpr` uses this column,
so date range filter (`WHERE reportDateExpr >= x AND <= y`) excludes all non-paid records.

## Fix
Use `COALESCE(paid_date, created_at)` in reportDateExpr so non-paid records use created_at.

## Affected Files
- [x] `app/src/lib/db/gmo-gateway.ts` — `t.paid_at` → `COALESCE(t.paid_at, t.created_at)`
- [x] `app/src/lib/db/retohub-api.ts` — `p.paid_date` → `COALESCE(p.paid_date, p.created_at)`
- [x] `app/src/lib/db/retohub-api-items.ts` — same as retohub-api
- retohub-vendor.ts — uses `pt.created_at`, NOT affected
- [ ] Commit
