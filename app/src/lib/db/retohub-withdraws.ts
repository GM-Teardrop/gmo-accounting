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

// Cache of which optional columns exist in user_wallettransaction on the
// live DB — the schema drifts between migration levels, so we probe once.
let _columnsCache: Set<string> | null = null;

async function getWalletTxColumns(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: any,
): Promise<Set<string>> {
  if (_columnsCache) return _columnsCache;
  const rows: Array<{ column_name: string }> = await client.$queryRawUnsafe(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'user_wallettransaction'`,
  );
  _columnsCache = new Set(rows.map((r) => r.column_name));
  return _columnsCache;
}

function colOrNull(cols: Set<string>, name: string, cast: string): string {
  return cols.has(name) ? `w.${name}` : `NULL::${cast}`;
}

export async function fetchRetohubWithdraws(
  filter?: WithdrawFilter,
): Promise<WithdrawRow[]> {
  const client = getRetohubApiClient();

  const cols = await getWalletTxColumns(client);

  // user_wallettransaction.created_at is timestamptz (Django default) —
  // single AT TIME ZONE conversion, same pattern as other retohub-api queries.
  const mode = filter?.timeMode ?? "localbank";
  const reportDateExpr =
    mode === "utc"
      ? `DATE(w.created_at AT TIME ZONE 'UTC')`
      : mode === "local"
      ? `DATE(w.created_at AT TIME ZONE 'Asia/Bangkok')`
      : `DATE((w.created_at AT TIME ZONE 'Asia/Bangkok') + INTERVAL '60 minutes')`;

  // total_amount was added in migration 0044; if absent fall back to amount.
  const totalAmountExpr = cols.has("total_amount") ? `w.total_amount` : `w.amount`;
  const referenceNoExpr = colOrNull(cols, "reference_no", "text");
  const transferTxIdExpr = colOrNull(cols, "transfer_transaction_id", "text");
  const descriptionExpr = colOrNull(cols, "description", "text");
  const submittedExpr = colOrNull(cols, "submitted_to_bank_at", "timestamptz");
  const confirmedExpr = colOrNull(cols, "bank_transfer_confirmed_at", "timestamptz");

  // Search is limited to whichever columns exist.
  const searchExprs: string[] = ["u.email ILIKE $PARAM"];
  if (cols.has("reference_no")) searchExprs.push("w.reference_no ILIKE $PARAM");
  if (cols.has("transfer_transaction_id")) searchExprs.push("w.transfer_transaction_id ILIKE $PARAM");

  let sql = `
    SELECT w.id,
           w.amount,
           ${totalAmountExpr} AS total_amount,
           w.type,
           w.status,
           ${descriptionExpr} AS description,
           ${referenceNoExpr} AS reference_no,
           ${transferTxIdExpr} AS transfer_transaction_id,
           w.created_at,
           ${submittedExpr} AS submitted_to_bank_at,
           ${confirmedExpr} AS bank_transfer_confirmed_at,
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
    const rendered = searchExprs.map((e) => e.replace("$PARAM", `$${paramIndex}`)).join(" OR ");
    sql += ` AND (${rendered})`;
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

export interface MonthlyWithdrawRow {
  month: string; // YYYY-MM
  gross: number;
  net: number;
  fee: number;
  count: number;
}

export interface MonthlyWithdrawFilter {
  dateRange?: { from: Date; to: Date };
  timeMode?: TimeMode;
}

/**
 * Monthly aggregation of withdraw transactions for the Monthly Summary
 * report. Returns one row per month in [from, to]. All statuses included
 * (wallet is decremented at creation; no refund code exists).
 *
 * `gross` uses `total_amount` when the column exists (migration 0044+),
 * otherwise falls back to `amount`. Fee is the difference.
 */
export async function computeMonthlyWithdraws(
  filter?: MonthlyWithdrawFilter,
): Promise<MonthlyWithdrawRow[]> {
  const client = getRetohubApiClient();
  const cols = await getWalletTxColumns(client);
  const hasTotal = cols.has("total_amount");

  const mode = filter?.timeMode ?? "localbank";
  const reportDateExpr =
    mode === "utc"
      ? `DATE(w.created_at AT TIME ZONE 'UTC')`
      : mode === "local"
      ? `DATE(w.created_at AT TIME ZONE 'Asia/Bangkok')`
      : `DATE((w.created_at AT TIME ZONE 'Asia/Bangkok') + INTERVAL '60 minutes')`;

  // total_amount falls back to w.amount on pre-0044 schemas (fee = 0 then)
  const grossExpr = hasTotal ? "w.total_amount" : "w.amount";
  const feeExpr = hasTotal ? "(w.total_amount - w.amount)" : "0";

  const params: unknown[] = [];
  let paramIdx = 1;
  let where = `w.type = 'withdraw'`;

  if (filter?.dateRange) {
    const fromStr = filter.dateRange.from instanceof Date
      ? filter.dateRange.from.toISOString().slice(0, 10)
      : String(filter.dateRange.from);
    const toStr = filter.dateRange.to instanceof Date
      ? filter.dateRange.to.toISOString().slice(0, 10)
      : String(filter.dateRange.to);
    where += ` AND ${reportDateExpr} >= $${paramIdx}::date AND ${reportDateExpr} <= $${paramIdx + 1}::date`;
    params.push(fromStr, toStr);
    paramIdx += 2;
  }

  const sql = `
    SELECT
      TO_CHAR(DATE_TRUNC('month', ${reportDateExpr}), 'YYYY-MM') AS month,
      COUNT(*)::int AS tx_count,
      COALESCE(SUM(${grossExpr}), 0) AS gross,
      COALESCE(SUM(w.amount), 0) AS net,
      COALESCE(SUM(${feeExpr}), 0) AS fee
    FROM user_wallettransaction w
    WHERE ${where}
    GROUP BY month
    ORDER BY month
  `;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(sql, ...params);

  return rows.map((r): MonthlyWithdrawRow => ({
    month: String(r.month ?? ""),
    gross: round2(Number(r.gross ?? 0)),
    net: round2(Number(r.net ?? 0)),
    fee: round2(Number(r.fee ?? 0)),
    count: Number(r.tx_count ?? 0),
  }));
}
