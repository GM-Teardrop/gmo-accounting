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
  // Only QR code payments have entries in this table
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const qrPaymentIds = (payments as any[])
    .filter((p) => ["qrcode", "qr_code"].includes(p.paymentType?.toLowerCase() ?? ""))
    .map((p) => p.id);
  let qrMap = new Map<number, string>();
  if (qrPaymentIds.length > 0) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const qrRows: any[] = await client.$queryRawUnsafe(
        `SELECT payment_id, transaction_id FROM account_v2_paymentqrcode WHERE payment_id = ANY($1::int[])`,
        qrPaymentIds
      );
      if (process.env.NODE_ENV === "development") {
        console.log("[retohub-api] QR query:", { qrPaymentIdCount: qrPaymentIds.length, qrRowCount: qrRows.length });
        if (qrRows.length > 0) {
          console.log("[retohub-api] QR sample:", JSON.stringify(qrRows.slice(0, 3)));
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
    console.log(`[retohub-api] ${results.length} results, qrMap size: ${qrMap.size}`);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const payment of (payments as any[]).slice(0, 10)) {
      const qrTxId = qrMap.get(payment.id);
      console.log("[retohub-api] row:", {
        "account_v2_payment.id": payment.id,
        "account_v2_payment.payment_display_id": payment.paymentDisplayId,
        "account_v2_payment.payment_type": payment.paymentType,
        "account_v2_payment.status": payment.status,
        "account_v2_payment.paid_date": payment.paidDate,
        "account_v2_payment.base_amount": payment.baseAmount?.toNumber(),
        "qrMap.has(id)": qrMap.has(payment.id),
        "account_v2_paymentqrcode.transaction_id": qrTxId ?? null,
      });
    }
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
