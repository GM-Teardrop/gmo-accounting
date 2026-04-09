import { NextRequest, NextResponse } from "next/server";
import { fetchAllTransactions } from "@/lib/db/unified";
import type { TransactionFilter, TransactionSource, TransactionStatus, Gateway, PaymentMethod, TimeMode } from "@/lib/types";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;

    const filter: TransactionFilter = {};

    const mode = (searchParams.get("mode") ?? "localbank") as TimeMode;
    filter.timeMode = mode;

    const from = searchParams.get("from");
    const to = searchParams.get("to");
    if (from && to) {
      filter.dateRange = { from: new Date(from), to: new Date(to) };
    }

    const source = searchParams.getAll("source");
    if (source.length) filter.source = source as TransactionSource[];

    const status = searchParams.getAll("status");
    if (status.length) filter.status = status as TransactionStatus[];

    const gateway = searchParams.getAll("gateway");
    if (gateway.length) filter.gateway = gateway as Gateway[];

    const method = searchParams.getAll("method");
    if (method.length) filter.paymentMethod = method as PaymentMethod[];

    const service = searchParams.getAll("service");
    if (service.length) filter.service = service;

    const search = searchParams.get("search");
    if (search) filter.search = search;

    const { transactions, errors } = await fetchAllTransactions(filter);

    // Pagination
    const page = parseInt(searchParams.get("page") ?? "1", 10);
    const limit = parseInt(searchParams.get("limit") ?? "50", 10);
    const start = (page - 1) * limit;
    const paginated = transactions.slice(start, start + limit);

    const totalAmount = transactions.reduce((sum, tx) => sum + tx.amount, 0);

    return NextResponse.json({
      data: paginated,
      total: transactions.length,
      totalAmount,
      page,
      limit,
      totalPages: Math.ceil(transactions.length / limit),
      errors,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed to fetch transactions";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
