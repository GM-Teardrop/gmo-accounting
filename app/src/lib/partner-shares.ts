import fs from "fs";
import path from "path";
import { getAppClient } from "./db/clients";

const LEGACY_JSON_PATH = path.join(process.cwd(), "config", "partner-shares.json");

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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToEntry(r: any): PartnerShareEntry {
  return {
    id: String(r.id),
    projectName: r.project_name,
    itemType: r.item_type ?? undefined,
    startDate: r.start_date instanceof Date
      ? r.start_date.toISOString().slice(0, 10)
      : r.start_date ? String(r.start_date).slice(0, 10) : undefined,
    sharePercent: Number(r.share_percent ?? 0),
  };
}

// One-time import from the legacy JSON file when the table is empty.
async function importFromLegacyJsonIfNeeded(): Promise<void> {
  const client = getAppClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [{ count }]: any[] = await client.$queryRawUnsafe(
    `SELECT COUNT(*)::int AS count FROM partner_shares`,
  );
  if (count > 0) return;

  let seeds: Omit<PartnerShareEntry, "id">[] = DEFAULTS;
  if (fs.existsSync(LEGACY_JSON_PATH)) {
    try {
      const raw = JSON.parse(fs.readFileSync(LEGACY_JSON_PATH, "utf-8"));
      if (Array.isArray(raw) && raw.length > 0) {
        seeds = raw.map((e) => ({
          projectName: String(e.projectName ?? ""),
          itemType: e.itemType || undefined,
          startDate: e.startDate || undefined,
          sharePercent: Number(e.sharePercent) || 0,
        }));
      }
    } catch {
      // ignore — fall back to defaults
    }
  }
  for (const s of seeds) {
    if (!s.projectName) continue;
    await client.$queryRawUnsafe(
      `INSERT INTO partner_shares (project_name, item_type, start_date, share_percent, updated_at)
       VALUES ($1, $2, $3::date, $4, NOW())
       ON CONFLICT (project_name, COALESCE(item_type, ''), COALESCE(start_date, '0001-01-01'::date))
       DO NOTHING`,
      s.projectName,
      s.itemType ?? null,
      s.startDate ?? null,
      s.sharePercent,
    );
  }
}

export async function readPartnerShares(): Promise<PartnerShareEntry[]> {
  await importFromLegacyJsonIfNeeded();
  const client = getAppClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(
    `SELECT id, project_name, item_type, start_date, share_percent
       FROM partner_shares
   ORDER BY project_name, item_type NULLS FIRST, start_date NULLS FIRST`,
  );
  return rows.map(rowToEntry);
}

export interface PartnerShareUpsert {
  id?: string;
  projectName: string;
  itemType?: string;
  startDate?: string;
  sharePercent: number;
}

export async function upsertPartnerShare(input: PartnerShareUpsert): Promise<void> {
  const client = getAppClient();
  if (input.id) {
    await client.$queryRawUnsafe(
      `UPDATE partner_shares
          SET project_name = $2,
              item_type = $3,
              start_date = $4::date,
              share_percent = $5,
              updated_at = NOW()
        WHERE id = $1`,
      input.id,
      input.projectName,
      input.itemType ?? null,
      input.startDate ?? null,
      input.sharePercent,
    );
    return;
  }
  await client.$queryRawUnsafe(
    `INSERT INTO partner_shares (project_name, item_type, start_date, share_percent, updated_at)
     VALUES ($1, $2, $3::date, $4, NOW())
     ON CONFLICT (project_name, COALESCE(item_type, ''), COALESCE(start_date, '0001-01-01'::date))
     DO UPDATE SET share_percent = EXCLUDED.share_percent, updated_at = NOW()`,
    input.projectName,
    input.itemType ?? null,
    input.startDate ?? null,
    input.sharePercent,
  );
}

export async function deletePartnerShare(id: string): Promise<boolean> {
  const client = getAppClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(
    `DELETE FROM partner_shares WHERE id = $1 RETURNING id`,
    id,
  );
  return rows.length > 0;
}

// Kept for compatibility with older callers — DB upserts are atomic so no
// shared cache to invalidate.
export function clearPartnerSharesCache(): void {}

// One slot in the date-ordered timeline for a given (project|itemType) bucket.
interface ShareSlot {
  startDate: string; // "" means -∞ (always-effective baseline)
  sharePercent: number;
}

export type PartnerSharesMap = Map<string, ShareSlot[]>;

export async function loadPartnerSharesMap(): Promise<PartnerSharesMap> {
  const entries = await readPartnerShares();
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
