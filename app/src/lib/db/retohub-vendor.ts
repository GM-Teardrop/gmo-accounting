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

  const where: Record<string, unknown> = {};
  if (filter?.dateRange) {
    where.createdAt = { gte: filter.dateRange.from, lte: filter.dateRange.to };
  }
  if (filter?.status?.length) {
    const statusMap: Record<string, string> = {
      paid: "COMPLETED", pending: "PENDING", failed: "FAILED", canceled: "FAILED",
    };
    where.status = {
      in: filter.status.map((s) => statusMap[s] ?? s.toUpperCase()),
    };
  }
  if (filter?.search) {
    where.OR = [
      { partnerTxId: { contains: filter.search, mode: "insensitive" } },
      { batchPartnerTxId: { contains: filter.search, mode: "insensitive" } },
    ];
  }

  const transactions = await client.partnerTransaction.findMany({
    where,
    include: {
      vendorTransactions: true,
      payments: true,
    },
    orderBy: { createdAt: "desc" },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return transactions.map((tx: any): UnifiedTransaction => {
    const primaryVendor = tx.vendorTransactions[0]?.vendor ?? null;

    return {
      id: `rvnd-${tx.id}`,
      source: "retohub-vendor",
      paidDate: null,
      createdAt: tx.createdAt ?? new Date(),
      amount: tx.amount?.toNumber() ?? 0,
      currency: "THB",
      status: mapStatus(tx.status),
      type: "payment",
      paymentMethod: mapPaymentMethod(tx.paymentMethod),
      gateway: mapVendorToGateway(primaryVendor),
      reference: tx.partnerTxId ?? String(tx.id),
      description: tx.batchPartnerTxId ? `Batch: ${tx.batchPartnerTxId}` : null,
      metadata: {
        partnerTransactionId: tx.id,
        partnerTxId: tx.partnerTxId,
        batchPartnerTxId: tx.batchPartnerTxId,
        partnerId: tx.partnerId,
        productId: tx.productId,
        vendor: primaryVendor,
        paymentStatus: tx.payments[0]?.paymentStatus,
        refundInfo: tx.refundInfo,
      },
    };
  });
}

export async function fetchRetohubVendorSummary(dateRange?: DateRange) {
  const client = getRetohubVendorClient();

  const where: Record<string, unknown> = {};
  if (dateRange) {
    where.createdAt = { gte: dateRange.from, lte: dateRange.to };
  }

  const transactions = await client.partnerTransaction.findMany({
    where,
    include: { vendorTransactions: true },
  });

  let totalVolume = 0;
  const byStatus: Record<string, { count: number; amount: number }> = {};
  const byGateway: Record<string, { count: number; amount: number }> = {};
  const byPaymentMethod: Record<string, { count: number; amount: number }> = {};

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const tx of transactions as any[]) {
    const amount = tx.amount?.toNumber() ?? 0;
    const status = mapStatus(tx.status);
    const method = mapPaymentMethod(tx.paymentMethod);
    const gateway = mapVendorToGateway(tx.vendorTransactions[0]?.vendor ?? null);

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
