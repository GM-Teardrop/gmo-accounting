import { NextRequest, NextResponse } from "next/server";
import {
  getProjectMappings,
  writeMappingsFile,
  clearProjectMappingsCache,
  type ProjectMappingEntry,
} from "@/lib/db/retohub-api-items";

export async function GET() {
  try {
    const mappings = getProjectMappings();
    return NextResponse.json({ data: mappings });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed to fetch mappings" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { matchType, matchValue, projectName } = body;
    if (!matchType || !matchValue || !projectName) {
      return NextResponse.json({ error: "matchType, matchValue, and projectName are required" }, { status: 400 });
    }
    const mappings = getProjectMappings();
    // Upsert: update if exists, add if not
    const existing = mappings.find((m) => m.matchType === matchType && m.matchValue === matchValue);
    if (existing) {
      existing.projectName = projectName;
    } else {
      mappings.push({ id: crypto.randomUUID(), matchType, matchValue, projectName });
    }
    writeMappingsFile(mappings);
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
    const mappings = getProjectMappings().filter((m) => m.id !== id);
    writeMappingsFile(mappings);
    clearProjectMappingsCache();
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed to delete mapping" }, { status: 500 });
  }
}
