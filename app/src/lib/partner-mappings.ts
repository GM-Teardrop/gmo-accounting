import { getAppClient } from "./db/clients";

export type PartnerMappingSourceType = "project" | "withdraw_gross";

export const PARTNER_MAPPING_SOURCE_TYPES: PartnerMappingSourceType[] = [
  "project",
  "withdraw_gross",
];

export interface PartnerMappingEntry {
  id: string;
  partnerName: string;
  sourceType: PartnerMappingSourceType;
  sourceValue: string | null;
  sortOrder: number;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToEntry(r: any): PartnerMappingEntry {
  return {
    id: String(r.id),
    partnerName: r.partner_name,
    sourceType: r.source_type as PartnerMappingSourceType,
    sourceValue: r.source_value ?? null,
    sortOrder: Number(r.sort_order ?? 0),
  };
}

export async function readPartnerMappings(): Promise<PartnerMappingEntry[]> {
  const client = getAppClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(
    `SELECT id, partner_name, source_type, source_value, sort_order
       FROM partner_mappings
   ORDER BY partner_name, sort_order, source_type`,
  );
  return rows.map(rowToEntry);
}

export interface PartnerMappingUpsert {
  id?: string;
  partnerName: string;
  sourceType: PartnerMappingSourceType;
  sourceValue?: string | null;
  sortOrder?: number;
}

export async function upsertPartnerMapping(input: PartnerMappingUpsert): Promise<void> {
  const client = getAppClient();
  const sourceValue =
    input.sourceType === "project" ? (input.sourceValue ?? null) : null;
  const sortOrder = Number.isFinite(input.sortOrder ?? 0) ? Number(input.sortOrder ?? 0) : 0;
  if (input.id) {
    await client.$queryRawUnsafe(
      `UPDATE partner_mappings
          SET partner_name = $2,
              source_type = $3,
              source_value = $4,
              sort_order = $5,
              updated_at = NOW()
        WHERE id = $1`,
      input.id,
      input.partnerName,
      input.sourceType,
      sourceValue,
      sortOrder,
    );
    return;
  }
  await client.$queryRawUnsafe(
    `INSERT INTO partner_mappings (partner_name, source_type, source_value, sort_order, updated_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (partner_name, source_type, COALESCE(source_value, ''))
     DO UPDATE SET sort_order = EXCLUDED.sort_order, updated_at = NOW()`,
    input.partnerName,
    input.sourceType,
    sourceValue,
    sortOrder,
  );
}

export async function deletePartnerMapping(id: string): Promise<boolean> {
  const client = getAppClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = await client.$queryRawUnsafe(
    `DELETE FROM partner_mappings WHERE id = $1 RETURNING id`,
    id,
  );
  return rows.length > 0;
}
