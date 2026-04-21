"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useConfigCheck } from "@/lib/hooks/useConfigCheck";
import { Search, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { DateRangePicker, getDefaultRange } from "../date-range-picker";
import { formatDateForMode, getReportDate, type TimeMode } from "@/lib/date-utils";
import { exportToExcel, dateRangeSlug, type ExcelSheet } from "@/lib/excel-export";

interface Transaction {
  id: string;
  source: string;
  paidDate: string | null;
  createdAt: string;
  amount: number;
  currency: string;
  status: string;
  type: string;
  paymentMethod: string;
  gateway: string;
  reference: string;
  description: string | null;
  metadata: Record<string, unknown> | null;
}

interface ApiResponse {
  data: Transaction[];
  total: number;
  totalAmount: number;
  page: number;
  limit: number;
  totalPages: number;
  errors?: { source: string; error: string }[];
  error?: string;
}

const STATUS_COLORS: Record<string, string> = {
  paid: "bg-emerald-900/50 text-emerald-300",
  pending: "bg-yellow-900/50 text-yellow-300",
  failed: "bg-red-900/50 text-red-300",
  canceled: "bg-gray-700/50 text-gray-400",
};

const SOURCE_COLORS: Record<string, string> = {
  "gmo-gateway": "bg-blue-900/50 text-blue-300",
  "retohub-api": "bg-purple-900/50 text-purple-300",
  "retohub-vendor": "bg-cyan-900/50 text-cyan-300",
  memo: "bg-gray-700/50 text-gray-300",
};

function formatAmount(n: number): string {
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}


export default function TransactionsPage() {
  useConfigCheck();

  const [data, setData] = useState<Transaction[]>([]);
  const [total, setTotal] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sourceErrors, setSourceErrors] = useState<{ source: string; error: string }[]>([]);

  // Filters
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<string[]>(["gmo-gateway"]);
  const [statusFilter, setStatusFilter] = useState<string[]>(["paid"]);
  const [serviceFilter, setServiceFilter] = useState<string[]>([]);
  const [availableServices, setAvailableServices] = useState<string[]>([]);
  const [limit] = useState(50);

  // Date range (UTC ISO strings) + time mode for display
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
    sourceFilter.forEach((s) => params.append("source", s));
    statusFilter.forEach((s) => params.append("status", s));
    serviceFilter.forEach((s) => params.append("service", s));

    fetch(`/api/transactions?${params}`)
      .then((r) => r.json())
      .then((res: ApiResponse) => {
        if (res.error) {
          setError(res.error);
        } else {
          setData(res.data);
          setTotal(res.total);
          setTotalAmount(res.totalAmount ?? 0);
          setTotalPages(res.totalPages);
          setError(null);
          setSourceErrors(res.errors ?? []);
          // Extract unique services for filter buttons
          const services = [...new Set(res.data.map((tx: Transaction) => tx.description).filter(Boolean))] as string[];
          setAvailableServices((prev) => {
            const merged = [...new Set([...prev, ...services])].sort();
            return merged;
          });
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [page, limit, search, sourceFilter, statusFilter, serviceFilter, dateFrom, dateTo, timeMode]);

  useEffect(() => { fetchData(); }, [fetchData]);

  function toggleFilter(arr: string[], val: string, setter: (v: string[]) => void) {
    setter(arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val]);
    setPage(1);
  }

  const [exporting, setExporting] = useState(false);

  async function handleExport() {
    setExporting(true);
    try {
      const params = new URLSearchParams();
      params.set("page", "1");
      params.set("limit", "100000");
      params.set("from", dateFrom);
      params.set("to", dateTo);
      params.set("mode", timeMode);
      if (search) params.set("search", search);
      sourceFilter.forEach((s) => params.append("source", s));
      statusFilter.forEach((s) => params.append("status", s));
      serviceFilter.forEach((s) => params.append("service", s));

      const res = await fetch(`/api/transactions?${params}`);
      const body: ApiResponse = await res.json();
      if (body.error) throw new Error(body.error);

      const rows: ExcelSheet["rows"] = [[
        "Report Date", "Service", "Payment Id", "Paid Date", "Created",
        "Amount", "Status", "Gateway", "Method", "Source", "Reference",
      ]];
      for (const tx of body.data) {
        rows.push([
          getReportDate(tx.paidDate ?? tx.createdAt, timeMode) ?? "",
          tx.description ?? "",
          tx.reference,
          tx.paidDate ?? "",
          tx.createdAt,
          tx.amount,
          tx.status,
          tx.gateway,
          tx.paymentMethod,
          tx.source,
          tx.reference,
        ]);
      }
      rows.push([
        "TOTAL", "", "", "", "",
        body.totalAmount ?? 0, "", "", "", "", "",
      ]);

      const sheets: ExcelSheet[] = [{
        name: "Transactions",
        hasHeader: true,
        rows,
        columnWidths: [14, 24, 22, 18, 18, 14, 12, 12, 14, 14, 22],
      }];

      await exportToExcel(`payment-gateway-${dateRangeSlug(dateFrom, dateTo)}`, sheets);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold">Payments</h1>
          <span className="text-sm text-gray-500">{total.toLocaleString()} total</span>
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

      {sourceErrors.length > 0 && (
        <div className="bg-yellow-900/20 border border-yellow-700/50 text-yellow-300 px-4 py-3 rounded-lg mb-4 text-sm">
          <span className="font-medium">Some sources failed:</span>
          {sourceErrors.map((e) => (
            <div key={e.source} className="mt-1 text-yellow-400/80">
              <span className="font-mono">{e.source}</span>: {e.error.slice(0, 120)}
            </div>
          ))}
        </div>
      )}

      {/* Summary bar */}
      <div className="flex gap-4 mb-4">
        <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-2.5 flex items-baseline gap-2">
          <span className="text-xs text-gray-500">Total Amount</span>
          {loading ? (
            <div className="h-5 w-28 bg-gray-800 rounded animate-pulse" />
          ) : (
            <span className="text-lg font-bold text-gray-100">{formatAmount(totalAmount)} <span className="text-xs text-gray-500">THB</span></span>
          )}
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-2.5 flex items-baseline gap-2">
          <span className="text-xs text-gray-500">Payments</span>
          {loading ? (
            <div className="h-5 w-12 bg-gray-800 rounded animate-pulse" />
          ) : (
            <span className="text-lg font-bold text-gray-100">{total.toLocaleString()}</span>
          )}
        </div>
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        {/* Search */}
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            placeholder="Search reference, ID..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="bg-gray-900 border border-gray-700 rounded-lg pl-9 pr-3 py-1.5 text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-blue-600 w-64"
          />
        </div>

        {/* Service filters */}
        {availableServices.length > 0 && (
          <div className="flex gap-1">
            <span className="text-xs text-gray-500 self-center mr-1">Service:</span>
            {availableServices.map((s) => (
              <button
                key={s}
                onClick={() => toggleFilter(serviceFilter, s, setServiceFilter)}
                className={`px-2.5 py-1 rounded text-xs transition-colors ${
                  serviceFilter.includes(s)
                    ? "bg-blue-600 text-white"
                    : "bg-gray-800 text-gray-400 hover:text-gray-200"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Status filters */}
        <div className="flex gap-1">
          <span className="text-xs text-gray-500 self-center mr-1">Status:</span>
          {["paid", "pending", "failed", "canceled"].map((s) => (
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
                <th className="px-4 py-3 font-medium">Service</th>
                <th className="px-4 py-3 font-medium">Payment Id</th>
                <th className="px-4 py-3 font-medium">Paid Date</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-4 py-3 font-medium text-right">Amount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Gateway</th>
                <th className="px-4 py-3 font-medium">Method</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 10 }).map((_, i) => (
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
                    No transactions found
                  </td>
                </tr>
              ) : (
                data.map((tx) => (
                  <tr key={tx.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                    <td className="px-4 py-3 text-gray-200 font-medium">
                      {tx.metadata?.reportingDate
                        ? new Date(tx.metadata.reportingDate as string).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })
                        : getReportDate(tx.paidDate, timeMode)}
                    </td>
                    <td className="px-4 py-3 text-gray-300">
                      {tx.description ?? "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-300">
                      {tx.reference}
                    </td>
                    <td className="px-4 py-3 text-gray-300 text-xs">{formatDateForMode(tx.paidDate, timeMode, true)}</td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{formatDateForMode(tx.createdAt, timeMode, true)}</td>
                    <td className="px-4 py-3 text-right font-mono text-gray-200">{formatAmount(tx.amount)}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded text-xs ${STATUS_COLORS[tx.status] ?? "bg-gray-700 text-gray-300"}`}>
                        {tx.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-400">{tx.gateway}</td>
                    <td className="px-4 py-3 text-gray-400">{tx.paymentMethod}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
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
