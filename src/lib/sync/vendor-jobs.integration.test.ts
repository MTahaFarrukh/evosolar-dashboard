import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { encryptJson } from "@/lib/encryption";
import { processNextVendorJob } from "./vendor-jobs";

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip;

describeWithDatabase("manual jobs with test database", () => {
  let connectionId = "";
  beforeAll(async () => {
    if (!testDatabaseUrl || process.env.DATABASE_URL !== testDatabaseUrl || process.env.MOCK_PROVIDERS !== "true") {
      throw new Error("An isolated test database and mock providers are required.");
    }
    // Do not consume jobs belonging to any other test or process.
    if (await prisma.vendorJob.count({ where: { status: "PENDING" } })) {
      throw new Error("Test database already has pending jobs.");
    }
    vi.stubEnv("ENCRYPTION_KEY", "a".repeat(64));
    const connection = await prisma.connection.create({ data: {
      label: `Job test ${randomUUID()}`, platform: "FUSIONSOLAR",
      credentialsEnc: encryptJson({ userName: "test", systemCode: "test" }),
    } });
    connectionId = connection.id;
  });
  afterAll(async () => {
    if (connectionId) await prisma.connection.deleteMany({ where: { id: connectionId } });
    vi.unstubAllEnvs();
  });
  it("processes a queued test and prevents a second active request", async () => {
    const job = await prisma.vendorJob.create({ data: { connectionId, type: "TEST" } });
    await expect(prisma.vendorJob.create({ data: { connectionId, type: "SYNC" } })).rejects.toThrow();
    expect(await processNextVendorJob()).toBe(true);
    const completed = await prisma.vendorJob.findUniqueOrThrow({ where: { id: job.id } });
    expect(completed.status).toBe("SUCCEEDED");
    expect(completed.message).toMatch(/Connected/);
    expect(completed.startedAt).not.toBeNull();
    expect(completed.finishedAt).not.toBeNull();
  });
});
