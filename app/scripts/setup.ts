import prompts from "prompts";
import { saveLocalConfig, hasLocalConfig, type AppConfig, type DbCredentials } from "../src/lib/config";

async function promptDbCredentials(label: string): Promise<DbCredentials> {
  console.log(`\n--- ${label} ---`);
  const response = await prompts([
    { type: "text", name: "host", message: "Host:", initial: "localhost" },
    { type: "number", name: "port", message: "Port:", initial: 5432 },
    { type: "text", name: "user", message: "Username:" },
    { type: "password", name: "password", message: "Password:" },
    { type: "text", name: "database", message: "Database name:" },
  ]);
  if (!response.host || !response.user || !response.database) {
    console.error("All fields are required.");
    process.exit(1);
  }
  return response as DbCredentials;
}

async function main() {
  console.log("=== GMO Accounting — Setup ===\n");

  if (hasLocalConfig()) {
    const { overwrite } = await prompts({
      type: "confirm",
      name: "overwrite",
      message: "Config already exists. Overwrite?",
      initial: false,
    });
    if (!overwrite) {
      console.log("Aborted.");
      process.exit(0);
    }
  }

  const appDb = await promptDbCredentials("App Database (read/write — shared memos)");
  const gmoGateway = await promptDbCredentials("GMO Payment Gateway DB (readonly)");
  const retohubApi = await promptDbCredentials("Retohub API DB (readonly)");
  const retohubVendor = await promptDbCredentials("Retohub Vendor DB (readonly)");

  const config: AppConfig = {
    app_db: appDb,
    gmo_gateway: gmoGateway,
    retohub_api: retohubApi,
    retohub_vendor: retohubVendor,
  };

  saveLocalConfig(config);
  console.log("\nConfig saved to config/credentials.enc (encrypted).");
  console.log("You can now start the app with: npm run dev");
}

main().catch((err) => {
  console.error("Setup failed:", err.message);
  process.exit(1);
});
