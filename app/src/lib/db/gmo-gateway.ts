import { getGmoGatewayClient } from "./clients";
import type { UnifiedTransaction, TransactionFilter, DateRange } from "../types";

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

  const where: Record<string, unknown> = {};
  if (filter?.dateRange) {
    where.createdAt = { gte: filter.dateRange.from, lte: filter.dateRange.to };
  }
  if (filter?.status?.length) {
    where.status = { in: filter.status.map((s) => s.toUpperCase()) };
  }
  if (filter?.search) {
    where.OR = [
      { id: { contains: filter.search, mode: "insensitive" } },
      { reference1: { contains: filter.search, mode: "insensitive" } },
      { reference2: { contains: filter.search, mode: "insensitive" } },
    ];
  }

  const transactions = await client.transaction.findMany({
    where,
    orderBy: { createdAt: "desc" },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return transactions.map((tx: any): UnifiedTransaction => ({
    id: `gmo-${tx.id}`,
    source: "gmo-gateway",
    paidDate: tx.paidAt ?? null,
    createdAt: tx.createdAt ?? new Date(),
    amount: 0, // amount lives on Invoice — loaded separately in summary
    currency: "THB",
    status: mapStatus(tx.status),
    type: mapType(tx.paymentType),
    paymentMethod: mapPaymentMethod(tx.paymentMethod),
    gateway: mapGateway(tx.paymentGateway),
    reference: tx.id,
    description: null,
    metadata: {
      transactionId: tx.id,
      paymentToken: tx.paymentToken,
      reference1: tx.reference1,
      reference2: tx.reference2,
      reference3: tx.reference3,
    },
  }));
}

export async function fetchGmoGatewaySummary(dateRange?: DateRange) {
  const client = getGmoGatewayClient();

  const where: Record<string, unknown> = {};
  if (dateRange) {
    where.createdAt = { gte: dateRange.from, lte: dateRange.to };
  }

  const transactions = await client.transaction.findMany({ where });

  let totalVolume = 0;
  const byStatus: Record<string, { count: number; amount: number }> = {};
  const byGateway: Record<string, { count: number; amount: number }> = {};
  const byPaymentMethod: Record<string, { count: number; amount: number }> = {};

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const tx of transactions as any[]) {
    const amount = 0; // amount lives on Invoice — schema relation needs fixing
    const status = mapStatus(tx.status);
    const gateway = mapGateway(tx.paymentGateway);
    const method = mapPaymentMethod(tx.paymentMethod);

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
    totalCount: transactions.length,
    byStatus,
    byGateway,
    byPaymentMethod,
  };
}
