import { NextRequest, NextResponse } from "next/server";
import { saveLocalConfig, type AppConfig } from "@/lib/config";
import { resetClients } from "@/lib/db/clients";
import { runAppMigrations } from "@/lib/migrate";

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
    resetClients(); // Reconnect with the new credentials

    // Apply pending App-DB migrations so the DB is ready right after setup —
    // no manual migrate step. Idempotent; soft-fail so a migration hiccup
    // doesn't block saving valid credentials.
    try {
      await runAppMigrations(config);
    } catch (e) {
      console.error("Post-setup migration failed:", e instanceof Error ? e.message : e);
    }

    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Save failed";
    return new NextResponse(message, { status: 500 });
  }
}
