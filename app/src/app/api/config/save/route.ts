import { NextRequest, NextResponse } from "next/server";
import { saveLocalConfig, type AppConfig } from "@/lib/config";

export async function POST(request: NextRequest) {
  try {
    const config: AppConfig = await request.json();

    // Basic validation
    for (const key of ["app_db", "gmo_gateway", "retohub_api", "retohub_vendor"] as const) {
      const db = config[key];
      if (!db?.host || !db?.user || !db?.database) {
        return new NextResponse(`Missing required fields for ${key}`, { status: 400 });
      }
    }

    saveLocalConfig(config);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Save failed";
    return new NextResponse(message, { status: 500 });
  }
}
