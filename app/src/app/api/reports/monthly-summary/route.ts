import { NextRequest, NextResponse } from "next/server";
import {
  fetchSalesBreakdownItems,
  computeMonthlySummary,
  type SalesBreakdownFilter,
} from "@/lib/db/retohub-api-items";
import {
  computeMonthlyWithdraws,
  type MonthlyWithdrawFilter,
} from "@/lib/db/retohub-withdraws";
import { fetchVendorSalesItems } from "@/lib/db/retohub-vendor-items";
import { loadPartnerSharesMap } from "@/lib/partner-shares";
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

    // Default to paid only
    const status = searchParams.getAll("status");
    filter.paymentStatus = status.length ? status : ["paid"];

    const [apiItems, vendorItems] = await Promise.all([
      fetchSalesBreakdownItems(filter),
      fetchVendorSalesItems(filter),
    ]);
    const items = [...apiItems, ...vendorItems];
    const partnerShares = loadPartnerSharesMap();
    const months = computeMonthlySummary(items, partnerShares);

    const withdrawFilter: MonthlyWithdrawFilter = {
      timeMode: filter.timeMode,
      dateRange: filter.dateRange,
    };
    const withdraws = await computeMonthlyWithdraws(withdrawFilter);

    return NextResponse.json({ data: months, withdraws });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed to fetch monthly summary";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
