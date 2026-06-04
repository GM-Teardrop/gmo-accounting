/**
 * Build the installer and publish it to S3 with a download page.
 *
 * Usage: `npm run release`
 *
 * Pipeline:
 *   1. `npm run build:installer`        → dist/GMO-Accounting-Setup-<date>.exe
 *   2. render download-page.html        → dist/index.html (version + button)
 *   3. upload to S3 (versioned + latest + index.html)
 *
 * Access is gated by the bucket's IP-allowlist policy (see plan) — no public
 * ACLs are set here; the bucket stays private to allowlisted networks.
 *
 * Prerequisites:
 *   - AWS CLI installed and `aws configure` done with an identity allowed to
 *     s3:PutObject on the target bucket.
 *   - scripts/release.config.json present (copy release.config.example.json).
 */
import fs from "fs";
import path from "path";
import { execSync } from "child_process";

const APP_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(APP_DIR, "..");
const DIST_ROOT = path.join(REPO_ROOT, "dist");
const CONFIG_PATH = path.join(APP_DIR, "scripts", "release.config.json");
const EXAMPLE_PATH = path.join(APP_DIR, "scripts", "release.config.example.json");
const TEMPLATE_PATH = path.join(APP_DIR, "scripts", "download-page.html");

const LATEST_EXE = "GMO-Accounting-Setup-latest.exe";

interface ReleaseConfig {
  bucket: string;
  region: string;
  downloadBaseUrl: string;
}

function loadConfig(): ReleaseConfig {
  if (!fs.existsSync(CONFIG_PATH)) {
    throw new Error(
      `Missing ${path.relative(REPO_ROOT, CONFIG_PATH)}.\n` +
        `  Copy ${path.relative(REPO_ROOT, EXAMPLE_PATH)} to release.config.json and fill in\n` +
        `  your bucket, region, and downloadBaseUrl.`,
    );
  }
  const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8")) as ReleaseConfig;
  for (const key of ["bucket", "region", "downloadBaseUrl"] as const) {
    if (!cfg[key]) throw new Error(`release.config.json is missing "${key}".`);
  }
  return cfg;
}

/** Newest dist/GMO-Accounting-Setup-<version>.exe (excluding the -latest copy). */
function findNewestInstaller(): { exePath: string; version: string } {
  if (!fs.existsSync(DIST_ROOT)) throw new Error(`No dist/ folder at ${DIST_ROOT}`);
  const re = /^GMO-Accounting-Setup-(.+)\.exe$/;
  const matches = fs
    .readdirSync(DIST_ROOT)
    .map((name) => ({ name, m: re.exec(name) }))
    .filter((x) => x.m && x.m[1] !== "latest")
    .map((x) => {
      const exePath = path.join(DIST_ROOT, x.name);
      return { exePath, version: x.m![1], mtime: fs.statSync(exePath).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);
  if (matches.length === 0) {
    throw new Error("No GMO-Accounting-Setup-<version>.exe found in dist/ after build.");
  }
  return { exePath: matches[0].exePath, version: matches[0].version };
}

function renderDownloadPage(version: string): string {
  const tpl = fs.readFileSync(TEMPLATE_PATH, "utf-8");
  return tpl
    .replace(/\{\{VERSION\}\}/g, version)
    .replace(/\{\{DOWNLOAD_URL\}\}/g, LATEST_EXE);
}

function aws(args: string) {
  console.log(`  $ aws ${args}`);
  execSync(`aws ${args}`, { stdio: "inherit", env: process.env });
}

function step(n: number, total: number, msg: string) {
  console.log(`\n[${n}/${total}] ${msg}`);
}

const TOTAL_STEPS = 4;

async function main() {
  console.log("Releasing GMO Accounting installer to S3…");

  // 1. Build the installer.
  step(1, TOTAL_STEPS, "build:installer");
  execSync("npm run build:installer", { cwd: APP_DIR, stdio: "inherit", env: process.env });

  // 2. Locate the artifact + render the download page.
  step(2, TOTAL_STEPS, "render download page");
  const { exePath, version } = findNewestInstaller();
  const indexPath = path.join(DIST_ROOT, "index.html");
  fs.writeFileSync(indexPath, renderDownloadPage(version));
  console.log(`  installer: ${path.basename(exePath)} (v${version})`);
  console.log(`  page     : ${path.relative(REPO_ROOT, indexPath)}`);

  // 3. Upload (bucket policy is the access gate; no public-read ACL set here).
  step(3, TOTAL_STEPS, "upload to S3");
  const cfg = loadConfig();
  aws(`s3 cp "${exePath}" "s3://${cfg.bucket}/GMO-Accounting-Setup-${version}.exe"`);
  aws(`s3 cp "${exePath}" "s3://${cfg.bucket}/${LATEST_EXE}"`);
  aws(`s3 cp "${indexPath}" "s3://${cfg.bucket}/index.html" --content-type text/html`);

  // 4. Done.
  step(4, TOTAL_STEPS, "done");
  const url = `${cfg.downloadBaseUrl.replace(/\/$/, "")}/index.html`;
  console.log(`\nPublished v${version}.`);
  console.log(`  Share: ${url}`);
  console.log("  (Reachable only from the IP allowlist on the bucket policy.)");
}

main().catch((err) => {
  console.error("\nrelease FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
