"use client";

import { useEffect, useState, useCallback } from "react";
import { useConfigCheck } from "@/lib/hooks/useConfigCheck";
import { Trash2, Plus } from "lucide-react";

interface Share {
  id: string;
  projectName: string;
  itemType?: string;
  startDate?: string;
  sharePercent: number;
}

export default function PartnerSharesPage() {
  useConfigCheck();

  const [shares, setShares] = useState<Share[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [projectName, setProjectName] = useState("");
  const [itemType, setItemType] = useState("");
  const [startDate, setStartDate] = useState("");
  const [sharePercent, setSharePercent] = useState("0");

  const fetchShares = useCallback(() => {
    setLoading(true);
    fetch("/api/partner-shares")
      .then((r) => r.json())
      .then((res) => {
        if (res.error) setError(res.error);
        else {
          setShares(res.data);
          setError(null);
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchShares();
  }, [fetchShares]);

  async function handleAdd() {
    const pct = Number(sharePercent);
    if (!projectName.trim() || !Number.isFinite(pct) || pct < 0 || pct > 100) return;
    setSaving(true);
    try {
      const res = await fetch("/api/partner-shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectName: projectName.trim(),
          itemType: itemType.trim(),
          startDate: startDate.trim(),
          sharePercent: pct,
        }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        return;
      }
      setProjectName("");
      setItemType("");
      setStartDate("");
      setSharePercent("0");
      fetchShares();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate(s: Share, patch: { sharePercent?: number; startDate?: string }) {
    const pct = patch.sharePercent ?? s.sharePercent;
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return;
    try {
      const res = await fetch("/api/partner-shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: s.id,
          projectName: s.projectName,
          itemType: s.itemType ?? "",
          startDate: patch.startDate !== undefined ? patch.startDate : s.startDate ?? "",
          sharePercent: pct,
        }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        return;
      }
      fetchShares();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to update");
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/partner-shares?id=${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        return;
      }
      fetchShares();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to delete");
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Partner Shares</h1>
      <p className="text-sm text-gray-500 mb-4">
        Set the partner share percentage per project, optionally scoped to a specific
        item type (e.g. <code className="text-gray-400">express</code>,{" "}
        <code className="text-gray-400">rav</code>,{" "}
        <code className="text-gray-400">official</code>). Leave Item Type empty to make
        the entry a wildcard — it applies to any type under the project that doesn&apos;t have
        its own explicit entry. Set a Start Date to have the rate take effect from that
        day forward; add another row with the same Project + Item Type and a later Start
        Date to switch rates. Empty Start Date = effective from forever. Partner share is
        deducted from commission when computing Platform Revenue in the Monthly Summary
        report. Projects without an entry default to 0%.
      </p>

      {error && (
        <div className="bg-red-900/30 border border-red-700 text-red-300 px-4 py-3 rounded-lg mb-4">
          {error}
        </div>
      )}

      {/* Add new share */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 mb-6">
        <h2 className="text-sm font-medium text-gray-300 mb-3">Add / Update Project Share</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Project Name</label>
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. I Love Burger"
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200 placeholder-gray-600 w-56"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Item Type (optional)</label>
            <input
              type="text"
              value={itemType}
              onChange={(e) => setItemType(e.target.value)}
              placeholder="e.g. official (empty = all types)"
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200 placeholder-gray-600 w-56"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Start Date (optional)</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200 w-44"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Partner Share %</label>
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              value={sharePercent}
              onChange={(e) => setSharePercent(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200 w-24"
            />
          </div>
          <button
            onClick={handleAdd}
            disabled={saving || !projectName.trim()}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm rounded transition-colors"
          >
            <Plus size={14} />
            Save
          </button>
        </div>
      </div>

      {/* Existing shares */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 text-gray-400 text-left">
              <th className="px-4 py-3 font-medium">Project</th>
              <th className="px-4 py-3 font-medium w-48">Item Type</th>
              <th className="px-4 py-3 font-medium w-44">Start Date</th>
              <th className="px-4 py-3 font-medium w-40">Partner Share %</th>
              <th className="px-4 py-3 font-medium w-16"></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 2 }).map((_, i) => (
                <tr key={i} className="border-b border-gray-800/50">
                  {Array.from({ length: 5 }).map((_, j) => (
                    <td key={j} className="px-4 py-3">
                      <div className="h-4 bg-gray-800 rounded animate-pulse" />
                    </td>
                  ))}
                </tr>
              ))
            ) : shares.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                  No partner shares configured. Default: 0% for all projects.
                </td>
              </tr>
            ) : (
              [...shares]
                .sort((a, b) => {
                  const p = a.projectName.localeCompare(b.projectName);
                  if (p !== 0) return p;
                  const t = (a.itemType ?? "").localeCompare(b.itemType ?? "");
                  if (t !== 0) return t;
                  return (a.startDate ?? "").localeCompare(b.startDate ?? "");
                })
                .map((s) => (
                <tr key={s.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                  <td className="px-4 py-3 text-gray-200 font-medium">{s.projectName}</td>
                  <td className="px-4 py-3 text-gray-300 text-xs">
                    {s.itemType ? (
                      <code className="bg-gray-800 px-2 py-0.5 rounded text-gray-200">{s.itemType}</code>
                    ) : (
                      <span className="text-gray-500 italic">all types</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="date"
                      defaultValue={s.startDate ?? ""}
                      onBlur={(e) => {
                        const v = e.target.value;
                        if (v !== (s.startDate ?? "")) handleUpdate(s, { startDate: v });
                      }}
                      className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-gray-200 w-40"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      defaultValue={s.sharePercent}
                      onBlur={(e) => {
                        const v = Number(e.target.value);
                        if (v !== s.sharePercent) handleUpdate(s, { sharePercent: v });
                      }}
                      className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-gray-200 w-20"
                    />
                    <span className="ml-2 text-gray-500 text-xs">%</span>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleDelete(s.id)}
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
