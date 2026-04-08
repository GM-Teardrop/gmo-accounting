import { fetchGmoGatewayTransactions, fetchGmoGatewaySummary } from "./gmo-gateway";
import { fetchRetohubApiTransactions, fetchRetohubApiSummary } from "./retohub-api";
import { fetchRetohubVendorTransactions, fetchRetohubVendorSummary } from "./retohub-vendor";
import { fetchMemoTransactions, fetchMemoSummary } from "./app";
import type {
  UnifiedTransaction,
  TransactionFilter,
  SummaryData,
  DateRange,
} from "../types";

export interface FetchResult {
  transactions: UnifiedTransaction[];
  errors: { source: string; error: string }[];
}

async function safeFetch(
  source: string,
  fn: () => Promise<UnifiedTransaction[]>
): Promise<{ data: UnifiedTransaction[]; error?: { source: string; error: string } }> {
  try {
    return { data: await fn() };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    console.error(`[${source}] fetch failed:`, msg);
    return { data: [], error: { source, error: msg } };
  }
}

export async function fetchAllTransactions(
  filter?: TransactionFilter
): Promise<FetchResult> {
  const sources = filter?.source;

  const fetchers: Promise<{ data: UnifiedTransaction[]; error?: { source: string; error: string } }>[] = [];

  if (!sources || sources.includes("gmo-gateway")) {
    fetchers.push(safeFetch("gmo-gateway", () => fetchGmoGatewayTransactions(filter)));
  }
  if (!sources || sources.includes("retohub-api")) {
    fetchers.push(safeFetch("retohub-api", () => fetchRetohubApiTransactions(filter)));
  }
  if (!sources || sources.includes("retohub-vendor")) {
    fetchers.push(safeFetch("retohub-vendor", () => fetchRetohubVendorTransactions(filter)));
  }
  if (!sources || sources.includes("memo")) {
    fetchers.push(safeFetch("memo", () => fetchMemoTransactions(filter)));
  }

  const results = await Promise.all(fetchers);
  const all = results.flatMap((r) => r.data);
  const errors = results.map((r) => r.error).filter((e): e is { source: string; error: string } => !!e);

  // Sort by paidDate descending (primary), fallback to createdAt
  all.sort((a, b) => {
    const aDate = a.paidDate ?? a.createdAt;
    const bDate = b.paidDate ?? b.createdAt;
    return bDate.getTime() - aDate.getTime();
  });

  // Apply gateway filter (post-fetch since each source maps differently)
  let filtered = all;
  if (filter?.gateway?.length) {
    filtered = filtered.filter((tx) => filter.gateway!.includes(tx.gateway));
  }
  if (filter?.paymentMethod?.length) {
    filtered = filtered.filter((tx) => filter.paymentMethod!.includes(tx.paymentMethod));
  }

  return { transactions: filtered, errors };
}

type SourceSummary = {
  totalVolume: number;
  totalCount: number;
  byStatus: Record<string, { count: number; amount: number }>;
  byGateway: Record<string, { count: number; amount: number }>;
  byPaymentMethod: Record<string, { count: number; amount: number }>;
};

const emptySummary: SourceSummary = {
  totalVolume: 0, totalCount: 0, byStatus: {}, byGateway: {}, byPaymentMethod: {},
};

type MemoSummary = { totalCount: number; netImpact: number };
const emptyMemo: MemoSummary = { totalCount: 0, netImpact: 0 };

async function safeSummary<T>(source: string, fn: () => Promise<T>, fallback: T): Promise<{ data: T; error?: { source: string; error: string } }> {
  try {
    return { data: await fn() };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    console.error(`[${source}] summary failed:`, msg);
    return { data: fallback, error: { source, error: msg } };
  }
}

export async function fetchUnifiedSummary(
  dateRange?: DateRange
): Promise<SummaryData & { errors: { source: string; error: string }[] }> {
  const [gmoR, rapiR, rvndR, memoR] = await Promise.all([
    safeSummary("gmo-gateway", () => fetchGmoGatewaySummary(dateRange), emptySummary),
    safeSummary("retohub-api", () => fetchRetohubApiSummary(dateRange), emptySummary),
    safeSummary("retohub-vendor", () => fetchRetohubVendorSummary(dateRange), emptySummary),
    safeSummary("memo", () => fetchMemoSummary(dateRange), emptyMemo),
  ]);

  const gmo = gmoR.data;
  const rapi = rapiR.data;
  const rvnd = rvndR.data;
  const memo = memoR.data;
  const errors = [gmoR.error, rapiR.error, rvndR.error, memoR.error].filter((e): e is { source: string; error: string } => !!e);

  const allByStatus = mergeRecords(gmo.byStatus, rapi.byStatus, rvnd.byStatus);

  // Total volume = paid + pending only (exclude failed/canceled)
  const activeVolume = (allByStatus.paid?.amount ?? 0) + (allByStatus.pending?.amount ?? 0);
  const activeCount = (allByStatus.paid?.count ?? 0) + (allByStatus.pending?.count ?? 0);

  const summary: SummaryData & { errors: { source: string; error: string }[] } = {
    totalVolume: activeVolume + memo.netImpact,
    totalCount: activeCount + memo.totalCount,
    byStatus: allByStatus,
    byGateway: mergeRecords(gmo.byGateway, rapi.byGateway, rvnd.byGateway, {
      manual: { count: memo.totalCount, amount: memo.netImpact },
    }),
    bySource: {
      "gmo-gateway": activeOnly(gmo.byStatus),
      "retohub-api": activeOnly(rapi.byStatus),
      "retohub-vendor": activeOnly(rvnd.byStatus),
      memo: { count: memo.totalCount, amount: memo.netImpact },
    },
    byPaymentMethod: mergeRecords(
      gmo.byPaymentMethod,
      rapi.byPaymentMethod,
      rvnd.byPaymentMethod,
      { manual: { count: memo.totalCount, amount: memo.netImpact } }
    ),
    errors,
  };

  return summary;
}

function activeOnly(byStatus: Record<string, { count: number; amount: number }>): { count: number; amount: number } {
  const paid = byStatus.paid ?? { count: 0, amount: 0 };
  const pending = byStatus.pending ?? { count: 0, amount: 0 };
  return { count: paid.count + pending.count, amount: paid.amount + pending.amount };
}

function mergeRecords(
  ...records: Record<string, { count: number; amount: number }>[]
): Record<string, { count: number; amount: number }> {
  const result: Record<string, { count: number; amount: number }> = {};
  for (const record of records) {
    for (const [key, value] of Object.entries(record)) {
      if (!result[key]) result[key] = { count: 0, amount: 0 };
      result[key].count += value.count;
      result[key].amount += value.amount;
    }
  }
  return result;
}
