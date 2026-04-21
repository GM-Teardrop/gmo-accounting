"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useConfigCheck } from "@/lib/hooks/useConfigCheck";
import { Search, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { DateRangePicker, getDefaultRange } from "../../date-range-picker";
import { type TimeMode } from "@/lib/date-utils";
import { exportToExcel, dateRangeSlug, type ExcelSheet } from "@/lib/excel-export";

interface SalesItem {
  id: number;
  type: string;
  category: string;
  baseAmount: number;
  retoFee: number;
  gmv: number;
  commission: number;
  sellerPayout: number;
  quantity: number;
  itemStatus: string;
  itemDisplayId: string | null;
  transactionId: number;
  transactionDisplayId: string | null;
  txStatus: string;
  paymentId: number;
  paymentDisplayId: string | null;
  paymentStatus: string;
  paymentType: string | null;
  paymentFee: number;
  paymentFeeDiscount: number;
  paidDate: string | null;
  createdAt: string;
  reportingDate: string;
}

interface Summary {
  grossReceived: number;
  gmv: number;
  totalCommission: number;
  totalPaymentFees: number;
  platformRevenue: number;
  sellerPayout: number;
  itemCount: number;
}

interface ApiResponse {
  data: SalesItem[];
  summary: Summary;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  error?: string;
}

const STATUS_COLORS: Record<string, string> = {
  paid: "bg-emerald-900/50 text-emerald-300",
  pending: "bg-yellow-900/50 text-yellow-300",
  canceled: "bg-red-900/50 text-red-300",
};

const ITEM_STATUS_COLORS: Record<string, string> = {
  waiting: "bg-yellow-900/50 text-yellow-300",
  delivery: "bg-blue-900/50 text-blue-300",
  sent: "bg-cyan-900/50 text-cyan-300",
  received: "bg-emerald-900/50 text-emerald-300",
  cancelByBuyer: "bg-red-900/50 text-red-300",
  cancelBySeller: "bg-red-900/50 text-red-300",
};

const CATEGORY_COLORS: Record<string, string> = {
  escrow: "bg-purple-900/50 text-purple-300",
  direct: "bg-teal-900/50 text-teal-300",
  "3rd-party": "bg-orange-900/50 text-orange-300",
  other: "bg-gray-700/50 text-gray-400",
};

const ALL_ITEM_TYPES = ["express", "middleman", "rav", "kabasakal", "wepay", "uid", "dbsync"];
const ALL_CATEGORIES = ["escrow", "3rd-party"];

function formatAmount(n: number): string {
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function SalesBreakdownPage() {
  useConfigCheck();

  const [data, setData] = useState<SalesItem[]>([]);
  const [summary, setSummary] = useState<Summary>({ grossReceived: 0, gmv: 0, totalCommission: 0, totalPaymentFees: 0, platformRevenue: 0, sellerPayout: 0, itemCount: 0 });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string[]>(["paid"]);
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [itemTypeFilter, setItemTypeFilter] = useState<string[]>([]);
  const [limit] = useState(50);

  // Date range + time mode
  const defaultRange = useRef(getDefaultRange());
  const [dateFrom, setDateFrom] = useState(defaultRange.current.from);
  const [dateTo, setDateTo] = useState(defaultRange.current.to);
  const [timeMode, setTimeMode] = useState<TimeMode>("localbank");

  function handleRangeChange(from: string, to: string, mode: TimeMode) {
    setDateFrom(from);
    setDateTo(to);
    setTimeMode(mode);
    setPage(1);
  }

  const fetchData = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", String(limit));
    params.set("from", dateFrom);
    params.set("to", dateTo);
    params.set("mode", timeMode);
    if (search) params.set("search", search);
    statusFilter.forEach((s) => params.append("status", s));
    categoryFilter.forEach((c) => params.append("category", c));
    itemTypeFilter.forEach((t) => params.append("itemType", t));

    fetch(`/api/reports/sales-breakdown?${params}`)
      .then((r) => r.json())
      .then((res: ApiResponse) => {
        if (res.error) {
          setError(res.error);
        } else {
          setData(res.data);
          setSummary(res.summary);
          setTotal(res.total);
          setTotalPages(res.totalPages);
          setError(null);
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [page, limit, search, statusFilter, categoryFilter, itemTypeFilter, dateFrom, dateTo, timeMode]);

  useEffect(() => { fetchData(); }, [fetchData]);

  function toggleFilter(arr: string[], val: string, setter: (v: string[]) => void) {
    setter(arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val]);
    setPage(1);
  }

  const [exporting, setExporting] = useState(false);

  async function handleExport() {
    setExporting(true);
    try {
      // Re-fetch with a huge limit so we get every filtered item, not just the current page.
      const params = new URLSearchParams();
      params.set("page", "1");
      params.set("limit", "100000");
      params.set("from", dateFrom);
      params.set("to", dateTo);
      params.set("mode", timeMode);
      if (search) params.set("search", search);
      statusFilter.forEach((s) => params.append("status", s));
      categoryFilter.forEach((c) => params.append("category", c));
      itemTypeFilter.forEach((t) => params.append("itemType", t));

      const res = await fetch(`/api/reports/sales-breakdown?${params}`);
      const body: ApiResponse = await res.json();
      if (body.error) throw new Error(body.error);

      const sheets: ExcelSheet[] = [];

      // Summary tab
      sheets.push({
        name: "Summary",
        hasHeader: true,
        columnWidths: [28, 18],
        rows: [
          ["Metric", "Amount"],
          ["Gross Received", body.summary.grossReceived],
          ["GMV", body.summary.gmv],
          ["Commission", body.summary.totalCommission],
          ["Payment Fees", body.summary.totalPaymentFees],
          ["Platform Revenue", body.summary.platformRevenue],
          ["Seller Payout", body.summary.sellerPayout],
          ["Item Count", body.summary.itemCount],
        ],
      });

      // Items tab
      const rows: ExcelSheet["rows"] = [[
        "Report Date", "Payment Id", "Transaction Id", "Category", "Type",
        "GMV", "Commission", "Seller Payout", "Payment Fee", "Qty",
        "Item Status", "Payment Status", "Method",
      ]];
      // Track payment fee dedup so it's only counted once per payment in the spreadsheet.
      const seenPayments = new Set<number>();
      for (const item of body.data) {
        const fee = seenPayments.has(item.paymentId) ? "" : item.paymentFee;
        seenPayments.add(item.paymentId);
        rows.push([
          item.reportingDate ?? "",
          item.paymentDisplayId ?? String(item.paymentId),
          item.transactionDisplayId ?? String(item.transactionId),
          item.category,
          item.type,
          item.gmv,
          item.commission,
          item.sellerPayout,
          fee,
          item.quantity,
          item.itemStatus,
          item.paymentStatus,
          item.paymentType ?? "",
        ]);
      }
      sheets.push({
        name: "Items",
        hasHeader: true,
        rows,
        columnWidths: [14, 18, 18, 12, 12, 14, 14, 14, 14, 8, 14, 14, 14],
      });

      await exportToExcel(`sales-breakdown-${dateRangeSlug(dateFrom, dateTo)}`, sheets);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExporting(false);
    }
  }

  // Group items by paymentId for grouped row display
  const groupedByPayment = data.reduce<{ paymentId: number; items: SalesItem[] }[]>((acc, item) => {
    const last = acc[acc.length - 1];
    if (last && last.paymentId === item.paymentId) {
      last.items.push(item);
    } else {
      acc.push({ paymentId: item.paymentId, items: [item] });
    }
    return acc;
  }, []);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold">Reto Sale Breakdown</h1>
          <span className="text-sm text-gray-500">{total.toLocaleString()} items</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleExport}
            disabled={loading || exporting}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm rounded transition-colors"
            title="Export to Excel"
          >
            <Download size={14} />
            {exporting ? "Exporting…" : "Export"}
          </button>
          <DateRangePicker onRangeChange={handleRangeChange} />
        </div>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-700 text-red-300 px-4 py-3 rounded-lg mb-4">
          {error}
        </div>
      )}

      {/* Summary bar */}
      <div className="flex flex-wrap gap-3 mb-4">
        {[
          { label: "Gross Received", value: summary.grossReceived },
          { label: "GMV", value: summary.gmv },
          { label: "Commission", value: summary.totalCommission },
          { label: "Payment Fees", value: summary.totalPaymentFees },
          { label: "Platform Revenue", value: summary.platformRevenue },
          { label: "Seller Payout", value: summary.sellerPayout },
        ].map(({ label, value }) => (
          <div key={label} className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-2.5 flex items-baseline gap-2">
            <span className="text-xs text-gray-500">{label}</span>
            {loading ? (
              <div className="h-5 w-24 bg-gray-800 rounded animate-pulse" />
            ) : (
              <span className="text-lg font-bold text-gray-100">{formatAmount(value)} <span className="text-xs text-gray-500">THB</span></span>
            )}
          </div>
        ))}
        <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-2.5 flex items-baseline gap-2">
          <span className="text-xs text-gray-500">Transactions</span>
          {loading ? (
            <div className="h-5 w-12 bg-gray-800 rounded animate-pulse" />
          ) : (
            <span className="text-lg font-bold text-gray-100">{summary.itemCount.toLocaleString()}</span>
          )}
        </div>
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            placeholder="Search payment ID..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="bg-gray-900 border border-gray-700 rounded-lg pl-9 pr-3 py-1.5 text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-blue-600 w-64"
          />
        </div>

        <div className="flex gap-1">
          <span className="text-xs text-gray-500 self-center mr-1">Category:</span>
          {ALL_CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => toggleFilter(categoryFilter, c, setCategoryFilter)}
              className={`px-2.5 py-1 rounded text-xs transition-colors ${
                categoryFilter.includes(c)
                  ? "bg-blue-600 text-white"
                  : "bg-gray-800 text-gray-400 hover:text-gray-200"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="flex gap-1">
          <span className="text-xs text-gray-500 self-center mr-1">Type:</span>
          {ALL_ITEM_TYPES.map((t) => (
            <button
              key={t}
              onClick={() => toggleFilter(itemTypeFilter, t, setItemTypeFilter)}
              className={`px-2.5 py-1 rounded text-xs transition-colors ${
                itemTypeFilter.includes(t)
                  ? "bg-blue-600 text-white"
                  : "bg-gray-800 text-gray-400 hover:text-gray-200"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex gap-1">
          <span className="text-xs text-gray-500 self-center mr-1">Status:</span>
          {["paid", "pending", "canceled"].map((s) => (
            <button
              key={s}
              onClick={() => toggleFilter(statusFilter, s, setStatusFilter)}
              className={`px-2.5 py-1 rounded text-xs transition-colors ${
                statusFilter.includes(s)
                  ? "bg-blue-600 text-white"
                  : "bg-gray-800 text-gray-400 hover:text-gray-200"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800 text-gray-400 text-left">
                <th className="px-4 py-3 font-medium">Report Date</th>
                <th className="px-4 py-3 font-medium">Payment Id</th>
                <th className="px-4 py-3 font-medium">Transaction Id</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium text-right">GMV</th>
                <th className="px-4 py-3 font-medium text-right">Commission</th>
                <th className="px-4 py-3 font-medium text-right">Seller Payout</th>
                <th className="px-4 py-3 font-medium text-right">Payment Fee</th>
                <th className="px-4 py-3 font-medium text-center">Qty</th>
                <th className="px-4 py-3 font-medium">Item Status</th>
                <th className="px-4 py-3 font-medium">Payment</th>
                <th className="px-4 py-3 font-medium">Method</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 10 }).map((_, i) => (
                  <tr key={i} className="border-b border-gray-800/50">
                    {Array.from({ length: 13 }).map((_, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-gray-800 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : groupedByPayment.length === 0 ? (
                <tr>
                  <td colSpan={13} className="px-4 py-8 text-center text-gray-500">
                    No items found
                  </td>
                </tr>
              ) : (
                groupedByPayment.map((group) => {
                  const first = group.items[0];
                  const itemCount = group.items.length;

                  return group.items.map((item, idx) => (
                    <tr
                      key={item.id}
                      className={`hover:bg-gray-800/30 ${
                        idx === itemCount - 1 ? "border-b border-gray-800" : "border-b border-gray-800/20"
                      }`}
                    >
                      {/* Payment-level cells: only render on first row, span all items */}
                      {idx === 0 && (
                        <>
                          <td rowSpan={itemCount} className="px-4 py-3 text-gray-200 font-medium align-top">
                            {new Date(first.reportingDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })}
                          </td>
                          <td rowSpan={itemCount} className="px-4 py-3 font-mono text-xs text-gray-300 align-top">
                            {first.paymentDisplayId ?? "—"}
                          </td>
                        </>
                      )}
                      {/* Item-level cells */}
                      <td className="px-4 py-2 font-mono text-xs text-gray-400">
                        {item.transactionDisplayId ?? String(item.transactionId)}
                      </td>
                      <td className="px-4 py-2">
                        <span className={`px-2 py-0.5 rounded text-xs ${CATEGORY_COLORS[item.category] ?? "bg-gray-700 text-gray-300"}`}>
                          {item.category}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-gray-300">{item.type}</td>
                      <td className="px-4 py-2 text-right font-mono text-gray-200">{formatAmount(item.gmv)}</td>
                      <td className="px-4 py-2 text-right font-mono text-gray-400">{formatAmount(item.commission)}</td>
                      <td className="px-4 py-2 text-right font-mono text-gray-200">{item.sellerPayout > 0 ? formatAmount(item.sellerPayout) : "—"}</td>
                      {/* Payment fee: only on first row */}
                      {idx === 0 ? (
                        <td rowSpan={itemCount} className="px-4 py-3 text-right font-mono text-gray-500 align-top">
                          {first.paymentFee > 0 ? formatAmount(first.paymentFee) : ""}
                        </td>
                      ) : null}
                      <td className="px-4 py-2 text-center text-gray-400">{item.quantity}</td>
                      <td className="px-4 py-2">
                        <span className={`px-2 py-0.5 rounded text-xs ${ITEM_STATUS_COLORS[item.itemStatus] ?? "bg-gray-700 text-gray-300"}`}>
                          {item.itemStatus}
                        </span>
                      </td>
                      {/* Payment status & method: only on first row */}
                      {idx === 0 && (
                        <>
                          <td rowSpan={itemCount} className="px-4 py-3 align-top">
                            <span className={`px-2 py-0.5 rounded text-xs ${STATUS_COLORS[first.paymentStatus] ?? "bg-gray-700 text-gray-300"}`}>
                              {first.paymentStatus}
                            </span>
                          </td>
                          <td rowSpan={itemCount} className="px-4 py-3 text-gray-400 align-top">
                            {first.paymentType ?? "—"}
                          </td>
                        </>
                      )}
                    </tr>
                  ));
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-800">
            <span className="text-xs text-gray-500">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="p-1 rounded hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="p-1 rounded hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
