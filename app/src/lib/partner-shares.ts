import fs from "fs";
import path from "path";

const SHARES_PATH = path.join(process.cwd(), "config", "partner-shares.json");

export interface PartnerShareEntry {
  id: string;
  projectName: string;
  // Optional: when omitted/empty, this entry is the wildcard for the project
  // (applies to any item type that doesn't have an explicit entry).
  itemType?: string;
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

export function loadPartnerSharesMap(): Map<string, number> {
  const entries = readPartnerShares();
  const map = new Map<string, number>();
  for (const e of entries) {
    map.set(shareKey(e.projectName, e.itemType), Number(e.sharePercent) || 0);
  }
  return map;
}

export function getPartnerSharePercent(
  map: Map<string, number>,
  projectName: string,
  itemType?: string | null,
): number {
  if (itemType) {
    const exact = map.get(shareKey(projectName, itemType));
    if (exact !== undefined) return exact;
  }
  return map.get(shareKey(projectName, "")) ?? 0;
}
