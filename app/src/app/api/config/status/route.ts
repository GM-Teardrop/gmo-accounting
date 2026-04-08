import { NextResponse } from "next/server";
import { hasLocalConfig } from "@/lib/config";

export async function GET() {
  if (!hasLocalConfig()) {
    return NextResponse.json({
      configured: false,
      connections: [
        { name: "app", label: "App Database", status: "error", error: "Not configured" },
        { name: "gmo_gateway", label: "GMO Payment Gateway", status: "error", error: "Not configured" },
        { name: "retohub_api", label: "Retohub API", status: "error", error: "Not configured" },
        { name: "retohub_vendor", label: "Retohub Vendor", status: "error", error: "Not configured" },
      ],
    });
  }

  // Try connecting to each DB
  const connections = [];
  const dbChecks = [
    { name: "app", label: "App Database", getter: () => import("@/lib/db/clients").then((m) => m.getAppClient()) },
    { name: "gmo_gateway", label: "GMO Payment Gateway", getter: () => import("@/lib/db/clients").then((m) => m.getGmoGatewayClient()) },
    { name: "retohub_api", label: "Retohub API", getter: () => import("@/lib/db/clients").then((m) => m.getRetohubApiClient()) },
    { name: "retohub_vendor", label: "Retohub Vendor", getter: () => import("@/lib/db/clients").then((m) => m.getRetohubVendorClient()) },
  ];

  for (const check of dbChecks) {
    try {
      const client = await check.getter();
      await (client as { $queryRaw: (query: TemplateStringsArray) => Promise<unknown> }).$queryRaw`SELECT 1`;
      connections.push({ name: check.name, label: check.label, status: "connected" });
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : "Connection failed";
      connections.push({ name: check.name, label: check.label, status: "error", error: errMsg.slice(0, 100) });
    }
  }

  return NextResponse.json({ configured: true, connections });
}
