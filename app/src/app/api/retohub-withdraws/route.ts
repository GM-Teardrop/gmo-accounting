import { NextRequest, NextResponse } from "next/server";
import { fetchRetohubWithdraws, type WithdrawFilter } from "@/lib/db/retohub-withdraws";
import { fetchAccountsPayableSummary } from "@/lib/db/retohub-payables";
import type { TimeMode } from "@/lib/types";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;

    const filter: WithdrawFilter = {};

    filter.timeMode = (searchParams.get("mode") ?? "localbank") as TimeMode;

    const from = searchParams.get("from");
    const to = searchParams.get("to");
    if (from && to) {
      filter.dateRange = { from: new Date(from), to: new Date(to) };
    }

    const status = searchParams.getAll("status");
    if (status.length) filter.status = status;

    const search = searchParams.get("search");
    if (search) filter.search = search;

    const rows = await fetchRetohubWithdraws(filter);

    const page = parseInt(searchParams.get("page") ?? "1", 10);
    const limit = parseInt(searchParams.get("limit") ?? "50", 10);
    const start = (page - 1) * limit;
    const paginated = rows.slice(start, start + limit);

    const round2 = (n: number) => Math.round(n * 100) / 100;
    const totalAmount = round2(rows.reduce((s, r) => s + r.totalAmount, 0));
    const totalFee = round2(rows.reduce((s, r) => s + r.fee, 0));
    const totalNet = round2(rows.reduce((s, r) => s + r.netAmount, 0));

    // Accounts payable: only meaningful when a date range is set, since the
    // closing balance is the cumulative seller-payout − successful-withdraws
    // up to the end of the range.
    const accountsPayable = filter.dateRange
      ? await fetchAccountsPayableSummary(
          filter.dateRange.from,
          filter.dateRange.to,
          filter.timeMode ?? "localbank",
        )
      : null;

    return NextResponse.json({
      data: paginated,
      total: rows.length,
      totalAmount,
      totalFee,
      totalNet,
      accountsPayable,
      page,
      limit,
      totalPages: Math.ceil(rows.length / limit),
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed to fetch withdraws";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
