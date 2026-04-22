/**
 * Build a portable Windows distributable from the current source tree.
 *
 * Usage: `npm run build:portable`
 *
 * Output: `dist/gmo-accounting/` — copyable to any Windows PC with Node 20+.
 * Optionally `dist/gmo-accounting-<date>.zip` if Compress-Archive succeeds.
 *
 * The bundle includes:
 *   - Next.js standalone server (server.js + lean node_modules)
 *   - .next/static + public assets
 *   - Prisma generated clients + native engines for all 4 schemas
 *   - prisma/migrations/ for the migrate-app runner
 *   - Compiled setup.cjs + migrate-app.cjs (CommonJS so plain `node` runs them)
 *   - prompts + its tiny deps for the setup CLI
 *   - setup.bat / migrate.bat / start.bat wrappers
 *   - README.txt with quickstart
 */
import fs from "fs";
import path from "path";
import { execSync } from "child_process";

const APP_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(APP_DIR, "..");
const DIST_ROOT = path.join(REPO_ROOT, "dist");
const OUT_DIR = path.join(DIST_ROOT, "gmo-accounting");

function step(n: number, total: number, msg: string) {
  console.log(`\n[${n}/${total}] ${msg}`);
}

function run(cmd: string, opts?: { cwd?: string }) {
  console.log(`  $ ${cmd}`);
  execSync(cmd, { cwd: opts?.cwd ?? APP_DIR, stdio: "inherit", env: process.env });
}

function copyDir(from: string, to: string) {
  if (!fs.existsSync(from)) {
    console.log(`  skip (missing): ${from}`);
    return;
  }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to, { recursive: true, force: true });
}

function copyFile(from: string, to: string) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

function writeFile(to: string, content: string) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, content);
}

const TOTAL_STEPS = 11;

async function main() {
  console.log("Building portable Windows distributable…");
  console.log(`  app dir : ${APP_DIR}`);
  console.log(`  output  : ${OUT_DIR}`);

  // 1. Next build (standalone output configured in next.config.ts)
  step(1, TOTAL_STEPS, "next build (standalone)");
  run("npx next build");

  // 2. Compile the CLI scripts (setup + migrate-app) to CommonJS so plain
  //    `node` can run them without tsx in the dist.
  step(2, TOTAL_STEPS, "compile setup + migrate-app to CommonJS");
  run("npx tsc -p tsconfig.scripts.json");

  // 3. Reset the dist folder.
  step(3, TOTAL_STEPS, `reset ${path.relative(REPO_ROOT, OUT_DIR)}`);
  if (fs.existsSync(OUT_DIR)) fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // 4. Standalone server + lean node_modules.
  step(4, TOTAL_STEPS, "copy .next/standalone");
  copyDir(path.join(APP_DIR, ".next", "standalone"), OUT_DIR);

  // The Next.js standalone trace pulls in EVERY file the runtime
  // touches, which includes our `config/` folder (credentials.enc +
  // the JSON configs). We MUST NOT ship those — they contain the dev
  // machine's encrypted DB creds, which are useless on a fresh PC and
  // a privacy/security leak. The runtime auto-creates fresh JSON
  // configs on first read; setup.bat creates credentials.enc.
  const stowawayConfig = path.join(OUT_DIR, "config");
  if (fs.existsSync(stowawayConfig)) {
    fs.rmSync(stowawayConfig, { recursive: true, force: true });
    console.log("  removed: config/ (dev secrets were stowing away)");
  }

  // 5. Static + public assets (standalone leaves these behind).
  step(5, TOTAL_STEPS, "copy .next/static + public");
  copyDir(path.join(APP_DIR, ".next", "static"), path.join(OUT_DIR, ".next", "static"));
  copyDir(path.join(APP_DIR, "public"), path.join(OUT_DIR, "public"));

  // 6. Prisma migrations — needed by migrate-app at first launch.
  step(6, TOTAL_STEPS, "copy prisma/migrations");
  copyDir(path.join(APP_DIR, "prisma", "migrations"), path.join(OUT_DIR, "prisma", "migrations"));

  // 7. Defensive copy of Prisma generated clients + native engines.
  //    Standalone trace usually picks them up but the .node binaries are
  //    sometimes missed.
  step(7, TOTAL_STEPS, "copy Prisma clients + engines");
  for (const schema of ["app", "gmo-gateway", "retohub-api", "retohub-vendor"]) {
    const from = path.join(APP_DIR, "node_modules", ".prisma", "client", schema);
    const to = path.join(OUT_DIR, "node_modules", ".prisma", "client", schema);
    copyDir(from, to);
  }

  // 8. Compiled CLI scripts + their lib deps.
  step(8, TOTAL_STEPS, "copy compiled setup + migrate-app");
  const SCRIPTS_BUILD = path.join(APP_DIR, ".scripts-build");
  copyDir(SCRIPTS_BUILD, path.join(OUT_DIR, "_scripts"));

  // 9. The setup CLI uses `prompts` (+ kleur + sisteransi). Copy those into
  //    the bundle's node_modules since the Next.js trace doesn't include
  //    them (they're not used by the runtime).
  step(9, TOTAL_STEPS, "copy prompts + deps + launcher");
  for (const dep of ["prompts", "kleur", "sisteransi"]) {
    const from = path.join(APP_DIR, "node_modules", dep);
    const to = path.join(OUT_DIR, "node_modules", dep);
    copyDir(from, to);
  }
  // launcher.js sits next to server.js so its `require('./server.js')`-style
  // path math is trivial.
  copyFile(path.join(APP_DIR, "scripts", "launcher.js"), path.join(OUT_DIR, "launcher.js"));

  // 10. Windows .bat wrappers + README.
  step(10, TOTAL_STEPS, "write .bat wrappers + README");
  writeFile(path.join(OUT_DIR, "setup.bat"), [
    "@echo off",
    "REM First-time setup — prompts for the four DB connections and writes",
    "REM config\\credentials.enc next to this folder.",
    "cd /d \"%~dp0\"",
    "node _scripts\\scripts\\setup.js",
    "pause",
    "",
  ].join("\r\n"));

  writeFile(path.join(OUT_DIR, "migrate.bat"), [
    "@echo off",
    "REM Apply pending App-DB migrations. Re-run after pulling a new build",
    "REM if the release notes mention new migrations. Idempotent.",
    "cd /d \"%~dp0\"",
    "node _scripts\\scripts\\migrate-app.js",
    "pause",
    "",
  ].join("\r\n"));

  writeFile(path.join(OUT_DIR, "start.bat"), [
    "@echo off",
    "REM Start the GMO Accounting dashboard. The launcher picks a free port",
    "REM (preferring 3000), waits for the server to be ready, then opens the",
    "REM dashboard in an Edge/Chrome app-mode window (no URL bar, no tabs).",
    "REM Falls back to the default browser if neither is installed.",
    "REM Closing this window stops the app.",
    "cd /d \"%~dp0\"",
    "node launcher.js",
    "",
  ].join("\r\n"));

  writeFile(path.join(OUT_DIR, "README.txt"), [
    "GMO Accounting — Portable Windows distributable",
    "================================================",
    "",
    "First-time setup on a fresh PC:",
    "  1. Install Node.js 20+ from https://nodejs.org (LTS).",
    "  2. Extract this folder anywhere (e.g. C:\\gmo-accounting).",
    "  3. Double-click  setup.bat  and enter the four DB connections.",
    "  4. Double-click  migrate.bat (one-time, applies pending schema).",
    "  5. Double-click  start.bat. The dashboard opens at http://localhost:3000.",
    "",
    "Subsequent launches:",
    "  - Just double-click start.bat.",
    "",
    "Updating:",
    "  - Replace this folder with the new build (keep config/credentials.enc).",
    "  - Re-run migrate.bat if the release notes mention new migrations.",
    "",
    "Notes:",
    "  - The encrypted credentials.enc is machine-keyed; copying it from a",
    "    different PC won't work. Either run setup.bat fresh, or use the",
    "    /settings export/import flow with a password.",
    "  - The four databases must be reachable from this PC (VPN if needed).",
    "  - To change the port, edit start.bat and set PORT=xxxx.",
    "",
  ].join("\r\n"));

  // 11. Zip via Windows' built-in Compress-Archive. Soft-fail if it errors.
  step(11, TOTAL_STEPS, "zip dist/gmo-accounting → dist/gmo-accounting-<date>.zip");
  try {
    const date = new Date().toISOString().slice(0, 10);
    const zipPath = path.join(DIST_ROOT, `gmo-accounting-${date}.zip`);
    if (fs.existsSync(zipPath)) fs.rmSync(zipPath);
    execSync(
      `powershell -NoProfile -Command "Compress-Archive -Path '${OUT_DIR}\\*' -DestinationPath '${zipPath}' -Force"`,
      { stdio: "inherit" },
    );
    console.log(`  zipped: ${path.relative(REPO_ROOT, zipPath)}`);
  } catch (e) {
    console.log("  zip step failed (non-fatal) — copy the folder manually.");
    console.log(`  ${e instanceof Error ? e.message : e}`);
  }

  console.log("\nDone.");
  console.log(`  Bundle: ${path.relative(REPO_ROOT, OUT_DIR)}`);
  console.log("  On the target PC: install Node 20+, run setup.bat, migrate.bat, then start.bat.");
}

main().catch((err) => {
  console.error("\nbuild:portable FAILED:", err.message ?? err);
  process.exit(1);
});
