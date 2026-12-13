import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { decryptJson, encryptJson, EncryptionError } from "./encryption";

const ORIGINAL_KEY = process.env.ENCRYPTION_KEY;

function newKeyHex(): string {
  return randomBytes(32).toString("hex");
}

describe("encryption", () => {
  beforeEach(() => {
    process.env.ENCRYPTION_KEY = newKeyHex();
  });

  afterEach(() => {
    if (ORIGINAL_KEY === undefined) {
      delete process.env.ENCRYPTION_KEY;
    } else {
      process.env.ENCRYPTION_KEY = ORIGINAL_KEY;
    }
  });

  it("round-trips a JSON credentials object", () => {
    const credentials = {
      userName: "installer@evosolar.com",
      systemCode: "super-secret-code",
      region: "eu-west",
    };

    const encrypted = encryptJson(credentials);

    expect(encrypted).not.toContain("super-secret-code");
    expect(encrypted).not.toContain("installer@evosolar.com");
    expect(encrypted.startsWith("v1.")).toBe(true);
    expect(decryptJson(encrypted)).toEqual(credentials);
  });

  it("round-trips unicode and nested values", () => {
    const value = {
      label: "Casa de Muñoz ☀️",
      nested: { values: [1, 2, 3], empty: null, ok: true },
    };

    expect(decryptJson(encryptJson(value))).toEqual(value);
  });

  it("uses a fresh random IV for every encryption", () => {
    const value = { userName: "same", systemCode: "same" };
    const first = encryptJson(value);
    const second = encryptJson(value);

    expect(first).not.toEqual(second);
    expect(decryptJson(first)).toEqual(value);
    expect(decryptJson(second)).toEqual(value);
  });

  it("accepts a base64-encoded 32-byte key", () => {
    process.env.ENCRYPTION_KEY = randomBytes(32).toString("base64");
    const encrypted = encryptJson({ value: 42 });

    expect(decryptJson(encrypted)).toEqual({ value: 42 });
  });

  it("rejects ciphertext tampering", () => {
    const encrypted = encryptJson({ userName: "admin" });
    const parts = encrypted.split(".");
    const ciphertext = Buffer.from(parts[3] ?? "", "base64url");
    ciphertext[0] = (ciphertext[0] ?? 0) ^ 0xff;
    parts[3] = ciphertext.toString("base64url");

    expect(() => decryptJson(parts.join("."))).toThrow(EncryptionError);
  });

  it("rejects auth tag tampering", () => {
    const encrypted = encryptJson({ userName: "admin" });
    const parts = encrypted.split(".");
    const tag = Buffer.from(parts[2] ?? "", "base64url");
    tag[0] = (tag[0] ?? 0) ^ 0xff;
    parts[2] = tag.toString("base64url");

    expect(() => decryptJson(parts.join("."))).toThrow(EncryptionError);
  });

  it("rejects decryption with a different key", () => {
    const encrypted = encryptJson({ userName: "admin" });
    process.env.ENCRYPTION_KEY = newKeyHex();

    expect(() => decryptJson(encrypted)).toThrow("Unable to decrypt");
  });

  it("rejects malformed payloads", () => {
    expect(() => decryptJson("")).toThrow(EncryptionError);
    expect(() => decryptJson("v2.a.b.c")).toThrow(EncryptionError);
    expect(() => decryptJson("v1.not-base64-x.y.z")).toThrow(EncryptionError);
  });

  it("fails closed when ENCRYPTION_KEY is missing or the wrong size", () => {
    delete process.env.ENCRYPTION_KEY;
    expect(() => encryptJson({ a: 1 })).toThrow("ENCRYPTION_KEY is not configured");

    process.env.ENCRYPTION_KEY = "too-short";
    expect(() => encryptJson({ a: 1 })).toThrow("must be 32 bytes");

    process.env.ENCRYPTION_KEY = randomBytes(16).toString("hex");
    expect(() => encryptJson({ a: 1 })).toThrow("must be 32 bytes");
  });
});
