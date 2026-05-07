"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useConfigCheck } from "@/lib/hooks/useConfigCheck";
import { ChevronDown, ChevronRight, Download } from "lucide-react";
import { DateRangePicker, getDefaultRange } from "../../date-range-picker";
import { type TimeMode } from "@/lib/date-utils";
import { exportToExcel, dateRangeSlug, type ExcelSheet } from "@/lib/excel-export";

interface SummaryType {
  type: string;
  gmv: number;
  commission: number;
  sellerPayout: number;
  itemCount: number;
  partnerSharePercent: number;
  partnerShare: number;
  platformRevenue: number;
}

interface SummaryCategory {
  category: string;
  gmv: number;
  commission: number;
  sellerPayout: number;
  itemCount: number;
  partnerShare: number;
  platformRevenue: number;
  types: SummaryType[];
}

interface SummaryProject {
  project: string;
  gmv: number;
  commission: number;
  partnerSharePercent: number;
  partnerSharePercents: number[];
  partnerShare: number;
  platformRevenue: number;
  sellerPayout: number;
  itemCount: number;
  categories: SummaryCategory[];
}

interface MonthRow {
  month: string;
  gmv: number;
  commission: number;
  paymentFees: number;
  partnerShare: number;
  platformRevenue: number;
  sellerPayout: number;
  grossReceived: number;
  itemCount: number;
  projects: SummaryProject[];
}

interface WithdrawMonthRow {
  month: string;
  gross: number;
  net: number;
  fee: number;
  count: number;
}

type MemoTarget = "sale_gross" | "sale_payable" | "withdraw_payable" | "gateway_paid";
type MemoTargetTotals = Record<MemoTarget, number>;

const EMPTY_MEMO_TOTALS: MemoTargetTotals = {
  sale_gross: 0,
  sale_payable: 0,
  withdraw_payable: 0,
  gateway_paid: 0,
};

type PartnerMappingSourceType = "project" | "withdraw_gross";

interface PartnerMapping {
  id: string;
  partnerName: string;
  sourceType: PartnerMappingSourceType;
  sourceValue: string | null;
  sortOrder: number;
}

interface ApiResponse {
  data: MonthRow[];
  withdraws?: WithdrawMonthRow[];
  gatewayPaid?: number;
  openingBalance?: number;
  memoAdjustments?: Record<string, MemoTargetTotals>; // YYYY-MM → target totals
  memoTotals?: MemoTargetTotals;
  partnerMappings?: PartnerMapping[];
  error?: string;
}

const CATEGORY_COLORS: Record<string, string> = {
  escrow: "bg-purple-900/50 text-purple-300",
  "3rd-party": "bg-orange-900/50 text-orange-300",
  other: "bg-gray-700/50 text-gray-400",
};

// Per-withdraw fee split (THB): each withdraw is treated as 8 baht to
// the 3rd-party processor + 1 baht of platform fee income.
const THIRD_PARTY_FEE_PER_TX = 8;
const PLATFORM_FEE_INCOME_PER_TX = 1;

function formatAmount(n: number): string {
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatMonth(m: string): string {
  const [year, month] = m.split("-");
  const date = new Date(Number(year), Number(month) - 1);
  return date.toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

export default function MonthlySummaryPage() {
  useConfigCheck();

  const [data, setData] = useState<MonthRow[]>([]);
  const [withdraws, setWithdraws] = useState<WithdrawMonthRow[]>([]);
  const [gatewayPaid, setGatewayPaid] = useState(0);
  const [openingBalance, setOpeningBalance] = useState(0);
  const [memoAdjustments, setMemoAdjustments] = useState<Record<string, MemoTargetTotals>>({});
  const [memoTotals, setMemoTotals] = useState<MemoTargetTotals>(EMPTY_MEMO_TOTALS);
  const [partnerMappings, setPartnerMappings] = useState<PartnerMapping[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Expanded state: month → expanded, month:category → expanded
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  // Date range + time mode
  const defaultRange = useRef(getDefaultRange());
  const [dateFrom, setDateFrom] = useState(defaultRange.current.from);
  const [dateTo, setDateTo] = useState(defaultRange.current.to);
  const [timeMode, setTimeMode] = useState<TimeMode>("localbank");

  function handleRangeChange(from: string, to: string, mode: TimeMode) {
    setDateFrom(from);
    setDateTo(to);
    setTimeMode(mode);
  }

  const fetchData = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set("from", dateFrom);
    params.set("to", dateTo);
    params.set("mode", timeMode);
    params.append("status", "paid");

    fetch(`/api/reports/monthly-summary?${params}`)
      .then((r) => r.json())
      .then((res: ApiResponse) => {
        if (res.error) {
          setError(res.error);
        } else {
          setData(res.data);
          setWithdraws(res.withdraws ?? []);
          setGatewayPaid(res.gatewayPaid ?? 0);
          setOpeningBalance(res.openingBalance ?? 0);
          setMemoAdjustments(res.memoAdjustments ?? {});
          setMemoTotals(res.memoTotals ?? EMPTY_MEMO_TOTALS);
          setPartnerMappings(res.partnerMappings ?? []);
          setError(null);
          // Auto-expand all months
          const keys = new Set<string>();
          for (const row of res.data) {
            keys.add(row.month);
          }
          setExpanded(keys);
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [dateFrom, dateTo, timeMode]);

  useEffect(() => { fetchData(); }, [fetchData]);

  function toggleExpand(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }

  // Grand totals
  const totals = data.reduce(
    (acc, row) => ({
      gmv: acc.gmv + row.gmv,
      commission: acc.commission + row.commission,
      paymentFees: acc.paymentFees + row.paymentFees,
      partnerShare: acc.partnerShare + row.partnerShare,
      platformRevenue: acc.platformRevenue + row.platformRevenue,
      sellerPayout: acc.sellerPayout + row.sellerPayout,
      grossReceived: acc.grossReceived + row.grossReceived,
      itemCount: acc.itemCount + row.itemCount,
    }),
    { gmv: 0, commission: 0, paymentFees: 0, partnerShare: 0, platformRevenue: 0, sellerPayout: 0, grossReceived: 0, itemCount: 0 }
  );

  // Withdraw totals
  const withdrawTotals = withdraws.reduce(
    (acc, row) => ({
      gross: acc.gross + row.gross,
      net: acc.net + row.net,
      fee: acc.fee + row.fee,
      count: acc.count + row.count,
    }),
    { gross: 0, net: 0, fee: 0, count: 0 },
  );

  // Per-month memo adjustment lookup (defaults to empty totals)
  function memoFor(month: string): MemoTargetTotals {
    return memoAdjustments[month] ?? EMPTY_MEMO_TOTALS;
  }

  // Per-month seller payable lookup (for the Withdraws table) — sales side, +
  // any sale_payable memo adjustment (so the "what we owe per month" figure
  // honors manual corrections).
  const payableByMonth = new Map<string, number>(
    data.map((row) => [row.month, row.sellerPayout + memoFor(row.month).sale_payable]),
  );
  // Adjustment for withdraw months not present in `data` — those still need
  // their sale_payable bump applied.
  for (const [month, t] of Object.entries(memoAdjustments)) {
    if (!payableByMonth.has(month) && t.sale_payable) {
      payableByMonth.set(month, t.sale_payable);
    }
  }

  // Period Seller A/P shown in the Withdraws table = payable + withdraw_payable
  // memo adjustment for that month.
  function withdrawPayableForMonth(month: string): number {
    return (payableByMonth.get(month) ?? 0) + memoFor(month).withdraw_payable;
  }
  const withdrawPayableTotal = withdraws.reduce(
    (sum, row) => sum + withdrawPayableForMonth(row.month),
    0,
  );

  // Per-month running A/P balance — walk the union of sales+withdraws+memo months
  // so a sales-only month between two withdraw months still affects the next
  // withdraw row's opening balance. Sign convention matches Retohub Withdraws:
  //   closing = opening − sellerPayout + net + fee
  const apByMonth = new Map<string, { opening: number; closing: number }>();
  {
    const allMonths = new Set<string>();
    data.forEach((d) => allMonths.add(d.month));
    withdraws.forEach((w) => allMonths.add(w.month));
    Object.keys(memoAdjustments).forEach((m) => allMonths.add(m));
    const sorted = [...allMonths].sort();
    let running = openingBalance;
    for (const month of sorted) {
      const opening = running;
      // sellerPayout already includes sale_payable memo adjustment (via payableByMonth).
      const sellerPayout = payableByMonth.get(month) ?? 0;
      const wd = withdraws.find((w) => w.month === month);
      const net = wd?.net ?? 0;
      const fee = wd?.fee ?? 0;
      const closing = opening - sellerPayout + net + fee;
      apByMonth.set(month, { opening, closing });
      running = closing;
    }
  }
  // Period closing = opening − all sales payable (incl. sale_payable memos) + Σ net + Σ fee.
  const totalSalesPayout = data.reduce((s, d) => s + d.sellerPayout, 0) + memoTotals.sale_payable;
  const periodClosingBalance =
    openingBalance - totalSalesPayout + withdrawTotals.net + withdrawTotals.fee;

  // Per-project partnerShare totals across the visible period. Driven by
  // partner_mappings (Settings → Partner Mappings). Each mapping row attaches
  // a source (a project's Partner Share, or the period's withdraws gross) to
  // a partner; the Summary section groups by partner.
  const projectPartnerShareTotals = new Map<string, number>();
  for (const row of data) {
    for (const p of row.projects) {
      projectPartnerShareTotals.set(
        p.project,
        (projectPartnerShareTotals.get(p.project) ?? 0) + p.partnerShare,
      );
    }
  }

  // Memo-adjusted totals used by Sales table, Reconciliation panel, and Export.
  const adjustedGrossReceived = totals.grossReceived + memoTotals.sale_gross;
  const adjustedSellerPayout = totals.sellerPayout + memoTotals.sale_payable;
  const adjustedGatewayPaid = gatewayPaid + memoTotals.gateway_paid;
  const hasMemoAdjustments =
    memoTotals.sale_gross !== 0 ||
    memoTotals.sale_payable !== 0 ||
    memoTotals.withdraw_payable !== 0 ||
    memoTotals.gateway_paid !== 0;

  // Summary section items — shared by the on-page table render and the Excel
  // export. SumRow is a discriminated union with header rows that span the
  // partner sub-groups and standard amount rows for everything else.
  type SumRow =
    | { kind: "row"; label: string; amount: number; bold?: boolean; doubleUnderline?: boolean; solidUnderline?: boolean; indent?: boolean; amountColor?: string }
    | { kind: "header"; label: string; amount?: number };

  const summaryItems: SumRow[] = (() => {
    const partnerOrder: string[] = [];
    const partnerRows = new Map<string, PartnerMapping[]>();
    for (const m of partnerMappings) {
      if (!partnerRows.has(m.partnerName)) {
        partnerOrder.push(m.partnerName);
        partnerRows.set(m.partnerName, []);
      }
      partnerRows.get(m.partnerName)!.push(m);
    }
    for (const list of partnerRows.values()) {
      list.sort((a, b) => a.sortOrder - b.sortOrder);
    }

    function amountForMapping(m: PartnerMapping): number {
      if (m.sourceType === "withdraw_gross") return withdrawTotals.gross;
      if (m.sourceType === "project") {
        return projectPartnerShareTotals.get(m.sourceValue ?? "") ?? 0;
      }
      return 0;
    }
    function labelForMapping(m: PartnerMapping): string {
      if (m.sourceType === "withdraw_gross") return `> ${m.partnerName}: withdraw request`;
      return `> ${m.partnerName}: ${m.sourceValue ?? ""} (Partner Share)`;
    }

    const partnerTotals: Record<string, number> = {};
    let allPartnerTotal = 0;
    for (const partner of partnerOrder) {
      const sum = (partnerRows.get(partner) ?? []).reduce((s, m) => s + amountForMapping(m), 0);
      partnerTotals[partner] = sum;
      allPartnerTotal += sum;
    }

    const gmoAP = adjustedSellerPayout - withdrawTotals.gross;
    const gmoNetIncome = adjustedGrossReceived - allPartnerTotal - gmoAP;

    const items: SumRow[] = [
      { kind: "row", label: "เงินเข้า GMO ทั้งหมด", amount: adjustedGrossReceived, bold: true, doubleUnderline: true },
      { kind: "row", label: "รายได้ตาม Project GMO", amount: totals.gmv, indent: true },
      { kind: "row", label: "ค่า payment fee GMO", amount: totals.paymentFees, indent: true, solidUnderline: true },
    ];
    partnerOrder.forEach((partner, partnerIdx) => {
      const isLastPartner = partnerIdx === partnerOrder.length - 1;
      items.push({ kind: "header", label: `GMO > ${partner}`, amount: partnerTotals[partner] });
      const list = partnerRows.get(partner) ?? [];
      list.forEach((m, j) => {
        const isLastInPartner = j === list.length - 1;
        items.push({
          kind: "row",
          label: labelForMapping(m),
          amount: amountForMapping(m),
          indent: true,
          solidUnderline: isLastPartner && isLastInPartner,
        });
      });
    });
    items.push(
      { kind: "row", label: "GMO A/P", amount: gmoAP, bold: true, amountColor: gmoAP > 0 ? "text-amber-300" : "text-emerald-400" },
      { kind: "row", label: "GMO net income", amount: gmoNetIncome, bold: true, doubleUnderline: true },
    );
    return items;
  })();

  async function handleExport() {
    // Tailwind → Excel ARGB (Excel-readable on white background)
    const AMBER_ARGB = "FFD97706";    // amber-600
    const EMERALD_ARGB = "FF059669";  // emerald-600

    const sheets: ExcelSheet[] = [];

    // 0) Summary — same shape as the on-screen Summary table. Styling matches
    //    the rest of the workbook: sub-group totals + the headline rows use
    //    `highlightRows` (bold + light-yellow fill, same as TOTAL rows on
    //    Withdraws/Sales). Color accent is applied **only to the amount cell**
    //    (col 1) via `cellFontColors`, mirroring the on-screen UI where the
    //    label stays default-colored and only the number is amber/emerald.
    {
      const sumRows: ExcelSheet["rows"] = [["Label", "Amount"]];
      const highlightRowIdxs: number[] = [];
      const boldRowIdxs: number[] = [];
      const cellFontColors: Record<number, Record<number, string>> = {};
      const borderBottomRowIdxs: number[] = [];
      const doubleBorderBottomRowIdxs: number[] = [];
      const setAmountColor = (rowIdx: number, argb: string) => {
        cellFontColors[rowIdx] = { ...(cellFontColors[rowIdx] ?? {}), 1: argb };
      };
      summaryItems.forEach((it) => {
        const indent = it.kind === "row" && it.indent ? "    " : "";
        const label = `${indent}${it.label}`;
        const amount = it.kind === "header" ? (it.amount ?? 0) : it.amount;
        const rowIdx = sumRows.length;
        sumRows.push([label, amount]);
        if (it.kind === "header") {
          highlightRowIdxs.push(rowIdx);
          setAmountColor(rowIdx, AMBER_ARGB);
        } else if (it.bold) {
          if (it.amountColor === "text-amber-300") {
            boldRowIdxs.push(rowIdx);
            setAmountColor(rowIdx, AMBER_ARGB);
          } else if (it.amountColor === "text-emerald-400") {
            boldRowIdxs.push(rowIdx);
            setAmountColor(rowIdx, EMERALD_ARGB);
          } else {
            // Headline row (row 1) and GMO net income — TOTAL-style highlight.
            highlightRowIdxs.push(rowIdx);
            setAmountColor(rowIdx, EMERALD_ARGB);
          }
        }
        if (it.kind === "row" && it.solidUnderline) borderBottomRowIdxs.push(rowIdx);
        if (it.kind === "row" && it.doubleUnderline) doubleBorderBottomRowIdxs.push(rowIdx);
      });
      sheets.push({
        name: "Summary",
        hasHeader: true,
        columnWidths: [56, 20],
        rows: sumRows,
        boldRows: boldRowIdxs,
        highlightRows: highlightRowIdxs,
        cellFontColors,
        borderBottomRows: borderBottomRowIdxs,
        doubleBorderBottomRows: doubleBorderBottomRowIdxs,
      });
    }

    // 1) Reconciliation — divider between sections + highlight Difference rows.
    // Values include memo adjustments to match the on-screen panel.
    const salesDiff = adjustedGrossReceived - adjustedGatewayPaid;
    const payableDiff = withdrawPayableTotal - adjustedSellerPayout;
    sheets.push({
      name: "Reconciliation",
      hasHeader: true,
      columnWidths: [50, 36, 18],
      rows: [
        ["Section", "Label", "Amount"],
        ["Sales Received vs Payment Gateway", "Sales Gross Received", adjustedGrossReceived],
        ["Sales Received vs Payment Gateway", "Payment Gateway (paid)", adjustedGatewayPaid],
        ["Sales Received vs Payment Gateway", "Difference", salesDiff],
        ["Withdraws Period Seller A/P vs Sales Seller A/P", "Withdraws → Period Seller A/P", withdrawPayableTotal],
        ["Withdraws Period Seller A/P vs Sales Seller A/P", "Sales → Seller A/P", adjustedSellerPayout],
        ["Withdraws Period Seller A/P vs Sales Seller A/P", "Difference", payableDiff],
      ],
      borderBottomRows: [3],   // underline after section 1's Difference
      highlightRows: [3, 6],   // bold + yellow fill on both Difference rows
    });

    // 2) Withdraws — orange/green columns + bold/highlight TOTAL row
    const withdrawRows: ExcelSheet["rows"] = [[
      "Period", "Opening A/P", "Period Seller A/P", "Gross", "Net to Bank",
      "3rd Party Fee", "Platform Fee Income", "Closing A/P", "Count",
    ]];
    for (const row of withdraws) {
      const ap = apByMonth.get(row.month);
      withdrawRows.push([
        formatMonth(row.month),
        ap?.opening ?? 0,
        withdrawPayableForMonth(row.month),
        row.gross,
        row.net,
        THIRD_PARTY_FEE_PER_TX * row.count,
        PLATFORM_FEE_INCOME_PER_TX * row.count,
        ap?.closing ?? 0,
        row.count,
      ]);
    }
    let withdrawsTotalIdx = -1;
    if (withdraws.length > 1) {
      withdrawsTotalIdx = withdrawRows.length;
      withdrawRows.push([
        "Total",
        openingBalance,
        withdrawPayableTotal,
        withdrawTotals.gross,
        withdrawTotals.net,
        THIRD_PARTY_FEE_PER_TX * withdrawTotals.count,
        PLATFORM_FEE_INCOME_PER_TX * withdrawTotals.count,
        periodClosingBalance,
        withdrawTotals.count,
      ]);
    }
    sheets.push({
      name: "Withdraws",
      hasHeader: true,
      rows: withdrawRows,
      columnWidths: [14, 14, 18, 14, 14, 14, 18, 14, 8],
      columnStyles: {
        5: { font: { color: AMBER_ARGB } },   // 3rd Party Fee
        6: { font: { color: EMERALD_ARGB } }, // Platform Fee Income
      },
      ...(withdrawsTotalIdx >= 0
        ? { highlightRows: [withdrawsTotalIdx], borderBottomRows: [withdrawsTotalIdx - 1] }
        : {}),
    });

    // 3) Sales — drop the Level column; convey hierarchy with bold rows + dividers
    //    Color the Partner Share + Platform Revenue columns to match the report.
    const salesRows: ExcelSheet["rows"] = [[
      "Period", "Project", "Category", "Type", "Gross Received", "GMV",
      "Commission", "Payment Fees", "Partner Share %", "Partner Share",
      "Platform Revenue", "Seller A/P", "Transactions",
    ]];
    const monthRowIdxs: number[] = [];   // bold + double-border-bottom (subtotal lines)
    const projectRowIdxs: number[] = []; // single border-bottom (separates projects)

    for (const m of data) {
      const mMemo = memoFor(m.month);
      monthRowIdxs.push(salesRows.length);
      salesRows.push([
        formatMonth(m.month), "", "", "",
        m.grossReceived + mMemo.sale_gross, m.gmv, m.commission, m.paymentFees,
        "", m.partnerShare, m.platformRevenue, m.sellerPayout + mMemo.sale_payable, m.itemCount,
      ]);
      for (const p of m.projects) {
        projectRowIdxs.push(salesRows.length);
        salesRows.push([
          "", p.project, "", "",
          "", p.gmv, p.commission, "",
          "", p.partnerShare, p.platformRevenue, p.sellerPayout, p.itemCount,
        ]);
        for (const c of p.categories) {
          salesRows.push([
            "", "", c.category, "",
            "", c.gmv, c.commission, "",
            "", c.partnerShare, c.platformRevenue, c.sellerPayout, c.itemCount,
          ]);
          for (const t of c.types) {
            salesRows.push([
              "", "", "", t.type,
              "", t.gmv, t.commission, "",
              t.partnerSharePercent, t.partnerShare, t.platformRevenue, t.sellerPayout, t.itemCount,
            ]);
          }
        }
      }
    }

    let salesTotalIdx = -1;
    if (data.length > 1) {
      salesTotalIdx = salesRows.length;
      salesRows.push([
        "TOTAL", "", "", "",
        adjustedGrossReceived, totals.gmv, totals.commission, totals.paymentFees,
        "", totals.partnerShare, totals.platformRevenue, adjustedSellerPayout, totals.itemCount,
      ]);
    }

    sheets.push({
      name: "Sales",
      hasHeader: true,
      rows: salesRows,
      columnWidths: [14, 22, 14, 14, 14, 14, 14, 14, 12, 14, 16, 14, 12],
      boldRows: [...monthRowIdxs, ...projectRowIdxs],
      doubleBorderBottomRows: monthRowIdxs,  // double line under each month total
      borderBottomRows: projectRowIdxs,      // single line separates projects
      ...(salesTotalIdx >= 0 ? { highlightRows: [salesTotalIdx] } : {}),
      columnStyles: {
        9: { font: { color: AMBER_ARGB } },    // Partner Share
        10: { font: { color: EMERALD_ARGB } }, // Platform Revenue
      },
    });

    // 4) Memos — fetch the memo list for the date range so the export shows
    //    every adjustment that fed into the totals above.
    if (hasMemoAdjustments) {
      try {
        const params = new URLSearchParams({ from: dateFrom, to: dateTo });
        const res = await fetch(`/api/memos?${params}`);
        const body = await res.json();
        const memos: Array<{ date: string; target: string; amount: number; description: string; reference: string | null }> =
          body?.data ?? [];
        const memoLabels: Record<string, string> = {
          sale_gross: "Sale → Gross Received",
          sale_payable: "Sale → Seller A/P",
          withdraw_payable: "Withdraw → Period Seller A/P",
          gateway_paid: "Gateway → Paid",
        };
        const memoRows: ExcelSheet["rows"] = [["Date", "Target", "Amount", "Description", "Reference"]];
        for (const m of memos) {
          memoRows.push([m.date, memoLabels[m.target] ?? m.target, m.amount, m.description, m.reference ?? ""]);
        }
        // Per-target totals row at the bottom for quick reading.
        memoRows.push([
          "TOTAL", "",
          memoTotals.sale_gross + memoTotals.sale_payable + memoTotals.withdraw_payable + memoTotals.gateway_paid,
          `sale_gross ${formatAmount(memoTotals.sale_gross)} · sale_payable ${formatAmount(memoTotals.sale_payable)} · withdraw_payable ${formatAmount(memoTotals.withdraw_payable)} · gateway_paid ${formatAmount(memoTotals.gateway_paid)}`,
          "",
        ]);
        sheets.push({
          name: "Memos",
          hasHeader: true,
          rows: memoRows,
          columnWidths: [14, 32, 14, 56, 22],
          highlightRows: memoRows.length > 1 ? [memoRows.length - 1] : [],
        });
      } catch {
        // Silent fail — exporting the rest of the workbook is more useful than blocking.
      }
    }

    await exportToExcel(`monthly-summary-${dateRangeSlug(dateFrom, dateTo)}`, sheets);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl font-bold">Monthly Summary</h1>
        <div className="flex items-center gap-3">
          <button
            onClick={handleExport}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm rounded transition-colors"
            title="Export to Excel"
          >
            <Download size={14} />
            Export
          </button>
          <DateRangePicker onRangeChange={handleRangeChange} />
        </div>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-700 text-red-300 px-4 py-3 rounded-lg mb-4">
          {error}
        </div>
      )}

      {/* Summary */}
      <h2 className="text-lg font-semibold text-gray-200 mb-3">Summary</h2>
      <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden mb-8 max-w-3xl">
        <table className="w-full text-sm">
          <tbody>
            {summaryItems.map((it, i, arr) => {
                const isLast = i === arr.length - 1;
                const next = arr[i + 1];
                if (it.kind === "header") {
                  return (
                    <tr key={`h-${i}`} className="bg-gray-800/40 font-bold">
                      <td className="px-4 py-3 text-gray-200">
                        {it.label}
                      </td>
                      <td className="pl-4 pr-4 py-3 text-right tabular-nums text-amber-300">
                        {it.amount !== undefined ? formatAmount(it.amount) : ""}
                      </td>
                    </tr>
                  );
                }
                const borderCls = it.doubleUnderline
                  ? "border-b-4 border-double border-gray-600"
                  : it.solidUnderline
                  ? "border-b border-gray-600"
                  : !isLast && next?.kind === "row"
                  ? "border-b border-gray-800/50"
                  : "";
                const rowClass = `${it.bold ? "font-bold" : ""} ${borderCls}`.trim();
                const labelClass = it.bold ? "text-gray-100" : "text-gray-300";
                const amountClass = it.amountColor
                  ? `${it.amountColor} font-medium`
                  : it.bold
                  ? "text-emerald-400"
                  : "text-gray-100 font-medium";
                const labelPadLeft = it.indent ? "pl-10" : "px-4";
                const amountPadRight = it.indent ? "pr-10" : "pr-4";
                return (
                  <tr key={it.label} className={rowClass}>
                    <td className={`${labelPadLeft} pr-4 py-3 ${labelClass}`}>{it.label}</td>
                    <td className={`pl-4 ${amountPadRight} py-3 text-right tabular-nums ${amountClass}`}>
                      {formatAmount(it.amount)}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>

      {/* Reconciliation */}
      {(() => {
        const salesDiff = adjustedGrossReceived - adjustedGatewayPaid;
        const payableDiff = withdrawPayableTotal - adjustedSellerPayout;
        const ok = (n: number) => Math.abs(n) < 0.01;
        const diffClass = (n: number) =>
          ok(n) ? "text-emerald-400" : "text-amber-300";

        return (
          <>
            <div className="flex items-center gap-3 mb-3">
              <h2 className="text-lg font-semibold text-gray-200">Reconciliation</h2>
              {hasMemoAdjustments && (
                <span
                  className="text-xs px-2 py-0.5 rounded bg-amber-900/30 border border-amber-800/60 text-amber-300"
                  title={`Memo adjustments — sale_gross: ${formatAmount(memoTotals.sale_gross)}, sale_payable: ${formatAmount(memoTotals.sale_payable)}, withdraw_payable: ${formatAmount(memoTotals.withdraw_payable)}, gateway_paid: ${formatAmount(memoTotals.gateway_paid)}`}
                >
                  Memo adjustments applied
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
              {/* Sales vs Payment Gateway */}
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-xs uppercase tracking-wide text-gray-400 mb-3">
                  Sales Received vs Payment Gateway
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-300">Sales Gross Received</span>
                    <span className="font-mono text-gray-100">{loading ? "—" : formatAmount(adjustedGrossReceived)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-300">Payment Gateway (paid)</span>
                    <span className="font-mono text-gray-100">{loading ? "—" : formatAmount(adjustedGatewayPaid)}</span>
                  </div>
                  <div className="border-t border-gray-800 pt-2 flex justify-between">
                    <span className="text-gray-400">Difference</span>
                    <span className={`font-mono font-medium ${diffClass(salesDiff)}`}>
                      {loading ? "—" : `${formatAmount(salesDiff)} ${ok(salesDiff) ? "✓" : "⚠"}`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Withdraws Period Seller A/P vs Sales Seller A/P */}
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-xs uppercase tracking-wide text-gray-400 mb-3">
                  Withdraws Period Seller A/P vs Sales Seller A/P
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-300">Withdraws → Period Seller A/P</span>
                    <span className="font-mono text-gray-100">{loading ? "—" : formatAmount(withdrawPayableTotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-300">Sales → Seller A/P</span>
                    <span className="font-mono text-gray-100">{loading ? "—" : formatAmount(adjustedSellerPayout)}</span>
                  </div>
                  <div className="border-t border-gray-800 pt-2 flex justify-between">
                    <span className="text-gray-400">Difference</span>
                    <span className={`font-mono font-medium ${diffClass(payableDiff)}`}>
                      {loading ? "—" : `${formatAmount(payableDiff)} ${ok(payableDiff) ? "✓" : "⚠"}`}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </>
        );
      })()}

      {/* Withdraws table */}
      <h2 className="text-lg font-semibold text-gray-200 mb-3">Withdraws</h2>
      <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden mb-8">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800 text-gray-400 text-left">
                <th className="px-4 py-3 font-medium w-64">Period</th>
                <th className="px-4 py-3 font-medium text-right">Opening A/P</th>
                <th className="px-4 py-3 font-medium text-right">Period Seller A/P</th>
                <th className="px-4 py-3 font-medium text-right">Gross</th>
                <th className="px-4 py-3 font-medium text-right">Net to Bank</th>
                <th className="px-4 py-3 font-medium text-right">3rd Party Fee</th>
                <th className="px-4 py-3 font-medium text-right">Platform Fee Income</th>
                <th className="px-4 py-3 font-medium text-right">Closing A/P</th>
                <th className="px-4 py-3 font-medium text-right">Count</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 2 }).map((_, i) => (
                  <tr key={i} className="border-b border-gray-800/50">
                    {Array.from({ length: 9 }).map((_, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-gray-800 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : withdraws.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-gray-500">
                    No withdraws in range
                  </td>
                </tr>
              ) : (
                <>
                  {withdraws.map((row) => {
                    const payable = withdrawPayableForMonth(row.month);
                    const thirdPartyFee = THIRD_PARTY_FEE_PER_TX * row.count;
                    const platformFee = PLATFORM_FEE_INCOME_PER_TX * row.count;
                    const ap = apByMonth.get(row.month);
                    return (
                      <tr key={row.month} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                        <td className="px-4 py-3 font-medium text-gray-100">{formatMonth(row.month)}</td>
                        <td className="px-4 py-3 text-right font-mono text-gray-300">{formatAmount(ap?.opening ?? 0)}</td>
                        <td className="px-4 py-3 text-right font-mono text-gray-200">{payable > 0 ? formatAmount(payable) : "—"}</td>
                        <td className="px-4 py-3 text-right font-mono text-gray-200">{formatAmount(row.gross)}</td>
                        <td className="px-4 py-3 text-right font-mono text-gray-300">{formatAmount(row.net)}</td>
                        <td className="px-4 py-3 text-right font-mono text-amber-300/80">{formatAmount(thirdPartyFee)}</td>
                        <td className="px-4 py-3 text-right font-mono text-emerald-300">{formatAmount(platformFee)}</td>
                        <td className="px-4 py-3 text-right font-mono text-gray-100 font-medium">{formatAmount(ap?.closing ?? 0)}</td>
                        <td className="px-4 py-3 text-right text-gray-300">{row.count.toLocaleString()}</td>
                      </tr>
                    );
                  })}
                  {withdraws.length > 1 && (
                    <tr className="border-t-2 border-gray-700 bg-gray-800/50">
                      <td className="px-4 py-3 font-bold text-gray-100">Total</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-gray-200">{formatAmount(openingBalance)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-gray-100">{withdrawPayableTotal > 0 ? formatAmount(withdrawPayableTotal) : "—"}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-gray-100">{formatAmount(withdrawTotals.gross)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-gray-200">{formatAmount(withdrawTotals.net)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-amber-300/80">{formatAmount(THIRD_PARTY_FEE_PER_TX * withdrawTotals.count)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-300">{formatAmount(PLATFORM_FEE_INCOME_PER_TX * withdrawTotals.count)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-gray-100">{formatAmount(periodClosingBalance)}</td>
                      <td className="px-4 py-3 text-right font-bold text-gray-300">{withdrawTotals.count.toLocaleString()}</td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sales table */}
      <h2 className="text-lg font-semibold text-gray-200 mb-3">Sales</h2>
      <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800 text-gray-400 text-left">
                <th className="px-4 py-3 font-medium w-64">Period</th>
                <th className="px-4 py-3 font-medium text-right">Gross Received</th>
                <th className="px-4 py-3 font-medium text-right">GMV</th>
                <th className="px-4 py-3 font-medium text-right">Commission</th>
                <th className="px-4 py-3 font-medium text-right">Payment Fees</th>
                <th className="px-4 py-3 font-medium text-right">Partner Share</th>
                <th className="px-4 py-3 font-medium text-right">Platform Revenue</th>
                <th className="px-4 py-3 font-medium text-right">Seller A/P</th>
                <th className="px-4 py-3 font-medium text-right">Transactions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <tr key={i} className="border-b border-gray-800/50">
                    {Array.from({ length: 9 }).map((_, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-gray-800 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-gray-500">
                    No data found
                  </td>
                </tr>
              ) : (
                <>
                  {data.map((row) => {
                    const monthExpanded = expanded.has(row.month);
                    const memo = memoFor(row.month);
                    const grossWithMemo = row.grossReceived + memo.sale_gross;
                    const sellerPayoutWithMemo = row.sellerPayout + memo.sale_payable;
                    return (
                      <Fragment key={row.month}>
                        {/* Month row */}
                        <tr
                          className="border-b border-gray-800 bg-gray-800/30 cursor-pointer hover:bg-gray-800/50"
                          onClick={() => toggleExpand(row.month)}
                        >
                          <td className="px-4 py-3 font-medium text-gray-100">
                            <span className="inline-flex items-center gap-2">
                              {monthExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                              {formatMonth(row.month)}
                              {(memo.sale_gross !== 0 || memo.sale_payable !== 0) && (
                                <span
                                  className="text-[10px] text-amber-400/80"
                                  title={`Memo: sale_gross ${formatAmount(memo.sale_gross)}, sale_payable ${formatAmount(memo.sale_payable)}`}
                                >
                                  ✎
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-medium text-gray-100">{formatAmount(grossWithMemo)}</td>
                          <td className="px-4 py-3 text-right font-mono text-gray-200">{formatAmount(row.gmv)}</td>
                          <td className="px-4 py-3 text-right font-mono text-gray-300">{formatAmount(row.commission)}</td>
                          <td className="px-4 py-3 text-right font-mono text-gray-300">{formatAmount(row.paymentFees)}</td>
                          <td className="px-4 py-3 text-right font-mono text-amber-300">{row.partnerShare > 0 ? formatAmount(row.partnerShare) : "—"}</td>
                          <td className="px-4 py-3 text-right font-mono text-emerald-300">{formatAmount(row.platformRevenue)}</td>
                          <td className="px-4 py-3 text-right font-mono text-gray-200">{formatAmount(sellerPayoutWithMemo)}</td>
                          <td className="px-4 py-3 text-right text-gray-300">{row.itemCount.toLocaleString()}</td>
                        </tr>

                        {/* Project rows */}
                        {monthExpanded && row.projects.map((proj) => {
                          const projKey = `${row.month}:${proj.project}`;
                          const projExpanded = expanded.has(projKey);
                          return (
                            <Fragment key={projKey}>
                              <tr
                                className="border-b border-gray-800/30 cursor-pointer hover:bg-gray-800/20"
                                onClick={() => toggleExpand(projKey)}
                              >
                                <td className="pl-10 pr-4 py-2.5 font-medium text-gray-200">
                                  <span className="inline-flex items-center gap-2">
                                    {projExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                                    {proj.project}
                                    {proj.partnerSharePercents && proj.partnerSharePercents.length > 0 && (
                                      <span className="text-amber-400/80 text-xs font-normal">
                                        ({proj.partnerSharePercents.join("%, ")}% share)
                                      </span>
                                    )}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5"></td>
                                <td className="px-4 py-2.5 text-right font-mono text-gray-300">{formatAmount(proj.gmv)}</td>
                                <td className="px-4 py-2.5 text-right font-mono text-gray-400">{formatAmount(proj.commission)}</td>
                                <td className="px-4 py-2.5"></td>
                                <td className="px-4 py-2.5 text-right font-mono text-amber-400/80">
                                  {proj.partnerShare > 0 ? formatAmount(proj.partnerShare) : "—"}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono text-emerald-300/80">{formatAmount(proj.platformRevenue)}</td>
                                <td className="px-4 py-2.5 text-right font-mono text-gray-400">{formatAmount(proj.sellerPayout)}</td>
                                <td className="px-4 py-2.5 text-right text-gray-400">{proj.itemCount.toLocaleString()}</td>
                              </tr>

                              {/* Category rows */}
                              {projExpanded && proj.categories.map((cat) => {
                                const catKey = `${projKey}:${cat.category}`;
                                const catExpanded = expanded.has(catKey);
                                return (
                                  <Fragment key={catKey}>
                                    <tr
                                      className="border-b border-gray-800/20 cursor-pointer hover:bg-gray-800/10"
                                      onClick={() => toggleExpand(catKey)}
                                    >
                                      <td className="pl-16 pr-4 py-2">
                                        <span className="inline-flex items-center gap-2">
                                          {catExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                                          <span className={`px-2 py-0.5 rounded text-xs ${CATEGORY_COLORS[cat.category] ?? "bg-gray-700 text-gray-300"}`}>
                                            {cat.category}
                                          </span>
                                        </span>
                                      </td>
                                      <td className="px-4 py-2"></td>
                                      <td className="px-4 py-2 text-right font-mono text-gray-400 text-xs">{formatAmount(cat.gmv)}</td>
                                      <td className="px-4 py-2 text-right font-mono text-gray-500 text-xs">{formatAmount(cat.commission)}</td>
                                      <td className="px-4 py-2"></td>
                                      <td className="px-4 py-2 text-right font-mono text-amber-400/80 text-xs">{cat.partnerShare > 0 ? formatAmount(cat.partnerShare) : "—"}</td>
                                      <td className="px-4 py-2 text-right font-mono text-emerald-400/70 text-xs">{formatAmount(cat.platformRevenue)}</td>
                                      <td className="px-4 py-2 text-right font-mono text-gray-500 text-xs">{formatAmount(cat.sellerPayout)}</td>
                                      <td className="px-4 py-2 text-right text-gray-500 text-xs">{cat.itemCount.toLocaleString()}</td>
                                    </tr>

                                    {/* Type rows */}
                                    {catExpanded && cat.types.map((t) => (
                                      <tr key={`${catKey}:${t.type}`} className="border-b border-gray-800/10">
                                        <td className="pl-24 pr-4 py-1.5 text-gray-600 text-xs">
                                          <span className="inline-flex items-center gap-1.5">
                                            {t.type}
                                            {t.partnerSharePercent > 0 && (
                                              <span className="text-amber-400/70 text-[10px]">({t.partnerSharePercent}% share)</span>
                                            )}
                                          </span>
                                        </td>
                                        <td className="px-4 py-1.5"></td>
                                        <td className="px-4 py-1.5 text-right font-mono text-gray-600 text-xs">{formatAmount(t.gmv)}</td>
                                        <td className="px-4 py-1.5 text-right font-mono text-gray-600 text-xs">{formatAmount(t.commission)}</td>
                                        <td className="px-4 py-1.5"></td>
                                        <td className="px-4 py-1.5 text-right font-mono text-amber-400/70 text-xs">
                                          {t.partnerShare > 0 ? formatAmount(t.partnerShare) : "—"}
                                        </td>
                                        <td className="px-4 py-1.5 text-right font-mono text-emerald-400/60 text-xs">
                                          {formatAmount(t.platformRevenue)}
                                        </td>
                                        <td className="px-4 py-1.5 text-right font-mono text-gray-600 text-xs">
                                          {t.sellerPayout > 0 ? formatAmount(t.sellerPayout) : "—"}
                                        </td>
                                        <td className="px-4 py-1.5 text-right text-gray-600 text-xs">{t.itemCount.toLocaleString()}</td>
                                      </tr>
                                    ))}
                                  </Fragment>
                                );
                              })}
                            </Fragment>
                          );
                        })}
                      </Fragment>
                    );
                  })}

                  {/* Grand total row */}
                  {data.length > 1 && (
                    <tr className="border-t-2 border-gray-700 bg-gray-800/50">
                      <td className="px-4 py-3 font-bold text-gray-100">Total</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-gray-100">{formatAmount(adjustedGrossReceived)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-gray-200">{formatAmount(totals.gmv)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-gray-300">{formatAmount(totals.commission)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-gray-300">{formatAmount(totals.paymentFees)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-amber-300">{totals.partnerShare > 0 ? formatAmount(totals.partnerShare) : "—"}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-300">{formatAmount(totals.platformRevenue)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-gray-200">{formatAmount(adjustedSellerPayout)}</td>
                      <td className="px-4 py-3 text-right font-bold text-gray-300">{totals.itemCount.toLocaleString()}</td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}

// Need Fragment for JSX
import { Fragment } from "react";
