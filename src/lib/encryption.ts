import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  type CipherGCM,
  type DecipherGCM,
} from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const VERSION = "v1";
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const KEY_BYTES = 32;

export class EncryptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EncryptionError";
  }
}

function readEncryptionKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY?.trim();
  if (!raw) {
    throw new EncryptionError("ENCRYPTION_KEY is not configured.");
  }

  let key: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    key = Buffer.from(raw, "hex");
  } else {
    key = Buffer.from(raw, "base64");
  }

  if (key.length !== KEY_BYTES) {
    throw new EncryptionError(
      "ENCRYPTION_KEY must be 32 bytes (64 hex characters or base64).",
    );
  }

  return key;
}

export function encryptJson(value: unknown): string {
  const plaintext = JSON.stringify(value);
  if (plaintext === undefined) {
    throw new EncryptionError("Value is not JSON-serializable.");
  }

  const key = readEncryptionKey();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_BYTES,
  }) as CipherGCM;

  cipher.setAAD(Buffer.from(VERSION));
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    VERSION,
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

export function decryptJson<T = unknown>(payload: string): T {
  const parts = payload.split(".");
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new EncryptionError("Invalid encrypted payload.");
  }

  const iv = Buffer.from(parts[1] ?? "", "base64url");
  const tag = Buffer.from(parts[2] ?? "", "base64url");
  const ciphertext = Buffer.from(parts[3] ?? "", "base64url");

  if (
    iv.length !== IV_BYTES ||
    tag.length !== AUTH_TAG_BYTES ||
    ciphertext.length === 0
  ) {
    throw new EncryptionError("Invalid encrypted payload.");
  }

  const key = readEncryptionKey();
  let plaintext: string;

  try {
    const decipher = createDecipheriv(ALGORITHM, key, iv, {
      authTagLength: AUTH_TAG_BYTES,
    }) as DecipherGCM;
    decipher.setAAD(Buffer.from(VERSION));
    decipher.setAuthTag(tag);
    plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new EncryptionError("Unable to decrypt credentials.");
  }

  try {
    return JSON.parse(plaintext) as T;
  } catch {
    throw new EncryptionError("Unable to decrypt credentials.");
  }
}
