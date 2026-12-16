import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  NormalizedDailyEnergy,
  ProviderAdapter,
} from "@/lib/providers/types";
import { ProviderRateLimitError } from "@/lib/providers/types";

const mocks = vi.hoisted(() => ({
  connectionFindUnique: vi.fn(),
  plantFindMany: vi.fn(),
  dailyStatFindMany: vi.fn(),
  dailyStatCreateMany: vi.fn(),
  dailyStatUpdate: vi.fn(),
  transaction: vi.fn(),
  getDailyEnergy: vi.fn(),
  adapterHasHistory: { value: true },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    connection: { findUnique: mocks.connectionFindUnique },
    plant: { findMany: mocks.plantFindMany },
    dailyStat: {
      findMany: mocks.dailyStatFindMany,
      createMany: mocks.dailyStatCreateMany,
      update: mocks.dailyStatUpdate,
    },
    $transaction: mocks.transaction,
  },
}));

vi.mock("@/lib/encryption", () => ({
  decryptJson: () => ({ userName: "api-user", systemCode: "TOP-SECRET-CODE" }),
}));

vi.mock("@/lib/providers", () => ({
  createProviderAdapter: (): Partial<ProviderAdapter> =>
    mocks.adapterHasHistory.value
      ? { getDailyEnergy: mocks.getDailyEnergy }
      : {},
}));

// sync.ts pulls in more modules; backfill only needs extractSecrets from it.
vi.mock("./sync", () => ({
  extractSecrets: (credentials: { systemCode?: string }) =>
    credentials.systemCode ? [credentials.systemCode] : [],
}));

import { backfillConnectionHistory } from "./backfill";

// 15 Dec 2026, 12:00 in Karachi (07:00 UTC). "Today" is the 15th.
const NOW = new Date("2026-12-15T07:00:00.000Z");

/** Noon in Karachi on the given December day (inside that local day). */
const noon = (day: number) => new Date(Date.UTC(2026, 11, day, 7));
const dbDate = (day: number) => new Date(Date.UTC(2026, 11, day));

const PLANT = {
  id: "plant-1",
  externalCode: "NE=1",
  timezone: "Asia/Karachi",
  capacityKwp: 100,
};

function energy(day: number, kwh: number, code = "NE=1"): NormalizedDailyEnergy {
  return { externalCode: code, collectedAt: noon(day), energyKwh: kwh };
}

function connectionDropped(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError("closed", {
    code: "P1017",
    clientVersion: "test",
  });
}

beforeEach(() => {
  mocks.adapterHasHistory.value = true;
  mocks.connectionFindUnique.mockResolvedValue({
    id: "conn-1",
    label: "Installer",
    platform: "FUSIONSOLAR",
    baseUrl: null,
    credentialsEnc: "v1.fake",
  });
  mocks.plantFindMany.mockResolvedValue([PLANT]);
  mocks.dailyStatFindMany.mockResolvedValue([]);
  mocks.dailyStatCreateMany.mockImplementation(
    async ({ data }: { data: unknown[] }) => ({ count: data.length }),
  );
  mocks.dailyStatUpdate.mockImplementation((args: unknown) =>
    Promise.resolve(args),
  );
  mocks.transaction.mockImplementation((ops: Array<Promise<unknown>>) =>
    Promise.all(ops),
  );
  mocks.getDailyEnergy.mockResolvedValue([]);
});

describe("backfillConnectionHistory", () => {
  it("creates completed days with specific yield and ignores today and old days", async () => {
    mocks.getDailyEnergy.mockResolvedValue([
      energy(14, 350), // yesterday: completed
      energy(13, 400), // completed
      energy(15, 120), // today: incomplete, must be ignored
      { externalCode: "NE=1", collectedAt: new Date("2026-10-01T07:00:00Z"), energyKwh: 9 }, // older than 30 days
      energy(12, 100, "NE=UNKNOWN"), // plant we do not track
    ]);

    const outcome = await backfillConnectionHistory("conn-1", { now: NOW });

    expect(outcome).toMatchObject({
      status: "OK",
      plants: 1,
      created: 2,
      corrected: 0,
      unchanged: 0,
    });

    const call = mocks.dailyStatCreateMany.mock.calls[0]?.[0] as {
      data: Array<{ date: Date; energyKwh: number; specificYield: number }>;
      skipDuplicates: boolean;
    };
    expect(call.skipDuplicates).toBe(true);
    expect(
      call.data.map((row) => [row.date.toISOString().slice(0, 10), row.energyKwh, row.specificYield]),
    ).toEqual(
      expect.arrayContaining([
        ["2026-12-14", 350, 3.5],
        ["2026-12-13", 400, 4],
      ]),
    );
    expect(call.data).toHaveLength(2);
  });

  it("corrects a partial day, never lowers a stored day, and leaves equal days alone", async () => {
    mocks.getDailyEnergy.mockResolvedValue([
      energy(14, 700), // we only stored 399 (partial) -> corrected
      energy(13, 300), // we stored 400 -> never lowered
      energy(12, 250), // equal -> unchanged
    ]);
    mocks.dailyStatFindMany.mockResolvedValue([
      { plantId: "plant-1", date: dbDate(14), energyKwh: 399 },
      { plantId: "plant-1", date: dbDate(13), energyKwh: 400 },
      { plantId: "plant-1", date: dbDate(12), energyKwh: 250 },
    ]);

    const outcome = await backfillConnectionHistory("conn-1", { now: NOW });

    expect(outcome).toMatchObject({ created: 0, corrected: 1, unchanged: 2 });
    expect(mocks.dailyStatCreateMany).not.toHaveBeenCalled();
    expect(mocks.dailyStatUpdate).toHaveBeenCalledTimes(1);
    expect(mocks.dailyStatUpdate.mock.calls[0]?.[0]).toMatchObject({
      where: { plantId_date: { plantId: "plant-1", date: dbDate(14) } },
      data: { energyKwh: 700, specificYield: 7 },
    });
  });

  it("keeps the larger value when the vendor lists a day twice", async () => {
    mocks.getDailyEnergy.mockResolvedValue([energy(14, 100), energy(14, 250)]);

    await backfillConnectionHistory("conn-1", { now: NOW });

    const call = mocks.dailyStatCreateMany.mock.calls[0]?.[0] as {
      data: Array<{ energyKwh: number }>;
    };
    expect(call.data).toEqual([expect.objectContaining({ energyKwh: 250 })]);
  });

  it("stores no specific yield when capacity is missing", async () => {
    mocks.plantFindMany.mockResolvedValue([{ ...PLANT, capacityKwp: 0 }]);
    mocks.getDailyEnergy.mockResolvedValue([energy(14, 50)]);

    await backfillConnectionHistory("conn-1", { now: NOW });

    const call = mocks.dailyStatCreateMany.mock.calls[0]?.[0] as {
      data: Array<{ specificYield: number | null }>;
    };
    expect(call.data[0]?.specificYield).toBeNull();
  });

  it("reports UNSUPPORTED for platforms without history", async () => {
    mocks.adapterHasHistory.value = false;
    const outcome = await backfillConnectionHistory("conn-1", { now: NOW });
    expect(outcome.status).toBe("UNSUPPORTED");
    expect(mocks.dailyStatCreateMany).not.toHaveBeenCalled();
  });

  it("asks to run a sync first when no plants exist yet", async () => {
    mocks.plantFindMany.mockResolvedValue([]);
    const outcome = await backfillConnectionHistory("conn-1", { now: NOW });
    expect(outcome.status).toBe("SKIPPED");
    expect(outcome.error).toMatch(/sync now/i);
    expect(mocks.getDailyEnergy).not.toHaveBeenCalled();
  });

  it("maps vendor failures and redacts secrets", async () => {
    mocks.getDailyEnergy.mockRejectedValue(
      new ProviderRateLimitError(
        "FUSIONSOLAR",
        "Too many calls with TOP-SECRET-CODE",
        60_000,
      ),
    );

    const outcome = await backfillConnectionHistory("conn-1", { now: NOW });

    expect(outcome.status).toBe("RATE_LIMITED");
    expect(outcome.error).not.toContain("TOP-SECRET-CODE");
  });

  it("retries a dropped database connection once, calling the vendor only once", async () => {
    mocks.getDailyEnergy.mockResolvedValue([energy(14, 350)]);
    mocks.dailyStatCreateMany
      .mockRejectedValueOnce(connectionDropped())
      .mockImplementation(async ({ data }: { data: unknown[] }) => ({
        count: data.length,
      }));

    const outcome = await backfillConnectionHistory("conn-1", { now: NOW });

    expect(outcome).toMatchObject({ status: "OK", created: 1 });
    expect(mocks.getDailyEnergy).toHaveBeenCalledTimes(1);
    expect(mocks.dailyStatCreateMany).toHaveBeenCalledTimes(2);
  });

  it("returns DB_ERROR when the database stays unreachable", async () => {
    mocks.getDailyEnergy.mockResolvedValue([energy(14, 350)]);
    mocks.dailyStatCreateMany.mockRejectedValue(connectionDropped());

    const outcome = await backfillConnectionHistory("conn-1", { now: NOW });

    expect(outcome.status).toBe("DB_ERROR");
  });

  it("skips a connection that no longer exists", async () => {
    mocks.connectionFindUnique.mockResolvedValue(null);
    const outcome = await backfillConnectionHistory("gone", { now: NOW });
    expect(outcome.status).toBe("SKIPPED");
  });
});
