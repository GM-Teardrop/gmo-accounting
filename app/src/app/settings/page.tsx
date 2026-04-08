"use client";

import { useState, useEffect } from "react";

interface ConnectionStatus {
  name: string;
  label: string;
  status: "connected" | "error" | "checking";
  error?: string;
}

export default function SettingsPage() {
  const [connections, setConnections] = useState<ConnectionStatus[]>([
    { name: "app", label: "App Database", status: "checking" },
    { name: "gmo_gateway", label: "GMO Payment Gateway", status: "checking" },
    { name: "retohub_api", label: "Retohub API", status: "checking" },
    { name: "retohub_vendor", label: "Retohub Vendor", status: "checking" },
  ]);
  const [exportPassword, setExportPassword] = useState("");
  const [importPassword, setImportPassword] = useState("");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    checkConnections();
  }, []);

  async function checkConnections() {
    try {
      const res = await fetch("/api/config/status");
      if (res.ok) {
        const data = await res.json();
        setConnections(data.connections);
      }
    } catch {
      // ignore
    }
  }

  async function handleExport() {
    if (!exportPassword) {
      setError("Export password is required");
      return;
    }
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/config/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: exportPassword }),
      });
      if (!res.ok) throw new Error(await res.text());
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "gmo-accounting.config";
      a.click();
      URL.revokeObjectURL(url);
      setExportPassword("");
      setMessage("Config exported successfully");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Export failed");
    }
  }

  async function handleImport() {
    if (!importFile || !importPassword) {
      setError("File and password are required");
      return;
    }
    setError("");
    setMessage("");
    try {
      const formData = new FormData();
      formData.append("file", importFile);
      formData.append("password", importPassword);
      const res = await fetch("/api/config/import", { method: "POST", body: formData });
      if (!res.ok) throw new Error(await res.text());
      setImportPassword("");
      setImportFile(null);
      setMessage("Config imported successfully. Reconnecting...");
      checkConnections();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Import failed");
    }
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Settings</h1>

      {message && <div className="bg-green-900/50 border border-green-700 text-green-300 rounded p-3 mb-4 text-sm">{message}</div>}
      {error && <div className="bg-red-900/50 border border-red-700 text-red-300 rounded p-3 mb-4 text-sm">{error}</div>}

      {/* Connection Status */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-3">Connection Status</h2>
        <div className="space-y-2">
          {connections.map((conn) => (
            <div key={conn.name} className="flex items-center justify-between bg-gray-800 rounded px-4 py-3">
              <span className="text-sm font-medium">{conn.label}</span>
              <span className={`text-xs px-2 py-1 rounded ${
                conn.status === "connected" ? "bg-green-900 text-green-300" :
                conn.status === "error" ? "bg-red-900 text-red-300" :
                "bg-yellow-900 text-yellow-300"
              }`}>
                {conn.status === "connected" ? "Connected" : conn.status === "error" ? conn.error ?? "Error" : "Checking..."}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Export */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-3">Export Config</h2>
        <p className="text-sm text-gray-400 mb-3">Download an encrypted config file to share with teammates.</p>
        <div className="flex gap-3">
          <input type="password" value={exportPassword} onChange={(e) => setExportPassword(e.target.value)} placeholder="Enter export password" className="flex-1 bg-gray-800 border border-gray-600 rounded px-3 py-2 text-sm" />
          <button onClick={handleExport} className="bg-blue-600 hover:bg-blue-700 text-white rounded px-4 py-2 text-sm font-medium">Export</button>
        </div>
      </section>

      {/* Import */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-3">Import Config</h2>
        <p className="text-sm text-gray-400 mb-3">Upload a config file received from a teammate.</p>
        <div className="space-y-3">
          <input type="file" accept=".config" onChange={(e) => setImportFile(e.target.files?.[0] ?? null)} className="w-full bg-gray-800 border border-gray-600 rounded px-3 py-2 text-sm" />
          <div className="flex gap-3">
            <input type="password" value={importPassword} onChange={(e) => setImportPassword(e.target.value)} placeholder="Enter import password" className="flex-1 bg-gray-800 border border-gray-600 rounded px-3 py-2 text-sm" />
            <button onClick={handleImport} className="bg-blue-600 hover:bg-blue-700 text-white rounded px-4 py-2 text-sm font-medium">Import</button>
          </div>
        </div>
      </section>
    </div>
  );
}
