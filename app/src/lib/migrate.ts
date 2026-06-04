/**
 * Shared App-DB migration runner.
 *
 * Applies every `prisma/migrations/<dir>/migration.sql` to the App DB, in
 * lexicographic order, using the decrypted local config (same connection path
 * the running app uses). `npx prisma migrate deploy` can't be used because the
 * DB URL isn't in `.env` — it's loaded from `credentials.enc` at runtime.
 *
 * All shipped migrations use `IF NOT EXISTS` guards, so re-running is safe
 * (idempotent). Used by:
 *   - `scripts/migrate-app.ts` (CLI, `npm run migrate:app` / launcher auto-run)
 *   - `/api/config/save` + `/api/config/import` (run right after setup writes
 *     a fresh config, so the App DB is ready with no manual migrate step)
 */
import fs from "fs";
import path from "path";
import { PrismaClient as AppClient } from ".prisma/client/app";
import { buildConnectionUrl, type AppConfig } from "./config";

export interface RunMigrationsOptions {
  /** Defaults to `<cwd>/prisma/migrations`. */
  migrationsDir?: string;
  /** Defaults to console.log. Pass a no-op to silence. */
  log?: (msg: string) => void;
}

export async function runAppMigrations(
  config: AppConfig,
  opts: RunMigrationsOptions = {},
): Promise<{ applied: string[] }> {
  const log = opts.log ?? ((m: string) => console.log(m));
  const migrationsDir =
    opts.migrationsDir ?? path.join(process.cwd(), "prisma", "migrations");

  if (!fs.existsSync(migrationsDir)) {
    throw new Error(`No migrations dir at ${migrationsDir}`);
  }

  const dirs = fs
    .readdirSync(migrationsDir)
    .filter((d) => {
      const full = path.join(migrationsDir, d);
      return (
        fs.statSync(full).isDirectory() &&
        fs.existsSync(path.join(full, "migration.sql"))
      );
    })
    .sort();

  if (dirs.length === 0) {
    log("No migrations found.");
    return { applied: [] };
  }

  const client = new AppClient({
    datasourceUrl: buildConnectionUrl(config.app_db),
  });

  try {
    // Make sure the role owns a schema. On managed Postgres the `public`
    // schema is often unreadable by app roles (no USAGE/CREATE), and the
    // default search_path is `"$user", public` — so creating a schema named
    // after the role gives unqualified CREATE TABLE / SELECT a writable home
    // without any search_path tweaks. Idempotent.
    const userRows: Array<{ current_user: string }> =
      await client.$queryRawUnsafe(`SELECT current_user`);
    const role = userRows[0]?.current_user;
    if (!role) throw new Error("Could not resolve current_user");
    await client.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS "${role}"`);

    const applied: string[] = [];
    for (const d of dirs) {
      const sql = fs.readFileSync(
        path.join(migrationsDir, d, "migration.sql"),
        "utf-8",
      );
      // Split on semicolons at the end of a line so each statement runs
      // separately. Then strip leading `--` comment lines from each chunk so a
      // statement that starts with a `-- CreateTable` annotation still runs.
      // Good enough for our hand-authored migrations; not a general parser.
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

      for (const stmt of statements) {
        await client.$executeRawUnsafe(stmt);
      }
      applied.push(d);
      log(`Applied ${d}`);
    }
    return { applied };
  } finally {
    await client.$disconnect();
  }
}
