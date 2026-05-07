import fs from "fs";
import path from "path";
import { getAppClient } from "./db/clients";

const LEGACY_JSON_PATH = path.join(process.cwd(), "config", "vendor-exclude-partners.json");

export interface VendorExcludeEntry {
  id: string;
  partnerId: number;
  label: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToEntry(r: any): VendorExcludeEntry {
  return {
    id: String(r.id),
    partnerId: Number(r.partner_id),
    label: r.label ?? "",
  };
}

async function importFromLegacyJsonIfNeeded(): Promise<void> {
  const client = getAppClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [{ count }]: any[] = await client.$queryRawUnsafe(
    `SELECT COUNT(*)::int AS count FROM vendor_exclude_partners`,
  );
  if (count > 0) return;
  if (!fs.existsSync(LEGACY_JSON_PATH)) return;
  try {
    const raw = JSON.parse(fs.readFileSync(LEGACY_JSON_PATH, "utf-8"));
    if (!Array.isArray(raw)) return;
    for (const e of raw) {
      const partnerId = Number(e.partnerId);
      if (!Number.isFinite(partnerId) || partnerId <= 0) continue;
      const label = String(e.label ?? `Partner ${partnerId}`);
      await client.$queryRawUnsafe(
        `INSERT INTO vendor_exclude_partners (partner_id, label)
         VALUES ($1, $2)
         ON CONFLICT (partner_id) DO NOTHING`,
        partnerId,
        label,
      );
    }
  } catch {
    // ignore
  }
}

export async function readVendorExcludePartners(): Promise<VendorExcludeEntry[]> {
  await importFromLegacyJsonIfNeeded();
  const client = getAppClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(
    `SELECT id, partner_id, label FROM vendor_exclude_partners ORDER BY partner_id`,
  );
  return rows.map(rowToEntry);
}

export async function upsertVendorExcludePartner(partnerId: number, label: string): Promise<void> {
  const client = getAppClient();
  await client.$queryRawUnsafe(
    `INSERT INTO vendor_exclude_partners (partner_id, label)
     VALUES ($1, $2)
     ON CONFLICT (partner_id) DO UPDATE SET label = EXCLUDED.label`,
    partnerId,
    label,
  );
}

export async function deleteVendorExcludePartner(id: string): Promise<boolean> {
  const client = getAppClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(
    `DELETE FROM vendor_exclude_partners WHERE id = $1 RETURNING id`,
    id,
  );
  return rows.length > 0;
}

export function clearVendorExcludeCache(): void {}

export async function loadExcludedPartnerIds(): Promise<Set<number>> {
  const entries = await readVendorExcludePartners();
  return new Set(entries.map((e) => e.partnerId));
}
