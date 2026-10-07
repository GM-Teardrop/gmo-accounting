import { writeFileSync } from "fs";
import { getRetohubVendorClient } from "./clients";
import type { UnifiedTransaction, TransactionFilter, DateRange } from "../types";

// Retohub Vendor DB: FastAPI/SQLAlchemy — timestamptz columns, enum status
// No paid_date — use created_at for date filtering
// Status enum: COMPLETED=paid, PENDING/PROCESSING/AWAITING_PAYMENT=pending, FAILED=failed

function mapStatus(status: string | null): UnifiedTransaction["status"] {
  switch (status?.toUpperCase()) {
    case "COMPLETED": return "paid";
    case "PENDING":
    case "PROCESSING":
    case "AWAITING_PAYMENT": return "pending";
    case "FAILED": return "failed";
    default: return "pending";
  }
}

function mapPaymentMethod(method: string | null): UnifiedTransaction["paymentMethod"] {
  switch (method?.toLowerCase()) {
    case "credit": return "credit";
    case "qrcode": return "qr_code";
    case "creditcard": return "credit_card";
    default: return "credit";
  }
}

function mapVendorToGateway(vendor: string | null): UnifiedTransaction["gateway"] {
  switch (vendor?.toUpperCase()) {
    case "WEPAY": return "wepay";
    case "CATSNSOUP": return "catsnsoup";
    case "KABASAKAL": return "kabasakal";
    case "ILOVECOOKING": return "ilovecooking";
    default: return "other";
  }
}

// Map unified status to DB enum values
const STATUS_TO_DB: Record<string, string[]> = {
  paid: ["COMPLETED"],
  pending: ["PENDING", "PROCESSING", "AWAITING_PAYMENT"],
  failed: ["FAILED"],
  canceled: ["FAILED"],
};

export async function fetchRetohubVendorTransactions(
  filter?: TransactionFilter
): Promise<UnifiedTransaction[]> {
  const client = getRetohubVendorClient();

  // timestamp without time zone, stored in UTC — double AT TIME ZONE conversion (same as gmo-gateway)
  const mode = filter?.timeMode ?? "localbank";
  const reportDateExpr =
    mode === "utc"   ? `DATE(pt.created_at)` :
    mode === "local" ? `DATE(pt.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Bangkok')` :
                       `DATE((pt.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Bangkok') + INTERVAL '60 minutes')`;

  // Product identity (vendor migration 077 dropped pt.product_id):
  // tx → partner_products (listing) → products. pp.product_id is NULL for bundles.
  // partner_product_items holds every listing's items (1 row for a single, N for
  // a bundle) — aggregated per tx via LATERAL so rows are never multiplied.
  // Names are joined with " | " because product names can contain commas.
  let sql = `
    SELECT pt.id, pt.partner_id, pt.partner_tx_id,
           pt.batch_partner_tx_id, pt.amount, pt.status::text as status,
           pt.payment_method, pt.refund_info, pt.created_at,
           ${reportDateExpr} AS reporting_date,
           vt.vendor,
           p.name AS partner_name,
           pt.partner_product_id,
           pp.product_id,
           (pp.product_id IS NULL) AS is_bundle,
           COALESCE(pp.display_name, pr.name) AS product_name,
           items.item_count,
           items.item_names,
           items.item_product_ids
    FROM partner_transactions pt
    LEFT JOIN vendor_transactions vt ON vt.partner_transaction_id = pt.id
      AND vt.id = (SELECT MIN(vt2.id) FROM vendor_transactions vt2 WHERE vt2.partner_transaction_id = pt.id)
    LEFT JOIN partners p ON p.id = pt.partner_id
    LEFT JOIN partner_products pp ON pp.id = pt.partner_product_id
    LEFT JOIN products pr ON pr.id = pp.product_id
    LEFT JOIN LATERAL (
      SELECT count(*) AS item_count,
             string_agg(ip.name, ' | ' ORDER BY ppi.display_order, ppi.id) AS item_names,
             string_agg(ppi.product_id::text, ',' ORDER BY ppi.display_order, ppi.id) AS item_product_ids
      FROM partner_product_items ppi
      JOIN products ip ON ip.id = ppi.product_id
      WHERE ppi.partner_product_id = pt.partner_product_id
    ) items ON true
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
  if (filter?.status?.length) {
    const dbStatuses = filter.status.flatMap((s) => STATUS_TO_DB[s] ?? [s.toUpperCase()]);
    const statusList = dbStatuses.map((s) => `'${s}'`).join(",");
    sql += ` AND pt.status::text IN (${statusList})`;
  }
  if (filter?.search) {
    sql += ` AND (pt.partner_tx_id ILIKE $${paramIndex} OR pt.batch_partner_tx_id ILIKE $${paramIndex})`;
    params.push(`%${filter.search}%`);
    paramIndex++;
  }

  sql += ` ORDER BY pt.created_at DESC`;

  if (process.env.NODE_ENV === "development") {
    const logLines: string[] = [];
    logLines.push(`SQL: ${sql.replace(/\s+/g, " ").trim()}`);
    logLines.push(`params: ${JSON.stringify(params)}`);
    console.log("[retohub-vendor] params:", params);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(sql, ...params);

  if (process.env.NODE_ENV === "development") {
    const logLines: string[] = [];
    logLines.push(`=== [retohub-vendor] ${rows.length} rows ===`);
    logLines.push(`SQL: ${sql.replace(/\s+/g, " ").trim()}`);
    logLines.push(`params: ${JSON.stringify(params)}`);
    logLines.push("");
    let debugTotal = 0;
    for (const r of rows) {
      const amt = Number(r.amount ?? 0);
      debugTotal += amt;
      logLines.push(JSON.stringify({
        id: Number(r.id),
        partner_tx_id: r.partner_tx_id,
        status: r.status,
        payment_method: r.payment_method,
        vendor: r.vendor,
        amount: amt,
        reporting_date: r.reporting_date,
        created_at: r.created_at,
      }));
    }
    logLines.push("");
    logLines.push(`=== total: ${debugTotal}, count: ${rows.length} ===`);
    try {
      writeFileSync("debug-retohub-vendor.log", logLines.join("\n"), "utf-8");
      console.log(`[retohub-vendor] wrote debug-retohub-vendor.log (${rows.length} rows, total: ${debugTotal})`);
    } catch { /* ignore */ }
  }

  return rows.map((tx): UnifiedTransaction => ({
    id: `rvnd-${tx.id}`,
    source: "retohub-vendor",
    paidDate: null,
    createdAt: tx.created_at ?? new Date(),
    amount: Number(tx.amount ?? 0),
    currency: "THB",
    status: mapStatus(tx.status),
    type: "payment",
    paymentMethod: mapPaymentMethod(tx.payment_method),
    gateway: mapVendorToGateway(tx.vendor),
    reference: tx.partner_tx_id ?? String(tx.id),
    description: tx.batch_partner_tx_id ? `Batch: ${tx.batch_partner_tx_id}` : null,
    metadata: {
      partnerTransactionId: Number(tx.id),
      partnerTxId: tx.partner_tx_id,
      batchPartnerTxId: tx.batch_partner_tx_id,
      partnerId: Number(tx.partner_id),
      partnerName: tx.partner_name ?? null,
      partnerProductId: tx.partner_product_id != null ? Number(tx.partner_product_id) : null,
      productId: tx.product_id != null ? Number(tx.product_id) : null,
      isBundle: tx.partner_product_id != null ? Boolean(tx.is_bundle) : false,
      productName: tx.product_name ?? null,
      itemCount: tx.item_count != null ? Number(tx.item_count) : 0,
      itemNames: tx.item_names ?? null,
      itemProductIds: tx.item_product_ids ?? null,
      vendor: tx.vendor,
      refundInfo: tx.refund_info,
      reportingDate: tx.reporting_date,
    },
  }));
}

export async function fetchRetohubVendorSummary(dateRange?: DateRange) {
  const client = getRetohubVendorClient();

  let sql = `
    SELECT pt.id, pt.amount, pt.status::text as status,
           pt.payment_method, vt.vendor
    FROM partner_transactions pt
    LEFT JOIN vendor_transactions vt ON vt.partner_transaction_id = pt.id
      AND vt.id = (SELECT MIN(vt2.id) FROM vendor_transactions vt2 WHERE vt2.partner_transaction_id = pt.id)
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (dateRange) {
    sql += ` AND pt.created_at >= $1 AND pt.created_at <= $2`;
    params.push(dateRange.from, dateRange.to);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(sql, ...params);

  let totalVolume = 0;
  const byStatus: Record<string, { count: number; amount: number }> = {};
  const byGateway: Record<string, { count: number; amount: number }> = {};
  const byPaymentMethod: Record<string, { count: number; amount: number }> = {};

  for (const tx of rows) {
    const amount = Number(tx.amount ?? 0);
    const status = mapStatus(tx.status);
    const method = mapPaymentMethod(tx.payment_method);
    const gateway = mapVendorToGateway(tx.vendor);

    totalVolume += amount;

    if (!byStatus[status]) byStatus[status] = { count: 0, amount: 0 };
    byStatus[status].count++;
    byStatus[status].amount += amount;

    if (!byGateway[gateway]) byGateway[gateway] = { count: 0, amount: 0 };
    byGateway[gateway].count++;
    byGateway[gateway].amount += amount;

    if (!byPaymentMethod[method]) byPaymentMethod[method] = { count: 0, amount: 0 };
    byPaymentMethod[method].count++;
    byPaymentMethod[method].amount += amount;
  }

  return {
    totalVolume,
    totalCount: rows.length,
    byStatus,
    byGateway,
    byPaymentMethod,
  };
}
