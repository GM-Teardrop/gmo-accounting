"use client";

import { useEffect, useState, useCallback } from "react";
import { useConfigCheck } from "@/lib/hooks/useConfigCheck";
import { Trash2, Plus } from "lucide-react";

type SourceType = "project" | "withdraw_gross";

interface Mapping {
  id: string;
  partnerName: string;
  sourceType: SourceType;
  sourceValue: string | null;
  sortOrder: number;
}

const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  project: "Project (Partner Share)",
  withdraw_gross: "Withdraws Gross (period)",
};

export default function PartnerMappingsPage() {
  useConfigCheck();

  const [rows, setRows] = useState<Mapping[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [partnerName, setPartnerName] = useState("");
  const [sourceType, setSourceType] = useState<SourceType>("project");
  const [sourceValue, setSourceValue] = useState("");
  const [sortOrder, setSortOrder] = useState("0");

  const fetchRows = useCallback(() => {
    setLoading(true);
    fetch("/api/partner-mappings")
      .then((r) => r.json())
      .then((res) => {
        if (res.error) setError(res.error);
        else {
          setRows(res.data);
          setError(null);
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  async function handleAdd() {
    const trimmed = partnerName.trim();
    if (!trimmed) return;
    if (sourceType === "project" && !sourceValue.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/partner-mappings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partnerName: trimmed,
          sourceType,
          sourceValue: sourceType === "project" ? sourceValue.trim() : "",
          sortOrder: Number(sortOrder) || 0,
        }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        return;
      }
      setPartnerName("");
      setSourceValue("");
      setSortOrder("0");
      fetchRows();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate(m: Mapping, patch: Partial<Mapping>) {
    try {
      const next: Mapping = { ...m, ...patch };
      if (next.sourceType === "withdraw_gross") next.sourceValue = null;
      const res = await fetch("/api/partner-mappings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: next.id,
          partnerName: next.partnerName,
          sourceType: next.sourceType,
          sourceValue: next.sourceValue ?? "",
          sortOrder: next.sortOrder,
        }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        return;
      }
      fetchRows();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to update");
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/partner-mappings?id=${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        return;
      }
      fetchRows();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to delete");
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Partner Mappings</h1>
      <p className="text-sm text-gray-500 mb-4">
        Drives the Summary section on the Monthly Summary report. Each row
        attaches a source — either a project&apos;s Partner Share or the
        period&apos;s withdraws gross — to a partner. The Summary section
        groups rows by partner and totals them per group.
      </p>

      {error && (
        <div className="bg-red-900/30 border border-red-700 text-red-300 px-4 py-3 rounded-lg mb-4">
          {error}
        </div>
      )}

      {/* Add new */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 mb-6">
        <h2 className="text-sm font-medium text-gray-300 mb-3">Add Mapping</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Partner</label>
            <input
              type="text"
              value={partnerName}
              onChange={(e) => setPartnerName(e.target.value)}
              placeholder="e.g. GML"
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200 placeholder-gray-600 w-40"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Source Type</label>
            <select
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as SourceType)}
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200 w-56"
            >
              {(Object.entries(SOURCE_TYPE_LABELS) as [SourceType, string][]).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">
              Project Name {sourceType === "withdraw_gross" && "(n/a)"}
            </label>
            <input
              type="text"
              value={sourceValue}
              onChange={(e) => setSourceValue(e.target.value)}
              placeholder={sourceType === "project" ? "e.g. I Love Burger" : ""}
              disabled={sourceType !== "project"}
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200 placeholder-gray-600 w-56 disabled:opacity-40"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Sort</label>
            <input
              type="number"
              step={1}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200 w-20"
            />
          </div>
          <button
            onClick={handleAdd}
            disabled={saving || !partnerName.trim() || (sourceType === "project" && !sourceValue.trim())}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm rounded transition-colors"
          >
            <Plus size={14} />
            Save
          </button>
        </div>
      </div>

      {/* Existing */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 text-gray-400 text-left">
              <th className="px-4 py-3 font-medium w-40">Partner</th>
              <th className="px-4 py-3 font-medium w-56">Source Type</th>
              <th className="px-4 py-3 font-medium">Project Name</th>
              <th className="px-4 py-3 font-medium w-24">Sort</th>
              <th className="px-4 py-3 font-medium w-16"></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <tr key={i} className="border-b border-gray-800/50">
                  {Array.from({ length: 5 }).map((_, j) => (
                    <td key={j} className="px-4 py-3">
                      <div className="h-4 bg-gray-800 rounded animate-pulse" />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                  No partner mappings configured.
                </td>
              </tr>
            ) : (
              rows.map((m) => (
                <tr key={m.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                  <td className="px-4 py-3">
                    <input
                      type="text"
                      defaultValue={m.partnerName}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v && v !== m.partnerName) handleUpdate(m, { partnerName: v });
                      }}
                      className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-gray-200 w-32"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={m.sourceType}
                      onChange={(e) => handleUpdate(m, { sourceType: e.target.value as SourceType })}
                      className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-gray-200 w-52"
                    >
                      {(Object.entries(SOURCE_TYPE_LABELS) as [SourceType, string][]).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    {m.sourceType === "project" ? (
                      <input
                        type="text"
                        defaultValue={m.sourceValue ?? ""}
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          if (v && v !== (m.sourceValue ?? "")) handleUpdate(m, { sourceValue: v });
                        }}
                        className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-gray-200 w-56"
                      />
                    ) : (
                      <span className="text-gray-500 italic text-xs">n/a</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      step={1}
                      defaultValue={m.sortOrder}
                      onBlur={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v !== m.sortOrder) handleUpdate(m, { sortOrder: v });
                      }}
                      className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-gray-200 w-16"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleDelete(m.id)}
                      className="p-1 text-gray-500 hover:text-red-400 transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
