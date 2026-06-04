/**
 * Build a one-click Windows installer (Setup.exe) from the portable bundle.
 *
 * Usage: `npm run build:installer`
 *
 * Pipeline:
 *   1. `npm run build:portable`         → dist/gmo-accounting/ (standalone app)
 *   2. bundle a private Node runtime    → dist/gmo-accounting/node/node.exe
 *   3. generate app.ico                 → dist/gmo-accounting/app.ico
 *   4. compile installer.iss with ISCC  → dist/GMO-Accounting-Setup-<date>.exe
 *
 * The resulting installer is self-contained — the target PC needs neither Node
 * nor any unzip/.bat steps. It installs per-user (no admin) into
 * %LOCALAPPDATA%\GMO Accounting with Desktop + Start-Menu shortcuts.
 *
 * Build-host prerequisites:
 *   - Windows with PowerShell (used to download/extract the Node runtime)
 *   - Inno Setup 6 installed (ISCC.exe). Default location is auto-detected;
 *     override with the ISCC env var. Get it: https://jrsoftware.org/isdl.php
 *   - Network access to nodejs.org the first time (the runtime is then cached
 *     under app/.node-runtime/ and reused).
 */
import fs from "fs";
import path from "path";
import { execSync } from "child_process";

const APP_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(APP_DIR, "..");
const DIST_ROOT = path.join(REPO_ROOT, "dist");
const OUT_DIR = path.join(DIST_ROOT, "gmo-accounting"); // produced by build:portable

const NODE_VERSION = "v20.18.1"; // pinned LTS bundled into the installer
const NODE_CACHE = path.join(APP_DIR, ".node-runtime");
const ISS_PATH = path.join(APP_DIR, "scripts", "installer.iss");

const ISCC_CANDIDATES = [
  process.env.ISCC,
  "C:\\Program Files (x86)\\Inno Setup 6\\ISCC.exe",
  "C:\\Program Files\\Inno Setup 6\\ISCC.exe",
  // winget installs user-scoped when run without elevation
  process.env.LOCALAPPDATA &&
    path.join(process.env.LOCALAPPDATA, "Programs", "Inno Setup 6", "ISCC.exe"),
].filter(Boolean) as string[];

function step(n: number, total: number, msg: string) {
  console.log(`\n[${n}/${total}] ${msg}`);
}

function ps(command: string) {
  execSync(`powershell -NoProfile -Command "${command}"`, { stdio: "inherit" });
}

function ensureNodeRuntime(): string {
  const nodeExe = path.join(NODE_CACHE, "node.exe");
  if (fs.existsSync(nodeExe)) {
    console.log(`  cached: ${path.relative(REPO_ROOT, nodeExe)}`);
    return nodeExe;
  }
  fs.mkdirSync(NODE_CACHE, { recursive: true });
  const dirName = `node-${NODE_VERSION}-win-x64`;
  const zipName = `${dirName}.zip`;
  const url = `https://nodejs.org/dist/${NODE_VERSION}/${zipName}`;
  const zipPath = path.join(NODE_CACHE, zipName);
  const extractDir = path.join(NODE_CACHE, "extract");

  console.log(`  downloading ${url}`);
  ps(`Invoke-WebRequest -Uri '${url}' -OutFile '${zipPath}'`);
  if (fs.existsSync(extractDir)) fs.rmSync(extractDir, { recursive: true, force: true });
  ps(`Expand-Archive -Path '${zipPath}' -DestinationPath '${extractDir}' -Force`);

  const inner = path.join(extractDir, dirName, "node.exe");
  if (!fs.existsSync(inner)) {
    throw new Error(`node.exe not found in extracted runtime: ${inner}`);
  }
  fs.copyFileSync(inner, nodeExe);
  fs.rmSync(extractDir, { recursive: true, force: true });
  fs.rmSync(zipPath, { force: true });
  console.log(`  bundled Node ${NODE_VERSION}`);
  return nodeExe;
}

/** Write a minimal valid 32x32 32bpp .ico (solid GMO-blue square placeholder). */
function generateIcon(dest: string) {
  const size = 32;

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = icon
  header.writeUInt16LE(1, 4); // image count

  // XOR bitmap: BGRA, solid color (alpha opaque). Order irrelevant for a solid fill.
  const xor = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    xor[i * 4 + 0] = 0x9b; // B
    xor[i * 4 + 1] = 0x59; // G
    xor[i * 4 + 2] = 0x16; // R
    xor[i * 4 + 3] = 0xff; // A
  }
  // AND mask: 1bpp, rows padded to 4 bytes. All zero = fully opaque.
  const andRowBytes = Math.ceil(size / 32) * 4; // = 4
  const andMask = Buffer.alloc(andRowBytes * size, 0);

  const bih = Buffer.alloc(40);
  bih.writeUInt32LE(40, 0); // biSize
  bih.writeInt32LE(size, 4); // biWidth
  bih.writeInt32LE(size * 2, 8); // biHeight (XOR + AND)
  bih.writeUInt16LE(1, 12); // biPlanes
  bih.writeUInt16LE(32, 14); // biBitCount

  const image = Buffer.concat([bih, xor, andMask]);

  const entry = Buffer.alloc(16);
  entry.writeUInt8(size, 0); // width
  entry.writeUInt8(size, 1); // height
  entry.writeUInt8(0, 2); // color count (0 = >=256)
  entry.writeUInt8(0, 3); // reserved
  entry.writeUInt16LE(1, 4); // planes
  entry.writeUInt16LE(32, 6); // bit count
  entry.writeUInt32LE(image.length, 8); // bytes in resource
  entry.writeUInt32LE(header.length + entry.length, 12); // image offset

  fs.writeFileSync(dest, Buffer.concat([header, entry, image]));
}

function findISCC(): string {
  for (const c of ISCC_CANDIDATES) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error(
    "Inno Setup 6 (ISCC.exe) not found. Install it from " +
      "https://jrsoftware.org/isdl.php or set the ISCC env var to its full path.",
  );
}

const TOTAL_STEPS = 5;

async function main() {
  console.log("Building one-click Windows installer…");

  // 1. Portable bundle (resets dist/gmo-accounting; strips dev config).
  step(1, TOTAL_STEPS, "build:portable");
  execSync("npm run build:portable", { cwd: APP_DIR, stdio: "inherit", env: process.env });
  if (!fs.existsSync(OUT_DIR)) {
    throw new Error(`Expected bundle at ${OUT_DIR} — build:portable did not produce it.`);
  }

  // 2. Bundle the private Node runtime next to the app.
  step(2, TOTAL_STEPS, "bundle Node runtime");
  const nodeExe = ensureNodeRuntime();
  const nodeDest = path.join(OUT_DIR, "node", "node.exe");
  fs.mkdirSync(path.dirname(nodeDest), { recursive: true });
  fs.copyFileSync(nodeExe, nodeDest);

  // 3. App icon (installer + shortcuts).
  step(3, TOTAL_STEPS, "generate app.ico");
  const icoPath = path.join(OUT_DIR, "app.ico");
  generateIcon(icoPath);

  // 4. Compile the installer.
  step(4, TOTAL_STEPS, "compile installer.iss (ISCC)");
  const iscc = findISCC();
  const version = new Date().toISOString().slice(0, 10);
  console.log(`  ISCC : ${iscc}`);
  console.log(`  ver  : ${version}`);
  execSync(
    `"${iscc}" /DSourceDir="${OUT_DIR}" /DAppVer="${version}" ` +
      `/DOutputDir="${DIST_ROOT}" /DIconFile="${icoPath}" "${ISS_PATH}"`,
    { stdio: "inherit" },
  );

  // 5. Report.
  step(5, TOTAL_STEPS, "done");
  const exePath = path.join(DIST_ROOT, `GMO-Accounting-Setup-${version}.exe`);
  if (fs.existsSync(exePath)) {
    console.log(`\nInstaller: ${path.relative(REPO_ROOT, exePath)}`);
    console.log("  Run it on any Windows PC — no Node, no unzip, no .bat files.");
  } else {
    console.log("\nISCC finished but the expected Setup.exe was not found — check the log above.");
  }
}

main().catch((err) => {
  console.error("\nbuild:installer FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
