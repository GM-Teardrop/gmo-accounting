import { NextRequest, NextResponse } from "next/server";
import { fetchRetohubVendorTransactions } from "@/lib/db/retohub-vendor";
import type { TransactionFilter, TransactionStatus, TimeMode } from "@/lib/types";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;

    const filter: TransactionFilter = {
      source: ["retohub-vendor"],
    };

    const mode = (searchParams.get("mode") ?? "localbank") as TimeMode;
    filter.timeMode = mode;

    const from = searchParams.get("from");
    const to = searchParams.get("to");
    if (from && to) {
      filter.dateRange = { from: new Date(from), to: new Date(to) };
    }

    const status = searchParams.getAll("status");
    if (status.length) filter.status = status as TransactionStatus[];

    const search = searchParams.get("search");
    if (search) filter.search = search;

    let transactions = await fetchRetohubVendorTransactions(filter);

    // Server-side vendor and method filters (so totals reflect all pages)
    const vendor = searchParams.getAll("vendor");
    if (vendor.length) transactions = transactions.filter((tx) => vendor.includes(tx.gateway));

    const method = searchParams.getAll("method");
    if (method.length) transactions = transactions.filter((tx) => method.includes(tx.paymentMethod));

    const totalAmount = transactions.reduce((sum, tx) => sum + tx.amount, 0);

    // Pagination
    const page = parseInt(searchParams.get("page") ?? "1", 10);
    const limit = parseInt(searchParams.get("limit") ?? "50", 10);
    const start = (page - 1) * limit;
    const paginated = transactions.slice(start, start + limit);

    return NextResponse.json({
      data: paginated,
      total: transactions.length,
      totalAmount,
      page,
      limit,
      totalPages: Math.ceil(transactions.length / limit),
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed to fetch retohub-vendor data";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
