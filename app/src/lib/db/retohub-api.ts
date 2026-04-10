import { getRetohubApiClient } from "./clients";
import type { UnifiedTransaction, TransactionFilter, DateRange } from "../types";

// Retohub API DB stores timestamps as 'timestamp without time zone' in UTC.
// Same reportDateExpr pattern as gmo-gateway for consistent timezone handling.

function mapStatus(status: string | null): UnifiedTransaction["status"] {
  switch (status?.toLowerCase()) {
    case "paid": return "paid";
    case "pending": return "pending";
    case "canceled":
    case "canceledbyuser": return "canceled";
    default: return "pending";
  }
}

function mapPaymentMethod(paymentType: string | null): UnifiedTransaction["paymentMethod"] {
  switch (paymentType?.toLowerCase()) {
    case "qrcode":
    case "qr_code": return "qr_code";
    case "scbbank":
    case "kbank": return "bank_transfer";
    case "mastercardvisa": return "credit_card";
    default: return "qr_code";
  }
}

function mapItemTypeToGateway(itemType: string | null): UnifiedTransaction["gateway"] {
  switch (itemType?.toLowerCase()) {
    case "wepay": return "wepay";
    case "kabasakal": return "kabasakal";
    case "uid": return "uid";
    case "rav": return "rav";
    default: return "scb";
  }
}

export async function fetchRetohubApiTransactions(
  filter?: TransactionFilter
): Promise<UnifiedTransaction[]> {
  const client = getRetohubApiClient();

  // retohub-api uses timestamptz (Django default) — single AT TIME ZONE conversion
  // (gmo-gateway uses timestamp without tz, so it needs double conversion)
  const mode = filter?.timeMode ?? "localbank";
  const reportDateExpr =
    mode === "utc"   ? `DATE(COALESCE(p.paid_date, p.created_at) AT TIME ZONE 'UTC')` :
    mode === "local" ? `DATE(COALESCE(p.paid_date, p.created_at) AT TIME ZONE 'Asia/Bangkok')` :
                       `DATE((COALESCE(p.paid_date, p.created_at) AT TIME ZONE 'Asia/Bangkok') + INTERVAL '60 minutes')`;

  let sql = `
    SELECT p.id, p.payment_display_id, p.payment_type, p.status,
           p.base_amount, p.payment_fee, p.base_amount_discount, p.payment_fee_discount,
           p.paid_date, p.created_at, p.note,
           ${reportDateExpr} AS reporting_date,
           q.transaction_id AS gmo_transaction_id,
           (
             SELECT string_agg(DISTINCT ti.type, ',')
             FROM account_v2_transaction t
             JOIN account_v2_transactionitem ti ON ti.transaction_id = t.id
             WHERE t.payment_id = p.id AND ti.type IS NOT NULL
           ) AS item_types
    FROM account_v2_payment p
    LEFT JOIN account_v2_paymentqrcode q ON q.payment_id = p.id
    WHERE 1=1
  `;
  const params: unknown[] = [];
  let paramIndex = 1;

  if (filter?.dateRange) {
    // Pass dates as ISO strings for ::date cast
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
    // Inline status values — Prisma $queryRawUnsafe doesn't handle array params well
    const statusList = filter.status.map((s) => `'${s.toLowerCase()}'`).join(",");
    sql += ` AND p.status IN (${statusList})`;
  }
  if (filter?.search) {
    sql += ` AND (p.payment_display_id ILIKE $${paramIndex})`;
    params.push(`%${filter.search}%`);
    paramIndex++;
  }

  sql += ` ORDER BY p.paid_date DESC NULLS LAST`;

  if (process.env.NODE_ENV === "development") {
    console.log("[retohub-api] SQL:", sql.replace(/\s+/g, " ").trim());
    console.log("[retohub-api] params:", params);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(sql, ...params);

  if (process.env.NODE_ENV === "development") {
    console.log(`\n=== [retohub-api] ${rows.length} rows ===`);
    let debugTotal = 0;
    for (const r of rows) {
      const base = Number(r.base_amount ?? 0);
      const fee = Number(r.payment_fee ?? 0);
      const disc = Number(r.base_amount_discount ?? 0) + Number(r.payment_fee_discount ?? 0);
      const amt = base + fee - disc;
      debugTotal += amt;
      console.log({
        id: Number(r.id),
        display_id: r.payment_display_id,
        paid_date: r.paid_date,
        reporting_date: r.reporting_date,
        status: r.status,
        base: base,
        fee: fee,
        disc: disc,
        total: amt,
        gmo_tx: r.gmo_transaction_id ?? null,
      });
    }
    console.log(`=== total: ${debugTotal}, count: ${rows.length} ===\n`);
  }

  return rows.map((r): UnifiedTransaction => {
    const baseAmount = Number(r.base_amount ?? 0);
    const fee = Number(r.payment_fee ?? 0);
    const discount = Number(r.base_amount_discount ?? 0) + Number(r.payment_fee_discount ?? 0);
    const totalAmount = baseAmount + fee - discount;
    const itemTypes = r.item_types ? r.item_types.split(",") : [];
    const primaryItemType = itemTypes[0] ?? null;

    return {
      id: `rapi-${r.id}`,
      source: "retohub-api",
      paidDate: r.paid_date ?? null,
      createdAt: r.created_at ?? new Date(),
      amount: totalAmount,
      currency: "THB",
      status: mapStatus(r.status),
      type: "payment",
      paymentMethod: mapPaymentMethod(r.payment_type),
      gateway: mapItemTypeToGateway(primaryItemType),
      reference: r.payment_display_id ?? String(r.id),
      description: r.note ?? null,
      metadata: {
        paymentId: Number(r.id),
        paymentDisplayId: r.payment_display_id,
        paymentType: r.payment_type,
        baseAmount,
        paymentFee: fee,
        discount,
        itemTypes,
        qrTransactionId: r.gmo_transaction_id ?? null,
        reportingDate: r.reporting_date,
      },
    };
  });
}

export async function fetchRetohubApiSummary(dateRange?: DateRange) {
  // Not used for main report — kept for potential future use
  const client = getRetohubApiClient();

  const where: Record<string, unknown> = {};
  if (dateRange) {
    where.createdAt = { gte: dateRange.from, lte: dateRange.to };
  }

  const payments = await client.payment.findMany({
    where,
    include: {
      transactions: { include: { transactionItems: true } },
    },
  });

  let totalVolume = 0;
  const byStatus: Record<string, { count: number; amount: number }> = {};
  const byGateway: Record<string, { count: number; amount: number }> = {};
  const byPaymentMethod: Record<string, { count: number; amount: number }> = {};

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const payment of payments as any[]) {
    const totalBase = payment.baseAmount?.toNumber() ?? 0;
    const fee = payment.paymentFee?.toNumber() ?? 0;
    const discount = (payment.baseAmountDiscount?.toNumber() ?? 0) +
      (payment.paymentFeeDiscount?.toNumber() ?? 0);
    const amount = totalBase + fee - discount;
    const status = mapStatus(payment.status);
    const method = mapPaymentMethod(payment.paymentType);
    const itemTypes = payment.transactions
      .flatMap((t: any) => t.transactionItems.map((i: any) => i.type))
      .filter(Boolean);
    const gateway = mapItemTypeToGateway(itemTypes[0] ?? null);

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
    totalCount: payments.length,
    byStatus,
    byGateway,
    byPaymentMethod,
  };
}
