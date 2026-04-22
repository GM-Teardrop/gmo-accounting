"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useConfigCheck } from "@/lib/hooks/useConfigCheck";
import { Search, Trash2, Plus, Pencil, X, Download } from "lucide-react";
import { DateRangePicker, getDefaultRange } from "../date-range-picker";
import { type TimeMode } from "@/lib/date-utils";
import { exportToExcel, dateRangeSlug, type ExcelSheet } from "@/lib/excel-export";

type MemoTarget = "sale_gross" | "sale_payable" | "withdraw_payable" | "gateway_paid";

const TARGETS: { key: MemoTarget; label: string }[] = [
  { key: "sale_gross", label: "Sale → Gross Received" },
  { key: "sale_payable", label: "Sale → Seller A/P" },
  { key: "withdraw_payable", label: "Withdraw → Period Seller A/P" },
  { key: "gateway_paid", label: "Gateway → Paid" },
];

interface Memo {
  id: string;
  date: string;
  target: MemoTarget;
  amount: number;
  description: string;
  reference: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ApiResponse {
  data: Memo[];
  error?: string;
}

function formatAmount(n: number): string {
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(s: string): string {
  if (!s) return "—";
  return new Date(s + (s.length === 10 ? "T00:00:00Z" : "")).toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
  });
}

export default function MemosPage() {
  useConfigCheck();

  const [memos, setMemos] = useState<Memo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const defaultRange = useRef(getDefaultRange());
  const [dateFrom, setDateFrom] = useState(defaultRange.current.from);
  const [dateTo, setDateTo] = useState(defaultRange.current.to);
  // timeMode is accepted by the picker but unused server-side for memos.

  const [search, setSearch] = useState("");
  const [targetFilter, setTargetFilter] = useState<MemoTarget | "">("");

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formDate, setFormDate] = useState(defaultRange.current.to);
  const [formTarget, setFormTarget] = useState<MemoTarget>("sale_gross");
  const [formSign, setFormSign] = useState<"+" | "−">("+");
  const [formAmount, setFormAmount] = useState("0");
  const [formDescription, setFormDescription] = useState("");
  const [formReference, setFormReference] = useState("");

  function handleRangeChange(from: string, to: string, _mode: TimeMode) {
    setDateFrom(from);
    setDateTo(to);
  }

  const fetchData = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set("from", dateFrom);
    params.set("to", dateTo);
    if (targetFilter) params.set("target", targetFilter);
    if (search) params.set("search", search);

    fetch(`/api/memos?${params}`)
      .then((r) => r.json())
      .then((res: ApiResponse) => {
        if (res.error) setError(res.error);
        else {
          setMemos(res.data);
          setError(null);
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [dateFrom, dateTo, targetFilter, search]);

  useEffect(() => { fetchData(); }, [fetchData]);

  function resetForm() {
    setEditingId(null);
    setFormDate(defaultRange.current.to);
    setFormTarget("sale_gross");
    setFormSign("+");
    setFormAmount("0");
    setFormDescription("");
    setFormReference("");
  }

  function startEdit(m: Memo) {
    setEditingId(m.id);
    setFormDate(m.date);
    setFormTarget(m.target);
    setFormSign(m.amount < 0 ? "−" : "+");
    setFormAmount(String(Math.abs(m.amount)));
    setFormDescription(m.description);
    setFormReference(m.reference ?? "");
  }

  async function handleSave() {
    const amt = Number(formAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError("Amount must be a positive number (use the +/− toggle for sign)");
      return;
    }
    if (!formDescription.trim()) {
      setError("Description is required");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/memos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId,
          date: formDate,
          target: formTarget,
          amount: formSign === "−" ? -amt : amt,
          description: formDescription.trim(),
          reference: formReference.trim() || null,
        }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        return;
      }
      resetForm();
      fetchData();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this memo? This will reverse the adjustment in the Monthly Summary.")) return;
    try {
      const res = await fetch(`/api/memos?id=${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        return;
      }
      if (editingId === id) resetForm();
      fetchData();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to delete");
    }
  }

  async function handleExport() {
    setExporting(true);
    try {
      const rows: ExcelSheet["rows"] = [
        ["Date", "Target", "Amount", "Description", "Reference", "Created"],
      ];
      for (const m of memos) {
        rows.push([m.date, TARGETS.find((t) => t.key === m.target)?.label ?? m.target, m.amount, m.description, m.reference ?? "", m.createdAt]);
      }
      await exportToExcel(`memos-${dateRangeSlug(dateFrom, dateTo)}`, [{
        name: "Memos",
        hasHeader: true,
        rows,
        columnWidths: [14, 32, 14, 40, 22, 22],
      }]);
    } finally {
      setExporting(false);
    }
  }

  // Per-target totals for the summary cards
  const totals = memos.reduce<Record<MemoTarget, number>>(
    (acc, m) => {
      acc[m.target] = (acc[m.target] ?? 0) + m.amount;
      return acc;
    },
    { sale_gross: 0, sale_payable: 0, withdraw_payable: 0, gateway_paid: 0 },
  );
  const grand = totals.sale_gross + totals.sale_payable + totals.withdraw_payable + totals.gateway_paid;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold">Memos</h1>
          <span className="text-sm text-gray-500">{memos.length.toLocaleString()} entries</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleExport}
            disabled={loading || exporting || memos.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm rounded transition-colors"
            title="Export to Excel"
          >
            <Download size={14} />
            {exporting ? "Exporting…" : "Export"}
          </button>
          <DateRangePicker onRangeChange={handleRangeChange} />
        </div>
      </div>

      <p className="text-sm text-gray-500 mb-4">
        Memos are manual adjustments to a specific reconciliation line in the Monthly Summary report.
        Amount is <span className="text-emerald-300">signed</span>: <code className="text-emerald-300">+</code> adds to the target,
        <code className="text-rose-300"> −</code> subtracts. The Monthly Summary report rolls memos in the selected date range
        into the matching month and into the Reconciliation diffs.
      </p>

      {error && (
        <div className="bg-red-900/30 border border-red-700 text-red-300 px-4 py-3 rounded-lg mb-4 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-400 hover:text-red-200"><X size={14} /></button>
        </div>
      )}

      {/* Summary cards */}
      <div className="flex flex-wrap gap-3 mb-4">
        {TARGETS.map(({ key, label }) => {
          const v = totals[key];
          const cls = v > 0 ? "text-emerald-300" : v < 0 ? "text-rose-300" : "text-gray-300";
          return (
            <div key={key} className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-2.5 flex items-baseline gap-2">
              <span className="text-xs text-gray-500">{label}</span>
              {loading ? (
                <div className="h-5 w-24 bg-gray-800 rounded animate-pulse" />
              ) : (
                <span className={`text-lg font-bold ${cls}`}>{v >= 0 ? "+" : ""}{formatAmount(v)}</span>
              )}
            </div>
          );
        })}
        <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-2.5 flex items-baseline gap-2">
          <span className="text-xs text-gray-500">Grand sum</span>
          {loading ? (
            <div className="h-5 w-24 bg-gray-800 rounded animate-pulse" />
          ) : (
            <span className={`text-lg font-bold ${grand > 0 ? "text-emerald-300" : grand < 0 ? "text-rose-300" : "text-gray-300"}`}>
              {grand >= 0 ? "+" : ""}{formatAmount(grand)}
            </span>
          )}
        </div>
      </div>

      {/* Add / Edit form */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-medium text-gray-300">{editingId ? "Edit memo" : "Add memo"}</h2>
          {editingId && (
            <button
              onClick={resetForm}
              className="text-xs text-gray-500 hover:text-gray-300 flex items-center gap-1"
            >
              <X size={12} /> Cancel
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Date</label>
            <input
              type="date"
              value={formDate}
              onChange={(e) => setFormDate(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Target</label>
            <select
              value={formTarget}
              onChange={(e) => setFormTarget(e.target.value as MemoTarget)}
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200"
            >
              {TARGETS.map((t) => (
                <option key={t.key} value={t.key}>{t.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Sign</label>
            <div className="flex rounded border border-gray-700 overflow-hidden">
              {(["+", "−"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setFormSign(s)}
                  className={`px-3 py-1.5 text-sm font-bold ${
                    formSign === s
                      ? s === "+" ? "bg-emerald-700 text-white" : "bg-rose-700 text-white"
                      : "bg-gray-800 text-gray-400 hover:text-gray-200"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Amount (THB)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={formAmount}
              onChange={(e) => setFormAmount(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200 w-32"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs text-gray-500 mb-1">Description</label>
            <input
              type="text"
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Why this adjustment exists"
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200 w-full"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Reference (optional)</label>
            <input
              type="text"
              value={formReference}
              onChange={(e) => setFormReference(e.target.value)}
              placeholder="e.g. invoice #"
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200 w-44"
            />
          </div>
          <button
            onClick={handleSave}
            disabled={saving || !formDescription.trim()}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm rounded transition-colors"
          >
            <Plus size={14} />
            {editingId ? "Update" : "Save"}
          </button>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            placeholder="Search description / reference..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-gray-900 border border-gray-700 rounded-lg pl-9 pr-3 py-1.5 text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-blue-600 w-72"
          />
        </div>
        <div className="flex gap-1 flex-wrap">
          <span className="text-xs text-gray-500 self-center mr-1">Target:</span>
          <button
            onClick={() => setTargetFilter("")}
            className={`px-2.5 py-1 rounded text-xs transition-colors ${
              targetFilter === "" ? "bg-blue-600 text-white" : "bg-gray-800 text-gray-400 hover:text-gray-200"
            }`}
          >
            all
          </button>
          {TARGETS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTargetFilter(t.key)}
              className={`px-2.5 py-1 rounded text-xs transition-colors ${
                targetFilter === t.key ? "bg-blue-600 text-white" : "bg-gray-800 text-gray-400 hover:text-gray-200"
              }`}
            >
              {t.label}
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
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Target</th>
                <th className="px-4 py-3 font-medium text-right">Amount</th>
                <th className="px-4 py-3 font-medium">Description</th>
                <th className="px-4 py-3 font-medium">Reference</th>
                <th className="px-4 py-3 font-medium w-28"></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-gray-800/50">
                    {Array.from({ length: 6 }).map((_, j) => (
                      <td key={j} className="px-4 py-3"><div className="h-4 bg-gray-800 rounded animate-pulse" /></td>
                    ))}
                  </tr>
                ))
              ) : memos.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                    No memos in range. Add one above to adjust the Monthly Summary.
                  </td>
                </tr>
              ) : (
                memos.map((m) => {
                  const cls = m.amount > 0 ? "text-emerald-300" : m.amount < 0 ? "text-rose-300" : "text-gray-300";
                  const targetLabel = TARGETS.find((t) => t.key === m.target)?.label ?? m.target;
                  return (
                    <tr key={m.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                      <td className="px-4 py-3 text-gray-200 font-medium">{formatDate(m.date)}</td>
                      <td className="px-4 py-3 text-xs text-gray-300">
                        <code className="bg-gray-800 px-2 py-0.5 rounded">{targetLabel}</code>
                      </td>
                      <td className={`px-4 py-3 text-right font-mono font-medium ${cls}`}>
                        {m.amount >= 0 ? "+" : ""}{formatAmount(m.amount)}
                      </td>
                      <td className="px-4 py-3 text-gray-300">{m.description}</td>
                      <td className="px-4 py-3 font-mono text-xs text-gray-400">{m.reference ?? "—"}</td>
                      <td className="px-4 py-3 flex gap-2">
                        <button
                          onClick={() => startEdit(m)}
                          className="p-1 text-gray-500 hover:text-blue-300"
                          title="Edit"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => handleDelete(m.id)}
                          className="p-1 text-gray-500 hover:text-red-400"
                          title="Delete"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
