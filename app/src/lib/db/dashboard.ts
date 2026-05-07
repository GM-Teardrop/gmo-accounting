import { fetchGmoGatewayTransactions, fetchGmoGatewaySummary } from "./gmo-gateway";
import { fetchSalesBreakdownItems } from "./retohub-api-items";
import { fetchVendorSalesItems } from "./retohub-vendor-items";
import { fetchRetohubWithdraws } from "./retohub-withdraws";
import { fetchAccountsPayableSummary } from "./retohub-payables";
import { fetchMemos, fetchMemoAdjustments, MEMO_TARGETS, type Memo, type MemoTarget } from "./app";
import { loadPartnerSharesMap, getPartnerSharePercent } from "../partner-shares";
import type { TimeMode } from "../types";

const round2 = (n: number): number => Math.round(n * 100) / 100;

export interface DailyPoint {
  date: string;            // YYYY-MM-DD
  grossReceived: number;   // gateway paid
  salesGmv: number;        // retohub-api + vendor items
  withdrawsNet: number;    // SUM(amount) of withdraws (any status)
  platformRevenue: number; // commission + paymentFees − partnerShare
}

export interface KpiTotals {
  grossReceived: number;
  salesGmv: number;
  withdrawsNet: number;
  platformRevenue: number;
  paidCount: number;
  failedCount: number;
  failedRate: number;      // 0..1
}

export interface PendingWithdrawsInfo {
  count: number;
  gross: number;
  oldestAgeHours: number | null;
}

export interface RecentPayment {
  id: string;
  source: string;
  amount: number;
  status: string;
  date: string;            // ISO
  reference: string;
  description: string | null;
}

export interface RecentWithdraw {
  id: number;
  userEmail: string | null;
  totalAmount: number;
  netAmount: number;
  status: string;
  createdAt: string;       // ISO
}

export interface SourceHealth {
  source: string;
  ok: boolean;
  error?: string;
}

export interface DashboardPayload {
  asOf: string;
  range: {
    today: string;
    monthStart: string;
    monthEnd: string;
    prevMonthSameWindowFrom: string;
    prevMonthSameWindowTo: string;
  };
  health: SourceHealth[];
  mtd: KpiTotals;
  prevMtd: KpiTotals;       // prior month same elapsed window
  ap: {
    openingBalance: number;
    closingBalance: number;
    periodSellerPayout: number;
    periodWithdrawsPaid: number;
    periodWithdrawFeeIncome: number;
  } | null;
  daily: DailyPoint[];
  mix: {
    byGateway: Record<string, { count: number; amount: number }>;
    byPaymentMethod: Record<string, { count: number; amount: number }>;
    byStatus: Record<string, { count: number; amount: number }>;
  };
  pendingWithdraws: PendingWithdrawsInfo;
  reconciliation: {
    salesVsGateway: { left: number; right: number; diff: number };
    withdrawAPVsSalesAP: { left: number; right: number; diff: number };
  };
  memo: {
    count: number;
    total: number;
    byTarget: Record<MemoTarget, number>;
  };
  recent: {
    payments: RecentPayment[];
    withdraws: RecentWithdraw[];
    memos: Memo[];
  };
}

interface ComputeOpts {
  from: Date;
  to: Date;
  timeMode: TimeMode;
}

// Wraps a fetcher so a single source failing doesn't take the whole dashboard
// down. Returns null + a SourceHealth entry on failure.
async function safe<T>(source: string, fn: () => Promise<T>): Promise<{ data: T | null; health: SourceHealth }> {
  try {
    const data = await fn();
    return { data, health: { source, ok: true } };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return { data: null, health: { source, ok: false, error: msg } };
  }
}

function emptyKpi(): KpiTotals {
  return { grossReceived: 0, salesGmv: 0, withdrawsNet: 0, platformRevenue: 0, paidCount: 0, failedCount: 0, failedRate: 0 };
}

function emptyDailyMap(from: Date, to: Date): Map<string, DailyPoint> {
  const out = new Map<string, DailyPoint>();
  const cur = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const end = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()));
  while (cur <= end) {
    const key = cur.toISOString().slice(0, 10);
    out.set(key, { date: key, grossReceived: 0, salesGmv: 0, withdrawsNet: 0, platformRevenue: 0 });
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

async function computeKpisAndDaily(opts: ComputeOpts): Promise<{
  totals: KpiTotals;
  daily: Map<string, DailyPoint>;
  mix: DashboardPayload["mix"];
  paymentsForFeed: RecentPayment[];
  errors: SourceHealth[];
}> {
  const errors: SourceHealth[] = [];
  const daily = emptyDailyMap(opts.from, opts.to);
  const totals = emptyKpi();
  const mix: DashboardPayload["mix"] = {
    byGateway: {},
    byPaymentMethod: {},
    byStatus: {},
  };

  // Gateway transactions — the Gross Received side + the Mix donuts + part of
  // the Recent Payments feed.
  const gw = await safe("gmo-gateway", () =>
    fetchGmoGatewayTransactions({ dateRange: { from: opts.from, to: opts.to }, timeMode: opts.timeMode })
  );
  if (!gw.health.ok) errors.push(gw.health);
  const paymentsFeed: RecentPayment[] = [];
  if (gw.data) {
    for (const tx of gw.data) {
      const day = (tx.metadata?.reportingDate as string | undefined) ?? "";
      const dayPoint = daily.get(day);
      if (tx.status === "paid") {
        if (dayPoint) dayPoint.grossReceived += tx.amount;
        totals.grossReceived += tx.amount;
        totals.paidCount += 1;
      }
      if (tx.status === "failed" || tx.status === "canceled") totals.failedCount += 1;

      // Mix breakdown — counts every status so the donut shows the real funnel
      const g = tx.gateway;
      mix.byGateway[g] = mix.byGateway[g] ?? { count: 0, amount: 0 };
      mix.byGateway[g].count += 1;
      mix.byGateway[g].amount += tx.amount;

      const pm = tx.paymentMethod;
      mix.byPaymentMethod[pm] = mix.byPaymentMethod[pm] ?? { count: 0, amount: 0 };
      mix.byPaymentMethod[pm].count += 1;
      mix.byPaymentMethod[pm].amount += tx.amount;

      const st = tx.status;
      mix.byStatus[st] = mix.byStatus[st] ?? { count: 0, amount: 0 };
      mix.byStatus[st].count += 1;
      mix.byStatus[st].amount += tx.amount;

      paymentsFeed.push({
        id: tx.id,
        source: tx.source,
        amount: tx.amount,
        status: tx.status,
        date: (tx.paidDate ?? tx.createdAt).toISOString(),
        reference: tx.reference,
        description: tx.description,
      });
    }
    const denom = totals.paidCount + totals.failedCount;
    totals.failedRate = denom > 0 ? round2(totals.failedCount / denom) : 0;
  }

  // Sales items (retohub-api + vendor) — GMV + Platform Revenue side.
  const partnerShares = await loadPartnerSharesMap();
  const apiItems = await safe("retohub-api", () =>
    fetchSalesBreakdownItems({ dateRange: { from: opts.from, to: opts.to }, timeMode: opts.timeMode, paymentStatus: ["paid"] })
  );
  if (!apiItems.health.ok) errors.push(apiItems.health);
  const vendorItems = await safe("retohub-vendor", () =>
    fetchVendorSalesItems({ dateRange: { from: opts.from, to: opts.to }, timeMode: opts.timeMode })
  );
  if (!vendorItems.health.ok) errors.push(vendorItems.health);

  const allItems = [...(apiItems.data ?? []), ...(vendorItems.data ?? [])];
  // Track payment fee per (day, paymentId) to dedupe.
  const seenPayment = new Set<string>();
  for (const it of allItems) {
    const day = it.reportingDate;
    const dayPoint = daily.get(day);
    totals.salesGmv += it.gmv;
    if (dayPoint) dayPoint.salesGmv += it.gmv;

    // Per-item commission − partnerShare(per project,type) goes into platform rev;
    // payment fee added once per payment.
    const sharePct = getPartnerSharePercent(partnerShares, it.project, it.type, it.reportingDate);
    const itemRev = it.commission - (it.commission * sharePct) / 100;
    totals.platformRevenue += itemRev;
    if (dayPoint) dayPoint.platformRevenue += itemRev;

    const payKey = `${day}|${it.paymentId}`;
    if (!seenPayment.has(payKey)) {
      seenPayment.add(payKey);
      const fee = it.paymentFee - it.paymentFeeDiscount;
      totals.platformRevenue += fee;
      if (dayPoint) dayPoint.platformRevenue += fee;
    }
  }
  // Round once at the end to avoid float drift in the daily series.
  totals.salesGmv = round2(totals.salesGmv);
  totals.platformRevenue = round2(totals.platformRevenue);
  for (const p of daily.values()) {
    p.salesGmv = round2(p.salesGmv);
    p.platformRevenue = round2(p.platformRevenue);
  }

  return { totals, daily, mix, paymentsForFeed: paymentsFeed, errors };
}

async function computeWithdrawSide(opts: ComputeOpts, daily: Map<string, DailyPoint>, totals: KpiTotals): Promise<{
  pending: PendingWithdrawsInfo;
  recent: RecentWithdraw[];
  errors: SourceHealth[];
}> {
  const errors: SourceHealth[] = [];
  const pending: PendingWithdrawsInfo = { count: 0, gross: 0, oldestAgeHours: null };
  const recent: RecentWithdraw[] = [];

  const wd = await safe("retohub-withdraws", () =>
    fetchRetohubWithdraws({ dateRange: { from: opts.from, to: opts.to }, timeMode: opts.timeMode })
  );
  if (!wd.health.ok) errors.push(wd.health);
  const now = Date.now();
  if (wd.data) {
    for (const r of wd.data) {
      // Daily series + KPI total
      const dayPoint = daily.get(r.reportingDate);
      totals.withdrawsNet += r.netAmount;
      if (dayPoint) dayPoint.withdrawsNet += r.netAmount;
      // Pending tracking — any non-success non-cancel status counts as
      // "still on the desk".
      if (r.status === "pending" || r.status === "waiting_confirmation" || r.status === "processing") {
        pending.count += 1;
        pending.gross += r.totalAmount;
        const ageHours = (now - new Date(r.createdAt).getTime()) / 36e5;
        pending.oldestAgeHours = pending.oldestAgeHours == null
          ? ageHours
          : Math.max(pending.oldestAgeHours, ageHours);
      }
    }
    // Most recent 5 by createdAt desc.
    const sorted = [...wd.data].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    for (const r of sorted.slice(0, 5)) {
      recent.push({
        id: r.id,
        userEmail: r.userEmail,
        totalAmount: r.totalAmount,
        netAmount: r.netAmount,
        status: r.status,
        createdAt: new Date(r.createdAt).toISOString(),
      });
    }
  }
  totals.withdrawsNet = round2(totals.withdrawsNet);
  for (const p of daily.values()) p.withdrawsNet = round2(p.withdrawsNet);

  pending.gross = round2(pending.gross);
  pending.oldestAgeHours = pending.oldestAgeHours != null ? round2(pending.oldestAgeHours) : null;

  return { pending, recent, errors };
}

export async function buildDashboardPayload(opts: ComputeOpts): Promise<DashboardPayload> {
  const errors: SourceHealth[] = [];

  const { totals: mtd, daily, mix, paymentsForFeed, errors: e1 } = await computeKpisAndDaily(opts);
  errors.push(...e1);

  const { pending, recent: recentWithdraws, errors: e2 } = await computeWithdrawSide(opts, daily, mtd);
  errors.push(...e2);

  // Same elapsed window of the previous month for the Δ comparisons.
  const elapsedDays = Math.floor((opts.to.getTime() - opts.from.getTime()) / 86400000);
  const prevFrom = new Date(opts.from);
  prevFrom.setUTCMonth(prevFrom.getUTCMonth() - 1);
  const prevTo = new Date(prevFrom);
  prevTo.setUTCDate(prevTo.getUTCDate() + elapsedDays);

  // Reuse the same compute path for the previous month — no per-day or mix
  // needed, just totals.
  const prev = await computeKpisAndDaily({ from: prevFrom, to: prevTo, timeMode: opts.timeMode });
  await computeWithdrawSide({ from: prevFrom, to: prevTo, timeMode: opts.timeMode }, prev.daily, prev.totals);
  // We don't surface prev-month errors as health — current period drives the dot.

  // Reconciliation — gateway paid total comes from a single summary call so it
  // always matches what the Monthly Summary report shows.
  const gwSummary = await safe("gmo-gateway", () =>
    fetchGmoGatewaySummary({ from: opts.from, to: opts.to }, opts.timeMode)
  );
  // Don't push this into health — same source already covered by the
  // transactions fetch above.
  const gatewayPaid = gwSummary.data?.byStatus.paid?.amount ?? 0;
  const memoAdj = await safe("memos", () => fetchMemoAdjustments({ from: opts.from, to: opts.to }, opts.timeMode));
  if (!memoAdj.health.ok) errors.push(memoAdj.health);
  const memoTotals = memoAdj.data?.byTarget ?? { sale_gross: 0, sale_payable: 0, withdraw_payable: 0, gateway_paid: 0 };

  // The seller-payable total mirrors what the Monthly Summary uses (apiItems
  // sellerPayout). We can derive it from mtd by re-fetching items, but we
  // already have them via computeKpisAndDaily; for cleanliness we recompute
  // here in a tight loop.
  let salesSellerPayable = 0;
  for (const targetSum of Object.values(memoTotals)) void targetSum;
  // recompute seller payable from items (we need the values; redo a minimal pass)
  const apiR = await safe("retohub-api", () =>
    fetchSalesBreakdownItems({ dateRange: { from: opts.from, to: opts.to }, timeMode: opts.timeMode, paymentStatus: ["paid"] })
  );
  for (const it of apiR.data ?? []) salesSellerPayable += it.sellerPayout;
  // Vendor items have sellerPayout = 0 by definition, so no need to re-fetch.

  const adjustedGrossReceived = round2(mtd.grossReceived + memoTotals.sale_gross);
  const adjustedGatewayPaid = round2(gatewayPaid + memoTotals.gateway_paid);
  const adjustedSellerPayable = round2(salesSellerPayable + memoTotals.sale_payable);
  // Withdraw-side period payable comes from fetchAccountsPayableSummary's
  // periodSellerPayout, which already aggregates the same way the Monthly
  // Summary does (escrow base_amount on paid items).
  const apR = await safe("retohub-api", () =>
    fetchAccountsPayableSummary(opts.from, opts.to, opts.timeMode)
  );
  if (!apR.health.ok) errors.push(apR.health);
  const ap = apR.data;
  const withdrawPeriodPayable = round2((ap?.periodSellerPayout ?? 0) + memoTotals.withdraw_payable);

  // Recent payments feed: keep last 10 across all sources, sorted desc by date.
  // We currently only feed gateway transactions in (the Payment Gateway is
  // the canonical "received" source) — extending to retohub-api and vendor
  // would multi-count, which the Monthly Summary actively avoids.
  const recentPayments = paymentsForFeed
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 10);

  // Recent memos.
  const recentMemos = await safe("memos", () => fetchMemos({ from: opts.from, to: opts.to }));
  const memoList = recentMemos.data ?? [];

  // Memo card breakdown
  const memoTargetTotals: Record<MemoTarget, number> = { sale_gross: 0, sale_payable: 0, withdraw_payable: 0, gateway_paid: 0 };
  let memoSum = 0;
  for (const m of memoList) {
    if (MEMO_TARGETS.includes(m.target)) memoTargetTotals[m.target] += m.amount;
    memoSum += m.amount;
  }

  const dailyArr = [...daily.values()].sort((a, b) => a.date.localeCompare(b.date));

  return {
    asOf: new Date().toISOString(),
    range: {
      today: opts.to.toISOString().slice(0, 10),
      monthStart: opts.from.toISOString().slice(0, 10),
      monthEnd: opts.to.toISOString().slice(0, 10),
      prevMonthSameWindowFrom: prevFrom.toISOString().slice(0, 10),
      prevMonthSameWindowTo: prevTo.toISOString().slice(0, 10),
    },
    health: errors.length === 0
      ? [
          { source: "gmo-gateway", ok: true },
          { source: "retohub-api", ok: true },
          { source: "retohub-withdraws", ok: true },
          { source: "retohub-vendor", ok: true },
        ]
      : (() => {
          const all = ["gmo-gateway", "retohub-api", "retohub-withdraws", "retohub-vendor"];
          return all.map((s) => {
            const err = errors.find((e) => e.source === s);
            return err ?? { source: s, ok: true };
          });
        })(),
    mtd,
    prevMtd: prev.totals,
    ap: ap
      ? {
          openingBalance: ap.openingBalance,
          closingBalance: ap.closingBalance,
          periodSellerPayout: ap.periodSellerPayout,
          periodWithdrawsPaid: ap.periodWithdrawsPaid,
          periodWithdrawFeeIncome: ap.periodWithdrawFeeIncome,
        }
      : null,
    daily: dailyArr,
    mix,
    pendingWithdraws: pending,
    reconciliation: {
      salesVsGateway: {
        left: adjustedGrossReceived,
        right: adjustedGatewayPaid,
        diff: round2(adjustedGrossReceived - adjustedGatewayPaid),
      },
      withdrawAPVsSalesAP: {
        left: withdrawPeriodPayable,
        right: adjustedSellerPayable,
        diff: round2(withdrawPeriodPayable - adjustedSellerPayable),
      },
    },
    memo: {
      count: memoList.length,
      total: round2(memoSum),
      byTarget: memoTargetTotals,
    },
    recent: {
      payments: recentPayments,
      withdraws: recentWithdraws,
      memos: memoList.slice(0, 5),
    },
  };
}
