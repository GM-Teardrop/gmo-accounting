import { getRetohubVendorClient } from "./clients";
import type { UnifiedTransaction, TransactionFilter, DateRange } from "../types";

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
    default: return "other";
  }
}

export async function fetchRetohubVendorTransactions(
  filter?: TransactionFilter
): Promise<UnifiedTransaction[]> {
  const client = getRetohubVendorClient();

  // Use raw SQL to avoid Prisma enum conversion issues
  let sql = `
    SELECT pt.id, pt.partner_id, pt.product_id, pt.partner_tx_id,
           pt.batch_partner_tx_id, pt.amount, pt.status::text as status,
           pt.payment_method, pt.refund_info, pt.created_at,
           vt.vendor
    FROM partner_transactions pt
    LEFT JOIN vendor_transactions vt ON vt.partner_transaction_id = pt.id
      AND vt.id = (SELECT MIN(vt2.id) FROM vendor_transactions vt2 WHERE vt2.partner_transaction_id = pt.id)
    WHERE 1=1
  `;
  const params: unknown[] = [];
  let paramIndex = 1;

  if (filter?.dateRange) {
    sql += ` AND pt.created_at >= $${paramIndex} AND pt.created_at <= $${paramIndex + 1}`;
    params.push(filter.dateRange.from, filter.dateRange.to);
    paramIndex += 2;
  }
  if (filter?.status?.length) {
    const statusMap: Record<string, string> = {
      paid: "COMPLETED", pending: "PENDING", failed: "FAILED", canceled: "FAILED",
    };
    const mapped = filter.status.map((s) => statusMap[s] ?? s.toUpperCase());
    sql += ` AND pt.status::text = ANY($${paramIndex}::text[])`;
    params.push(mapped);
    paramIndex++;
  }
  if (filter?.search) {
    sql += ` AND (pt.partner_tx_id ILIKE $${paramIndex} OR pt.batch_partner_tx_id ILIKE $${paramIndex})`;
    params.push(`%${filter.search}%`);
    paramIndex++;
  }

  sql += ` ORDER BY pt.created_at DESC`;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(sql, ...params);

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
      partnerTransactionId: tx.id,
      partnerTxId: tx.partner_tx_id,
      batchPartnerTxId: tx.batch_partner_tx_id,
      partnerId: tx.partner_id,
      productId: tx.product_id,
      vendor: tx.vendor,
      refundInfo: tx.refund_info,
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
