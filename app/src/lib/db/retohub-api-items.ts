import { getRetohubApiClient, getAppClient } from "./clients";
import { getPartnerSharePercent, type PartnerSharesMap } from "../partner-shares";
import type { TimeMode } from "../types";
import fs from "fs";
import path from "path";

// Round to 2 decimals — avoids float drift in summed amounts.
const round2 = (n: number): number => Math.round(n * 100) / 100;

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

// Project mappings live in the App DB (`project_mappings` table).
const LEGACY_MAPPINGS_JSON_PATH = path.join(process.cwd(), "config", "project-mappings.json");

export interface ProjectMappingEntry {
  id: string;
  matchType: string;
  matchValue: string;
  projectName: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToMapping(r: any): ProjectMappingEntry {
  return {
    id: String(r.id),
    matchType: r.match_type,
    matchValue: r.match_value,
    projectName: r.project_name,
  };
}

// One-time import from the legacy JSON file when the table only contains the
// migration's own seed rows or is empty. We import any user-added mapping
// that isn't already present.
async function importMappingsFromLegacyJsonIfNeeded(): Promise<void> {
  if (!fs.existsSync(LEGACY_MAPPINGS_JSON_PATH)) return;
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(LEGACY_MAPPINGS_JSON_PATH, "utf-8"));
  } catch {
    return;
  }
  if (!Array.isArray(raw)) return;
  const client = getAppClient();
  for (const e of raw) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const entry = e as any;
    const matchType = String(entry.matchType ?? "");
    const matchValue = String(entry.matchValue ?? "");
    const projectName = String(entry.projectName ?? "");
    if (!matchType || !matchValue || !projectName) continue;
    await client.$queryRawUnsafe(
      `INSERT INTO project_mappings (match_type, match_value, project_name)
       VALUES ($1, $2, $3)
       ON CONFLICT (match_type, match_value) DO NOTHING`,
      matchType,
      matchValue,
      projectName,
    );
  }
}

let _legacyImported = false;

async function ensureLegacyImported(): Promise<void> {
  if (_legacyImported) return;
  _legacyImported = true;
  try {
    await importMappingsFromLegacyJsonIfNeeded();
  } catch {
    // ignore
  }
}

export async function getProjectMappings(): Promise<ProjectMappingEntry[]> {
  await ensureLegacyImported();
  const client = getAppClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(
    `SELECT id, match_type, match_value, project_name
       FROM project_mappings
   ORDER BY match_type, match_value`,
  );
  return rows.map(rowToMapping);
}

export async function upsertProjectMapping(
  matchType: string,
  matchValue: string,
  projectName: string,
): Promise<void> {
  const client = getAppClient();
  await client.$queryRawUnsafe(
    `INSERT INTO project_mappings (match_type, match_value, project_name)
     VALUES ($1, $2, $3)
     ON CONFLICT (match_type, match_value) DO UPDATE SET project_name = EXCLUDED.project_name`,
    matchType,
    matchValue,
    projectName,
  );
}

export async function deleteProjectMapping(id: string): Promise<boolean> {
  const client = getAppClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(
    `DELETE FROM project_mappings WHERE id = $1 RETURNING id`,
    id,
  );
  return rows.length > 0;
}

// Kept for callers — DB upserts are atomic so no shared cache to invalidate.
export function clearProjectMappingsCache(): void {}

export async function loadProjectMappings(): Promise<Map<string, string>> {
  const entries = await getProjectMappings();
  const map = new Map<string, string>();
  for (const e of entries) {
    map.set(`${e.matchType}:${e.matchValue}`, e.projectName);
  }
  return map;
}

export function resolveProject(
  mappings: Map<string, string>,
  type: string,
  gameName: string | null,
  brandName: string | null,
  partnerName?: string | null,
): string {
  // 1. Check item_type override
  const typeOverride = mappings.get(`item_type:${type}`);
  if (typeOverride) return typeOverride;
  // 2. Check partner_name override (vendor items)
  if (partnerName) {
    const partnerOverride = mappings.get(`partner_name:${partnerName}`);
    if (partnerOverride) return partnerOverride;
  }
  // 3. Check brand_name override
  if (brandName) {
    const brandOverride = mappings.get(`brand_name:${brandName}`);
    if (brandOverride) return brandOverride;
  }
  // 4. Check game_name override
  if (gameName) {
    const gameOverride = mappings.get(`game_name:${gameName}`);
    if (gameOverride) return gameOverride;
  }
  // 5. Fall back: partner name > brand name > game name
  if (partnerName) return partnerName;
  if (brandName) return brandName;
  if (gameName) return gameName;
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
  commission: number;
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
      b.name AS brand_name
    FROM account_v2_transactionitem ti
    JOIN account_v2_transaction t ON t.id = ti.transaction_id
    JOIN account_v2_payment p ON p.id = t.payment_id
    LEFT JOIN product_dynamicitem di ON di.id = ti.dynamic_item_id
    LEFT JOIN game_game g ON g.id = di.game_id
    LEFT JOIN product_item pi2 ON pi2.id = ti.item_id
    LEFT JOIN product_itemgroup ig ON ig.id = pi2.group_id
    LEFT JOIN product_brand b ON b.id = ig.brand_id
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

  // Debug: log unique game/store names to help with mapping
  {
    const names = new Set<string>();
    for (const r of rows) {
      const type = r.type ?? "unknown";
      const gn = r.game_name ?? null;
      const bn = r.brand_name ?? null;
      const resolved = resolveProject(mappings, type, gn, bn);
      names.add(`type=${type} game_name=${JSON.stringify(gn)} brand_name=${JSON.stringify(bn)} -> project=${resolved}`);
    }
    try {
      fs.writeFileSync("debug-project-mapping.log", [...names].join("\n"), "utf-8");
    } catch { /* ignore */ }
  }

  return rows.map((r): SalesBreakdownItem => {
    const baseAmount = Number(r.ti_base_amount ?? 0);
    const retoFee = Number(r.reto_fee ?? 0);
    const type = r.type ?? "unknown";
    const gmv = baseAmount + retoFee;
    const isEscrow = ESCROW_TYPES.has(type);
    return {
      id: Number(r.id),
      type,
      category: ITEM_CATEGORY[type] ?? "other",
      project: resolveProject(mappings, type, r.game_name ?? null, r.brand_name ?? null),
      baseAmount,
      retoFee,
      gmv,
      // 3rd-party items have no seller payout — platform keeps 100% of GMV as commission.
      commission: isEscrow ? retoFee : gmv,
      sellerPayout: isEscrow ? baseAmount : 0,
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
    totalCommission += item.commission;
    sellerPayout += item.sellerPayout;

    if (!seenPaymentIds.has(item.paymentId)) {
      seenPaymentIds.add(item.paymentId);
      totalPaymentFees += item.paymentFee - item.paymentFeeDiscount;
    }
  }

  return {
    grossReceived: round2(gmv + totalPaymentFees),
    gmv: round2(gmv),
    totalCommission: round2(totalCommission),
    totalPaymentFees: round2(totalPaymentFees),
    platformRevenue: round2(totalCommission + totalPaymentFees),
    sellerPayout: round2(sellerPayout),
    itemCount: items.length,
  };
}

export interface MonthlySummaryType {
  type: string;
  gmv: number;
  commission: number;
  sellerPayout: number;
  itemCount: number;
  partnerSharePercent: number;
  partnerShare: number;
  platformRevenue: number;
}

export interface MonthlySummaryCategory {
  category: string;
  gmv: number;
  commission: number;
  sellerPayout: number;
  itemCount: number;
  partnerShare: number;
  platformRevenue: number;
  types: MonthlySummaryType[];
}

export interface MonthlySummaryProject {
  project: string;
  gmv: number;
  commission: number;
  partnerSharePercent: number;     // blended effective rate
  partnerSharePercents: number[];  // unique non-zero rates across types (sorted)
  partnerShare: number;
  platformRevenue: number;
  sellerPayout: number;
  itemCount: number;
  categories: MonthlySummaryCategory[];
}

export interface MonthlySummaryRow {
  month: string; // YYYY-MM
  gmv: number;
  commission: number;
  paymentFees: number;
  partnerShare: number;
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
      commission += i.commission;
      sellerPayout += i.sellerPayout;
    }
    itemCount += groupItems.length;
  }
  return { children, gmv, commission, sellerPayout, itemCount };
}

export function computeMonthlySummary(
  items: SalesBreakdownItem[],
  partnerShares?: PartnerSharesMap,
): MonthlySummaryRow[] {
  const shareMap: PartnerSharesMap = partnerShares ?? new Map();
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
      let pGmv = 0, pComm = 0, pSP = 0, pCount = 0, pPartnerShare = 0;

      for (const [category, catItems] of catMap2) {
        const typeMap2 = new Map<string, SalesBreakdownItem[]>();
        for (const item of catItems) {
          const arr = typeMap2.get(item.type) ?? [];
          arr.push(item);
          typeMap2.set(item.type, arr);
        }

        const types: MonthlySummaryType[] = [];
        let cGmv = 0, cComm = 0, cSP = 0, cCount = 0, cPartnerShare = 0;

        for (const [type, typeItems] of typeMap2) {
          let tGmv = 0, tComm = 0, tSP = 0, tPartnerShareRaw = 0;
          for (const i of typeItems) {
            tGmv += i.gmv;
            tComm += i.commission;
            tSP += i.sellerPayout;
            const itemPct = getPartnerSharePercent(shareMap, project, type, i.reportingDate);
            tPartnerShareRaw += (i.commission * itemPct) / 100;
          }
          const tPartnerShare = round2(tPartnerShareRaw);
          // Blended effective rate at the type level (mid-month rate changes
          // produce a non-integer blended %).
          const tPct = tComm > 0 ? Math.round((tPartnerShare / tComm) * 10000) / 100 : 0;
          types.push({
            type,
            gmv: round2(tGmv),
            commission: round2(tComm),
            sellerPayout: round2(tSP),
            itemCount: typeItems.length,
            partnerSharePercent: tPct,
            partnerShare: tPartnerShare,
            platformRevenue: round2(tComm - tPartnerShare),
          });
          cGmv += tGmv; cComm += tComm; cSP += tSP; cCount += typeItems.length;
          cPartnerShare += tPartnerShare;
        }
        types.sort((a, b) => b.gmv - a.gmv);
        const cPartnerShareRounded = round2(cPartnerShare);
        categories.push({
          category,
          gmv: round2(cGmv),
          commission: round2(cComm),
          sellerPayout: round2(cSP),
          itemCount: cCount,
          partnerShare: cPartnerShareRounded,
          platformRevenue: round2(cComm - cPartnerShareRounded),
          types,
        });
        pGmv += cGmv; pComm += cComm; pSP += cSP; pCount += cCount;
        pPartnerShare += cPartnerShare;
      }
      categories.sort((a, b) => b.gmv - a.gmv);
      // Blended effective partner-share rate across all types under this project
      // (each type can have its own configured %, so the project-level % is derived).
      const pPartnerShareRounded = round2(pPartnerShare);
      const pBlendedPct = pComm > 0 ? Math.round((pPartnerShareRounded / pComm) * 10000) / 100 : 0;
      const pPlatformRevenue = round2(pComm - pPartnerShareRounded);
      // Distinct non-zero rates seen across this project's types — for the
      // "(50%, 90% share)" project-row label.
      const distinctPcts = new Set<number>();
      for (const c of categories) {
        for (const t of c.types) {
          if (t.partnerSharePercent > 0) distinctPcts.add(t.partnerSharePercent);
        }
      }
      const partnerSharePercents = [...distinctPcts].sort((a, b) => a - b);
      projects.push({
        project,
        gmv: round2(pGmv),
        commission: round2(pComm),
        partnerSharePercent: pBlendedPct,
        partnerSharePercents,
        partnerShare: pPartnerShareRounded,
        platformRevenue: pPlatformRevenue,
        sellerPayout: round2(pSP),
        itemCount: pCount,
        categories,
      });
    }
    projects.sort((a, b) => b.gmv - a.gmv);

    const monthGmv = projects.reduce((s, p) => s + p.gmv, 0);
    const monthCommission = projects.reduce((s, p) => s + p.commission, 0);
    const monthPartnerShare = projects.reduce((s, p) => s + p.partnerShare, 0);
    const monthSellerPayout = projects.reduce((s, p) => s + p.sellerPayout, 0);
    const monthItemCount = projects.reduce((s, p) => s + p.itemCount, 0);

    rows.push({
      month,
      gmv: round2(monthGmv),
      commission: round2(monthCommission),
      paymentFees: round2(paymentFees),
      partnerShare: round2(monthPartnerShare),
      platformRevenue: round2(monthCommission + paymentFees - monthPartnerShare),
      sellerPayout: round2(monthSellerPayout),
      grossReceived: round2(monthGmv + paymentFees),
      itemCount: monthItemCount,
      projects,
    });
  }

  rows.sort((a, b) => a.month.localeCompare(b.month));
  return rows;
}
