# Dashboard redesign — daily monitoring page

## What I'm working from

### Data sources (each one already has its own page + API)
| Source | Key fields | What it tells me |
|--------|------------|------------------|
| **Payment Gateway** (`/transactions`) | `total_amount`, `status` (paid/pending/failed/canceled), `payment_gateway`, `payment_method`, merchant | The cash-in side of truth. `fetchGmoGatewaySummary` already returns `byStatus / byGateway / byPaymentMethod`. |
| **Retohub API** (`/retohub-api`) | `base_amount`, `payment_fee`, `discount`, `status`, gateway, method | Buyer checkouts. Sums per period. |
| **Retohub Withdraws** (`/retohub-withdraws`) | `total_amount` (gross), `amount` (net), fee, `status` (pending/waiting/success/reject/cancel), reference, submitted_at, confirmed_at | What we paid out + still owe. Already feeds `fetchAccountsPayableSummary` (Opening A/P, Period Payout, Period Withdraws, Period Fee, Closing A/P, cumulative variants). |
| **Retohub Vendor** (`/retohub-vendor`) | `amount`, `status`, vendor, `payment_method` (now `credit` excluded from sales) | Partner-side QR purchases. |
| **Memos** (`/memos`) | `target` (sale_gross / sale_payable / withdraw_payable / gateway_paid), signed `amount` | Manual adjustments. |

### Monthly Summary already gives us
- Per-month: GMV, commission, payment fees, partner share, platform revenue, seller A/P, gross received, transaction count.
- Per-month withdraws: gross, net, fee, count, opening/closing A/P.
- Reconciliation: Sales Gross Received vs Gateway Paid; Withdraws → Period Seller A/P vs Sales → Seller A/P.
- Memo adjustments folded into all of the above.

The current `/` Dashboard only surfaces GMO Gateway status/gateway/method breakdowns for the chosen range. **Nothing about A/P, nothing about withdraws, nothing about retohub-api/vendor, no day-over-day deltas, no anomaly flags.** Inadequate for "open it every morning".

## What "good for daily monitoring" means

Daily monitoring is about catching anomalies and confirming health in 30 seconds, then drilling in only when something looks off. Three decisions per visit:

1. **Did anything break?** (source connectivity, error rates, reconciliation drift)
2. **What's the pulse today vs the recent norm?** (deltas vs yesterday and same-day-last-week)
3. **Is there work I need to act on?** (pending withdraws, unresolved reconciliation gaps, sales without matching withdraws)

Everything else (deep breakdowns, exports, hierarchical drill-downs) belongs on the existing report pages — the dashboard just needs to *route attention* to them.

## Proposed layout

Six row-bands, each scannable in one glance. All numbers honour the date-range picker at the top (default = today; presets dropdown already supports Today / Yesterday / This week / etc). The "today vs ..." deltas always anchor to today regardless of picker.

### Row 1 — Today's headline KPIs (4 cards)
For each card: big number + delta vs yesterday + delta vs same weekday last week (e.g. last Tuesday). Color-coded arrow.
- **Gross Received today** — `gatewayPaid` for today's UTC+7 banking day.
- **Sales GMV today** — sum of retohub-api + vendor items for today.
- **Net Withdraws today** — `SUM(amount)` of withdraws (any status — see "Pending withdraws" card below for the action item).
- **Platform Revenue today** — commission + payment fees − partner share for today (memo-adjusted).

### Row 2 — Health & alerts (single strip of mini-cards)
- **Source health** — 4 dots (gmo-gateway, retohub-api, retohub-withdraws, retohub-vendor) green/red based on a lightweight `SELECT 1` per source. Hovering shows last query latency.
- **Recon: Sales vs Gateway** — today's `salesDiff`. Green if ≈0, amber/red otherwise. Click → `/reports/monthly-summary`.
- **Recon: Withdraws A/P vs Sales A/P** — MTD `payableDiff`. Same colour rule.
- **Failed/canceled rate today** — `% of paid+failed+canceled`. Amber if >5%, red if >10%.
- **Pending withdraws** — count + total gross + age of the oldest one. Click → `/retohub-withdraws?status=pending`.

### Row 3 — A/P snapshot (one wide card or 4 mini-cards)
Reuses `fetchAccountsPayableSummary` (already exposed on `/retohub-withdraws`).
- **Current A/P (closing)** — big number, sign-coded.
- **MTD Seller Payable accrued** — what we owe this month so far.
- **MTD Withdraws paid (net)** — what we've paid out this month.
- **MTD Withdraw fee income** — fee portion this month.

### Row 4 — Month-to-date trajectory (4 mini line charts)
Uses Recharts (already in `package.json`). Each chart = daily values from month-start through today.
- Daily Gross Received
- Daily Sales GMV
- Daily Withdraws Net
- Daily Platform Revenue

Tiny — mainly for trend-spotting (sudden drop, weekend dip, end-of-month spike).

### Row 5 — Today's payment mix (3 small donuts / horizontal bars)
- By **gateway** (2c2p / scb / other)
- By **payment method** (qr_code / credit_card / debit_card)
- By **status** (paid / pending / failed / canceled)

### Row 6 — Recent activity (two narrow stacked panels)
- **Last 10 payments across all sources** — timestamp · source badge · amount · status. Stop the user from having to open 4 pages to spot a weird transaction.
- **Last 5 withdraws + Last 5 memos** — side by side.

## API design

One new endpoint, `GET /api/dashboard?date=YYYY-MM-DD&mode=localbank`. Returns everything the page needs in a single round-trip:
```ts
{
  asOf: string;                              // server time
  range: { today, yesterday, lastWeekSameDay, monthStart, monthEnd };
  health: { source: string; ok: boolean; latencyMs: number; error?: string }[];
  today:    { grossReceived, salesGmv, withdrawsNet, platformRevenue, failedRate, paidCount, ... };
  yesterday: { ...same shape };
  lastWeekSameDay: { ...same shape };
  ap: AccountsPayableSummary;                 // existing helper
  mtdDaily: { date: string; gross: number; gmv: number; withdrawNet: number; platformRevenue: number }[];
  mix: { byGateway, byPaymentMethod, byStatus };  // for today
  pendingWithdraws: { count: number; gross: number; oldestAgeHours: number };
  recent: { payments: UnifiedTransaction[]; withdraws: Withdraw[]; memos: Memo[] };
}
```
All pieces reuse existing helpers — no new SQL outside thin wrappers (per-day MTD sums, "last N" tail queries).

## Critical files
- `app/src/app/api/dashboard/route.ts` — new aggregator endpoint.
- `app/src/lib/db/dashboard.ts` — new file with the small helpers (per-day series, `pingSource`, "last N" feed) that don't fit in the existing per-source files.
- `app/src/app/page.tsx` — replace the current cards with the six-row layout.
- `app/src/app/dashboard-cards.tsx` (new) — small presentational components (`KpiCard`, `HealthDot`, `MiniLine`, `MixDonut`, etc.) so `page.tsx` stays readable.

## Reused utilities
- `fetchGmoGatewaySummary`, `fetchSalesBreakdownItems`, `fetchVendorSalesItems`, `computeMonthlyWithdraws`, `fetchAccountsPayableSummary`, `fetchMemoAdjustments` — already in `lib/db/`.
- `getReportDate` / `getThisMonthRange` / `getYesterdayRange` / `getTodayRange` from `date-utils.ts` for bucketing.
- `recharts` for the MTD spark lines.
- The `exportToExcel` helper if we want a "Snapshot" Excel export of the dashboard (optional).

## Decisions (locked-in)
1. **Focus = month-to-date.** Row 1 KPIs are MTD with Δ vs the same elapsed-day window of the previous month. Row 4's daily trajectory is from month-start through today.
2. **Day boundary = user's TimeMode choice** (same as every other report) but the Dashboard **initial default is `local` (UTC+7)** instead of the codebase-wide `localbank` default. Other reports keep `localbank` defaults.
3. **Refresh = manual.** Add a "Refresh" button next to the date-range picker. No polling.
4. **Source health = flag red on panel-query failure.** No standalone `SELECT 1` ping — each source's data fetch is wrapped in `try/catch` (mirrors the `safeSummary` pattern in `unified.ts`); a failure flips the dot red and shows the error message in tooltip.
5. **Memo card = yes.** Row 2 gets a "Memo adjustments (MTD)" badge — count + signed sum, expanding to the per-target breakdown on hover. Click → `/memos`.

## Verification (when implemented)
1. `npx tsc --noEmit -p .` clean.
2. Open `/` cold — every card renders within 1.5s on the live DBs.
3. Compare Row 1 numbers against the equivalent figures on `/transactions`, `/retohub-api`, `/retohub-withdraws`, `/reports/monthly-summary` for the same day — they should match exactly.
4. Add a memo dated today → Row 1 KPIs and Row 2 recon cards shift accordingly; bring a source down (wrong creds in `setup`) and confirm Row 2 health dot turns red.
5. Confirm the deltas: yesterday delta should match opening `/transactions` with date=yesterday.
