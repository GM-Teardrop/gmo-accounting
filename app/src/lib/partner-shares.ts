import fs from "fs";
import path from "path";

const SHARES_PATH = path.join(process.cwd(), "config", "partner-shares.json");

export interface PartnerShareEntry {
  id: string;
  projectName: string;
  // Optional: when omitted/empty, this entry is the wildcard for the project
  // (applies to any item type that doesn't have an explicit entry).
  itemType?: string;
  // Optional: YYYY-MM-DD. The rate becomes effective on this date. Missing or
  // empty means "effective from forever". Multiple entries with the same
  // (project, itemType) but different startDates form a timeline; the latest
  // startDate ≤ item date wins.
  startDate?: string;
  sharePercent: number; // 0-100
}

const DEFAULTS: Omit<PartnerShareEntry, "id">[] = [
  { projectName: "I Love Burger", sharePercent: 50 },
  { projectName: "Reto Hub", sharePercent: 0 },
];

function shareKey(projectName: string, itemType?: string | null): string {
  return `${projectName}|${itemType ?? ""}`;
}

export function readPartnerShares(): PartnerShareEntry[] {
  try {
    if (!fs.existsSync(SHARES_PATH)) {
      const seeded: PartnerShareEntry[] = DEFAULTS.map((d) => ({
        id: crypto.randomUUID(),
        ...d,
      }));
      const dir = path.dirname(SHARES_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(SHARES_PATH, JSON.stringify(seeded, null, 2));
      return seeded;
    }
    return JSON.parse(fs.readFileSync(SHARES_PATH, "utf-8"));
  } catch {
    return [];
  }
}

export function writePartnerShares(entries: PartnerShareEntry[]): void {
  const dir = path.dirname(SHARES_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(SHARES_PATH, JSON.stringify(entries, null, 2));
}

// Kept for callers — no in-memory cache to invalidate, but the named export
// is referenced by the API route and the project-mappings flow.
export function clearPartnerSharesCache(): void {}

// One slot in the date-ordered timeline for a given (project|itemType) bucket.
interface ShareSlot {
  startDate: string; // "" means -∞ (always-effective baseline)
  sharePercent: number;
}

export type PartnerSharesMap = Map<string, ShareSlot[]>;

export function loadPartnerSharesMap(): PartnerSharesMap {
  const entries = readPartnerShares();
  const map: PartnerSharesMap = new Map();
  for (const e of entries) {
    const key = shareKey(e.projectName, e.itemType);
    const slots = map.get(key) ?? [];
    slots.push({
      startDate: e.startDate ?? "",
      sharePercent: Number(e.sharePercent) || 0,
    });
    map.set(key, slots);
  }
  // Sort each timeline ascending so picking is "last slot with startDate ≤ D".
  for (const slots of map.values()) {
    slots.sort((a, b) => a.startDate.localeCompare(b.startDate));
  }
  return map;
}

function pickSlot(slots: ShareSlot[] | undefined, itemDate: string): number | undefined {
  if (!slots || slots.length === 0) return undefined;
  let chosen: ShareSlot | undefined;
  for (const s of slots) {
    if (s.startDate === "" || (itemDate && s.startDate <= itemDate)) {
      chosen = s;
    } else {
      break;
    }
  }
  return chosen?.sharePercent;
}

export function getPartnerSharePercent(
  map: PartnerSharesMap,
  projectName: string,
  itemType?: string | null,
  itemDate?: string | null,
): number {
  const date = itemDate ?? "";
  if (itemType) {
    const exact = pickSlot(map.get(shareKey(projectName, itemType)), date);
    if (exact !== undefined) return exact;
  }
  return pickSlot(map.get(shareKey(projectName, "")), date) ?? 0;
}
