import { NextRequest, NextResponse } from "next/server";
import { importConfig } from "@/lib/config";
import { resetClients } from "@/lib/db/clients";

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

    importConfig(data, password);
    resetClients(); // Force reconnect with new credentials

    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Import failed";
    if (message.includes("auth tag") || message.includes("Unsupported state")) {
      return new NextResponse("Wrong password or invalid config file", { status: 400 });
    }
    return new NextResponse(message, { status: 500 });
  }
}
