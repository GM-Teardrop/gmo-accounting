"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface DbFields {
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
}

const emptyDb: DbFields = { host: "", port: "5432", user: "", password: "", database: "" };

export default function SetupPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"manual" | "import">("manual");
  const [appDb, setAppDb] = useState<DbFields>({ ...emptyDb });
  const [gmoGateway, setGmoGateway] = useState<DbFields>({ ...emptyDb });
  const [retohubApi, setRetohubApi] = useState<DbFields>({ ...emptyDb });
  const [retohubVendor, setRetohubVendor] = useState<DbFields>({ ...emptyDb });
  const [importPassword, setImportPassword] = useState("");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleManualSave() {
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/config/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          app_db: { ...appDb, port: Number(appDb.port) },
          gmo_gateway: { ...gmoGateway, port: Number(gmoGateway.port) },
          retohub_api: { ...retohubApi, port: Number(retohubApi.port) },
          retohub_vendor: { ...retohubVendor, port: Number(retohubVendor.port) },
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      router.push("/");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleImport() {
    if (!importFile || !importPassword) {
      setError("File and password are required");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", importFile);
      formData.append("password", importPassword);
      const res = await fetch("/api/config/import", { method: "POST", body: formData });
      if (!res.ok) throw new Error(await res.text());
      router.push("/");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Import failed");
    } finally {
      setSaving(false);
    }
  }

  function DbForm({ label, value, onChange }: { label: string; value: DbFields; onChange: (v: DbFields) => void }) {
    return (
      <fieldset className="border border-gray-700 rounded p-4 mb-4">
        <legend className="text-sm font-semibold px-2">{label}</legend>
        <div className="grid grid-cols-2 gap-3">
          <input className="bg-gray-800 border border-gray-600 rounded px-3 py-2 text-sm" placeholder="Host" value={value.host} onChange={(e) => onChange({ ...value, host: e.target.value })} />
          <input className="bg-gray-800 border border-gray-600 rounded px-3 py-2 text-sm" placeholder="Port" value={value.port} onChange={(e) => onChange({ ...value, port: e.target.value })} />
          <input className="bg-gray-800 border border-gray-600 rounded px-3 py-2 text-sm" placeholder="Username" value={value.user} onChange={(e) => onChange({ ...value, user: e.target.value })} />
          <input className="bg-gray-800 border border-gray-600 rounded px-3 py-2 text-sm" placeholder="Password" type="password" value={value.password} onChange={(e) => onChange({ ...value, password: e.target.value })} />
          <input className="bg-gray-800 border border-gray-600 rounded px-3 py-2 text-sm col-span-2" placeholder="Database name" value={value.database} onChange={(e) => onChange({ ...value, database: e.target.value })} />
        </div>
      </fieldset>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl">
        <h1 className="text-2xl font-bold mb-6">GMO Accounting — Setup</h1>

        <div className="flex gap-4 mb-6">
          <button onClick={() => setMode("manual")} className={`px-4 py-2 rounded text-sm font-medium ${mode === "manual" ? "bg-blue-600" : "bg-gray-700"}`}>
            Manual Entry
          </button>
          <button onClick={() => setMode("import")} className={`px-4 py-2 rounded text-sm font-medium ${mode === "import" ? "bg-blue-600" : "bg-gray-700"}`}>
            Import Config File
          </button>
        </div>

        {error && <div className="bg-red-900/50 border border-red-700 text-red-300 rounded p-3 mb-4 text-sm">{error}</div>}

        {mode === "manual" ? (
          <div>
            <DbForm label="App Database (read/write — shared)" value={appDb} onChange={setAppDb} />
            <DbForm label="GMO Payment Gateway (readonly)" value={gmoGateway} onChange={setGmoGateway} />
            <DbForm label="Retohub API (readonly)" value={retohubApi} onChange={setRetohubApi} />
            <DbForm label="Retohub Vendor (readonly)" value={retohubVendor} onChange={setRetohubVendor} />
            <button onClick={handleManualSave} disabled={saving} className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded py-3 font-medium">
              {saving ? "Saving..." : "Save & Continue"}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="block text-sm mb-1">Config File (.config)</label>
              <input type="file" accept=".config" onChange={(e) => setImportFile(e.target.files?.[0] ?? null)} className="w-full bg-gray-800 border border-gray-600 rounded px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-sm mb-1">Password</label>
              <input type="password" value={importPassword} onChange={(e) => setImportPassword(e.target.value)} className="w-full bg-gray-800 border border-gray-600 rounded px-3 py-2 text-sm" placeholder="Enter import password" />
            </div>
            <button onClick={handleImport} disabled={saving} className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded py-3 font-medium">
              {saving ? "Importing..." : "Import & Continue"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
