import { getRetohubApiClient } from "./clients";
import type { TimeMode } from "../types";

export interface WithdrawRow {
  id: number;
  userEmail: string | null;
  totalAmount: number;
  fee: number;
  netAmount: number;
  status: string;
  referenceNo: string | null;
  transferTransactionId: string | null;
  description: string | null;
  createdAt: Date;
  submittedToBankAt: Date | null;
  bankTransferConfirmedAt: Date | null;
  reportingDate: string;
}

export interface WithdrawFilter {
  dateRange?: { from: Date; to: Date };
  timeMode?: TimeMode;
  status?: string[];
  search?: string;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

export async function fetchRetohubWithdraws(
  filter?: WithdrawFilter,
): Promise<WithdrawRow[]> {
  const client = getRetohubApiClient();

  // user_wallettransaction.created_at is timestamptz (Django default) —
  // single AT TIME ZONE conversion, same pattern as other retohub-api queries.
  const mode = filter?.timeMode ?? "localbank";
  const reportDateExpr =
    mode === "utc"
      ? `DATE(w.created_at AT TIME ZONE 'UTC')`
      : mode === "local"
      ? `DATE(w.created_at AT TIME ZONE 'Asia/Bangkok')`
      : `DATE((w.created_at AT TIME ZONE 'Asia/Bangkok') + INTERVAL '60 minutes')`;

  let sql = `
    SELECT w.id,
           w.amount,
           w.total_amount,
           w.type,
           w.status,
           w.description,
           w.reference_no,
           w.transfer_transaction_id,
           w.created_at,
           w.submitted_to_bank_at,
           w.bank_transfer_confirmed_at,
           u.email AS user_email,
           ${reportDateExpr} AS reporting_date
    FROM user_wallettransaction w
    JOIN user_wallet wal ON wal.id = w.wallet_id
    JOIN user_user u ON u.id = wal.user_id
    WHERE w.type = 'withdraw'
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
    const statusList = filter.status.map((s) => `'${s.toLowerCase()}'`).join(",");
    sql += ` AND w.status IN (${statusList})`;
  }

  if (filter?.search) {
    sql += ` AND (u.email ILIKE $${paramIndex} OR w.reference_no ILIKE $${paramIndex} OR w.transfer_transaction_id ILIKE $${paramIndex})`;
    params.push(`%${filter.search}%`);
    paramIndex++;
  }

  sql += ` ORDER BY w.created_at DESC NULLS LAST, w.id DESC`;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(sql, ...params);

  return rows.map((r): WithdrawRow => {
    const total = Number(r.total_amount ?? 0);
    const net = Number(r.amount ?? 0);
    return {
      id: Number(r.id),
      userEmail: r.user_email ?? null,
      totalAmount: round2(total),
      fee: round2(total - net),
      netAmount: round2(net),
      status: r.status ?? "unknown",
      referenceNo: r.reference_no ?? null,
      transferTransactionId: r.transfer_transaction_id ?? null,
      description: r.description ?? null,
      createdAt: r.created_at ?? new Date(),
      submittedToBankAt: r.submitted_to_bank_at ?? null,
      bankTransferConfirmedAt: r.bank_transfer_confirmed_at ?? null,
      reportingDate:
        r.reporting_date instanceof Date
          ? r.reporting_date.toISOString().slice(0, 10)
          : String(r.reporting_date ?? ""),
    };
  });
}
