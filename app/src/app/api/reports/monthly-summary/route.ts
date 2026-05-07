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
import { fetchAccountsPayableSummary } from "@/lib/db/retohub-payables";
import { fetchMemoAdjustments } from "@/lib/db/app";
import { loadPartnerSharesMap } from "@/lib/partner-shares";
import { readPartnerMappings } from "@/lib/partner-mappings";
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

    const apPromise = filter.dateRange
      ? fetchAccountsPayableSummary(filter.dateRange.from, filter.dateRange.to, filter.timeMode)
      : Promise.resolve(null);

    const memoPromise = filter.dateRange
      ? fetchMemoAdjustments(filter.dateRange, filter.timeMode)
      : Promise.resolve({
          byTarget: { sale_gross: 0, sale_payable: 0, withdraw_payable: 0, gateway_paid: 0 },
          byMonthAndTarget: {},
        });

    const [apiItems, vendorItems, withdraws, gatewaySummary, ap, memoAdj] = await Promise.all([
      fetchSalesBreakdownItems(filter),
      fetchVendorSalesItems(filter),
      computeMonthlyWithdraws(withdrawFilter),
      fetchGmoGatewaySummary(filter.dateRange, filter.timeMode),
      apPromise,
      memoPromise,
    ]);
    const items = [...apiItems, ...vendorItems];
    const partnerShares = await loadPartnerSharesMap();
    const months = computeMonthlySummary(items, partnerShares);
    const partnerMappings = await readPartnerMappings();

    const gatewayPaid = gatewaySummary.byStatus.paid?.amount ?? 0;
    const openingBalance = ap?.openingBalance ?? 0;

    return NextResponse.json({
      data: months,
      withdraws,
      gatewayPaid,
      openingBalance,
      memoAdjustments: memoAdj.byMonthAndTarget,
      memoTotals: memoAdj.byTarget,
      partnerMappings,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed to fetch monthly summary";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
