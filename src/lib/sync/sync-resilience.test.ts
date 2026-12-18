import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  NormalizedPlant,
  NormalizedReading,
  ProviderAdapter,
} from "@/lib/providers/types";

const mocks = vi.hoisted(() => ({
  connectionFindUnique: vi.fn(),
  connectionFindMany: vi.fn(),
  connectionUpdate: vi.fn(),
  plantUpsert: vi.fn(),
  readingGroupBy: vi.fn(),
  readingCreateMany: vi.fn(),
  alarmUpsert: vi.fn(),
  alarmUpdateMany: vi.fn(),
  transaction: vi.fn(),
  listPlants: vi.fn(),
  getRealtime: vi.fn(),
  getAlarms: vi.fn(),
  supportsAlarms: true,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    connection: {
      findUnique: mocks.connectionFindUnique,
      findMany: mocks.connectionFindMany,
      update: mocks.connectionUpdate,
    },
    plant: { upsert: mocks.plantUpsert },
    reading: {
      groupBy: mocks.readingGroupBy,
      createMany: mocks.readingCreateMany,
    },
    alarm: { upsert: mocks.alarmUpsert, updateMany: mocks.alarmUpdateMany },
    $transaction: mocks.transaction,
  },
}));

vi.mock("@/lib/encryption", () => ({
  decryptJson: () => ({ userName: "api-user", systemCode: "TOP-SECRET-CODE" }),
}));

vi.mock("@/lib/providers", () => ({
  createProviderAdapter: (): ProviderAdapter => ({
    listPlants: mocks.listPlants,
    getRealtime: mocks.getRealtime,
    getAlarms: mocks.getAlarms,
    supportsAlarms: mocks.supportsAlarms,
  }),
  clearProviderSession: vi.fn(),
}));

vi.mock("./daily-stats", () => ({
  computeDailyStatsForPlants: vi
    .fn()
    .mockResolvedValue({ computed: 0, plantsWithoutReadings: 0 }),
}));

import { syncAllConnections, syncConnection } from "./sync";

const PLANT: NormalizedPlant = {
  externalCode: "NE=1",
  name: "Test Plant",
  capacityKwp: 10,
  latitude: 24.8,
  longitude: 67.0,
};

const READING_TS = new Date("2026-12-14T10:00:00.000Z");

const READING: NormalizedReading = {
  externalCode: "NE=1",
  ts: READING_TS,
  energyTodayKwh: 5,
  energyMonthKwh: 50,
  energyTotalKwh: 500,
  powerKw: null,
  health: "ONLINE",
  raw: {},
};

function connectionDropped(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError(
    "Server has closed the connection.",
    { code: "P1017", clientVersion: "test" },
  );
}

const OPTIONS = { staggerMs: 0, force: true } as const;

beforeEach(() => {
  mocks.supportsAlarms = true;
  mocks.connectionFindUnique.mockResolvedValue({
    id: "conn-1",
    label: "Installer",
    platform: "FUSIONSOLAR",
    baseUrl: null,
    credentialsEnc: "v1.fake",
    status: "OK",
  });
  mocks.connectionUpdate.mockResolvedValue({});
  mocks.plantUpsert.mockResolvedValue({ id: "plant-1", externalCode: "NE=1" });
  mocks.transaction.mockImplementation((ops: Array<Promise<unknown>>) =>
    Promise.all(ops),
  );
  mocks.readingGroupBy.mockResolvedValue([]);
  mocks.readingCreateMany.mockResolvedValue({ count: 1 });
  mocks.alarmUpsert.mockResolvedValue({});
  mocks.alarmUpdateMany.mockResolvedValue({ count: 0 });
  mocks.listPlants.mockResolvedValue([PLANT]);
  mocks.getRealtime.mockResolvedValue([READING]);
  mocks.getAlarms.mockResolvedValue([]);
});

describe("sync resilience to database connection drops", () => {
  it("retries a dropped connection on the reading insert and still finishes OK", async () => {
    mocks.readingCreateMany
      .mockRejectedValueOnce(connectionDropped())
      .mockResolvedValueOnce({ count: 1 });

    const outcome = await syncConnection("conn-1", OPTIONS);

    expect(outcome.status).toBe("OK");
    expect(outcome.readings).toBe(1);
    // The vendor API must be hit once, even though the DB write ran twice.
    expect(mocks.getRealtime).toHaveBeenCalledTimes(1);
    expect(mocks.getAlarms).toHaveBeenCalledTimes(1);
    expect(mocks.readingCreateMany).toHaveBeenCalledTimes(2);

    const statuses = mocks.connectionUpdate.mock.calls.map(
      ([arg]) => (arg as { data: { status: string } }).data.status,
    );
    expect(statuses).toEqual(["OK"]);
  });

  it("does not insert duplicate readings when the first write actually landed", async () => {
    const stored: Date[] = [];
    mocks.readingGroupBy.mockImplementation(async () =>
      stored.length > 0
        ? [{ plantId: "plant-1", _max: { ts: stored[stored.length - 1] } }]
        : [],
    );
    mocks.readingCreateMany.mockImplementationOnce(async () => {
      stored.push(READING_TS); // row reached the database...
      throw connectionDropped(); // ...but the connection died before the reply
    });

    const outcome = await syncConnection("conn-1", OPTIONS);

    expect(outcome.status).toBe("OK");
    expect(stored).toHaveLength(1);
    expect(mocks.readingCreateMany).toHaveBeenCalledTimes(1);
  });

  it("returns DB_ERROR and never writes ERROR or AUTH_ERROR when the drop persists", async () => {
    mocks.readingCreateMany.mockRejectedValue(connectionDropped());

    const outcome = await syncConnection("conn-1", OPTIONS);

    expect(outcome.status).toBe("DB_ERROR");
    expect(outcome.error).toMatch(/database connection dropped/i);
    expect(mocks.connectionUpdate).not.toHaveBeenCalled();
  });

  it("still marks ERROR (with the secret redacted) when the vendor fails", async () => {
    mocks.getRealtime.mockRejectedValue(
      new Error("Vendor rejected code TOP-SECRET-CODE"),
    );

    const outcome = await syncConnection("conn-1", OPTIONS);

    expect(outcome.status).toBe("ERROR");
    expect(outcome.error).not.toContain("TOP-SECRET-CODE");
    expect(mocks.connectionUpdate).toHaveBeenCalledTimes(1);
    const update = mocks.connectionUpdate.mock.calls[0]?.[0] as {
      data: { status: string; lastError: string };
    };
    expect(update.data.status).toBe("ERROR");
    expect(update.data.lastError).toContain("[redacted]");
  });

  it("leaves alarms untouched when the provider cannot retrieve them", async () => {
    mocks.supportsAlarms = false;
    const outcome = await syncConnection("conn-1", OPTIONS);
    expect(outcome.status).toBe("OK");
    expect(mocks.getAlarms).not.toHaveBeenCalled();
    expect(mocks.alarmUpdateMany).not.toHaveBeenCalled();
  });

  it("preserves existing capacity and location when the provider omits them", async () => {
    mocks.listPlants.mockResolvedValue([{ ...PLANT, capacityKwp: null, latitude: null, longitude: null }]);
    await syncConnection("conn-1", OPTIONS);
    expect(mocks.plantUpsert).toHaveBeenCalledWith(expect.objectContaining({ update: { name: PLANT.name } }));
  });

  it("retries the first connection lookup of a whole sync run", async () => {
    mocks.connectionFindMany
      .mockRejectedValueOnce(connectionDropped())
      .mockResolvedValueOnce([]);

    await expect(syncAllConnections(OPTIONS)).resolves.toEqual([]);
    expect(mocks.connectionFindMany).toHaveBeenCalledTimes(2);
  });
});
