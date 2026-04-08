import fs from "fs";
import path from "path";
import { decryptLocal, decryptPortable, encryptLocal, encryptPortable } from "./crypto";

export interface DbCredentials {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

export interface AppConfig {
  app_db: DbCredentials;
  gmo_gateway: DbCredentials;
  retohub_api: DbCredentials;
  retohub_vendor: DbCredentials;
}

const CONFIG_DIR = path.join(process.cwd(), "config");
const LOCAL_CONFIG_PATH = path.join(CONFIG_DIR, "credentials.enc");

function ensureConfigDir() {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  }
}

// --- Local encrypted config ---

export function hasLocalConfig(): boolean {
  return fs.existsSync(LOCAL_CONFIG_PATH);
}

export function saveLocalConfig(config: AppConfig): void {
  ensureConfigDir();
  const encrypted = encryptLocal(config);
  fs.writeFileSync(LOCAL_CONFIG_PATH, encrypted);
}

export function loadLocalConfig(): AppConfig {
  if (!fs.existsSync(LOCAL_CONFIG_PATH)) {
    throw new Error("No local config found. Run setup first.");
  }
  const data = fs.readFileSync(LOCAL_CONFIG_PATH);
  return decryptLocal(data) as AppConfig;
}

// --- Portable encrypted config (export/import) ---

export function exportConfig(password: string): Buffer {
  const config = loadLocalConfig();
  return encryptPortable(config, password);
}

export function importConfig(data: Buffer, password: string): AppConfig {
  const config = decryptPortable(data, password) as AppConfig;
  saveLocalConfig(config);
  return config;
}

// --- Build Prisma connection URL from credentials ---

export function buildConnectionUrl(creds: DbCredentials): string {
  const { host, port, user, password, database } = creds;
  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}`;
}
