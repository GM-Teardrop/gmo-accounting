import { NextRequest, NextResponse } from "next/server";
import {
  readPartnerShares,
  writePartnerShares,
  clearPartnerSharesCache,
  type PartnerShareEntry,
} from "@/lib/partner-shares";

export async function GET() {
  try {
    return NextResponse.json({ data: readPartnerShares() });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to fetch partner shares" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const projectName = typeof body.projectName === "string" ? body.projectName.trim() : "";
    const itemTypeRaw = typeof body.itemType === "string" ? body.itemType.trim() : "";
    const itemType = itemTypeRaw || undefined;
    const sharePercent = Number(body.sharePercent);
    if (!projectName) {
      return NextResponse.json({ error: "projectName is required" }, { status: 400 });
    }
    if (!Number.isFinite(sharePercent) || sharePercent < 0 || sharePercent > 100) {
      return NextResponse.json({ error: "sharePercent must be 0–100" }, { status: 400 });
    }
    const entries = readPartnerShares();
    const existing = entries.find(
      (e) => e.projectName === projectName && (e.itemType ?? "") === (itemType ?? ""),
    );
    if (existing) {
      existing.sharePercent = sharePercent;
      existing.itemType = itemType;
    } else {
      entries.push({
        id: crypto.randomUUID(),
        projectName,
        itemType,
        sharePercent,
      } as PartnerShareEntry);
    }
    writePartnerShares(entries);
    clearPartnerSharesCache();
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to save partner share" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    const entries = readPartnerShares().filter((e) => e.id !== id);
    writePartnerShares(entries);
    clearPartnerSharesCache();
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to delete partner share" },
      { status: 500 },
    );
  }
}
