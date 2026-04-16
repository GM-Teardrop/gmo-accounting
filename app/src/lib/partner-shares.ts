import fs from "fs";
import path from "path";

const SHARES_PATH = path.join(process.cwd(), "config", "partner-shares.json");

export interface PartnerShareEntry {
  id: string;
  projectName: string;
  sharePercent: number; // 0-100
}

const DEFAULTS: Omit<PartnerShareEntry, "id">[] = [
  { projectName: "I Love Burger", sharePercent: 50 },
  { projectName: "Reto Hub", sharePercent: 0 },
];

let _cache: Map<string, number> | null = null;

export function clearPartnerSharesCache() {
  _cache = null;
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
  _cache = null;
}

export function loadPartnerSharesMap(): Map<string, number> {
  // Always read from file — no in-memory cache. The file is tiny and
  // Next.js dev server module duplication can cause stale caches that
  // persist after the user updates settings.
  const entries = readPartnerShares();
  const map = new Map<string, number>();
  for (const e of entries) {
    map.set(e.projectName, Number(e.sharePercent) || 0);
  }
  return map;
}

export function getPartnerSharePercent(
  map: Map<string, number>,
  projectName: string,
): number {
  return map.get(projectName) ?? 0;
}
