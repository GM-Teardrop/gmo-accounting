import {
  createCipheriv,
  createDecipheriv,
  createHash,
  pbkdf2Sync,
  randomBytes,
} from "crypto";
import os from "os";

const APP_SALT = "gmo-accounting-v1";
const MAGIC = Buffer.from("GMOACC");
const VERSION = 1;
const PBKDF2_ITERATIONS = 100_000;

// --- Machine-derived key (for local encrypted config) ---

export function getMachineKey(): Buffer {
  const identity = [
    os.hostname(),
    os.userInfo().username,
    os.homedir(),
    APP_SALT,
  ].join("::");
  return createHash("sha256").update(identity).digest();
}

// --- AES-256-GCM encrypt/decrypt ---

export function encryptAesGcm(
  plaintext: Buffer,
  key: Buffer
): { iv: Buffer; authTag: Buffer; ciphertext: Buffer } {
  const iv = randomBytes(16);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return { iv, authTag, ciphertext };
}

export function decryptAesGcm(
  ciphertext: Buffer,
  key: Buffer,
  iv: Buffer,
  authTag: Buffer
): Buffer {
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

// --- PBKDF2 key from password ---

export function deriveKeyFromPassword(
  password: string,
  salt: Buffer
): Buffer {
  return pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 32, "sha512");
}

// --- Encode/decode the binary config file format ---
// [GMOACC (6)][version (1)][type (1)][salt (32)][iv (16)][authTag (16)][ciphertext (N)]

export type ConfigFileType = "L" | "P"; // L=local, P=portable

export function encodeConfigFile(
  type: ConfigFileType,
  salt: Buffer,
  iv: Buffer,
  authTag: Buffer,
  ciphertext: Buffer
): Buffer {
  const header = Buffer.alloc(8);
  MAGIC.copy(header, 0);
  header.writeUInt8(VERSION, 6);
  header.writeUInt8(type.charCodeAt(0), 7);
  return Buffer.concat([header, salt, iv, authTag, ciphertext]);
}

export function decodeConfigFile(data: Buffer): {
  type: ConfigFileType;
  salt: Buffer;
  iv: Buffer;
  authTag: Buffer;
  ciphertext: Buffer;
} {
  if (data.length < 8 + 32 + 16 + 16) {
    throw new Error("Invalid config file: too short");
  }
  const magic = data.subarray(0, 6);
  if (!magic.equals(MAGIC)) {
    throw new Error("Invalid config file: bad magic bytes");
  }
  const version = data.readUInt8(6);
  if (version !== VERSION) {
    throw new Error(`Unsupported config file version: ${version}`);
  }
  const type = String.fromCharCode(data.readUInt8(7)) as ConfigFileType;
  const salt = data.subarray(8, 40);
  const iv = data.subarray(40, 56);
  const authTag = data.subarray(56, 72);
  const ciphertext = data.subarray(72);
  return { type, salt, iv, authTag, ciphertext };
}

// --- High-level: encrypt JSON for local storage (machine key) ---

export function encryptLocal(json: object): Buffer {
  const key = getMachineKey();
  const plaintext = Buffer.from(JSON.stringify(json), "utf-8");
  const salt = Buffer.alloc(32, 0); // zeros for local (not used for key derivation)
  const { iv, authTag, ciphertext } = encryptAesGcm(plaintext, key);
  return encodeConfigFile("L", salt, iv, authTag, ciphertext);
}

export function decryptLocal(data: Buffer): object {
  const { type, iv, authTag, ciphertext } = decodeConfigFile(data);
  if (type !== "L") {
    throw new Error("Not a local config file — use decryptPortable instead");
  }
  const key = getMachineKey();
  const plaintext = decryptAesGcm(ciphertext, key, iv, authTag);
  return JSON.parse(plaintext.toString("utf-8"));
}

// --- High-level: encrypt JSON for portable transfer (password) ---

export function encryptPortable(json: object, password: string): Buffer {
  const salt = randomBytes(32);
  const key = deriveKeyFromPassword(password, salt);
  const plaintext = Buffer.from(JSON.stringify(json), "utf-8");
  const { iv, authTag, ciphertext } = encryptAesGcm(plaintext, key);
  return encodeConfigFile("P", salt, iv, authTag, ciphertext);
}

export function decryptPortable(data: Buffer, password: string): object {
  const { type, salt, iv, authTag, ciphertext } = decodeConfigFile(data);
  if (type !== "P") {
    throw new Error("Not a portable config file");
  }
  const key = deriveKeyFromPassword(password, salt);
  const plaintext = decryptAesGcm(ciphertext, key, iv, authTag);
  return JSON.parse(plaintext.toString("utf-8"));
}
