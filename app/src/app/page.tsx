"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useConfigCheck } from "@/lib/hooks/useConfigCheck";
import { Download } from "lucide-react";
import { DateRangePicker, getDefaultRange } from "./date-range-picker";
import type { TimeMode } from "@/lib/date-utils";
import type { SummaryData } from "@/lib/types";
import { exportToExcel, dateRangeSlug, type ExcelSheet } from "@/lib/excel-export";

function formatAmount(n: number): string {
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function Home() {
  useConfigCheck();

  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sourceErrors, setSourceErrors] = useState<{ source: string; error: string }[]>([]);

  const defaultRange = useRef(getDefaultRange());
  const [dateFrom, setDateFrom] = useState(defaultRange.current.from);
  const [dateTo, setDateTo] = useState(defaultRange.current.to);

  const fetchSummary = useCallback((from: string, to: string, mode?: TimeMode) => {
    setDateFrom(from);
    setDateTo(to);
    setLoading(true);
    const params = new URLSearchParams({ from, to, mode: mode ?? "localbank" });
    fetch(`/api/summary?${params}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) {
          setError(data.error);
        } else {
          setSummary(data);
          setError(null);
          setSourceErrors(data.errors?.length ? data.errors : []);
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  // Load with default range (last month, localbank)
  useEffect(() => {
    fetchSummary(defaultRange.current.from, defaultRange.current.to, "localbank");
  }, [fetchSummary]);

  async function handleExport() {
    if (!summary) return;
    const rows: ExcelSheet["rows"] = [
      ["Section", "Label", "Count", "Amount"],
      ["Totals", "Total Volume (paid)", "", summary.totalVolume],
      ["Totals", "Active Transactions", summary.totalCount, ""],
    ];
    for (const [status, val] of Object.entries(summary.byStatus ?? {})) {
      rows.push(["By Status", status, val.count, val.amount]);
    }
    for (const [gw, val] of Object.entries(summary.byGateway ?? {})) {
      rows.push(["By Gateway", gw, val.count, val.amount]);
    }
    for (const [m, val] of Object.entries(summary.byPaymentMethod ?? {})) {
      rows.push(["By Payment Method", m, val.count, val.amount]);
    }
    await exportToExcel(`dashboard-${dateRangeSlug(dateFrom, dateTo)}`, [{
      name: "Summary",
      hasHeader: true,
      rows,
      columnWidths: [22, 24, 12, 18],
    }]);
  }

  const paidCount = summary?.byStatus?.paid?.count ?? 0;
  const paidAmount = summary?.byStatus?.paid?.amount ?? 0;
  const pendingCount = summary?.byStatus?.pending?.count ?? 0;
  const pendingAmount = summary?.byStatus?.pending?.amount ?? 0;
  const failedCount = summary?.byStatus?.failed?.count ?? 0;
  const failedAmount = summary?.byStatus?.failed?.amount ?? 0;
  const canceledCount = summary?.byStatus?.canceled?.count ?? 0;
  const canceledAmount = summary?.byStatus?.canceled?.amount ?? 0;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <div className="flex items-center gap-3">
          <button
            onClick={handleExport}
            disabled={loading || !summary}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm rounded transition-colors"
            title="Export to Excel"
          >
            <Download size={14} />
            Export
          </button>
          <DateRangePicker onRangeChange={fetchSummary} />
        </div>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-700 text-red-300 px-4 py-3 rounded-lg mb-6">
          {error}
        </div>
      )}

      {sourceErrors.length > 0 && (
        <div className="bg-yellow-900/20 border border-yellow-700/50 text-yellow-300 px-4 py-3 rounded-lg mb-6 text-sm">
          <span className="font-medium">Some sources failed to load:</span>
          {sourceErrors.map((e) => (
            <div key={e.source} className="mt-1 text-yellow-400/80">
              <span className="font-mono">{e.source}</span>: {e.error.slice(0, 120)}
            </div>
          ))}
        </div>
      )}

      {/* Summary Cards — totals exclude failed/canceled */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <Card label="Total Volume (paid)" loading={loading}>
          <span className="text-2xl font-bold">{formatAmount(summary?.totalVolume ?? 0)}</span>
          <span className="text-xs text-gray-500 ml-1">THB</span>
        </Card>
        <Card label="Active Transactions" loading={loading}>
          <span className="text-2xl font-bold">{(summary?.totalCount ?? 0).toLocaleString()}</span>
        </Card>
        <Card label="Paid" loading={loading} accent="emerald">
          <span className="text-2xl font-bold">{paidCount.toLocaleString()}</span>
          <span className="text-xs text-gray-500 ml-2">{formatAmount(paidAmount)} THB</span>
        </Card>
        <Card label="Pending" loading={loading} accent="yellow">
          <span className="text-2xl font-bold">{pendingCount.toLocaleString()}</span>
          <span className="text-xs text-gray-500 ml-2">{formatAmount(pendingAmount)} THB</span>
        </Card>
      </div>

      {/* Failed/Canceled info bar */}
      {!loading && (failedCount > 0 || canceledCount > 0) && (
        <div className="flex gap-4 mb-8 text-xs text-gray-500">
          {failedCount > 0 && (
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-red-500" />
              Failed: {failedCount.toLocaleString()} ({formatAmount(failedAmount)} THB)
            </span>
          )}
          {canceledCount > 0 && (
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-gray-500" />
              Canceled: {canceledCount.toLocaleString()} ({formatAmount(canceledAmount)} THB)
            </span>
          )}
        </div>
      )}

      {/* Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-gray-400 mb-4">By Status</h2>
          {loading ? <Skeleton /> : (
            <div className="space-y-3">
              <StatusRow label="Paid" count={paidCount} amount={paidAmount} color="bg-emerald-500" />
              <StatusRow label="Pending" count={pendingCount} amount={pendingAmount} color="bg-yellow-500" />
              <StatusRow label="Failed" count={failedCount} amount={failedAmount} color="bg-red-500" />
              <StatusRow label="Canceled" count={canceledCount} amount={canceledAmount} color="bg-gray-500" />
            </div>
          )}
        </div>

        <div className="bg-gray-900 border border-gray-800 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-gray-400 mb-4">By Gateway</h2>
          {loading ? <Skeleton /> : (
            <div className="space-y-3">
              {Object.entries(summary?.byGateway ?? {}).map(([key, val]) => (
                <StatusRow key={key} label={key} count={val.count} amount={val.amount} color="bg-purple-500" />
              ))}
            </div>
          )}
        </div>

        <div className="bg-gray-900 border border-gray-800 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-gray-400 mb-4">By Payment Method</h2>
          {loading ? <Skeleton /> : (
            <div className="space-y-3">
              {Object.entries(summary?.byPaymentMethod ?? {}).map(([key, val]) => (
                <StatusRow key={key} label={key} count={val.count} amount={val.amount} color="bg-cyan-500" />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Card({ label, loading, accent, children }: {
  label: string;
  loading: boolean;
  accent?: string;
  children: React.ReactNode;
}) {
  const borderColor = accent === "emerald" ? "border-emerald-800" : accent === "yellow" ? "border-yellow-800" : "border-gray-800";
  return (
    <div className={`bg-gray-900 border ${borderColor} rounded-lg p-4`}>
      <div className="text-sm text-gray-400 mb-1">{label}</div>
      {loading ? (
        <div className="h-8 w-32 bg-gray-800 rounded animate-pulse" />
      ) : (
        <div className="flex items-baseline">{children}</div>
      )}
    </div>
  );
}

function StatusRow({ label, count, amount, color }: {
  label: string;
  count: number;
  amount: number;
  color: string;
}) {
  return (
    <div className="flex items-center justify-between text-sm">
      <div className="flex items-center gap-2">
        <div className={`w-2 h-2 rounded-full ${color}`} />
        <span className="text-gray-300">{label}</span>
      </div>
      <div className="flex items-center gap-4">
        <span className="text-gray-400">{count.toLocaleString()} txn</span>
        <span className="text-gray-200 font-medium w-32 text-right">{formatAmount(amount)} THB</span>
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map((i) => (
        <div key={i} className="h-5 bg-gray-800 rounded animate-pulse" />
      ))}
    </div>
  );
}
