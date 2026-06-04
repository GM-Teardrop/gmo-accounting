/**
 * CLI wrapper around `runAppMigrations` (src/lib/migrate.ts).
 *
 * Applies pending App-DB migrations using the encrypted local config
 * (config/credentials.enc) — same connection path the running app uses.
 * Idempotent (all migrations use `IF NOT EXISTS`). Run via `npm run migrate:app`
 * in dev, or `node _scripts/scripts/migrate-app.js` in the portable bundle
 * (the launcher runs this automatically on start when a config exists).
 */
import { loadLocalConfig } from "../src/lib/config";
import { runAppMigrations } from "../src/lib/migrate";

async function main() {
  const config = loadLocalConfig();
  const { applied } = await runAppMigrations(config);
  console.log(
    applied.length
      ? `\nAll migrations applied (${applied.length}).`
      : "\nNothing to apply.",
  );
}

main().catch((err) => {
  console.error("Migration runner failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
