import { getAppClient } from "./clients";
import type { TimeMode } from "../types";

export type MemoTarget = "sale_gross" | "sale_payable" | "withdraw_payable" | "gateway_paid";

export const MEMO_TARGETS: MemoTarget[] = [
  "sale_gross",
  "sale_payable",
  "withdraw_payable",
  "gateway_paid",
];

export const MEMO_TARGET_LABELS: Record<MemoTarget, string> = {
  sale_gross: "Sale → Gross Received",
  sale_payable: "Sale → Seller A/P",
  withdraw_payable: "Withdraw → Period Seller A/P",
  gateway_paid: "Gateway → Paid",
};

export interface Memo {
  id: string;
  date: string;        // YYYY-MM-DD
  target: MemoTarget;
  amount: number;      // signed
  description: string;
  reference: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MemoFilter {
  from?: Date | string;
  to?: Date | string;
  target?: MemoTarget;
  search?: string;
}

function toDateStr(d: Date | string | undefined): string | undefined {
  if (!d) return undefined;
  return d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToMemo(r: any): Memo {
  return {
    id: String(r.id),
    date: r.date instanceof Date ? r.date.toISOString().slice(0, 10) : String(r.date).slice(0, 10),
    target: r.target as MemoTarget,
    amount: Number(r.amount ?? 0),
    description: r.description ?? "",
    reference: r.reference ?? null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
  };
}

export async function fetchMemos(filter?: MemoFilter): Promise<Memo[]> {
  const client = getAppClient();
  const params: unknown[] = [];
  let paramIdx = 1;
  let where = "1=1";
  if (filter?.from) {
    where += ` AND date >= $${paramIdx}::date`;
    params.push(toDateStr(filter.from));
    paramIdx++;
  }
  if (filter?.to) {
    where += ` AND date <= $${paramIdx}::date`;
    params.push(toDateStr(filter.to));
    paramIdx++;
  }
  if (filter?.target) {
    where += ` AND target = $${paramIdx}`;
    params.push(filter.target);
    paramIdx++;
  }
  if (filter?.search) {
    where += ` AND (description ILIKE $${paramIdx} OR reference ILIKE $${paramIdx})`;
    params.push(`%${filter.search}%`);
    paramIdx++;
  }
  const sql = `
    SELECT id, date, target, amount, description, reference, created_at, updated_at
    FROM memos
    WHERE ${where}
    ORDER BY date DESC, created_at DESC
  `;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(sql, ...params);
  return rows.map(rowToMemo);
}

export interface MemoInput {
  date: string;        // YYYY-MM-DD
  target: MemoTarget;
  amount: number;
  description: string;
  reference?: string | null;
}

export async function createMemo(input: MemoInput): Promise<Memo> {
  const client = getAppClient();
  const sql = `
    INSERT INTO memos (date, target, amount, description, reference, updated_at)
    VALUES ($1::date, $2, $3, $4, $5, NOW())
    RETURNING id, date, target, amount, description, reference, created_at, updated_at
  `;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(
    sql,
    input.date,
    input.target,
    input.amount,
    input.description,
    input.reference ?? null,
  );
  return rowToMemo(rows[0]);
}

export async function updateMemo(id: string, input: MemoInput): Promise<Memo | null> {
  const client = getAppClient();
  const sql = `
    UPDATE memos
       SET date = $2::date,
           target = $3,
           amount = $4,
           description = $5,
           reference = $6,
           updated_at = NOW()
     WHERE id = $1
    RETURNING id, date, target, amount, description, reference, created_at, updated_at
  `;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(
    sql,
    id,
    input.date,
    input.target,
    input.amount,
    input.description,
    input.reference ?? null,
  );
  return rows[0] ? rowToMemo(rows[0]) : null;
}

export async function deleteMemo(id: string): Promise<boolean> {
  const client = getAppClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(
    `DELETE FROM memos WHERE id = $1 RETURNING id`,
    id,
  );
  return rows.length > 0;
}

export interface MemoAdjustmentsResult {
  byTarget: Record<MemoTarget, number>;
  byMonthAndTarget: Record<string, Record<MemoTarget, number>>; // "YYYY-MM" → target → signed sum
}

function emptyTargetTotals(): Record<MemoTarget, number> {
  return { sale_gross: 0, sale_payable: 0, withdraw_payable: 0, gateway_paid: 0 };
}

/**
 * Aggregate memos in [from, to] into per-target and per-month totals.
 * Monthly bucketing uses the same Bangkok-banking-day rule as the
 * sales/withdraws reports when timeMode = "localbank" — but since `date`
 * is a calendar date column, we just take its YYYY-MM directly.
 */
export async function fetchMemoAdjustments(
  dateRange?: { from: Date | string; to: Date | string },
  // timeMode kept for parity with other fetchers — not currently used since
  // memo.date is a calendar date with no timezone component.
  _timeMode?: TimeMode,
): Promise<MemoAdjustmentsResult> {
  const memos = await fetchMemos({
    from: dateRange?.from,
    to: dateRange?.to,
  });
  const byTarget = emptyTargetTotals();
  const byMonthAndTarget: Record<string, Record<MemoTarget, number>> = {};
  for (const m of memos) {
    if (!MEMO_TARGETS.includes(m.target)) continue;
    byTarget[m.target] += m.amount;
    const month = m.date.slice(0, 7); // YYYY-MM
    if (!byMonthAndTarget[month]) byMonthAndTarget[month] = emptyTargetTotals();
    byMonthAndTarget[month][m.target] += m.amount;
  }
  return { byTarget, byMonthAndTarget };
}
