import { Prisma } from ".prisma/client/retohub-api";
import { getRetohubApiClient } from "./clients";
import type { UnifiedTransaction, TransactionFilter, DateRange } from "../types";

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
    default: return "scb"; // default QR payments go through SCB
  }
}

export async function fetchRetohubApiTransactions(
  filter?: TransactionFilter
): Promise<UnifiedTransaction[]> {
  const client = getRetohubApiClient();

  const where: Record<string, unknown> = {};
  if (filter?.dateRange) {
    where.createdAt = { gte: filter.dateRange.from, lte: filter.dateRange.to };
  }
  if (filter?.status?.length) {
    where.status = { in: filter.status.map((s) => s.toLowerCase()) };
  }
  if (filter?.search) {
    where.OR = [
      { paymentDisplayId: { contains: filter.search, mode: "insensitive" } },
      { transactions: { some: { transactionDisplayId: { contains: filter.search, mode: "insensitive" } } } },
    ];
  }

  const payments = await client.payment.findMany({
    where,
    include: {
      transactions: {
        include: { transactionItems: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  // Fetch GMO Payment Gateway IDs from account_v2_paymentqrcode
  const allPaymentIds = payments.map((p: { id: number }) => p.id);
  let qrMap = new Map<number, string>();
  if (allPaymentIds.length > 0) {
    try {
      // First: verify the table is accessible and has data
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const testRow: any[] = await client.$queryRawUnsafe(
        `SELECT * FROM account_v2_paymentqrcode LIMIT 1`
      );
      if (process.env.NODE_ENV === "development") {
        console.log("[retohub-api] QR table test:", testRow.length > 0 ? `columns: ${Object.keys(testRow[0]).join(", ")}` : "empty table");
        if (testRow.length > 0) console.log("[retohub-api] QR test row:", JSON.stringify(testRow[0], (_, v) => typeof v === "bigint" ? Number(v) : v));
      }

      // Build query with explicit ID list in SQL string (no parameter binding issues)
      const idList = allPaymentIds.slice(0, 100).join(",");
      const sql = `SELECT payment_id, transaction_id FROM account_v2_paymentqrcode WHERE payment_id IN (${idList})`;
      if (process.env.NODE_ENV === "development") {
        console.log("[retohub-api] QR query SQL:", sql.slice(0, 200));
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const qrRows: any[] = await client.$queryRawUnsafe(sql);

      if (process.env.NODE_ENV === "development") {
        console.log("[retohub-api] QR result:", { ids: allPaymentIds.slice(0, 5), qrRowCount: qrRows.length });
        if (qrRows.length > 0) {
          console.log("[retohub-api] QR first row:", JSON.stringify(qrRows[0], (_, v) => typeof v === "bigint" ? Number(v) : v));
        }
      }

      qrMap = new Map(qrRows.map((r) => [Number(r.payment_id), String(r.transaction_id)]));
    } catch (e) {
      if (process.env.NODE_ENV === "development") {
        console.error("[retohub-api] QR code query failed:", e instanceof Error ? e.message : e);
      }
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const results = payments.map((payment: any): UnifiedTransaction => {
    const totalBase = payment.baseAmount?.toNumber() ?? 0;
    const fee = payment.paymentFee?.toNumber() ?? 0;
    const discount = (payment.baseAmountDiscount?.toNumber() ?? 0) +
      (payment.paymentFeeDiscount?.toNumber() ?? 0);
    const totalAmount = totalBase + fee - discount;

    // Determine primary item type from transactions
    const itemTypes = payment.transactions
      .flatMap((t: any) => t.transactionItems.map((i: any) => i.type))
      .filter(Boolean);
    const primaryItemType = itemTypes[0] ?? null;

    return {
      id: `rapi-${payment.id}`,
      source: "retohub-api",
      paidDate: payment.paidDate ?? null,
      createdAt: payment.createdAt ?? new Date(),
      amount: totalAmount,
      currency: "THB",
      status: mapStatus(payment.status),
      type: "payment",
      paymentMethod: mapPaymentMethod(payment.paymentType),
      gateway: mapItemTypeToGateway(primaryItemType),
      reference: payment.paymentDisplayId ?? String(payment.id),
      description: payment.note ?? null,
      metadata: {
        paymentId: payment.id,
        paymentDisplayId: payment.paymentDisplayId,
        paymentType: payment.paymentType,
        baseAmount: totalBase,
        paymentFee: fee,
        discount,
        transactionCount: payment.transactions.length,
        itemTypes: [...new Set(itemTypes)],
        qrTransactionId: qrMap.get(payment.id) ?? null,
      },
    };
  });

  if (process.env.NODE_ENV === "development") {
    console.log(`\n=== [retohub-api] Debug: ${results.length} results, qrMap size: ${qrMap.size} ===`);

    console.log("\n--- account_v2_payment (first 5) ---");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const p of (payments as any[]).slice(0, 5)) {
      console.log({ id: p.id, display_id: p.paymentDisplayId, type: p.paymentType, status: p.status });
    }

    console.log("\n--- account_v2_paymentqrcode (first 5 from qrMap) ---");
    let qrCount = 0;
    for (const [pid, txId] of qrMap) {
      if (qrCount++ >= 5) break;
      console.log({ payment_id: pid, transaction_id: txId });
    }
    if (qrMap.size === 0) console.log("(empty — 0 rows returned from query)");

    console.log("\n--- joined result (first 5) ---");
    for (const r of results.slice(0, 5)) {
      console.log({
        reto_id: r.reference,
        gmo_payment_id: r.metadata?.qrTransactionId ?? null,
        amount: r.amount,
        status: r.status,
      });
    }
    console.log("===\n");
  }

  return results;
}

export async function fetchRetohubApiSummary(dateRange?: DateRange) {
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
