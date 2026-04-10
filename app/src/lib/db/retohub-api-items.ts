import { getRetohubApiClient, getAppClient } from "./clients";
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

// Load project mappings from app DB (cached per request batch)
let _projectMappingsCache: Map<string, string> | null = null;

export function clearProjectMappingsCache() {
  _projectMappingsCache = null;
}

// Find the schema where app tables live (same schema as memos table)
let _appSchema: string | null = null;

export async function getAppSchema(): Promise<string> {
  if (_appSchema) return _appSchema;
  const client = getAppClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(
    `SELECT schemaname FROM pg_tables WHERE tablename = 'memos' LIMIT 1`
  );
  _appSchema = rows[0]?.schemaname ?? "public";
  return _appSchema;
}

export async function ensureProjectMappingsTable() {
  const client = getAppClient();
  const schema = await getAppSchema();
  await client.$queryRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "${schema}".project_mappings (
      id TEXT NOT NULL DEFAULT gen_random_uuid(),
      match_type TEXT NOT NULL,
      match_value TEXT NOT NULL,
      project_name TEXT NOT NULL,
      CONSTRAINT project_mappings_pkey PRIMARY KEY (id),
      CONSTRAINT project_mappings_match_type_match_value_key UNIQUE (match_type, match_value)
    )
  `);
  await client.$queryRawUnsafe(`
    INSERT INTO "${schema}".project_mappings (id, match_type, match_value, project_name)
    VALUES
      (gen_random_uuid(), 'item_type', 'uid', 'Reto Hub'),
      (gen_random_uuid(), 'item_type', 'wepay', 'Reto Hub')
    ON CONFLICT (match_type, match_value) DO NOTHING
  `);
}

async function loadProjectMappings(): Promise<Map<string, string>> {
  if (_projectMappingsCache) return _projectMappingsCache;
  try {
    await ensureProjectMappingsTable();
    const client = getAppClient();
    const schema = await getAppSchema();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows: any[] = await client.$queryRawUnsafe(
      `SELECT match_type, match_value, project_name FROM "${schema}".project_mappings`
    );
    const map = new Map<string, string>();
    for (const r of rows) {
      map.set(`${r.match_type}:${r.match_value}`, r.project_name);
    }
    _projectMappingsCache = map;
    return map;
  } catch {
    // If app DB is unavailable, return empty mappings
    _projectMappingsCache = new Map();
    return _projectMappingsCache;
  }
}

function resolveProject(
  mappings: Map<string, string>,
  type: string,
  gameName: string | null,
  storeName: string | null,
): string {
  // 1. Check item_type override
  const typeOverride = mappings.get(`item_type:${type}`);
  if (typeOverride) return typeOverride;
  // 2. Check store_name override
  if (storeName) {
    const storeOverride = mappings.get(`store_name:${storeName}`);
    if (storeOverride) return storeOverride;
  }
  // 3. Fall back: escrow → game name, official → store name
  if (ESCROW_TYPES.has(type) && gameName) return gameName;
  if (storeName) return storeName;
  return "Other";
}

export interface SalesBreakdownItem {
  id: number;
  type: string;
  category: string;
  project: string;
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
      ${reportDateExpr} AS reporting_date,
      g.name AS game_name,
      s.name AS store_name
    FROM account_v2_transactionitem ti
    JOIN account_v2_transaction t ON t.id = ti.transaction_id
    JOIN account_v2_payment p ON p.id = t.payment_id
    LEFT JOIN product_dynamicitem di ON di.id = ti.dynamic_item_id
    LEFT JOIN game_game g ON g.id = di.game_id
    LEFT JOIN store_store s ON s.id = t.official_store_id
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

  const mappings = await loadProjectMappings();

  return rows.map((r): SalesBreakdownItem => {
    const baseAmount = Number(r.ti_base_amount ?? 0);
    const retoFee = Number(r.reto_fee ?? 0);
    const type = r.type ?? "unknown";
    return {
      id: Number(r.id),
      type,
      category: ITEM_CATEGORY[type] ?? "other",
      project: resolveProject(mappings, type, r.game_name ?? null, r.store_name ?? null),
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

export interface MonthlySummaryProject {
  project: string;
  gmv: number;
  commission: number;
  sellerPayout: number;
  itemCount: number;
  categories: MonthlySummaryCategory[];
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
  projects: MonthlySummaryProject[];
}

function aggregateGroup<T>(
  items: SalesBreakdownItem[],
  groupKey: (item: SalesBreakdownItem) => string,
  buildChild: (key: string, groupItems: SalesBreakdownItem[]) => T,
): { children: T[]; gmv: number; commission: number; sellerPayout: number; itemCount: number } {
  const grouped = new Map<string, SalesBreakdownItem[]>();
  for (const item of items) {
    const key = groupKey(item);
    const arr = grouped.get(key) ?? [];
    arr.push(item);
    grouped.set(key, arr);
  }
  let gmv = 0, commission = 0, sellerPayout = 0, itemCount = 0;
  const children: T[] = [];
  for (const [key, groupItems] of grouped) {
    const child = buildChild(key, groupItems);
    children.push(child);
    for (const i of groupItems) {
      gmv += i.gmv;
      commission += i.retoFee;
      sellerPayout += i.sellerPayout;
    }
    itemCount += groupItems.length;
  }
  return { children, gmv, commission, sellerPayout, itemCount };
}

export function computeMonthlySummary(items: SalesBreakdownItem[]): MonthlySummaryRow[] {
  // Group by month, tracking payment fees (deduplicated per payment_id)
  const monthMap = new Map<string, { items: SalesBreakdownItem[]; seenPaymentIds: Set<number>; paymentFees: number }>();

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
    // Month → Project → Category → Type (build bottom-up)
    const projMap = new Map<string, SalesBreakdownItem[]>();
    for (const item of monthItems) {
      const arr = projMap.get(item.project) ?? [];
      arr.push(item);
      projMap.set(item.project, arr);
    }

    const projects: MonthlySummaryProject[] = [];
    for (const [project, projItems] of projMap) {
      const catMap2 = new Map<string, SalesBreakdownItem[]>();
      for (const item of projItems) {
        const arr = catMap2.get(item.category) ?? [];
        arr.push(item);
        catMap2.set(item.category, arr);
      }

      const categories: MonthlySummaryCategory[] = [];
      let pGmv = 0, pComm = 0, pSP = 0, pCount = 0;

      for (const [category, catItems] of catMap2) {
        const typeMap2 = new Map<string, SalesBreakdownItem[]>();
        for (const item of catItems) {
          const arr = typeMap2.get(item.type) ?? [];
          arr.push(item);
          typeMap2.set(item.type, arr);
        }

        const types: MonthlySummaryType[] = [];
        let cGmv = 0, cComm = 0, cSP = 0, cCount = 0;

        for (const [type, typeItems] of typeMap2) {
          let tGmv = 0, tComm = 0, tSP = 0;
          for (const i of typeItems) { tGmv += i.gmv; tComm += i.retoFee; tSP += i.sellerPayout; }
          types.push({ type, gmv: tGmv, commission: tComm, sellerPayout: tSP, itemCount: typeItems.length });
          cGmv += tGmv; cComm += tComm; cSP += tSP; cCount += typeItems.length;
        }
        types.sort((a, b) => b.gmv - a.gmv);
        categories.push({ category, gmv: cGmv, commission: cComm, sellerPayout: cSP, itemCount: cCount, types });
        pGmv += cGmv; pComm += cComm; pSP += cSP; pCount += cCount;
      }
      categories.sort((a, b) => b.gmv - a.gmv);
      projects.push({ project, gmv: pGmv, commission: pComm, sellerPayout: pSP, itemCount: pCount, categories });
    }
    projects.sort((a, b) => b.gmv - a.gmv);

    const monthGmv = projects.reduce((s, p) => s + p.gmv, 0);
    const monthCommission = projects.reduce((s, p) => s + p.commission, 0);
    const monthSellerPayout = projects.reduce((s, p) => s + p.sellerPayout, 0);
    const monthItemCount = projects.reduce((s, p) => s + p.itemCount, 0);

    rows.push({
      month,
      gmv: monthGmv,
      commission: monthCommission,
      paymentFees,
      platformRevenue: monthCommission + paymentFees,
      sellerPayout: monthSellerPayout,
      grossReceived: monthGmv + paymentFees,
      itemCount: monthItemCount,
      projects,
    });
  }

  rows.sort((a, b) => a.month.localeCompare(b.month));
  return rows;
}
