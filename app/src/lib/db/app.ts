import { getAppClient } from "./clients";
import type { UnifiedTransaction, TransactionFilter, DateRange } from "../types";

export async function fetchMemoTransactions(
  filter?: TransactionFilter
): Promise<UnifiedTransaction[]> {
  const client = getAppClient();

  const where: Record<string, unknown> = {};
  if (filter?.dateRange) {
    where.date = { gte: filter.dateRange.from, lte: filter.dateRange.to };
  }
  if (filter?.search) {
    where.OR = [
      { description: { contains: filter.search, mode: "insensitive" } },
      { reference: { contains: filter.search, mode: "insensitive" } },
      { category: { contains: filter.search, mode: "insensitive" } },
    ];
  }

  const memos = await client.memo.findMany({
    where,
    orderBy: { date: "desc" },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return memos.map((memo: any): UnifiedTransaction => ({
    id: `memo-${memo.id}`,
    source: "memo",
    paidDate: memo.date,
    createdAt: memo.createdAt ?? memo.date,
    amount: memo.amount.toNumber(),
    currency: "THB",
    status: "paid",
    type: memo.type === "WITHDRAWAL" ? "withdrawal" : "memo",
    paymentMethod: "manual",
    gateway: "manual",
    reference: memo.reference ?? memo.id,
    description: memo.description,
    metadata: {
      memoId: memo.id,
      category: memo.category,
      memoType: memo.type,
      attachment: memo.attachment,
      createdBy: memo.createdBy,
    },
  }));
}

export async function fetchMemoSummary(dateRange?: DateRange) {
  const client = getAppClient();

  const where: Record<string, unknown> = {};
  if (dateRange) {
    where.date = { gte: dateRange.from, lte: dateRange.to };
  }

  const memos = await client.memo.findMany({ where });

  let totalPayments = 0;
  let totalWithdrawals = 0;
  let totalAdjustments = 0;

  for (const memo of memos) {
    const amount = memo.amount.toNumber();
    switch (memo.type) {
      case "PAYMENT": totalPayments += amount; break;
      case "WITHDRAWAL": totalWithdrawals += amount; break;
      case "ADJUSTMENT": totalAdjustments += amount; break;
    }
  }

  return {
    totalCount: memos.length,
    totalPayments,
    totalWithdrawals,
    totalAdjustments,
    netImpact: totalPayments - totalWithdrawals + totalAdjustments,
  };
}
