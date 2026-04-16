"use client";

import { useEffect, useState, useCallback } from "react";
import { useConfigCheck } from "@/lib/hooks/useConfigCheck";
import { Trash2, Plus } from "lucide-react";

interface Entry {
  id: string;
  partnerId: number;
  label: string;
}

export default function VendorExcludePartnersPage() {
  useConfigCheck();

  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [partnerId, setPartnerId] = useState("");
  const [label, setLabel] = useState("");

  const fetchEntries = useCallback(() => {
    setLoading(true);
    fetch("/api/vendor-exclude-partners")
      .then((r) => r.json())
      .then((res) => {
        if (res.error) setError(res.error);
        else { setEntries(res.data); setError(null); }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchEntries(); }, [fetchEntries]);

  async function handleAdd() {
    const pid = Number(partnerId);
    if (!Number.isFinite(pid) || pid <= 0) return;
    setSaving(true);
    try {
      const res = await fetch("/api/vendor-exclude-partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partnerId: pid, label: label.trim() }),
      });
      const data = await res.json();
      if (data.error) { setError(data.error); return; }
      setPartnerId("");
      setLabel("");
      fetchEntries();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/vendor-exclude-partners?id=${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.error) { setError(data.error); return; }
      fetchEntries();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to delete");
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Vendor Exclude Partners</h1>
      <p className="text-sm text-gray-500 mb-4">
        Partner IDs listed here are excluded from the Monthly Summary Sales table when pulling
        retohub-vendor data. Use this to avoid double-counting transactions that originate from
        retohub-api (e.g. UID items that call retohub-vendor).
      </p>

      {error && (
        <div className="bg-red-900/30 border border-red-700 text-red-300 px-4 py-3 rounded-lg mb-4">
          {error}
        </div>
      )}

      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 mb-6">
        <h2 className="text-sm font-medium text-gray-300 mb-3">Add Excluded Partner</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Partner ID</label>
            <input
              type="number"
              min={1}
              step={1}
              value={partnerId}
              onChange={(e) => setPartnerId(e.target.value)}
              placeholder="e.g. 1"
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200 placeholder-gray-600 w-28"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Label (optional)</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. retohub-api (UID)"
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200 placeholder-gray-600 w-56"
            />
          </div>
          <button
            onClick={handleAdd}
            disabled={saving || !partnerId}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm rounded transition-colors"
          >
            <Plus size={14} />
            Add
          </button>
        </div>
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 text-gray-400 text-left">
              <th className="px-4 py-3 font-medium w-32">Partner ID</th>
              <th className="px-4 py-3 font-medium">Label</th>
              <th className="px-4 py-3 font-medium w-16"></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 2 }).map((_, i) => (
                <tr key={i} className="border-b border-gray-800/50">
                  {Array.from({ length: 3 }).map((_, j) => (
                    <td key={j} className="px-4 py-3">
                      <div className="h-4 bg-gray-800 rounded animate-pulse" />
                    </td>
                  ))}
                </tr>
              ))
            ) : entries.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-gray-500">
                  No excluded partners. All retohub-vendor transactions will be included in Monthly Summary.
                </td>
              </tr>
            ) : (
              entries.map((e) => (
                <tr key={e.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                  <td className="px-4 py-3 font-mono text-gray-200">{e.partnerId}</td>
                  <td className="px-4 py-3 text-gray-300">{e.label}</td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleDelete(e.id)}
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
