import fs from "fs";
import path from "path";

const FILE_PATH = path.join(process.cwd(), "config", "vendor-exclude-partners.json");

export interface VendorExcludeEntry {
  id: string;
  partnerId: number;
  label: string;
}

let _cache: Set<number> | null = null;

export function clearVendorExcludeCache() {
  _cache = null;
}

export function readVendorExcludePartners(): VendorExcludeEntry[] {
  try {
    if (!fs.existsSync(FILE_PATH)) {
      const dir = path.dirname(FILE_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(FILE_PATH, "[]");
      return [];
    }
    return JSON.parse(fs.readFileSync(FILE_PATH, "utf-8"));
  } catch {
    return [];
  }
}

export function writeVendorExcludePartners(entries: VendorExcludeEntry[]): void {
  const dir = path.dirname(FILE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(FILE_PATH, JSON.stringify(entries, null, 2));
  _cache = null;
}

export function loadExcludedPartnerIds(): Set<number> {
  if (_cache) return _cache;
  const entries = readVendorExcludePartners();
  _cache = new Set(entries.map((e) => e.partnerId));
  return _cache;
}
