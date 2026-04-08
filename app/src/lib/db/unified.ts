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
  // Fetch all transactions to compute breakdowns with status filtering
  const filter: TransactionFilter = {};
  if (dateRange) filter.dateRange = dateRange;
  const { transactions: allTx, errors: txErrors } = await fetchAllTransactions(filter);

  // Also fetch memo summary for netImpact calc
  const memoR = await safeSummary("memo", () => fetchMemoSummary(dateRange), emptyMemo);
  const memo = memoR.data;
  // Deduplicate errors by source (memo can fail in both tx fetch and summary fetch)
  const errorMap = new Map<string, { source: string; error: string }>();
  for (const e of txErrors) errorMap.set(e.source, e);
  if (memoR.error) errorMap.set(memoR.error.source, memoR.error);
  const errors = [...errorMap.values()];

  const ACTIVE_STATUSES = new Set(["paid", "pending"]);

  // All statuses for the byStatus breakdown (informational)
  const byStatus: Record<string, { count: number; amount: number }> = {};
  // Active-only breakdowns for everything else
  const byGateway: Record<string, { count: number; amount: number }> = {};
  const bySource: Record<string, { count: number; amount: number }> = {};
  const byPaymentMethod: Record<string, { count: number; amount: number }> = {};

  let totalVolume = 0;
  let totalCount = 0;

  for (const tx of allTx) {
    if (tx.source === "memo") continue; // memos handled separately

    const s = tx.status;
    const amt = tx.amount;

    // byStatus — all statuses
    if (!byStatus[s]) byStatus[s] = { count: 0, amount: 0 };
    byStatus[s].count++;
    byStatus[s].amount += amt;

    // Everything else — active only
    if (!ACTIVE_STATUSES.has(s)) continue;

    totalVolume += amt;
    totalCount++;

    const gw = tx.gateway;
    if (!byGateway[gw]) byGateway[gw] = { count: 0, amount: 0 };
    byGateway[gw].count++;
    byGateway[gw].amount += amt;

    const src = tx.source;
    if (!bySource[src]) bySource[src] = { count: 0, amount: 0 };
    bySource[src].count++;
    bySource[src].amount += amt;

    const pm = tx.paymentMethod;
    if (!byPaymentMethod[pm]) byPaymentMethod[pm] = { count: 0, amount: 0 };
    byPaymentMethod[pm].count++;
    byPaymentMethod[pm].amount += amt;
  }

  // Add memo to totals
  if (memo.totalCount > 0) {
    byGateway.manual = { count: memo.totalCount, amount: memo.netImpact };
    bySource.memo = { count: memo.totalCount, amount: memo.netImpact };
    byPaymentMethod.manual = { count: memo.totalCount, amount: memo.netImpact };
  }

  const summary: SummaryData & { errors: { source: string; error: string }[] } = {
    totalVolume: totalVolume + memo.netImpact,
    totalCount: totalCount + memo.totalCount,
    byStatus,
    byGateway,
    bySource,
    byPaymentMethod,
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
