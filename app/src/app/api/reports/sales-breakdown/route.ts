import { NextRequest, NextResponse } from "next/server";
import {
  fetchSalesBreakdownItems,
  computeSalesBreakdownSummary,
  type SalesBreakdownFilter,
} from "@/lib/db/retohub-api-items";
import type { TimeMode } from "@/lib/types";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;

    const filter: SalesBreakdownFilter = {};

    filter.timeMode = (searchParams.get("mode") ?? "localbank") as TimeMode;

    const from = searchParams.get("from");
    const to = searchParams.get("to");
    if (from && to) {
      filter.dateRange = { from: new Date(from), to: new Date(to) };
    }

    const status = searchParams.getAll("status");
    if (status.length) filter.paymentStatus = status;

    const itemType = searchParams.getAll("itemType");
    if (itemType.length) filter.itemTypes = itemType;

    const search = searchParams.get("search");
    if (search) filter.search = search;

    let items = await fetchSalesBreakdownItems(filter);

    // Server-side category filter (after fetch, since category is derived)
    const category = searchParams.getAll("category");
    if (category.length) items = items.filter((i) => category.includes(i.category));

    const summary = computeSalesBreakdownSummary(items);

    // Pagination
    const page = parseInt(searchParams.get("page") ?? "1", 10);
    const limit = parseInt(searchParams.get("limit") ?? "50", 10);
    const start = (page - 1) * limit;
    const paginated = items.slice(start, start + limit);

    return NextResponse.json({
      data: paginated,
      summary,
      total: items.length,
      page,
      limit,
      totalPages: Math.ceil(items.length / limit),
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed to fetch sales breakdown data";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
