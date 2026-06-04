/**
 * Portable launcher — starts the Next.js standalone server on a free port,
 * waits for it to be ready, then opens a Chrome (preferred) or Edge window
 * in app-mode (no URL bar, no tabs) so the dashboard feels like a desktop
 * app.
 *
 * Falls back to the default browser if neither Chrome nor Edge is installed.
 *
 * Plain CommonJS so it runs on the target PC with just bundled Node.
 *
 * Closing the cmd window kills the server child.
 */
"use strict";
const net = require("net");
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");

const PREFERRED_PORT = 3000;
const READY_TIMEOUT_MS = 30000;
const READY_POLL_MS = 250;
const APP_NAME = "gmo-accounting";

function findPort(preferred) {
  return new Promise((resolve, reject) => {
    const tryListen = (port, isFallback) => {
      const server = net.createServer();
      server.unref();
      server.on("error", (err) => {
        if (isFallback) return reject(err);
        // Port taken — let the OS pick one.
        tryListen(0, true);
      });
      server.listen(port, "127.0.0.1", () => {
        const assigned = server.address().port;
        server.close(() => resolve(assigned));
      });
    };
    tryListen(preferred, false);
  });
}

function waitForServer(port, timeoutMs) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const req = http.get(
        { host: "127.0.0.1", port, path: "/", timeout: 1000 },
        (res) => {
          res.resume();
          if (res.statusCode && res.statusCode < 500) return resolve();
          if (Date.now() - startedAt > timeoutMs) return reject(new Error("ready-timeout"));
          setTimeout(tick, READY_POLL_MS);
        },
      );
      req.on("error", () => {
        if (Date.now() - startedAt > timeoutMs) return reject(new Error("ready-timeout"));
        setTimeout(tick, READY_POLL_MS);
      });
    };
    tick();
  });
}

function findAppBrowser() {
  const env = process.env;
  // Prefer Chrome; fall back to Edge.
  const candidates = [
    env["LOCALAPPDATA"] && path.join(env["LOCALAPPDATA"], "Google", "Chrome", "Application", "chrome.exe"),
    env["ProgramFiles(x86)"] && path.join(env["ProgramFiles(x86)"], "Google", "Chrome", "Application", "chrome.exe"),
    env["ProgramFiles"] && path.join(env["ProgramFiles"], "Google", "Chrome", "Application", "chrome.exe"),
    env["LOCALAPPDATA"] && path.join(env["LOCALAPPDATA"], "Microsoft", "Edge", "Application", "msedge.exe"),
    env["ProgramFiles(x86)"] && path.join(env["ProgramFiles(x86)"], "Microsoft", "Edge", "Application", "msedge.exe"),
    env["ProgramFiles"] && path.join(env["ProgramFiles"], "Microsoft", "Edge", "Application", "msedge.exe"),
  ].filter(Boolean);
  for (const p of candidates) {
    try { if (fs.existsSync(p)) return p; } catch (_) { /* ignore */ }
  }
  return null;
}

function openAppWindow(url) {
  const browser = findAppBrowser();
  const profileDir = path.join(os.tmpdir(), APP_NAME + "-browser");
  if (browser) {
    console.log(`Opening app-mode window via ${path.basename(browser)}`);
    spawn(
      browser,
      [`--app=${url}`, `--user-data-dir=${profileDir}`, "--no-first-run", "--no-default-browser-check"],
      { detached: true, stdio: "ignore" },
    ).unref();
    return;
  }
  console.log("Chrome/Edge not found — opening in default browser (will show URL bar).");
  // Windows default-browser open via cmd start. Empty title token avoids
  // start treating the URL as a window title.
  spawnSync("cmd", ["/c", "start", "", url], { stdio: "ignore" });
}

function runPendingMigrations() {
  // Apply pending App-DB migrations on launch (idempotent). Only when a config
  // exists — a fresh install has none yet, and the app sends the user to /setup
  // which runs migrations itself once credentials are saved. Soft-fail so a
  // migration hiccup never blocks the app from starting.
  const configFile = path.join(__dirname, "config", "credentials.enc");
  if (!fs.existsSync(configFile)) return;
  const migrateScript = path.join(__dirname, "_scripts", "scripts", "migrate-app.js");
  if (!fs.existsSync(migrateScript)) return;
  console.log("Applying pending database migrations…");
  try {
    const res = spawnSync(process.execPath, [migrateScript], {
      cwd: __dirname,
      stdio: "inherit",
    });
    if (res.status !== 0) {
      console.warn("Migration step returned non-zero — continuing to start the app.");
    }
  } catch (err) {
    console.warn("Migration step failed (continuing):", err && err.message ? err.message : err);
  }
}

async function main() {
  // 0. Apply any pending App-DB migrations (no-op on a fresh, unconfigured PC).
  runPendingMigrations();

  // 1. Pick a port (3000 by default; OS-assigned if busy).
  const port = await findPort(PREFERRED_PORT);
  if (port !== PREFERRED_PORT) {
    console.log(`Port ${PREFERRED_PORT} is busy — using port ${port} instead.`);
  }
  const url = `http://localhost:${port}`;
  console.log(`Starting GMO Accounting on ${url}`);
  console.log("Closing this window stops the app.");

  // 2. Spawn the Next.js standalone server with the chosen port.
  const serverEntry = path.join(__dirname, "server.js");
  if (!fs.existsSync(serverEntry)) {
    console.error(`server.js not found at ${serverEntry}`);
    process.exit(1);
  }
  const child = spawn(
    process.execPath,
    [serverEntry],
    {
      cwd: __dirname,
      env: { ...process.env, PORT: String(port), HOSTNAME: "127.0.0.1" },
      stdio: "inherit",
    },
  );

  let shuttingDown = false;
  const shutdown = (code) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (child && !child.killed) {
      try { child.kill(); } catch (_) { /* ignore */ }
    }
    process.exit(typeof code === "number" ? code : 0);
  };
  process.on("SIGINT", () => shutdown(0));
  process.on("SIGTERM", () => shutdown(0));
  process.on("exit", () => { if (child && !child.killed) try { child.kill(); } catch (_) {} });
  child.on("exit", (code) => shutdown(code ?? 0));

  // 3. Wait for the server to respond, then open the app window.
  try {
    await waitForServer(port, READY_TIMEOUT_MS);
  } catch (err) {
    console.error("Server didn't become ready in time:", err.message);
    shutdown(1);
    return;
  }
  openAppWindow(url);
}

main().catch((err) => {
  console.error("launcher failed:", err && err.message ? err.message : err);
  process.exit(1);
});
