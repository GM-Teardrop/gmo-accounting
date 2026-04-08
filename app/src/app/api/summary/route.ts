import { NextRequest, NextResponse } from "next/server";
import { fetchUnifiedSummary } from "@/lib/db/unified";
import type { DateRange } from "@/lib/types";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    let dateRange: DateRange | undefined;
    if (from && to) {
      dateRange = { from: new Date(from), to: new Date(to) };
    }

    const summary = await fetchUnifiedSummary(dateRange);
    return NextResponse.json(summary);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed to fetch summary";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
