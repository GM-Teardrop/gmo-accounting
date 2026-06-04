import { NextRequest, NextResponse } from "next/server";
import { importConfig } from "@/lib/config";
import { resetClients } from "@/lib/db/clients";
import { runAppMigrations } from "@/lib/migrate";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const password = formData.get("password") as string | null;

    if (!file || !password) {
      return new NextResponse("File and password are required", { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const data = Buffer.from(arrayBuffer);

    const config = importConfig(data, password);
    resetClients(); // Force reconnect with new credentials

    // Apply pending App-DB migrations so the DB is ready right after import.
    // Idempotent; soft-fail so a migration hiccup doesn't block a valid import.
    try {
      await runAppMigrations(config);
    } catch (e) {
      console.error("Post-import migration failed:", e instanceof Error ? e.message : e);
    }

    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Import failed";
    if (message.includes("auth tag") || message.includes("Unsupported state")) {
      return new NextResponse("Wrong password or invalid config file", { status: 400 });
    }
    return new NextResponse(message, { status: 500 });
  }
}
