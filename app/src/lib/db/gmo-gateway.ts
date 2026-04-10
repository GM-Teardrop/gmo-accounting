import { getGmoGatewayClient } from "./clients";
import type { UnifiedTransaction, TransactionFilter, DateRange, TimeMode } from "../types";

// The gmo-gateway DB stores timestamps as 'timestamp without time zone' in UTC.
// For banking day report date: convert to Bangkok, add 1hr so 23:00+ rolls to next day, take DATE.

function mapStatus(status: string | null): UnifiedTransaction["status"] {
  switch (status?.toUpperCase()) {
    case "PAID": return "paid";
    case "PENDING": return "pending";
    case "FAILED": return "failed";
    case "CANCELED": return "canceled";
    default: return "pending";
  }
}

function mapPaymentMethod(method: string | null): UnifiedTransaction["paymentMethod"] {
  switch (method?.toUpperCase()) {
    case "CREDIT_CARD": return "credit_card";
    case "DEBIT_CARD": return "debit_card";
    case "QR_CODE": return "qr_code";
    default: return "debit_card";
  }
}

function mapGateway(gateway: string | null): UnifiedTransaction["gateway"] {
  switch (gateway?.toUpperCase()) {
    case "PAYMENT_2C2P": return "2c2p";
    case "SCB": return "scb";
    default: return "other";
  }
}

function mapType(paymentType: string | null): UnifiedTransaction["type"] {
  switch (paymentType?.toUpperCase()) {
    case "RECURRING": return "subscription";
    default: return "payment";
  }
}

export async function fetchGmoGatewayTransactions(
  filter?: TransactionFilter
): Promise<UnifiedTransaction[]> {
  const client = getGmoGatewayClient();

  // Reporting date expression per time mode:
  // utc:       DATE(paid_at)                              — group by UTC date
  // local:     DATE(paid_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Bangkok')  — group by UTC+7 date
  // localbank: DATE((paid_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Bangkok') + INTERVAL '60 minutes') — 23:00+ = next day
  const mode = filter?.timeMode ?? "localbank";
  const reportDateExpr =
    mode === "utc"   ? `DATE(COALESCE(t.paid_at, t.created_at))` :
    mode === "local" ? `DATE(COALESCE(t.paid_at, t.created_at) AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Bangkok')` :
                       `DATE((COALESCE(t.paid_at, t.created_at) AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Bangkok') + INTERVAL '60 minutes')`;

  let sql = `
    SELECT t.id, t.payment_type, t.payment_method, t.payment_gateway,
           t.status::text as status, t.payment_token, t.reference1, t.reference2, t.reference3,
           t.paid_at, t.created_at,
           ${reportDateExpr} AS reporting_date,
           i.invoice_number, i.amount, i.total_amount,
           m.name as merchant_name
    FROM "Transactions" t
    LEFT JOIN "Invoices" i ON i.transactions_id = t.id
    LEFT JOIN "Merchants" m ON m.id = t.merchant_id
    WHERE 1=1
  `;
  const params: unknown[] = [];
  let paramIndex = 1;

  if (filter?.dateRange) {
    sql += ` AND ${reportDateExpr} >= $${paramIndex}::date AND ${reportDateExpr} <= $${paramIndex + 1}::date`;
    params.push(filter.dateRange.from, filter.dateRange.to);
    paramIndex += 2;
  }
  if (filter?.status?.length) {
    sql += ` AND t.status::text = ANY($${paramIndex}::text[])`;
    params.push(filter.status.map((s) => s.toUpperCase()));
    paramIndex++;
  }
  if (filter?.service?.length) {
    sql += ` AND m.name = ANY($${paramIndex}::text[])`;
    params.push(filter.service);
    paramIndex++;
  }
  if (filter?.search) {
    sql += ` AND (t.id::text ILIKE $${paramIndex} OR t.reference1 ILIKE $${paramIndex} OR t.reference2 ILIKE $${paramIndex} OR i.invoice_number ILIKE $${paramIndex})`;
    params.push(`%${filter.search}%`);
    paramIndex++;
  }

  sql += ` ORDER BY t.paid_at DESC`;

  if (process.env.NODE_ENV === "development") {
    console.log("[gmo-gateway] query params:", params);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(sql, ...params);

  if (process.env.NODE_ENV === "development") {
    console.log(`[gmo-gateway] results: ${rows.length} rows`);
    if (rows.length > 0) {
      const first = rows[0];
      const last = rows[rows.length - 1];
      console.log("[gmo-gateway] first:", { id: first.id, paid_at: first.paid_at, reporting_date: first.reporting_date, status: first.status, amount: Number(first.total_amount ?? first.amount ?? 0) });
      console.log("[gmo-gateway] last:", { id: last.id, paid_at: last.paid_at, reporting_date: last.reporting_date, status: last.status, amount: Number(last.total_amount ?? last.amount ?? 0) });
    }
  }

  return rows.map((tx): UnifiedTransaction => ({
    id: `gmo-${tx.id}`,
    source: "gmo-gateway",
    paidDate: tx.paid_at ?? null,
    createdAt: tx.created_at ?? new Date(),
    amount: Number(tx.total_amount ?? tx.amount ?? 0),
    currency: "THB",
    status: mapStatus(tx.status),
    type: mapType(tx.payment_type),
    paymentMethod: mapPaymentMethod(tx.payment_method),
    gateway: mapGateway(tx.payment_gateway),
    reference: String(tx.id),
    description: tx.merchant_name ?? null,
    metadata: {
      transactionId: tx.id,
      invoiceNumber: tx.invoice_number,
      paymentToken: tx.payment_token,
      reference1: tx.reference1,
      reference2: tx.reference2,
      reference3: tx.reference3,
      merchantName: tx.merchant_name,
      reportingDate: tx.reporting_date,
    },
  }));
}

export async function fetchGmoGatewaySummary(dateRange?: DateRange, timeMode?: TimeMode) {
  const client = getGmoGatewayClient();

  const mode = timeMode ?? "localbank";
  const reportDateExpr =
    mode === "utc"   ? `DATE(COALESCE(t.paid_at, t.created_at))` :
    mode === "local" ? `DATE(COALESCE(t.paid_at, t.created_at) AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Bangkok')` :
                       `DATE((COALESCE(t.paid_at, t.created_at) AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Bangkok') + INTERVAL '60 minutes')`;

  let sql = `
    SELECT t.id, t.status::text as status, t.payment_method, t.payment_gateway,
           i.amount, i.total_amount
    FROM "Transactions" t
    LEFT JOIN "Invoices" i ON i.transactions_id = t.id
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (dateRange) {
    sql += ` AND ${reportDateExpr} >= $1::date AND ${reportDateExpr} <= $2::date`;
    params.push(dateRange.from, dateRange.to);
  }

  if (process.env.NODE_ENV === "development") {
    console.log("[gmo-gateway-summary] params:", params);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(sql, ...params);

  if (process.env.NODE_ENV === "development") {
    console.log(`[gmo-gateway-summary] ${rows.length} rows`);
  }

  let totalVolume = 0;
  const byStatus: Record<string, { count: number; amount: number }> = {};
  const byGateway: Record<string, { count: number; amount: number }> = {};
  const byPaymentMethod: Record<string, { count: number; amount: number }> = {};

  for (const tx of rows) {
    const amount = Number(tx.total_amount ?? tx.amount ?? 0);
    const status = mapStatus(tx.status);
    const gateway = mapGateway(tx.payment_gateway);
    const method = mapPaymentMethod(tx.payment_method);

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
