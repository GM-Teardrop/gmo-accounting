import { getRetohubApiClient } from "./clients";
import type { TimeMode } from "../types";

// Escrow item types whose base_amount is owed to the seller (3rd-party = 0).
// Mirrors ESCROW_TYPES in retohub-api-items.ts.
const ESCROW_TYPE_LIST = "'express','middleman','rav','dbsync'";

interface SumOpts {
  from?: Date | string;
  to: Date | string;
  timeMode?: TimeMode;
}

function reportDateExpr(alias: string, mode: TimeMode): string {
  // retohub-api timestamps are timestamptz — single AT TIME ZONE conversion.
  if (mode === "utc") return `DATE(${alias} AT TIME ZONE 'UTC')`;
  if (mode === "local") return `DATE(${alias} AT TIME ZONE 'Asia/Bangkok')`;
  return `DATE((${alias} AT TIME ZONE 'Asia/Bangkok') + INTERVAL '60 minutes')`;
}

function toDateStr(d: Date | string): string {
  return d instanceof Date ? d.toISOString().slice(0, 10) : String(d);
}

/**
 * Sum of seller payout (escrow `base_amount`) on paid payments in
 * [from, to]. If `from` is omitted, the lower bound is open (cumulative).
 */
export async function fetchSellerPayoutSum(opts: SumOpts): Promise<number> {
  const client = getRetohubApiClient();
  const mode = opts.timeMode ?? "localbank";
  const expr = reportDateExpr("COALESCE(p.paid_date, p.created_at)", mode);

  const params: unknown[] = [];
  let paramIdx = 1;
  let where = `p.status = 'paid' AND ti.type IN (${ESCROW_TYPE_LIST})`;

  if (opts.from) {
    where += ` AND ${expr} >= $${paramIdx}::date`;
    params.push(toDateStr(opts.from));
    paramIdx++;
  }
  where += ` AND ${expr} <= $${paramIdx}::date`;
  params.push(toDateStr(opts.to));

  const sql = `
    SELECT COALESCE(SUM(ti.base_amount), 0) AS total
    FROM account_v2_transactionitem ti
    JOIN account_v2_transaction t ON t.id = ti.transaction_id
    JOIN account_v2_payment p ON p.id = t.payment_id
    WHERE ${where}
  `;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(sql, ...params);
  return Number(rows[0]?.total ?? 0);
}

/**
 * Sum of withdraw NET (`amount`) in [from, to] — the cash actually paid
 * to the bank per withdraw. All statuses included, same rationale as
 * `fetchWithdrawGrossSum`.
 */
export async function fetchWithdrawNetSum(opts: SumOpts): Promise<number> {
  const client = getRetohubApiClient();
  const mode = opts.timeMode ?? "localbank";
  const expr = reportDateExpr("w.created_at", mode);

  const params: unknown[] = [];
  let paramIdx = 1;
  let where = `w.type = 'withdraw'`;

  if (opts.from) {
    where += ` AND ${expr} >= $${paramIdx}::date`;
    params.push(toDateStr(opts.from));
    paramIdx++;
  }
  where += ` AND ${expr} <= $${paramIdx}::date`;
  params.push(toDateStr(opts.to));

  const sql = `
    SELECT COALESCE(SUM(w.amount), 0) AS total
    FROM user_wallettransaction w
    WHERE ${where}
  `;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(sql, ...params);
  return Number(rows[0]?.total ?? 0);
}

/**
 * Sum of withdraw GROSS (`total_amount`) in [from, to], across every
 * withdraw row regardless of status. The user's wallet balance is
 * decremented by `total_amount` the moment a withdraw is created
 * (`user/serializers/serializer_user_rating.py` line 223), and no
 * refund/reversal code exists in the codebase — so every withdraw row
 * represents a real reduction of the seller's owed balance (= A/P).
 *
 * Falls back to summing `amount` when `total_amount` column is absent
 * (pre-migration 0044 schemas).
 */
export async function fetchWithdrawGrossSum(opts: SumOpts): Promise<number> {
  const client = getRetohubApiClient();
  const mode = opts.timeMode ?? "localbank";
  const expr = reportDateExpr("w.created_at", mode);

  // Probe column existence so DBs below migration 0044 don't error.
  const colRows: Array<{ column_name: string }> = await client.$queryRawUnsafe(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'user_wallettransaction' AND column_name = 'total_amount'`,
  );
  const hasTotal = colRows.length > 0;
  const amountExpr = hasTotal ? "w.total_amount" : "w.amount";

  const params: unknown[] = [];
  let paramIdx = 1;
  let where = `w.type = 'withdraw'`;

  if (opts.from) {
    where += ` AND ${expr} >= $${paramIdx}::date`;
    params.push(toDateStr(opts.from));
    paramIdx++;
  }
  where += ` AND ${expr} <= $${paramIdx}::date`;
  params.push(toDateStr(opts.to));

  const sql = `
    SELECT COALESCE(SUM(${amountExpr}), 0) AS total
    FROM user_wallettransaction w
    WHERE ${where}
  `;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(sql, ...params);
  return Number(rows[0]?.total ?? 0);
}

/**
 * Sum of withdraw fee income (`total_amount − amount`) across every
 * withdraw row in [from, to], regardless of status. The platform records
 * the fee via `BusinessTransactionWithdrawFee` at creation time (same
 * atomic block as the wallet debit), and no reversal code exists, so the
 * fee is earned immediately per row.
 *
 * Returns 0 if the `total_amount` column doesn't exist (pre-0044).
 */
export async function fetchWithdrawFeeSum(opts: SumOpts): Promise<number> {
  const client = getRetohubApiClient();
  const mode = opts.timeMode ?? "localbank";
  const expr = reportDateExpr("w.created_at", mode);

  // Probe column existence so DBs below migration 0044 don't error.
  const colRows: Array<{ column_name: string }> = await client.$queryRawUnsafe(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'user_wallettransaction' AND column_name = 'total_amount'`,
  );
  const hasTotal = colRows.length > 0;
  if (!hasTotal) return 0;

  const params: unknown[] = [];
  let paramIdx = 1;
  let where = `w.type = 'withdraw'`;

  if (opts.from) {
    where += ` AND ${expr} >= $${paramIdx}::date`;
    params.push(toDateStr(opts.from));
    paramIdx++;
  }
  where += ` AND ${expr} <= $${paramIdx}::date`;
  params.push(toDateStr(opts.to));

  const sql = `
    SELECT COALESCE(SUM(w.total_amount - w.amount), 0) AS total
    FROM user_wallettransaction w
    WHERE ${where}
  `;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(sql, ...params);
  return Number(rows[0]?.total ?? 0);
}

export interface AccountsPayableSummary {
  openingBalance: number;
  periodSellerPayout: number;
  periodWithdrawsPaid: number;
  periodWithdrawFeeIncome: number;
  closingBalance: number;
  cumulativeSellerPayout: number;
  cumulativeWithdrawsPaid: number;
  cumulativeWithdrawFeeIncome: number;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * Compute opening / period / closing accounts-payable numbers for the given
 * range.
 *
 * Balance formula (raw, used for opening + closing cards):
 *   balance = sellerPayout_cumulative − withdrawsGross_cumulative
 *
 *   Balance uses GROSS (`total_amount`) because that's the actual wallet
 *   decrement per withdraw — includes the fee portion that became platform
 *   income.
 *
 * Reconciliation across the four period cards:
 *   closing = opening + periodSellerPayout − periodWithdrawsNet − periodWithdrawFee
 *
 *   where periodWithdrawsNet + periodWithdrawFee = periodWithdrawsGross,
 *   so this is mathematically equivalent to the raw
 *   `closing − opening = periodSellerPayout − periodWithdrawsGross`.
 *
 *   Splitting gross into net + fee lets the four visible cards literally
 *   sum to the closing balance when displayed with
 *   (+payout) (−net) (−fee), which is the view the user reports.
 */
export async function fetchAccountsPayableSummary(
  from: Date | string,
  to: Date | string,
  timeMode: TimeMode,
): Promise<AccountsPayableSummary> {
  // Opening balance = everything before `from` (yesterday relative to from).
  const fromDate = from instanceof Date ? from : new Date(from);
  const dayBefore = new Date(fromDate);
  dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);

  const [
    cumulativeSellerPayout,
    cumulativeWithdrawsGross,
    cumulativeWithdrawFeeIncome,
    periodSellerPayout,
    periodWithdrawsNet,
    periodWithdrawFeeIncome,
    openingPayout,
    openingWithdrawsGross,
  ] = await Promise.all([
    fetchSellerPayoutSum({ to, timeMode }),
    fetchWithdrawGrossSum({ to, timeMode }),
    fetchWithdrawFeeSum({ to, timeMode }),
    fetchSellerPayoutSum({ from, to, timeMode }),
    fetchWithdrawNetSum({ from, to, timeMode }),
    fetchWithdrawFeeSum({ from, to, timeMode }),
    fetchSellerPayoutSum({ to: dayBefore, timeMode }),
    fetchWithdrawGrossSum({ to: dayBefore, timeMode }),
  ]);

  return {
    openingBalance: round2(openingPayout - openingWithdrawsGross),
    periodSellerPayout: round2(periodSellerPayout),
    periodWithdrawsPaid: round2(periodWithdrawsNet),
    periodWithdrawFeeIncome: round2(periodWithdrawFeeIncome),
    closingBalance: round2(cumulativeSellerPayout - cumulativeWithdrawsGross),
    cumulativeSellerPayout: round2(cumulativeSellerPayout),
    cumulativeWithdrawsPaid: round2(cumulativeWithdrawsGross),
    cumulativeWithdrawFeeIncome: round2(cumulativeWithdrawFeeIncome),
  };
}
