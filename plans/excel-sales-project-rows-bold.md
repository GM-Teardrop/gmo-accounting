# Excel Sales tab — bold project rows

## Goal
Match the project rows' weight to the month rows so the hierarchy reads
top-down at a glance: month (bold + double-border) → project (bold + single
border) → category → type.

## Change
Add `projectRowIdxs` to `boldRows` for the Sales sheet in
`app/src/app/reports/monthly-summary/page.tsx`. The per-cell bold merge from
the previous fix means the amber/emerald column colors are preserved.

## Steps
1. [x] Wire `projectRowIdxs` into `boldRows` alongside `monthRowIdxs`.
2. [x] PROJECT.md.
3. [x] Commit on `dev`.
