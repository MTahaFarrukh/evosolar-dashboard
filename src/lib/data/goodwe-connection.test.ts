import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { decryptJson } from "@/lib/encryption";
import { createConnection } from "./admin";
import { DataAccessError, listConnections } from "./index";

const url = process.env.TEST_DATABASE_URL?.trim();
const describeDb = url ? describe : describe.skip;
describeDb("GoodWe connection security", () => {
  let id = "";
  beforeAll(() => {
    if (!url || process.env.DATABASE_URL !== url) throw new Error("Dedicated test database required.");
    vi.stubEnv("ENCRYPTION_KEY", "a".repeat(64));
  });
  afterAll(async () => {
    if (id) await prisma.connection.deleteMany({ where: { id } });
    vi.unstubAllEnvs();
  });
  it("rejects client writes and stores credentials encrypted outside read models", async () => {
    const input = { platform: "GOODWE" as const, label: `Fixture ${randomUUID()}`, region: null, baseUrl: null, userName: "fixture-user", systemCode: "fixture-password" };
    await expect(createConnection({ role: "CLIENT", clientId: "other" }, input)).rejects.toBeInstanceOf(DataAccessError);
    const created = await createConnection({ role: "ADMIN" }, input);
    id = created.id;
    const row = await prisma.connection.findUniqueOrThrow({ where: { id }, select: { credentialsEnc: true } });
    expect(row.credentialsEnc).toMatch(/^v1\./);
    expect(row.credentialsEnc).not.toContain("fixture-password");
    expect(decryptJson(row.credentialsEnc)).toEqual({ userName: "fixture-user", password: "fixture-password" });
    const visible = await listConnections({ role: "ADMIN" });
    expect(JSON.stringify(visible)).not.toContain("fixture-password");
    expect(JSON.stringify(visible)).not.toContain(row.credentialsEnc);
  });
});
