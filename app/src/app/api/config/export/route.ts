import { NextRequest, NextResponse } from "next/server";
import { exportConfig } from "@/lib/config";

export async function POST(request: NextRequest) {
  try {
    const { password } = await request.json();
    if (!password) {
      return new NextResponse("Password is required", { status: 400 });
    }

    const encrypted = exportConfig(password);
    return new NextResponse(new Uint8Array(encrypted), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": "attachment; filename=gmo-accounting.config",
      },
    });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Export failed";
    return new NextResponse(message, { status: 500 });
  }
}
