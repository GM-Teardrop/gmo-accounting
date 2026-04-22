"use client";

import { useState } from "react";
import { Calendar } from "lucide-react";
import {
  getLastMonthRange,
  getTodayRange,
  getYesterdayRange,
  getThisWeekRange,
  getLastWeekRange,
  getThisMonthRange,
  getMonthBeforeLastRange,
  getThisQuarterRange,
  getThisYearRange,
  getLastYearRange,
  toUtcRange,
  TIME_MODE_LABELS,
  type TimeMode,
} from "@/lib/date-utils";

interface DateRangePickerProps {
  onRangeChange: (from: string, to: string, mode: TimeMode) => void;
  initialMode?: TimeMode;
}

const PRESETS: { key: string; label: string; range: () => { from: string; to: string } }[] = [
  { key: "today", label: "Today", range: getTodayRange },
  { key: "yesterday", label: "Yesterday", range: getYesterdayRange },
  { key: "this-week", label: "This week (Mon–Sun)", range: getThisWeekRange },
  { key: "last-week", label: "Last week", range: getLastWeekRange },
  { key: "this-month", label: "This month", range: getThisMonthRange },
  { key: "last-month", label: "Last month", range: getLastMonthRange },
  { key: "month-before-last", label: "Month before last", range: getMonthBeforeLastRange },
  { key: "this-quarter", label: "This quarter", range: getThisQuarterRange },
  { key: "this-year", label: "This year", range: getThisYearRange },
  { key: "last-year", label: "Last year", range: getLastYearRange },
];

export function DateRangePicker({ onRangeChange, initialMode = "localbank" }: DateRangePickerProps) {
  const defaults = getThisMonthRange();
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [timeMode, setTimeMode] = useState<TimeMode>(initialMode);
  const [presetKey, setPresetKey] = useState("");

  function apply() {
    // Always send raw calendar dates — SQL handles timezone per mode
    onRangeChange(from, to, timeMode);
  }

  function handlePresetChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const key = e.target.value;
    setPresetKey(""); // reset so the same preset can be re-picked
    if (!key) return;
    const preset = PRESETS.find((p) => p.key === key);
    if (!preset) return;
    const r = preset.range();
    setFrom(r.from);
    setTo(r.to);
    onRangeChange(r.from, r.to, timeMode);
  }

  // Auto-apply on first render handled by parent calling with defaults

  return (
    <div className="flex flex-wrap items-center gap-3">
      <select
        value={presetKey}
        onChange={handlePresetChange}
        className="bg-gray-900 border border-gray-700 rounded px-2 py-1 text-sm text-gray-200 focus:outline-none focus:border-blue-600"
        title="Quick range"
      >
        <option value="">Quick range…</option>
        {PRESETS.map((p) => (
          <option key={p.key} value={p.key}>{p.label}</option>
        ))}
      </select>

      <div className="flex items-center gap-2">
        <Calendar size={16} className="text-gray-500" />
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="bg-gray-900 border border-gray-700 rounded px-2 py-1 text-sm text-gray-200 focus:outline-none focus:border-blue-600"
        />
        <span className="text-gray-600">to</span>
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="bg-gray-900 border border-gray-700 rounded px-2 py-1 text-sm text-gray-200 focus:outline-none focus:border-blue-600"
        />
      </div>

      {/* Time mode toggle */}
      <div className="flex rounded-lg border border-gray-700 overflow-hidden">
        {(Object.keys(TIME_MODE_LABELS) as TimeMode[]).map((mode) => (
          <button
            key={mode}
            onClick={() => setTimeMode(mode)}
            className={`px-2.5 py-1 text-xs transition-colors ${
              timeMode === mode
                ? "bg-blue-600 text-white"
                : "bg-gray-900 text-gray-400 hover:text-gray-200"
            }`}
          >
            {TIME_MODE_LABELS[mode]}
          </button>
        ))}
      </div>

      <button
        onClick={apply}
        className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded transition-colors"
      >
        Apply
      </button>
    </div>
  );
}

/** Returns the default range for initial load (localbank mode, this month) */
export function getDefaultRange(): { from: string; to: string } {
  // localbank sends raw calendar dates
  return getThisMonthRange();
}
