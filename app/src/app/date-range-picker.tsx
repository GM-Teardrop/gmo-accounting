"use client";

import { useState } from "react";
import { Calendar } from "lucide-react";
import {
  getLastMonthRange,
  toUtcRange,
  TIME_MODE_LABELS,
  type TimeMode,
} from "@/lib/date-utils";

interface DateRangePickerProps {
  onRangeChange: (from: string, to: string, mode: TimeMode) => void;
}

export function DateRangePicker({ onRangeChange }: DateRangePickerProps) {
  const defaults = getLastMonthRange();
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [timeMode, setTimeMode] = useState<TimeMode>("localbank");

  function apply() {
    if (timeMode === "localbank") {
      // Send raw calendar dates — SQL will filter by reporting_date
      onRangeChange(from, to, timeMode);
    } else {
      const range = toUtcRange(from, to, timeMode);
      onRangeChange(range.from, range.to, timeMode);
    }
  }

  // Auto-apply on first render handled by parent calling with defaults

  return (
    <div className="flex flex-wrap items-center gap-3">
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

/** Returns the default range for initial load (localbank mode, last month) */
export function getDefaultRange(): { from: string; to: string } {
  // localbank sends raw calendar dates
  return getLastMonthRange();
}
