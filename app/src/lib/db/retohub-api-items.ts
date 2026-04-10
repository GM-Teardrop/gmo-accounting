import { getRetohubApiClient } from "./clients";
import type { TimeMode } from "../types";

// Item type → category mapping
const ITEM_CATEGORY: Record<string, string> = {
  express: "escrow",
  middleman: "escrow",
  rav: "escrow",
  dbsync: "escrow",
  kabasakal: "3rd-party",
  wepay: "3rd-party",
  uid: "3rd-party",
  official: "3rd-party",
};

// Escrow types have actual seller payouts; 3rd-party types do not
const ESCROW_TYPES = new Set(["express", "middleman", "rav", "dbsync"]);

export interface SalesBreakdownItem {
  id: number;
  type: string;
  category: string;
  baseAmount: number;
  retoFee: number;
  gmv: number;
  sellerPayout: number;
  quantity: number;
  itemStatus: string;
  itemDisplayId: string | null;
  transactionId: number;
  transactionDisplayId: string | null;
  txStatus: string;
  paymentId: number;
  paymentDisplayId: string | null;
  paymentStatus: string;
  paymentType: string | null;
  paymentFee: number;
  paymentFeeDiscount: number;
  paidDate: Date | null;
  createdAt: Date;
  reportingDate: string;
}

export interface SalesBreakdownSummary {
  grossReceived: number;
  gmv: number;
  totalCommission: number;
  totalPaymentFees: number;
  platformRevenue: number;
  sellerPayout: number;
  itemCount: number;
}

export interface SalesBreakdownFilter {
  dateRange?: { from: Date; to: Date };
  timeMode?: TimeMode;
  paymentStatus?: string[];
  itemTypes?: string[];
  categories?: string[];
  search?: string;
}

export async function fetchSalesBreakdownItems(
  filter?: SalesBreakdownFilter
): Promise<SalesBreakdownItem[]> {
  const client = getRetohubApiClient();

  // retohub-api uses timestamptz — single AT TIME ZONE conversion
  const mode = filter?.timeMode ?? "localbank";
  const reportDateExpr =
    mode === "utc"   ? `DATE(COALESCE(p.paid_date, p.created_at) AT TIME ZONE 'UTC')` :
    mode === "local" ? `DATE(COALESCE(p.paid_date, p.created_at) AT TIME ZONE 'Asia/Bangkok')` :
                       `DATE((COALESCE(p.paid_date, p.created_at) AT TIME ZONE 'Asia/Bangkok') + INTERVAL '60 minutes')`;

  let sql = `
    SELECT
      ti.id, ti.type, ti.base_amount AS ti_base_amount, ti.reto_fee,
      ti.quantity, ti.status AS item_status,
      ti.transaction_item_display_id,
      t.id AS transaction_id, t.transaction_display_id, t.status AS tx_status,
      p.id AS payment_id, p.payment_display_id, p.status AS payment_status,
      p.payment_type, p.payment_fee, p.payment_fee_discount,
      p.paid_date, p.created_at,
      ${reportDateExpr} AS reporting_date
    FROM account_v2_transactionitem ti
    JOIN account_v2_transaction t ON t.id = ti.transaction_id
    JOIN account_v2_payment p ON p.id = t.payment_id
    WHERE 1=1
  `;
  const params: unknown[] = [];
  let paramIndex = 1;

  if (filter?.dateRange) {
    const fromStr = filter.dateRange.from instanceof Date
      ? filter.dateRange.from.toISOString().slice(0, 10)
      : String(filter.dateRange.from);
    const toStr = filter.dateRange.to instanceof Date
      ? filter.dateRange.to.toISOString().slice(0, 10)
      : String(filter.dateRange.to);
    sql += ` AND ${reportDateExpr} >= $${paramIndex}::date AND ${reportDateExpr} <= $${paramIndex + 1}::date`;
    params.push(fromStr, toStr);
    paramIndex += 2;
  }

  if (filter?.paymentStatus?.length) {
    const statusList = filter.paymentStatus.map((s) => `'${s.toLowerCase()}'`).join(",");
    sql += ` AND p.status IN (${statusList})`;
  }

  if (filter?.itemTypes?.length) {
    const typeList = filter.itemTypes.map((t) => `'${t}'`).join(",");
    sql += ` AND ti.type IN (${typeList})`;
  }

  if (filter?.search) {
    sql += ` AND (p.payment_display_id ILIKE $${paramIndex} OR ti.transaction_item_display_id ILIKE $${paramIndex})`;
    params.push(`%${filter.search}%`);
    paramIndex++;
  }

  sql += ` ORDER BY p.paid_date DESC NULLS LAST, ti.id`;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(sql, ...params);

  return rows.map((r): SalesBreakdownItem => {
    const baseAmount = Number(r.ti_base_amount ?? 0);
    const retoFee = Number(r.reto_fee ?? 0);
    const type = r.type ?? "unknown";
    return {
      id: Number(r.id),
      type,
      category: ITEM_CATEGORY[type] ?? "other",
      baseAmount,
      retoFee,
      gmv: baseAmount + retoFee,
      sellerPayout: ESCROW_TYPES.has(type) ? baseAmount : 0,
      quantity: Number(r.quantity ?? 1),
      itemStatus: r.item_status ?? "unknown",
      itemDisplayId: r.transaction_item_display_id ?? null,
      transactionId: Number(r.transaction_id),
      transactionDisplayId: r.transaction_display_id ?? null,
      txStatus: r.tx_status ?? "unknown",
      paymentId: Number(r.payment_id),
      paymentDisplayId: r.payment_display_id ?? null,
      paymentStatus: r.payment_status ?? "unknown",
      paymentType: r.payment_type ?? null,
      paymentFee: Number(r.payment_fee ?? 0),
      paymentFeeDiscount: Number(r.payment_fee_discount ?? 0),
      paidDate: r.paid_date ?? null,
      createdAt: r.created_at ?? new Date(),
      reportingDate: r.reporting_date instanceof Date ? r.reporting_date.toISOString().slice(0, 10) : String(r.reporting_date ?? ""),
    };
  });
}

export function computeSalesBreakdownSummary(
  items: SalesBreakdownItem[]
): SalesBreakdownSummary {
  let gmv = 0;
  let totalCommission = 0;
  let sellerPayout = 0;

  // Deduplicate payment fees — only count once per payment_id
  const seenPaymentIds = new Set<number>();
  let totalPaymentFees = 0;

  for (const item of items) {
    gmv += item.gmv;
    totalCommission += item.retoFee;
    sellerPayout += item.sellerPayout;

    if (!seenPaymentIds.has(item.paymentId)) {
      seenPaymentIds.add(item.paymentId);
      totalPaymentFees += item.paymentFee - item.paymentFeeDiscount;
    }
  }

  return {
    grossReceived: gmv + totalPaymentFees,
    gmv,
    totalCommission,
    totalPaymentFees,
    platformRevenue: totalCommission + totalPaymentFees,
    sellerPayout,
    itemCount: items.length,
  };
}

export interface MonthlySummaryType {
  type: string;
  gmv: number;
  commission: number;
  sellerPayout: number;
  itemCount: number;
}

export interface MonthlySummaryCategory {
  category: string;
  gmv: number;
  commission: number;
  sellerPayout: number;
  itemCount: number;
  types: MonthlySummaryType[];
}

export interface MonthlySummaryRow {
  month: string; // YYYY-MM
  gmv: number;
  commission: number;
  paymentFees: number;
  platformRevenue: number;
  sellerPayout: number;
  grossReceived: number;
  itemCount: number;
  categories: MonthlySummaryCategory[];
}

export function computeMonthlySummary(items: SalesBreakdownItem[]): MonthlySummaryRow[] {
  // Group by month → category → type
  const monthMap = new Map<string, {
    items: SalesBreakdownItem[];
    seenPaymentIds: Set<number>;
    paymentFees: number;
  }>();

  for (const item of items) {
    const month = item.reportingDate?.slice(0, 7) ?? "unknown";
    let entry = monthMap.get(month);
    if (!entry) {
      entry = { items: [], seenPaymentIds: new Set(), paymentFees: 0 };
      monthMap.set(month, entry);
    }
    entry.items.push(item);
    if (!entry.seenPaymentIds.has(item.paymentId)) {
      entry.seenPaymentIds.add(item.paymentId);
      entry.paymentFees += item.paymentFee - item.paymentFeeDiscount;
    }
  }

  const rows: MonthlySummaryRow[] = [];

  for (const [month, { items: monthItems, paymentFees }] of monthMap) {
    // Group by category
    const catMap = new Map<string, SalesBreakdownItem[]>();
    for (const item of monthItems) {
      const arr = catMap.get(item.category) ?? [];
      arr.push(item);
      catMap.set(item.category, arr);
    }

    const categories: MonthlySummaryCategory[] = [];
    let monthGmv = 0, monthCommission = 0, monthSellerPayout = 0, monthItemCount = 0;

    for (const [category, catItems] of catMap) {
      // Group by type within category
      const typeMap = new Map<string, SalesBreakdownItem[]>();
      for (const item of catItems) {
        const arr = typeMap.get(item.type) ?? [];
        arr.push(item);
        typeMap.set(item.type, arr);
      }

      const types: MonthlySummaryType[] = [];
      let catGmv = 0, catCommission = 0, catSellerPayout = 0, catItemCount = 0;

      for (const [type, typeItems] of typeMap) {
        let tGmv = 0, tCommission = 0, tSellerPayout = 0;
        for (const i of typeItems) {
          tGmv += i.gmv;
          tCommission += i.retoFee;
          tSellerPayout += i.sellerPayout;
        }
        types.push({ type, gmv: tGmv, commission: tCommission, sellerPayout: tSellerPayout, itemCount: typeItems.length });
        catGmv += tGmv;
        catCommission += tCommission;
        catSellerPayout += tSellerPayout;
        catItemCount += typeItems.length;
      }

      types.sort((a, b) => b.gmv - a.gmv);
      categories.push({ category, gmv: catGmv, commission: catCommission, sellerPayout: catSellerPayout, itemCount: catItemCount, types });
      monthGmv += catGmv;
      monthCommission += catCommission;
      monthSellerPayout += catSellerPayout;
      monthItemCount += catItemCount;
    }

    categories.sort((a, b) => b.gmv - a.gmv);
    rows.push({
      month,
      gmv: monthGmv,
      commission: monthCommission,
      paymentFees: paymentFees,
      platformRevenue: monthCommission + paymentFees,
      sellerPayout: monthSellerPayout,
      grossReceived: monthGmv + paymentFees,
      itemCount: monthItemCount,
      categories,
    });
  }

  rows.sort((a, b) => a.month.localeCompare(b.month));
  return rows;
}
