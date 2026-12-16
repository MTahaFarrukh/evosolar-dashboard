import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { isTransientDbError } from "./db-errors";
import { withDbRetry } from "./db-retry";

function knownError(code: string): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError("db error", {
    code,
    clientVersion: "test",
  });
}

const noSleep = () => Promise.resolve();

describe("isTransientDbError", () => {
  it("accepts connection-drop Prisma codes", () => {
    for (const code of ["P1001", "P1002", "P1008", "P1017", "P2024", "P2037"]) {
      expect(isTransientDbError(knownError(code))).toBe(true);
    }
  });

  it("rejects query-level Prisma codes", () => {
    for (const code of ["P2002", "P2025", "P2003"]) {
      expect(isTransientDbError(knownError(code))).toBe(false);
    }
  });

  it("recognises the Windows ConnectionReset message on unknown errors", () => {
    const error = new Prisma.PrismaClientUnknownRequestError(
      "Error in PostgreSQL connection: kind: Io, code: 10054, An existing connection was forcibly closed by the remote host.",
      { clientVersion: "test" },
    );
    expect(isTransientDbError(error)).toBe(true);
  });

  it("does not treat initialization auth failures as transient", () => {
    const error = new Prisma.PrismaClientInitializationError(
      "Authentication failed",
      "test",
      "P1000",
    );
    expect(isTransientDbError(error)).toBe(false);
  });

  it("treats initialization 'cannot reach database' as transient", () => {
    const error = new Prisma.PrismaClientInitializationError(
      "Can't reach database server",
      "test",
      "P1001",
    );
    expect(isTransientDbError(error)).toBe(true);
  });

  it("never matches vendor or generic errors, even with similar text", () => {
    expect(isTransientDbError(new Error("connection timed out"))).toBe(false);
    expect(isTransientDbError(new TypeError("fetch failed"))).toBe(false);
    expect(isTransientDbError("ECONNRESET")).toBe(false);
    expect(isTransientDbError(null)).toBe(false);
  });
});

describe("withDbRetry", () => {
  it("returns the value without retrying on success", async () => {
    const operation = vi.fn().mockResolvedValue("ok");
    await expect(withDbRetry(operation, { sleep: noSleep })).resolves.toBe("ok");
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it("retries once after a transient error and then succeeds", async () => {
    const operation = vi
      .fn()
      .mockRejectedValueOnce(knownError("P1017"))
      .mockResolvedValueOnce("recovered");
    const onRetry = vi.fn();

    await expect(
      withDbRetry(operation, { sleep: noSleep, onRetry }),
    ).resolves.toBe("recovered");
    expect(operation).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("gives up after the allowed retries and rethrows the transient error", async () => {
    const error = knownError("P1017");
    const operation = vi.fn().mockRejectedValue(error);

    await expect(withDbRetry(operation, { sleep: noSleep })).rejects.toBe(error);
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it("does not retry non-transient errors", async () => {
    const error = knownError("P2002");
    const operation = vi.fn().mockRejectedValue(error);

    await expect(withDbRetry(operation, { sleep: noSleep })).rejects.toBe(error);
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it("does not retry plain errors", async () => {
    const operation = vi.fn().mockRejectedValue(new Error("vendor down"));
    await expect(withDbRetry(operation, { sleep: noSleep })).rejects.toThrow(
      "vendor down",
    );
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it("supports zero retries", async () => {
    const operation = vi.fn().mockRejectedValue(knownError("P1017"));
    await expect(
      withDbRetry(operation, { retries: 0, sleep: noSleep }),
    ).rejects.toBeDefined();
    expect(operation).toHaveBeenCalledTimes(1);
  });
});
