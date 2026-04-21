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
import { fetchGmoGatewaySummary } from "@/lib/db/gmo-gateway";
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

    const withdrawFilter: MonthlyWithdrawFilter = {
      timeMode: filter.timeMode,
      dateRange: filter.dateRange,
    };

    const [apiItems, vendorItems, withdraws, gatewaySummary] = await Promise.all([
      fetchSalesBreakdownItems(filter),
      fetchVendorSalesItems(filter),
      computeMonthlyWithdraws(withdrawFilter),
      fetchGmoGatewaySummary(filter.dateRange, filter.timeMode),
    ]);
    const items = [...apiItems, ...vendorItems];
    const partnerShares = loadPartnerSharesMap();
    const months = computeMonthlySummary(items, partnerShares);

    const gatewayPaid = gatewaySummary.byStatus.paid?.amount ?? 0;

    return NextResponse.json({ data: months, withdraws, gatewayPaid });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed to fetch monthly summary";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
