"use client";

import { useEffect, useState, useCallback } from "react";
import { useConfigCheck } from "@/lib/hooks/useConfigCheck";
import { Trash2, Plus } from "lucide-react";

interface Mapping {
  id: string;
  matchType: string;
  matchValue: string;
  projectName: string;
}

export default function ProjectMappingsPage() {
  useConfigCheck();

  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // New mapping form
  const [matchType, setMatchType] = useState("item_type");
  const [matchValue, setMatchValue] = useState("");
  const [projectName, setProjectName] = useState("");

  const fetchMappings = useCallback(() => {
    setLoading(true);
    fetch("/api/project-mappings")
      .then((r) => r.json())
      .then((res) => {
        if (res.error) setError(res.error);
        else { setMappings(res.data); setError(null); }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchMappings(); }, [fetchMappings]);

  async function handleAdd() {
    if (!matchValue.trim() || !projectName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/project-mappings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchType, matchValue: matchValue.trim(), projectName: projectName.trim() }),
      });
      const data = await res.json();
      if (data.error) { setError(data.error); return; }
      setMatchValue("");
      setProjectName("");
      fetchMappings();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/project-mappings?id=${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.error) { setError(data.error); return; }
      fetchMappings();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to delete");
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Project Mappings</h1>
      <p className="text-sm text-gray-500 mb-4">
        Map item types or store names to project names for report grouping. Mappings override the default game/store name resolution.
      </p>

      {error && (
        <div className="bg-red-900/30 border border-red-700 text-red-300 px-4 py-3 rounded-lg mb-4">
          {error}
        </div>
      )}

      {/* Add new mapping */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 mb-6">
        <h2 className="text-sm font-medium text-gray-300 mb-3">Add Mapping</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Match Type</label>
            <select
              value={matchType}
              onChange={(e) => setMatchType(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200"
            >
              <option value="item_type">Item Type</option>
              <option value="game_name">Game Name</option>
              <option value="brand_name">Brand Name</option>
              <option value="partner_name">Partner Name</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Match Value</label>
            <input
              type="text"
              value={matchValue}
              onChange={(e) => setMatchValue(e.target.value)}
              placeholder={matchType === "item_type" ? "e.g. uid, wepay" : matchType === "game_name" ? "e.g. I LOVE BURGER" : matchType === "partner_name" ? "e.g. My Partner" : "e.g. I Love Burger"}
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200 placeholder-gray-600 w-48"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Project Name</label>
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. Reto Hub"
              className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-200 placeholder-gray-600 w-48"
            />
          </div>
          <button
            onClick={handleAdd}
            disabled={saving || !matchValue.trim() || !projectName.trim()}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm rounded transition-colors"
          >
            <Plus size={14} />
            Add
          </button>
        </div>
      </div>

      {/* Existing mappings */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 text-gray-400 text-left">
              <th className="px-4 py-3 font-medium">Match Type</th>
              <th className="px-4 py-3 font-medium">Match Value</th>
              <th className="px-4 py-3 font-medium">Project Name</th>
              <th className="px-4 py-3 font-medium w-16"></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <tr key={i} className="border-b border-gray-800/50">
                  {Array.from({ length: 4 }).map((_, j) => (
                    <td key={j} className="px-4 py-3">
                      <div className="h-4 bg-gray-800 rounded animate-pulse" />
                    </td>
                  ))}
                </tr>
              ))
            ) : mappings.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-gray-500">
                  No mappings configured. Default resolution: escrow types use game name, official types use store name.
                </td>
              </tr>
            ) : (
              mappings.map((m) => (
                <tr key={m.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded text-xs bg-gray-700 text-gray-300">{m.matchType}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-200">{m.matchValue}</td>
                  <td className="px-4 py-3 text-gray-200 font-medium">{m.projectName}</td>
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
