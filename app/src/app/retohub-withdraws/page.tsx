"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useConfigCheck } from "@/lib/hooks/useConfigCheck";
import { Search, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { DateRangePicker, getDefaultRange } from "../date-range-picker";
import { formatDateForMode, type TimeMode } from "@/lib/date-utils";
import { exportToExcel, dateRangeSlug, type ExcelSheet } from "@/lib/excel-export";

interface Withdraw {
  id: number;
  userEmail: string | null;
  totalAmount: number;
  fee: number;
  netAmount: number;
  status: string;
  referenceNo: string | null;
  transferTransactionId: string | null;
  description: string | null;
  createdAt: string;
  submittedToBankAt: string | null;
  bankTransferConfirmedAt: string | null;
  reportingDate: string;
}

interface AccountsPayable {
  openingBalance: number;
  periodSellerPayout: number;
  periodWithdrawsPaid: number;
  periodWithdrawFeeIncome: number;
  closingBalance: number;
  cumulativeSellerPayout: number;
  cumulativeWithdrawsPaid: number;
  cumulativeWithdrawFeeIncome: number;
}

interface ApiResponse {
  data: Withdraw[];
  total: number;
  totalAmount: number;
  totalFee: number;
  totalNet: number;
  accountsPayable: AccountsPayable | null;
  page: number;
  limit: number;
  totalPages: number;
  error?: string;
}

const STATUS_COLORS: Record<string, string> = {
  success: "bg-emerald-900/50 text-emerald-300",
  pending: "bg-yellow-900/50 text-yellow-300",
  waiting_confirmation: "bg-blue-900/50 text-blue-300",
  reject: "bg-red-900/50 text-red-300",
  cancel: "bg-gray-700/50 text-gray-400",
};

const STATUS_OPTIONS = ["pending", "waiting_confirmation", "success", "reject", "cancel"];

function formatAmount(n: number): string {
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function RetohubWithdrawsPage() {
  useConfigCheck();

  const [data, setData] = useState<Withdraw[]>([]);
  const [total, setTotal] = useState(0);
  const [ap, setAp] = useState<AccountsPayable | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string[]>(["success"]);
  const [limit] = useState(50);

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

    fetch(`/api/retohub-withdraws?${params}`)
      .then((r) => r.json())
      .then((res: ApiResponse) => {
        if (res.error) {
          setError(res.error);
        } else {
          setData(res.data);
          setTotal(res.total);
          setAp(res.accountsPayable ?? null);
          setTotalPages(res.totalPages);
          setError(null);
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [page, limit, search, statusFilter, dateFrom, dateTo, timeMode]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  function toggleStatus(val: string) {
    setStatusFilter((prev) => (prev.includes(val) ? prev.filter((v) => v !== val) : [...prev, val]));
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
      statusFilter.forEach((s) => params.append("status", s));

      const res = await fetch(`/api/retohub-withdraws?${params}`);
      const body: ApiResponse = await res.json();
      if (body.error) throw new Error(body.error);

      const sheets: ExcelSheet[] = [];

      // 1) A/P Summary tab
      const apData = body.accountsPayable;
      sheets.push({
        name: "A/P Summary",
        hasHeader: true,
        columnWidths: [36, 18],
        rows: [
          ["Metric", "Amount"],
          ["A/P Balance (closing)", apData?.closingBalance ?? 0],
          ["Opening A/P", apData?.openingBalance ?? 0],
          ["Period Seller Payable", apData?.periodSellerPayout ?? 0],
          ["Period Withdraws (net to bank)", apData?.periodWithdrawsPaid ?? 0],
          ["Period Withdraw Fee Income", apData?.periodWithdrawFeeIncome ?? 0],
          ["Cumulative Seller Payable", apData?.cumulativeSellerPayout ?? 0],
          ["Cumulative Withdraws Paid", apData?.cumulativeWithdrawsPaid ?? 0],
          ["Cumulative Withdraw Fee Income", apData?.cumulativeWithdrawFeeIncome ?? 0],
          ["Total Withdraws (gross)", body.totalAmount ?? 0],
          ["Total Withdraws (fee)", body.totalFee ?? 0],
          ["Total Withdraws (net)", body.totalNet ?? 0],
          ["Withdraws Count", body.total],
        ],
      });

      // 2) Withdraws tab
      const wdRows: ExcelSheet["rows"] = [[
        "Report Date", "ID", "User", "Gross", "Fee", "Net", "Status",
        "Reference", "Submitted", "Confirmed", "Created",
      ]];
      for (const w of body.data) {
        wdRows.push([
          w.reportingDate ?? "",
          w.id,
          w.userEmail ?? "",
          w.totalAmount,
          w.fee,
          w.netAmount,
          w.status,
          w.referenceNo ?? w.transferTransactionId ?? "",
          w.submittedToBankAt ?? "",
          w.bankTransferConfirmedAt ?? "",
          w.createdAt,
        ]);
      }
      sheets.push({
        name: "Withdraws",
        hasHeader: true,
        rows: wdRows,
        columnWidths: [14, 8, 28, 14, 12, 14, 14, 22, 18, 18, 18],
      });

      await exportToExcel(`retohub-withdraws-${dateRangeSlug(dateFrom, dateTo)}`, sheets);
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
          <h1 className="text-2xl font-bold">Retohub Withdraws</h1>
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

      {/* Accounts Payable bar */}
      <div className="flex gap-4 mb-3 flex-wrap">
        <div className="bg-amber-950/40 border border-amber-800/60 rounded-lg px-4 py-3 flex flex-col gap-0.5 min-w-[220px]">
          <span className="text-xs text-amber-500/80 uppercase tracking-wide">A/P Balance (closing)</span>
          {loading ? (
            <div className="h-7 w-40 bg-amber-900/40 rounded animate-pulse" />
          ) : (
            <span className="text-2xl font-bold text-amber-200">
              {formatAmount(ap?.closingBalance ?? 0)} <span className="text-xs text-amber-500/70">THB</span>
            </span>
          )}
          <span className="text-[10px] text-amber-600/70">payouts − withdraws (cumulative)</span>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-3 flex flex-col gap-0.5">
          <span className="text-xs text-gray-500 uppercase tracking-wide">Opening A/P</span>
          {loading ? (
            <div className="h-6 w-28 bg-gray-800 rounded animate-pulse" />
          ) : (
            <span className="text-lg font-semibold text-gray-200">{formatAmount(ap?.openingBalance ?? 0)}</span>
          )}
          <span className="text-[10px] text-gray-600">balance before period</span>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-3 flex flex-col gap-0.5">
          <span className="text-xs text-gray-500 uppercase tracking-wide">Period Seller Payable (−)</span>
          {loading ? (
            <div className="h-6 w-28 bg-gray-800 rounded animate-pulse" />
          ) : (
            <span className="text-lg font-semibold text-rose-300">−{formatAmount(ap?.periodSellerPayout ?? 0)}</span>
          )}
          <span className="text-[10px] text-gray-600">each sale increases debt</span>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-3 flex flex-col gap-0.5">
          <span className="text-xs text-gray-500 uppercase tracking-wide">Period Withdraws (+)</span>
          {loading ? (
            <div className="h-6 w-28 bg-gray-800 rounded animate-pulse" />
          ) : (
            <span className="text-lg font-semibold text-emerald-300">+{formatAmount(ap?.periodWithdrawsPaid ?? 0)}</span>
          )}
          <span className="text-[10px] text-gray-600">net `amount` to bank, reduces debt</span>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-3 flex flex-col gap-0.5">
          <span className="text-xs text-gray-500 uppercase tracking-wide">Period Withdraw Fee (+)</span>
          {loading ? (
            <div className="h-6 w-28 bg-gray-800 rounded animate-pulse" />
          ) : (
            <span className="text-lg font-semibold text-emerald-300">+{formatAmount(ap?.periodWithdrawFeeIncome ?? 0)}</span>
          )}
          <span className="text-[10px] text-gray-600">fee portion of withdraw, also reduces debt</span>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-3 flex flex-col gap-0.5">
          <span className="text-xs text-gray-500 uppercase tracking-wide">Withdraws</span>
          {loading ? (
            <div className="h-6 w-16 bg-gray-800 rounded animate-pulse" />
          ) : (
            <span className="text-lg font-semibold text-gray-100">{total.toLocaleString()}</span>
          )}
          <span className="text-[10px] text-gray-600">count in period</span>
        </div>
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            placeholder="Search email / reference..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="bg-gray-900 border border-gray-700 rounded-lg pl-9 pr-3 py-1.5 text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-blue-600 w-72"
          />
        </div>

        <div className="flex gap-1 flex-wrap">
          <span className="text-xs text-gray-500 self-center mr-1">Status:</span>
          {STATUS_OPTIONS.map((s) => (
            <button
              key={s}
              onClick={() => toggleStatus(s)}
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
                <th className="px-4 py-3 font-medium">ID</th>
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium text-right">Gross</th>
                <th className="px-4 py-3 font-medium text-right">Fee</th>
                <th className="px-4 py-3 font-medium text-right">Net</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Reference</th>
                <th className="px-4 py-3 font-medium">Submitted</th>
                <th className="px-4 py-3 font-medium">Confirmed</th>
                <th className="px-4 py-3 font-medium">Created</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 10 }).map((_, i) => (
                  <tr key={i} className="border-b border-gray-800/50">
                    {Array.from({ length: 11 }).map((_, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-gray-800 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-8 text-center text-gray-500">
                    No withdraws found
                  </td>
                </tr>
              ) : (
                data.map((w) => (
                  <tr key={w.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                    <td className="px-4 py-3 text-gray-200 font-medium">
                      {w.reportingDate
                        ? new Date(w.reportingDate).toLocaleDateString("en-GB", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            timeZone: "UTC",
                          })
                        : "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-400">{w.id}</td>
                    <td className="px-4 py-3 text-gray-300 text-xs">{w.userEmail ?? "—"}</td>
                    <td className="px-4 py-3 text-right font-mono text-gray-200">{formatAmount(w.totalAmount)}</td>
                    <td className="px-4 py-3 text-right font-mono text-amber-300/80 text-xs">{formatAmount(w.fee)}</td>
                    <td className="px-4 py-3 text-right font-mono text-gray-200">{formatAmount(w.netAmount)}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded text-xs ${STATUS_COLORS[w.status] ?? "bg-gray-700 text-gray-300"}`}>
                        {w.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-400">
                      {w.referenceNo ?? w.transferTransactionId ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{formatDateForMode(w.submittedToBankAt, timeMode, true)}</td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{formatDateForMode(w.bankTransferConfirmedAt, timeMode, true)}</td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{formatDateForMode(w.createdAt, timeMode, true)}</td>
                  </tr>
                ))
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
