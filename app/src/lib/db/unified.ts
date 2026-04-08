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

export async function fetchAllTransactions(
  filter?: TransactionFilter
): Promise<UnifiedTransaction[]> {
  const sources = filter?.source;

  const fetchers: Promise<UnifiedTransaction[]>[] = [];

  if (!sources || sources.includes("gmo-gateway")) {
    fetchers.push(fetchGmoGatewayTransactions(filter));
  }
  if (!sources || sources.includes("retohub-api")) {
    fetchers.push(fetchRetohubApiTransactions(filter));
  }
  if (!sources || sources.includes("retohub-vendor")) {
    fetchers.push(fetchRetohubVendorTransactions(filter));
  }
  if (!sources || sources.includes("memo")) {
    fetchers.push(fetchMemoTransactions(filter));
  }

  const results = await Promise.all(fetchers);
  const all = results.flat();

  // Sort by paidDate descending (primary), fallback to createdAt
  all.sort((a, b) => {
    const aDate = a.paidDate ?? a.createdAt;
    const bDate = b.paidDate ?? b.createdAt;
    return bDate.getTime() - aDate.getTime();
  });

  // Apply gateway filter (post-fetch since each source maps differently)
  if (filter?.gateway?.length) {
    return all.filter((tx) => filter.gateway!.includes(tx.gateway));
  }
  if (filter?.paymentMethod?.length) {
    return all.filter((tx) => filter.paymentMethod!.includes(tx.paymentMethod));
  }

  return all;
}

export async function fetchUnifiedSummary(
  dateRange?: DateRange
): Promise<SummaryData> {
  const [gmo, rapi, rvnd, memo] = await Promise.all([
    fetchGmoGatewaySummary(dateRange),
    fetchRetohubApiSummary(dateRange),
    fetchRetohubVendorSummary(dateRange),
    fetchMemoSummary(dateRange),
  ]);

  const summary: SummaryData = {
    totalVolume: gmo.totalVolume + rapi.totalVolume + rvnd.totalVolume + memo.netImpact,
    totalCount: gmo.totalCount + rapi.totalCount + rvnd.totalCount + memo.totalCount,
    byStatus: mergeRecords(gmo.byStatus, rapi.byStatus, rvnd.byStatus),
    byGateway: mergeRecords(gmo.byGateway, rapi.byGateway, rvnd.byGateway, {
      manual: { count: memo.totalCount, amount: memo.netImpact },
    }),
    bySource: {
      "gmo-gateway": { count: gmo.totalCount, amount: gmo.totalVolume },
      "retohub-api": { count: rapi.totalCount, amount: rapi.totalVolume },
      "retohub-vendor": { count: rvnd.totalCount, amount: rvnd.totalVolume },
      memo: { count: memo.totalCount, amount: memo.netImpact },
    },
    byPaymentMethod: mergeRecords(
      gmo.byPaymentMethod,
      rapi.byPaymentMethod,
      rvnd.byPaymentMethod,
      { manual: { count: memo.totalCount, amount: memo.netImpact } }
    ),
  };

  return summary;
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
