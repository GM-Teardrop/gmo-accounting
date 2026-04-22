# Memo feature — manual-adjustment data source

Tracking implementation of the plan in
`C:\Users\Asus\.claude\plans\complete-it-linked-token.md`.

## Phases

### Phase 1 — DB + CRUD plumbing
1. [x] Update `app/prisma/schema/app.prisma` — replace stubbed Memo with the adjustment shape (`date`, `target`, signed `amount`, `description`, `reference`).
2. [x] Run `prisma migrate dev` to create the `memos` table.
       (Hand-authored `app/prisma/migrations/20260422_memo_adjustments/migration.sql` because env var was unavailable; user runs `npx prisma migrate deploy --schema=prisma/schema/app.prisma` to apply.)
3. [x] Replace memo helpers in `app/src/lib/db/app.ts` (`fetchMemos`, `createMemo`, `updateMemo`, `deleteMemo`, `fetchMemoAdjustments`). Also dropped the `fetchMemoTransactions` branch from `unified.ts` since memos are no longer surfaced as standalone transactions.
4. [x] New CRUD API at `app/src/app/api/memos/route.ts`.
5. [x] Commit Phase 1.

### Phase 2 — Memos data source page
6. [x] New page `/memos` (CRUD UI + filters + summary cards).
7. [x] Add `Memos` entry to nav under Data Sources.
8. [x] Commit Phase 2.

### Phase 3 — Monthly Summary integration
9. [x] API route folds `fetchMemoAdjustments` into the response (`memoAdjustments` per month, `memoTotals` grand).
10. [x] Page applies adjustments to Sales totals (per-month + grand), Withdraws Period Seller A/P column (per-month + grand), A/P running balance, and both Reconciliation cards. Adds a discreet "Memo adjustments applied" badge near the Reconciliation header and a ✎ marker on adjusted month rows.
11. [x] Commit Phase 3.

### Phase 4 — Excel export
12. [x] Add Memos tab to Monthly Summary export (only when adjustments exist); per-month and TOTAL row mirror on-screen adjusted values. Export button already present on `/memos` (added in Phase 2).
13. [x] Commit Phase 4.

### Phase 5 — Cleanup
14. [ ] Drop dead `memo` SOURCE_COLORS entry from `transactions/page.tsx`.
15. [ ] PROJECT.md changelog + structure update.
16. [ ] Commit Phase 5.
