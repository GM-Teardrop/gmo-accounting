import { NextRequest, NextResponse } from "next/server";
import {
  readVendorExcludePartners,
  upsertVendorExcludePartner,
  deleteVendorExcludePartner,
} from "@/lib/vendor-exclude-partners";

export async function GET() {
  try {
    return NextResponse.json({ data: await readVendorExcludePartners() });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to fetch excluded partners" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const partnerId = Number(body.partnerId);
    const label = typeof body.label === "string" ? body.label.trim() : "";
    if (!Number.isFinite(partnerId) || partnerId <= 0) {
      return NextResponse.json({ error: "partnerId must be a positive integer" }, { status: 400 });
    }
    await upsertVendorExcludePartner(partnerId, label || `Partner ${partnerId}`);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to save" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    await deleteVendorExcludePartner(id);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to delete" },
      { status: 500 },
    );
  }
}
