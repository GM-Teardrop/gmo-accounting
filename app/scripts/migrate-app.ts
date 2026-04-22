/**
 * Apply Prisma migration SQL files to the App DB using the encrypted local
 * config (config/credentials.enc) — same connection path the running app uses.
 *
 * Standard `npx prisma migrate deploy` can't be used here because the DB URL
 * isn't in `.env`; it's loaded from credentials.enc at runtime. This script
 * walks `prisma/migrations/*` in lexicographic order and runs each
 * `migration.sql` against the App DB. All shipped migrations use
 * `IF NOT EXISTS` guards, so re-running is safe (idempotent).
 *
 * Usage:
 *   npx tsx scripts/migrate-app.ts
 */
import fs from "fs";
import path from "path";
import { PrismaClient as AppClient } from ".prisma/client/app";
import { loadLocalConfig, buildConnectionUrl } from "../src/lib/config";

async function main() {
  const config = loadLocalConfig();
  const url = buildConnectionUrl(config.app_db);
  const client = new AppClient({ datasourceUrl: url });

  const migrationsDir = path.resolve(__dirname, "..", "prisma", "migrations");
  if (!fs.existsSync(migrationsDir)) {
    console.error(`No migrations dir at ${migrationsDir}`);
    process.exit(1);
  }
  const dirs = fs.readdirSync(migrationsDir).filter((d) => {
    const full = path.join(migrationsDir, d);
    return fs.statSync(full).isDirectory() && fs.existsSync(path.join(full, "migration.sql"));
  }).sort();

  if (dirs.length === 0) {
    console.log("No migrations found.");
    await client.$disconnect();
    return;
  }

  console.log(`Found ${dirs.length} migration(s):`);
  for (const d of dirs) console.log(`  • ${d}`);
  console.log();

  // Make sure the role owns a schema. On managed Postgres the `public`
  // schema is often unreadable by app roles (no USAGE/CREATE), and the
  // default search_path is `"$user", public` — so creating a schema named
  // after the role gives unqualified CREATE TABLE / SELECT a writable home
  // without any search_path tweaks. Idempotent.
  const userRows: Array<{ current_user: string }> = await client.$queryRawUnsafe(`SELECT current_user`);
  const role = userRows[0]?.current_user;
  if (!role) throw new Error("Could not resolve current_user");
  await client.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS "${role}"`);
  console.log(`Schema "${role}" ready.\n`);

  for (const d of dirs) {
    const sqlPath = path.join(migrationsDir, d, "migration.sql");
    const sql = fs.readFileSync(sqlPath, "utf-8");
    process.stdout.write(`Applying ${d} … `);
    // Split on semicolons at the end of a line so each statement runs
    // separately. Then strip leading `--` comment lines from each chunk so a
    // statement that starts with a `-- CreateTable` annotation still runs.
    // Good enough for our hand-authored migrations; not a general-purpose parser.
    const statements = sql
      .split(/;\s*\n/)
      .map((s) =>
        s
          .split("\n")
          .filter((line) => !line.trim().startsWith("--"))
          .join("\n")
          .trim(),
      )
      .filter((s) => s.length > 0);
    try {
      for (const stmt of statements) {
        await client.$executeRawUnsafe(stmt);
      }
      console.log("ok");
    } catch (e: unknown) {
      console.log("FAILED");
      console.error(e instanceof Error ? e.message : e);
      await client.$disconnect();
      process.exit(1);
    }
  }

  await client.$disconnect();
  console.log("\nAll migrations applied.");
}

main().catch(async (err) => {
  console.error("Migration runner failed:", err.message);
  process.exit(1);
});
