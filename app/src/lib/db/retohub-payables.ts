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
 * Sum of successful withdraw payouts (`amount`, the net paid out to sellers)
 * in [from, to]. Open lower bound if `from` is omitted.
 */
export async function fetchWithdrawSuccessSum(opts: SumOpts): Promise<number> {
  const client = getRetohubApiClient();
  const mode = opts.timeMode ?? "localbank";
  const expr = reportDateExpr("w.created_at", mode);

  const params: unknown[] = [];
  let paramIdx = 1;
  let where = `w.type = 'withdraw' AND w.status = 'success'`;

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
 * Sum of withdraw fee income (`total_amount − amount`) on successful withdraws
 * in [from, to]. Falls back to 0 fee per row if the older schema lacks
 * `total_amount` (in which case there's effectively no recorded fee).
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
  let where = `w.type = 'withdraw' AND w.status = 'success'`;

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
 * range. "Closing" is cumulative-from-beginning up to `to`, the metric the
 * user wants to see prominently.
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
    cumulativeWithdrawsPaid,
    cumulativeWithdrawFeeIncome,
    periodSellerPayout,
    periodWithdrawsPaid,
    periodWithdrawFeeIncome,
    openingPayout,
    openingWithdraws,
  ] = await Promise.all([
    fetchSellerPayoutSum({ to, timeMode }),
    fetchWithdrawSuccessSum({ to, timeMode }),
    fetchWithdrawFeeSum({ to, timeMode }),
    fetchSellerPayoutSum({ from, to, timeMode }),
    fetchWithdrawSuccessSum({ from, to, timeMode }),
    fetchWithdrawFeeSum({ from, to, timeMode }),
    fetchSellerPayoutSum({ to: dayBefore, timeMode }),
    fetchWithdrawSuccessSum({ to: dayBefore, timeMode }),
  ]);

  return {
    openingBalance: round2(openingPayout - openingWithdraws),
    periodSellerPayout: round2(periodSellerPayout),
    periodWithdrawsPaid: round2(periodWithdrawsPaid),
    periodWithdrawFeeIncome: round2(periodWithdrawFeeIncome),
    closingBalance: round2(cumulativeSellerPayout - cumulativeWithdrawsPaid),
    cumulativeSellerPayout: round2(cumulativeSellerPayout),
    cumulativeWithdrawsPaid: round2(cumulativeWithdrawsPaid),
    cumulativeWithdrawFeeIncome: round2(cumulativeWithdrawFeeIncome),
  };
}
