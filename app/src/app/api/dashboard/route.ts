import { NextRequest, NextResponse } from "next/server";
import { buildDashboardPayload } from "@/lib/db/dashboard";
import type { TimeMode } from "@/lib/types";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const fromStr = searchParams.get("from");
    const toStr = searchParams.get("to");
    const mode = (searchParams.get("mode") ?? "local") as TimeMode;

    if (!fromStr || !toStr) {
      return NextResponse.json({ error: "from and to are required" }, { status: 400 });
    }
    const from = new Date(fromStr);
    const to = new Date(toStr);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      return NextResponse.json({ error: "invalid date" }, { status: 400 });
    }

    const payload = await buildDashboardPayload({ from, to, timeMode: mode });
    return NextResponse.json(payload);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed to build dashboard";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
