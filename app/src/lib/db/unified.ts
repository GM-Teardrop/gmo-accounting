import { fetchGmoGatewayTransactions, fetchGmoGatewaySummary } from "./gmo-gateway";
import { fetchRetohubApiTransactions } from "./retohub-api";
import { fetchRetohubVendorTransactions } from "./retohub-vendor";
import { fetchMemoTransactions } from "./app";
import type {
  UnifiedTransaction,
  TransactionFilter,
  SummaryData,
  DateRange,
  TimeMode,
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
  dateRange?: DateRange,
  timeMode?: TimeMode
): Promise<SummaryData & { errors: { source: string; error: string }[] }> {
  // Summary uses gmo-gateway ONLY as primary source of received amounts
  // Other projects (retohub-api, retohub-vendor) just make requests to this gateway
  const gmoR = await safeSummary("gmo-gateway", () => fetchGmoGatewaySummary(dateRange, timeMode), emptySummary);
  const gmo = gmoR.data;
  const errors: { source: string; error: string }[] = [];
  if (gmoR.error) errors.push(gmoR.error);

  const ACTIVE_STATUSES = new Set(["paid"]);

  const byStatus = gmo.byStatus;

  // Active-only breakdowns
  const byGateway: Record<string, { count: number; amount: number }> = {};
  const byPaymentMethod: Record<string, { count: number; amount: number }> = {};
  let totalVolume = 0;
  let totalCount = 0;

  for (const [status, data] of Object.entries(gmo.byStatus)) {
    if (!ACTIVE_STATUSES.has(status)) continue;
    totalVolume += data.amount;
    totalCount += data.count;
  }

  // byGateway and byPaymentMethod need per-transaction filtering, use gmo summary directly
  // (gmo summary includes all statuses — we need to recompute from transactions for active only)
  const filter: TransactionFilter = { source: ["gmo-gateway"], timeMode };
  if (dateRange) filter.dateRange = dateRange;
  const { transactions: gmoTx, errors: txErrors } = await fetchAllTransactions(filter);
  for (const e of txErrors) errors.push(e);

  for (const tx of gmoTx) {
    if (!ACTIVE_STATUSES.has(tx.status)) continue;

    const gw = tx.gateway;
    if (!byGateway[gw]) byGateway[gw] = { count: 0, amount: 0 };
    byGateway[gw].count++;
    byGateway[gw].amount += tx.amount;

    const pm = tx.paymentMethod;
    if (!byPaymentMethod[pm]) byPaymentMethod[pm] = { count: 0, amount: 0 };
    byPaymentMethod[pm].count++;
    byPaymentMethod[pm].amount += tx.amount;
  }

  const summary: SummaryData & { errors: { source: string; error: string }[] } = {
    totalVolume,
    totalCount,
    byStatus,
    byGateway,
    bySource: {
      "gmo-gateway": { count: totalCount, amount: totalVolume },
    },
    byPaymentMethod,
    errors,
  };

  return summary;
}

