import type { TimeMode } from "./types";
export type { TimeMode };

const LOCAL_OFFSET_HOURS = 7; // UTC+7

/**
 * Get current month range (1st to last day) in the user's selected time mode.
 * Returns { from: "YYYY-MM-DD", to: "YYYY-MM-DD" } as date strings for the input fields.
 */
export function getLastMonthRange(): { from: string; to: string } {
  // Use UTC+7 for display dates, default to LAST month
  const now = new Date(Date.now() + LOCAL_OFFSET_HOURS * 3600_000);
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const firstDay = new Date(Date.UTC(y, m - 1, 1)); // 1st of last month
  const lastDay = new Date(Date.UTC(y, m, 0)); // last day of last month

  return {
    from: firstDay.toISOString().slice(0, 10),
    to: lastDay.toISOString().slice(0, 10),
  };
}

// --- Quick range presets (all in UTC+7) ---

function nowLocal(): Date {
  return new Date(Date.now() + LOCAL_OFFSET_HOURS * 3600_000);
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function getTodayRange(): { from: string; to: string } {
  const d = isoDate(nowLocal());
  return { from: d, to: d };
}

export function getYesterdayRange(): { from: string; to: string } {
  const d = nowLocal();
  d.setUTCDate(d.getUTCDate() - 1);
  const s = isoDate(d);
  return { from: s, to: s };
}

/** Mon–Sun (inclusive) of the current week. */
export function getThisWeekRange(): { from: string; to: string } {
  const today = nowLocal();
  const dowMon = (today.getUTCDay() + 6) % 7; // 0=Mon..6=Sun
  const mon = new Date(today);
  mon.setUTCDate(mon.getUTCDate() - dowMon);
  const sun = new Date(mon);
  sun.setUTCDate(sun.getUTCDate() + 6);
  return { from: isoDate(mon), to: isoDate(sun) };
}

export function getLastWeekRange(): { from: string; to: string } {
  const this_ = getThisWeekRange();
  const mon = new Date(`${this_.from}T00:00:00Z`);
  mon.setUTCDate(mon.getUTCDate() - 7);
  const sun = new Date(mon);
  sun.setUTCDate(sun.getUTCDate() + 6);
  return { from: isoDate(mon), to: isoDate(sun) };
}

export function getThisMonthRange(): { from: string; to: string } {
  const now = nowLocal();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  return {
    from: isoDate(new Date(Date.UTC(y, m, 1))),
    to: isoDate(new Date(Date.UTC(y, m + 1, 0))),
  };
}

/** Previous month + current month (full calendar ranges, end of this month). */
export function getLast2MonthsRange(): { from: string; to: string } {
  const now = nowLocal();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  return {
    from: isoDate(new Date(Date.UTC(y, m - 1, 1))),  // 1st of previous month
    to: isoDate(new Date(Date.UTC(y, m + 1, 0))),    // last day of current month
  };
}

export function getThisQuarterRange(): { from: string; to: string } {
  const now = nowLocal();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const qStart = Math.floor(m / 3) * 3;
  return {
    from: isoDate(new Date(Date.UTC(y, qStart, 1))),
    to: isoDate(new Date(Date.UTC(y, qStart + 3, 0))),
  };
}

export function getThisYearRange(): { from: string; to: string } {
  const y = nowLocal().getUTCFullYear();
  return {
    from: isoDate(new Date(Date.UTC(y, 0, 1))),
    to: isoDate(new Date(Date.UTC(y, 12, 0))),
  };
}

export function getLastYearRange(): { from: string; to: string } {
  const y = nowLocal().getUTCFullYear() - 1;
  return {
    from: isoDate(new Date(Date.UTC(y, 0, 1))),
    to: isoDate(new Date(Date.UTC(y, 12, 0))),
  };
}

/**
 * Convert a date range + time mode to UTC ISO strings for the API.
 *
 * - utc:       from 00:00 UTC to 23:59:59 UTC
 * - local:     from 00:00 UTC+7 to 23:59:59 UTC+7
 * - localbank: from 23:00 UTC+7 (previous day) to 22:59:59 UTC+7
 */
export function toUtcRange(
  fromDate: string,
  toDate: string,
  mode: TimeMode
): { from: string; to: string } {
  switch (mode) {
    case "utc": {
      return {
        from: `${fromDate}T00:00:00.000Z`,
        to: `${toDate}T23:59:59.999Z`,
      };
    }
    case "local": {
      // 00:00 UTC+7 = 17:00 UTC previous day
      const fromUtc = shiftHours(fromDate, "00:00", -LOCAL_OFFSET_HOURS);
      // 23:59:59 UTC+7 = 16:59:59 UTC same day
      const toUtc = shiftHours(toDate, "23:59:59.999", -LOCAL_OFFSET_HOURS);
      return { from: fromUtc, to: toUtc };
    }
    case "localbank": {
      // Banking day starts at 23:00 UTC+7 of the previous calendar day
      // So "from" date at 23:00 UTC+7 minus 1 day = (from-1) 23:00 UTC+7 = (from-1) 16:00 UTC
      const fromDateObj = new Date(`${fromDate}T00:00:00Z`);
      fromDateObj.setUTCDate(fromDateObj.getUTCDate() - 1);
      const prevDay = fromDateObj.toISOString().slice(0, 10);
      const fromUtc = shiftHours(prevDay, "23:00:00.000", -LOCAL_OFFSET_HOURS);
      // Banking day ends at 22:59:59 UTC+7
      const toUtc = shiftHours(toDate, "22:59:59.999", -LOCAL_OFFSET_HOURS);
      return { from: fromUtc, to: toUtc };
    }
  }
}

function shiftHours(dateStr: string, timeStr: string, offsetHours: number): string {
  const d = new Date(`${dateStr}T${timeStr}Z`);
  d.setUTCHours(d.getUTCHours() + offsetHours);
  return d.toISOString();
}

/**
 * Format a UTC date string for display in the selected time mode.
 * - utc: show as-is
 * - local/localbank: shift to UTC+7
 */
export function formatDateForMode(dateStr: string | null, mode: TimeMode, includeTime = false): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (mode !== "utc") {
    d.setUTCHours(d.getUTCHours() + LOCAL_OFFSET_HOURS);
  }
  const datePart = d.toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
  });
  if (!includeTime) return datePart;
  const timePart = d.toLocaleTimeString("en-GB", {
    hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  });
  return `${datePart} ${timePart}`;
}

/**
 * Get the "report date" from a UTC date string.
 * - utc: UTC date portion
 * - local: UTC+7 date portion
 * - localbank: UTC+7 date, but 23:00+ counts as next calendar day
 */
export function getReportDate(dateStr: string | null, mode: TimeMode): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (mode !== "utc") {
    d.setUTCHours(d.getUTCHours() + LOCAL_OFFSET_HOURS);
  }
  if (mode === "localbank" && d.getUTCHours() >= 23) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return d.toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
  });
}

export const TIME_MODE_LABELS: Record<TimeMode, string> = {
  utc: "UTC",
  local: "Local (UTC+7)",
  localbank: "Bank (23:00-22:59)",
};
