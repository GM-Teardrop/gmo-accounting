import { NextRequest, NextResponse } from "next/server";
import {
  getProjectMappings,
  upsertProjectMapping,
  deleteProjectMapping,
} from "@/lib/db/retohub-api-items";

export async function GET() {
  try {
    return NextResponse.json({ data: await getProjectMappings() });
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
    await upsertProjectMapping(String(matchType), String(matchValue), String(projectName));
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
    await deleteProjectMapping(id);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed to delete mapping" }, { status: 500 });
  }
}
