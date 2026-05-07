import { NextRequest, NextResponse } from "next/server";
import {
  readPartnerMappings,
  upsertPartnerMapping,
  deletePartnerMapping,
  PARTNER_MAPPING_SOURCE_TYPES,
  type PartnerMappingSourceType,
} from "@/lib/partner-mappings";

export async function GET() {
  try {
    return NextResponse.json({ data: await readPartnerMappings() });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to fetch partner mappings" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const partnerName = typeof body.partnerName === "string" ? body.partnerName.trim() : "";
    const sourceType = typeof body.sourceType === "string" ? body.sourceType.trim() : "";
    const sourceValueRaw = typeof body.sourceValue === "string" ? body.sourceValue.trim() : "";
    const sourceValue = sourceValueRaw || null;
    const sortOrder = Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 0;
    const id = typeof body.id === "string" && body.id ? body.id : undefined;

    if (!partnerName) {
      return NextResponse.json({ error: "partnerName is required" }, { status: 400 });
    }
    if (!PARTNER_MAPPING_SOURCE_TYPES.includes(sourceType as PartnerMappingSourceType)) {
      return NextResponse.json(
        { error: `sourceType must be one of: ${PARTNER_MAPPING_SOURCE_TYPES.join(", ")}` },
        { status: 400 },
      );
    }
    if (sourceType === "project" && !sourceValue) {
      return NextResponse.json(
        { error: "sourceValue is required when sourceType=project" },
        { status: 400 },
      );
    }

    await upsertPartnerMapping({
      id,
      partnerName,
      sourceType: sourceType as PartnerMappingSourceType,
      sourceValue,
      sortOrder,
    });
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to save partner mapping" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    await deletePartnerMapping(id);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to delete partner mapping" },
      { status: 500 },
    );
  }
}
