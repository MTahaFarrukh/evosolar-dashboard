import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  plantFindMany: vi.fn(),
  readingFindMany: vi.fn(),
  dailyStatFindMany: vi.fn(),
  dailyStatUpsert: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    plant: { findMany: mocks.plantFindMany },
    reading: { findMany: mocks.readingFindMany },
    dailyStat: {
      findMany: mocks.dailyStatFindMany,
      upsert: mocks.dailyStatUpsert,
    },
    $transaction: mocks.transaction,
  },
}));

import { computeDailyStatsForPlants } from "./daily-stats";

// 15 Dec 2026 05:00 Karachi: "yesterday" is the 14th.
const NOW = new Date("2026-12-15T00:00:00.000Z");

beforeEach(() => {
  mocks.plantFindMany.mockResolvedValue([
    { id: "p1", timezone: "Asia/Karachi", capacityKwp: 100 },
  ]);
  mocks.readingFindMany.mockResolvedValue([
    { plantId: "p1", energyTodayKwh: 399 },
  ]);
  mocks.dailyStatFindMany.mockResolvedValue([]);
  mocks.dailyStatUpsert.mockImplementation((args: unknown) =>
    Promise.resolve(args),
  );
  mocks.transaction.mockImplementation((ops: Array<Promise<unknown>>) =>
    Promise.all(ops),
  );
});

describe("computeDailyStatsForPlants", () => {
  it("stores yesterday's energy from the last reading when nothing is stored", async () => {
    const summary = await computeDailyStatsForPlants(["p1"], { now: NOW });

    expect(summary.computed).toBe(1);
    expect(mocks.dailyStatUpsert).toHaveBeenCalledTimes(1);
    expect(mocks.dailyStatUpsert.mock.calls[0]?.[0]).toMatchObject({
      create: { energyKwh: 399, specificYield: 3.99 },
    });
  });

  it("raises a stored day when our readings show more energy", async () => {
    mocks.dailyStatFindMany.mockResolvedValue([
      { plantId: "p1", energyKwh: 200 },
    ]);

    const summary = await computeDailyStatsForPlants(["p1"], { now: NOW });

    expect(summary.computed).toBe(1);
    expect(mocks.dailyStatUpsert).toHaveBeenCalledTimes(1);
  });

  it("never replaces a larger stored day with a partial day of readings", async () => {
    // The vendor's complete figure (700) was imported earlier; our readings
    // only cover until the afternoon (399).
    mocks.dailyStatFindMany.mockResolvedValue([
      { plantId: "p1", energyKwh: 700 },
    ]);

    const summary = await computeDailyStatsForPlants(["p1"], { now: NOW });

    expect(summary.computed).toBe(0);
    expect(mocks.dailyStatUpsert).not.toHaveBeenCalled();
  });

  it("does nothing for no plants", async () => {
    await expect(computeDailyStatsForPlants([], { now: NOW })).resolves.toEqual({
      computed: 0,
      plantsWithoutReadings: 0,
    });
  });
});
