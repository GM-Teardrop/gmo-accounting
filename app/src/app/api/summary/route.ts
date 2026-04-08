import { NextRequest, NextResponse } from "next/server";
import { fetchUnifiedSummary } from "@/lib/db/unified";
import type { DateRange, TimeMode } from "@/lib/types";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const mode = (searchParams.get("mode") ?? "localbank") as TimeMode;

    let dateRange: DateRange | undefined;
    if (from && to) {
      dateRange = { from: new Date(from), to: new Date(to) };
    }

    const summary = await fetchUnifiedSummary(dateRange, mode);
    return NextResponse.json(summary);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed to fetch summary";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
