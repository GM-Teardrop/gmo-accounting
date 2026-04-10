import { NextRequest, NextResponse } from "next/server";
import { getAppClient } from "@/lib/db/clients";
import { clearProjectMappingsCache } from "@/lib/db/retohub-api-items";

// Ensure table exists
async function ensureTable() {
  const client = getAppClient();
  await client.$queryRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "public"."project_mappings" (
      "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
      "match_type" TEXT NOT NULL,
      "match_value" TEXT NOT NULL,
      "project_name" TEXT NOT NULL,
      CONSTRAINT "project_mappings_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "project_mappings_match_type_match_value_key" UNIQUE ("match_type", "match_value")
    )
  `);
}

export async function GET() {
  try {
    await ensureTable();
    const client = getAppClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows: any[] = await client.$queryRawUnsafe(
      `SELECT id, match_type, match_value, project_name FROM project_mappings ORDER BY project_name, match_type, match_value`
    );
    return NextResponse.json({ data: rows });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed to fetch mappings" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await ensureTable();
    const body = await request.json();
    const { matchType, matchValue, projectName } = body;
    if (!matchType || !matchValue || !projectName) {
      return NextResponse.json({ error: "matchType, matchValue, and projectName are required" }, { status: 400 });
    }
    const client = getAppClient();
    await client.$queryRawUnsafe(
      `INSERT INTO "public"."project_mappings" ("id", "match_type", "match_value", "project_name")
       VALUES (gen_random_uuid(), $1, $2, $3)
       ON CONFLICT ("match_type", "match_value") DO UPDATE SET "project_name" = $3`,
      matchType, matchValue, projectName
    );
    clearProjectMappingsCache();
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed to save mapping" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    const client = getAppClient();
    await client.$queryRawUnsafe(`DELETE FROM "public"."project_mappings" WHERE "id" = $1`, id);
    clearProjectMappingsCache();
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed to delete mapping" }, { status: 500 });
  }
}
