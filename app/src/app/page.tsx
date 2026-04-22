"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useConfigCheck } from "@/lib/hooks/useConfigCheck";
import { RefreshCw, AlertTriangle, CheckCircle2, ArrowUp, ArrowDown, Minus, ExternalLink } from "lucide-react";
import Link from "next/link";
import { DateRangePicker, getDefaultRange } from "./date-range-picker";
import type { TimeMode } from "@/lib/date-utils";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip,
  PieChart, Pie, Cell,
} from "recharts";

// ---- Types mirror lib/db/dashboard.ts payload ----
interface KpiTotals {
  grossReceived: number; salesGmv: number; withdrawsNet: number; platformRevenue: number;
  paidCount: number; failedCount: number; failedRate: number;
}
interface DailyPoint {
  date: string; grossReceived: number; salesGmv: number; withdrawsNet: number; platformRevenue: number;
}
interface MixBucket { count: number; amount: number; }
interface DashboardPayload {
  asOf: string;
  range: { today: string; monthStart: string; monthEnd: string; prevMonthSameWindowFrom: string; prevMonthSameWindowTo: string; };
  health: { source: string; ok: boolean; error?: string }[];
  mtd: KpiTotals;
  prevMtd: KpiTotals;
  ap: { openingBalance: number; closingBalance: number; periodSellerPayout: number; periodWithdrawsPaid: number; periodWithdrawFeeIncome: number } | null;
  daily: DailyPoint[];
  mix: { byGateway: Record<string, MixBucket>; byPaymentMethod: Record<string, MixBucket>; byStatus: Record<string, MixBucket> };
  pendingWithdraws: { count: number; gross: number; oldestAgeHours: number | null };
  reconciliation: {
    salesVsGateway: { left: number; right: number; diff: number };
    withdrawAPVsSalesAP: { left: number; right: number; diff: number };
  };
  memo: { count: number; total: number; byTarget: Record<string, number> };
  recent: {
    payments: { id: string; source: string; amount: number; status: string; date: string; reference: string; description: string | null }[];
    withdraws: { id: number; userEmail: string | null; totalAmount: number; netAmount: number; status: string; createdAt: string }[];
    memos: { id: string; date: string; target: string; amount: number; description: string }[];
  };
  error?: string;
}

function formatAmount(n: number, opts?: { sign?: boolean }): string {
  const sign = opts?.sign && n > 0 ? "+" : "";
  return sign + n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function formatCount(n: number): string {
  return n.toLocaleString();
}
function formatDate(s: string, withTime = false): string {
  const d = new Date(s);
  const date = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
  if (!withTime) return date;
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  return `${date} ${time}`;
}
function formatShortDate(s: string): string {
  return new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

const STATUS_COLORS: Record<string, string> = {
  paid: "bg-emerald-900/50 text-emerald-300",
  pending: "bg-yellow-900/50 text-yellow-300",
  waiting_confirmation: "bg-blue-900/50 text-blue-300",
  success: "bg-emerald-900/50 text-emerald-300",
  failed: "bg-red-900/50 text-red-300",
  reject: "bg-red-900/50 text-red-300",
  canceled: "bg-gray-700/50 text-gray-400",
  cancel: "bg-gray-700/50 text-gray-400",
};
const SOURCE_COLORS: Record<string, string> = {
  "gmo-gateway": "bg-blue-900/50 text-blue-300",
  "retohub-api": "bg-purple-900/50 text-purple-300",
  "retohub-vendor": "bg-cyan-900/50 text-cyan-300",
};
const MEMO_TARGET_LABELS: Record<string, string> = {
  sale_gross: "Sale → Gross Received",
  sale_payable: "Sale → Seller A/P",
  withdraw_payable: "Withdraw → Period Seller A/P",
  gateway_paid: "Gateway → Paid",
};
const PIE_COLORS = ["#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#A855F7", "#06B6D4", "#EC4899", "#84CC16"];

export default function Home() {
  useConfigCheck();

  const [payload, setPayload] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const defaultRange = useRef(getDefaultRange());
  const [dateFrom, setDateFrom] = useState(defaultRange.current.from);
  const [dateTo, setDateTo] = useState(defaultRange.current.to);
  const [timeMode, setTimeMode] = useState<TimeMode>("local");

  const fetchData = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({ from: dateFrom, to: dateTo, mode: timeMode });
    fetch(`/api/dashboard?${params}`)
      .then((r) => r.json())
      .then((res: DashboardPayload) => {
        if (res.error) setError(res.error);
        else { setPayload(res); setError(null); }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [dateFrom, dateTo, timeMode]);

  useEffect(() => { fetchData(); }, [fetchData]);

  function handleRangeChange(from: string, to: string, mode: TimeMode) {
    setDateFrom(from);
    setDateTo(to);
    setTimeMode(mode);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          {payload && (
            <p className="text-xs text-gray-500 mt-0.5">
              MTD {formatShortDate(payload.range.monthStart)} – {formatShortDate(payload.range.monthEnd)} · refreshed {formatDate(payload.asOf, true)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed text-gray-200 text-sm rounded transition-colors"
            title="Refresh"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
          <DateRangePicker onRangeChange={handleRangeChange} initialMode="local" />
        </div>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-700 text-red-300 px-4 py-3 rounded-lg mb-4">{error}</div>
      )}

      {/* Row 1 — MTD KPIs with Δ vs prior month same window */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
        <KpiCard label="Gross Received (MTD)" current={payload?.mtd.grossReceived ?? 0} previous={payload?.prevMtd.grossReceived ?? 0} loading={loading} unit="THB" />
        <KpiCard label="Sales GMV (MTD)" current={payload?.mtd.salesGmv ?? 0} previous={payload?.prevMtd.salesGmv ?? 0} loading={loading} unit="THB" />
        <KpiCard label="Withdraws Net (MTD)" current={payload?.mtd.withdrawsNet ?? 0} previous={payload?.prevMtd.withdrawsNet ?? 0} loading={loading} unit="THB" invertColor />
        <KpiCard label="Platform Revenue (MTD)" current={payload?.mtd.platformRevenue ?? 0} previous={payload?.prevMtd.platformRevenue ?? 0} loading={loading} unit="THB" />
      </div>

      {/* Row 2 — Health + alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-6">
        {/* Health dots */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-3">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-2">Source health</div>
          {loading ? <Skeleton h={6} /> : (
            <div className="grid grid-cols-2 gap-1.5">
              {(payload?.health ?? []).map((h) => (
                <div key={h.source} className="flex items-center gap-1.5 text-xs" title={h.error ?? "ok"}>
                  {h.ok ? <CheckCircle2 size={12} className="text-emerald-400" /> : <AlertTriangle size={12} className="text-red-400" />}
                  <span className={h.ok ? "text-gray-300" : "text-red-300"}>{h.source}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Reconciliation */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-3">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-2">Reconciliation (MTD)</div>
          {loading ? <Skeleton h={6} /> : payload && (
            <div className="space-y-1.5 text-xs">
              <ReconRow label="Sales vs Gateway" diff={payload.reconciliation.salesVsGateway.diff} />
              <ReconRow label="Withdraws A/P vs Sales A/P" diff={payload.reconciliation.withdrawAPVsSalesAP.diff} />
            </div>
          )}
        </div>

        {/* Pending withdraws */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-3">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-2 flex items-center justify-between">
            <span>Pending withdraws</span>
            <Link href="/retohub-withdraws" className="text-blue-400 hover:text-blue-300"><ExternalLink size={12} /></Link>
          </div>
          {loading ? <Skeleton h={6} /> : payload && (
            <div className="text-xs space-y-1">
              <div className="flex justify-between text-gray-300">
                <span>Count</span><span className="font-medium">{formatCount(payload.pendingWithdraws.count)}</span>
              </div>
              <div className="flex justify-between text-gray-300">
                <span>Gross THB</span><span className="font-mono">{formatAmount(payload.pendingWithdraws.gross)}</span>
              </div>
              <div className="flex justify-between text-gray-300">
                <span>Oldest age (hr)</span>
                <span className={`font-medium ${(payload.pendingWithdraws.oldestAgeHours ?? 0) > 48 ? "text-amber-300" : "text-gray-200"}`}>
                  {payload.pendingWithdraws.oldestAgeHours == null ? "—" : payload.pendingWithdraws.oldestAgeHours.toFixed(1)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Failed-rate + memos badge row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-6">
        <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-3 flex items-center justify-between">
          <span className="text-xs text-gray-500 uppercase tracking-wide">Failed/canceled rate (MTD)</span>
          {loading ? <Skeleton h={4} w={20} /> : payload && (() => {
            const r = payload.mtd.failedRate;
            const cls = r > 0.10 ? "text-red-400" : r > 0.05 ? "text-amber-300" : "text-emerald-400";
            return (
              <span className={`text-base font-semibold ${cls}`}>
                {(r * 100).toFixed(2)}% <span className="text-xs text-gray-500">({formatCount(payload.mtd.failedCount)} of {formatCount(payload.mtd.paidCount + payload.mtd.failedCount)})</span>
              </span>
            );
          })()}
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500 uppercase tracking-wide">Memo adjustments (MTD)</span>
            <Link href="/memos" className="text-blue-400 hover:text-blue-300"><ExternalLink size={12} /></Link>
          </div>
          {loading ? <Skeleton h={4} w={32} /> : payload && (
            <div className="flex items-baseline justify-between mt-1.5">
              <span className="text-base font-semibold text-gray-100">
                {formatCount(payload.memo.count)} <span className="text-xs text-gray-500">entries</span>
              </span>
              <span className={`text-sm font-mono ${payload.memo.total > 0 ? "text-emerald-300" : payload.memo.total < 0 ? "text-rose-300" : "text-gray-400"}`}>
                {formatAmount(payload.memo.total, { sign: true })}
              </span>
            </div>
          )}
          {payload && payload.memo.count > 0 && (
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px] text-gray-500">
              {Object.entries(payload.memo.byTarget).filter(([, v]) => v !== 0).map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <span>{MEMO_TARGET_LABELS[k] ?? k}</span>
                  <span className="font-mono">{formatAmount(v, { sign: true })}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 3 — A/P snapshot */}
      <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-2">Accounts Payable</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <APCard label="Closing A/P" value={payload?.ap?.closingBalance ?? 0} loading={loading} accent="amber" />
        <APCard label="Opening A/P" value={payload?.ap?.openingBalance ?? 0} loading={loading} />
        <APCard label="MTD Seller Payable (−)" value={-(payload?.ap?.periodSellerPayout ?? 0)} loading={loading} accent="rose" />
        <APCard label="MTD Withdraws + Fee (+)" value={(payload?.ap?.periodWithdrawsPaid ?? 0) + (payload?.ap?.periodWithdrawFeeIncome ?? 0)} loading={loading} accent="emerald" />
      </div>

      {/* Row 4 — Daily MTD trajectory */}
      <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-2">Daily MTD trajectory</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <SparkCard title="Gross Received" daily={payload?.daily ?? []} field="grossReceived" loading={loading} color="#3B82F6" />
        <SparkCard title="Sales GMV" daily={payload?.daily ?? []} field="salesGmv" loading={loading} color="#A855F7" />
        <SparkCard title="Withdraws Net" daily={payload?.daily ?? []} field="withdrawsNet" loading={loading} color="#F59E0B" />
        <SparkCard title="Platform Revenue" daily={payload?.daily ?? []} field="platformRevenue" loading={loading} color="#10B981" />
      </div>

      {/* Row 5 — Payment mix */}
      <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-2">MTD payment mix</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
        <MixCard title="By Gateway" data={payload?.mix.byGateway ?? {}} loading={loading} />
        <MixCard title="By Payment Method" data={payload?.mix.byPaymentMethod ?? {}} loading={loading} />
        <MixCard title="By Status" data={payload?.mix.byStatus ?? {}} loading={loading} />
      </div>

      {/* Row 6 — Recent activity */}
      <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-2">Recent activity</h2>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-6">
        <RecentPanel title="Last 10 payments" link="/transactions" loading={loading}>
          {payload?.recent.payments.map((p) => (
            <div key={p.id} className="flex items-center justify-between py-1.5 border-b border-gray-800/40 last:border-b-0 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`px-1.5 py-0.5 rounded text-[10px] ${SOURCE_COLORS[p.source] ?? "bg-gray-700 text-gray-300"}`}>{p.source}</span>
                <span className="text-gray-500 whitespace-nowrap">{formatDate(p.date, true)}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-1.5 py-0.5 rounded text-[10px] ${STATUS_COLORS[p.status] ?? "bg-gray-700 text-gray-300"}`}>{p.status}</span>
                <span className="font-mono text-gray-200 w-24 text-right">{formatAmount(p.amount)}</span>
              </div>
            </div>
          )) ?? null}
        </RecentPanel>

        <RecentPanel title="Last 5 withdraws" link="/retohub-withdraws" loading={loading}>
          {payload?.recent.withdraws.map((w) => (
            <div key={w.id} className="flex items-center justify-between py-1.5 border-b border-gray-800/40 last:border-b-0 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-gray-500 whitespace-nowrap">{formatDate(w.createdAt, true)}</span>
                <span className="text-gray-300 truncate">{w.userEmail ?? `#${w.id}`}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-1.5 py-0.5 rounded text-[10px] ${STATUS_COLORS[w.status] ?? "bg-gray-700 text-gray-300"}`}>{w.status}</span>
                <span className="font-mono text-gray-200 w-24 text-right">{formatAmount(w.netAmount)}</span>
              </div>
            </div>
          )) ?? null}
        </RecentPanel>

        <RecentPanel title="Last 5 memos" link="/memos" loading={loading}>
          {payload?.recent.memos.map((m) => (
            <div key={m.id} className="flex items-center justify-between py-1.5 border-b border-gray-800/40 last:border-b-0 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-gray-500 whitespace-nowrap">{formatDate(m.date)}</span>
                <code className="bg-gray-800 px-1 py-0.5 rounded text-gray-300 text-[10px] truncate">{m.target}</code>
              </div>
              <span className={`font-mono w-24 text-right ${m.amount > 0 ? "text-emerald-300" : m.amount < 0 ? "text-rose-300" : "text-gray-300"}`}>
                {formatAmount(m.amount, { sign: true })}
              </span>
            </div>
          )) ?? null}
        </RecentPanel>
      </div>
    </div>
  );
}

// ---------- Cards ----------

function KpiCard({ label, current, previous, loading, unit, invertColor }: {
  label: string; current: number; previous: number; loading: boolean; unit?: string; invertColor?: boolean;
}) {
  const delta = current - previous;
  const pct = previous !== 0 ? (delta / previous) * 100 : null;
  // For Withdraws Net higher is "more cash going out" — color is informational, not good/bad.
  let color = "text-gray-400";
  if (delta > 0) color = invertColor ? "text-amber-300" : "text-emerald-400";
  else if (delta < 0) color = invertColor ? "text-emerald-400" : "text-rose-400";
  const Arrow = delta > 0 ? ArrowUp : delta < 0 ? ArrowDown : Minus;
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
      <div className="text-xs text-gray-500 uppercase tracking-wide">{label}</div>
      {loading ? (
        <div className="h-8 w-32 bg-gray-800 rounded animate-pulse mt-1" />
      ) : (
        <div className="mt-1">
          <div className="flex items-baseline gap-1">
            <span className="text-xl font-bold text-gray-100">{formatAmount(current)}</span>
            {unit && <span className="text-xs text-gray-500">{unit}</span>}
          </div>
          <div className={`mt-1 text-xs flex items-center gap-1 ${color}`}>
            <Arrow size={12} />
            <span className="font-medium">{formatAmount(Math.abs(delta))}</span>
            {pct !== null && (
              <span className="text-gray-500">({pct >= 0 ? "+" : ""}{pct.toFixed(1)}%)</span>
            )}
            <span className="text-gray-600">vs prev month MTD</span>
          </div>
        </div>
      )}
    </div>
  );
}

function APCard({ label, value, loading, accent }: {
  label: string; value: number; loading: boolean; accent?: "amber" | "rose" | "emerald";
}) {
  const cls = accent === "amber" ? "text-amber-300"
    : accent === "rose" ? "text-rose-300"
    : accent === "emerald" ? "text-emerald-300"
    : "text-gray-200";
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
      <div className="text-xs text-gray-500 uppercase tracking-wide">{label}</div>
      {loading ? (
        <div className="h-7 w-32 bg-gray-800 rounded animate-pulse mt-1" />
      ) : (
        <div className="mt-1 text-lg font-semibold font-mono">
          <span className={cls}>{formatAmount(value)}</span>
        </div>
      )}
    </div>
  );
}

function ReconRow({ label, diff }: { label: string; diff: number }) {
  const ok = Math.abs(diff) < 0.01;
  const cls = ok ? "text-emerald-400" : Math.abs(diff) > 1000 ? "text-red-400" : "text-amber-300";
  const Arrow = ok ? CheckCircle2 : AlertTriangle;
  return (
    <div className="flex items-center justify-between">
      <span className="text-gray-400">{label}</span>
      <span className={`flex items-center gap-1 font-mono ${cls}`}>
        <Arrow size={11} />
        {formatAmount(diff, { sign: true })}
      </span>
    </div>
  );
}

function SparkCard({ title, daily, field, loading, color }: {
  title: string; daily: DailyPoint[]; field: keyof Omit<DailyPoint, "date">; loading: boolean; color: string;
}) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
      <div className="text-xs text-gray-500 uppercase tracking-wide mb-2">{title}</div>
      {loading ? (
        <div className="h-20 bg-gray-800 rounded animate-pulse" />
      ) : (
        <div className="h-20">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={daily} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
              <XAxis dataKey="date" tick={false} axisLine={false} />
              <YAxis hide />
              <Tooltip
                contentStyle={{ background: "#111827", border: "1px solid #1F2937", borderRadius: 6, fontSize: 11, color: "#E5E7EB" }}
                labelFormatter={(v) => formatShortDate(String(v))}
                formatter={(v) => [formatAmount(Number(v ?? 0)), title]}
              />
              <Line type="monotone" dataKey={field} stroke={color} strokeWidth={1.5} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

function MixCard({ title, data, loading }: { title: string; data: Record<string, MixBucket>; loading: boolean }) {
  const entries = Object.entries(data).map(([k, v]) => ({ name: k, count: v.count, value: v.amount }));
  const totalAmount = entries.reduce((s, e) => s + e.value, 0);
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
      <div className="text-xs text-gray-500 uppercase tracking-wide mb-2">{title}</div>
      {loading ? (
        <div className="h-44 bg-gray-800 rounded animate-pulse" />
      ) : entries.length === 0 ? (
        <div className="h-44 flex items-center justify-center text-xs text-gray-600">No data</div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <div className="h-32">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={entries} dataKey="value" nameKey="name" innerRadius={28} outerRadius={50} strokeWidth={0}>
                  {entries.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip
                  contentStyle={{ background: "#111827", border: "1px solid #1F2937", borderRadius: 6, fontSize: 11, color: "#E5E7EB" }}
                  formatter={(v, n) => [formatAmount(Number(v ?? 0)), String(n ?? "")]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="text-xs flex flex-col justify-center gap-0.5">
            {entries.map((e, i) => (
              <div key={e.name} className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                <span className="text-gray-300 truncate flex-1">{e.name}</span>
                <span className="text-gray-500 text-[10px]">
                  {totalAmount > 0 ? `${((e.value / totalAmount) * 100).toFixed(0)}%` : "0%"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function RecentPanel({ title, link, loading, children }: {
  title: string; link?: string; loading: boolean; children: React.ReactNode;
}) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-gray-500 uppercase tracking-wide">{title}</span>
        {link && (
          <Link href={link} className="text-blue-400 hover:text-blue-300"><ExternalLink size={12} /></Link>
        )}
      </div>
      {loading ? <Skeleton h={6} /> : children}
    </div>
  );
}

function Skeleton({ h = 4, w }: { h?: number; w?: number }) {
  return <div className={`h-${h} ${w ? `w-${w}` : "w-full"} bg-gray-800 rounded animate-pulse`} />;
}
