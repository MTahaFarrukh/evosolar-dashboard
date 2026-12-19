import { randomUUID } from "node:crypto";
import { Role } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  DataAccessError,
  getAllRankings,
  getDashboardData,
  getPlantDailyStats,
  getPlantDetail,
  getPlantReadings,
  getPortfolioSummary,
  listAlarms,
  listClients,
  listConnections,
  listPrivateConnections,
  listPlants,
  type DataScope,
} from "@/lib/data";
import { assignPlantToClient, deleteConnection } from "@/lib/data/admin";
import { encryptJson } from "@/lib/encryption";
import { MockAdapter } from "@/lib/providers/mock";
import { syncConnection } from "@/lib/sync/sync";
import { prisma } from "@/lib/prisma";
import { dateOnlyToUtc, getPreviousLocalDate } from "@/lib/time";

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip;

function clientScope(clientId: string): DataScope {
  return { role: "CLIENT", clientId };
}

const adminScope: DataScope = { role: "ADMIN" };

describeWithDatabase("data access tenant isolation", () => {
  let connectionId = "";
  let clientAId = "";
  let clientBId = "";
  let plantA1Id = "";
  let plantA2Id = "";
  let plantB1Id = "";
  let plantUnassignedId = "";
  let now = new Date();
  let yesterday = new Date();
  const createdClientIds: string[] = [];
  const createdUserIds: string[] = [];
  const userAEmail = `tenant-a-${randomUUID()}@example.test`;
  const userBEmail = `tenant-b-${randomUUID()}@example.test`;

  beforeAll(async () => {
    if (!testDatabaseUrl || process.env.DATABASE_URL !== testDatabaseUrl) {
      throw new Error(
        "Tenant isolation tests require TEST_DATABASE_URL and an isolated test database.",
      );
    }

    const suffix = randomUUID().slice(0, 8);
    now = new Date();
    yesterday = dateOnlyToUtc(
      getPreviousLocalDate(now, "Asia/Karachi"),
    );

    const connection = await prisma.connection.create({
      data: {
        platform: "FUSIONSOLAR",
        label: `Isolation connection ${suffix}`,
        credentialsEnc: "encrypted-placeholder",
      },
    });
    connectionId = connection.id;

    const clientA = await prisma.client.create({
      data: { name: `Tenant A ${suffix}` },
    });
    const clientB = await prisma.client.create({
      data: { name: `Tenant B ${suffix}` },
    });
    clientAId = clientA.id;
    clientBId = clientB.id;
    createdClientIds.push(clientA.id, clientB.id);

    const userA = await prisma.user.create({
      data: {
        email: userAEmail,
        passwordHash: "not-used-in-data-tests",
        role: Role.CLIENT,
        clientId: clientA.id,
      },
    });
    const userB = await prisma.user.create({
      data: {
        email: userBEmail,
        passwordHash: "not-used-in-data-tests",
        role: Role.CLIENT,
        clientId: clientB.id,
      },
    });
    createdUserIds.push(userA.id, userB.id);

    const plantA1 = await prisma.plant.create({
      data: {
        connectionId,
        externalCode: `A1-${suffix}`,
        name: `A1 ${suffix}`,
        capacityKwp: 5,
        clientId: clientA.id,
      },
    });
    const plantA2 = await prisma.plant.create({
      data: {
        connectionId,
        externalCode: `A2-${suffix}`,
        name: `A2 ${suffix}`,
        capacityKwp: 10,
        clientId: clientA.id,
      },
    });
    const plantB1 = await prisma.plant.create({
      data: {
        connectionId,
        externalCode: `B1-${suffix}`,
        name: `B1 ${suffix}`,
        capacityKwp: 7,
        clientId: clientB.id,
      },
    });
    const plantUnassigned = await prisma.plant.create({
      data: {
        connectionId,
        externalCode: `U-${suffix}`,
        name: `U ${suffix}`,
        capacityKwp: 8,
      },
    });
    plantA1Id = plantA1.id;
    plantA2Id = plantA2.id;
    plantB1Id = plantB1.id;
    plantUnassignedId = plantUnassigned.id;

    await prisma.reading.createMany({
      data: [
        {
          plantId: plantA1.id,
          ts: now,
          energyTodayKwh: 12.5,
          energyMonthKwh: 200,
          energyTotalKwh: 1_000,
          powerKw: 3,
          health: "ONLINE",
          raw: {},
        },
        {
          plantId: plantA2.id,
          ts: now,
          energyTodayKwh: 7.5,
          energyMonthKwh: 150,
          energyTotalKwh: 500,
          powerKw: 4,
          health: "ONLINE",
          raw: {},
        },
        {
          plantId: plantB1.id,
          ts: now,
          energyTodayKwh: 99,
          energyMonthKwh: 900,
          energyTotalKwh: 9_000,
          powerKw: 9,
          health: "ONLINE",
          raw: {},
        },
        {
          plantId: plantUnassigned.id,
          ts: now,
          energyTodayKwh: 44,
          energyMonthKwh: 400,
          energyTotalKwh: 4_000,
          powerKw: 1,
          health: "ONLINE",
          raw: {},
        },
      ],
    });

    await prisma.dailyStat.createMany({
      data: [
        {
          plantId: plantA1.id,
          date: yesterday,
          energyKwh: 30,
          specificYield: 6,
        },
        {
          plantId: plantA2.id,
          date: yesterday,
          energyKwh: 20,
          specificYield: 2,
        },
        {
          plantId: plantB1.id,
          date: yesterday,
          energyKwh: 70,
          specificYield: 10,
        },
        {
          plantId: plantUnassigned.id,
          date: yesterday,
          energyKwh: 80,
          specificYield: 10,
        },
      ],
    });

    await prisma.alarm.createMany({
      data: [
        {
          plantId: plantA1.id,
          externalId: `alarm-a1-${suffix}`,
          severity: "CRITICAL",
          message: "A1 inverter alarm",
          raisedAt: new Date(now.getTime() - 60 * 60 * 1000),
          raw: {},
        },
        {
          plantId: plantA2.id,
          externalId: `alarm-a2-${suffix}`,
          severity: "WARNING",
          message: "A2 resolved alarm",
          raisedAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
          resolvedAt: new Date(now.getTime() - 60 * 60 * 1000),
          raw: {},
        },
        {
          plantId: plantB1.id,
          externalId: `alarm-b1-${suffix}`,
          severity: "CRITICAL",
          message: "B1 inverter alarm",
          raisedAt: new Date(now.getTime() - 30 * 60 * 1000),
          raw: {},
        },
      ],
    });
  });

  afterAll(async () => {
    if (!testDatabaseUrl) return;

    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    if (connectionId) {
      await prisma.connection.deleteMany({
        where: { id: connectionId },
      });
    }
    if (createdClientIds.length > 0) {
      await prisma.client.deleteMany({
        where: { id: { in: createdClientIds } },
      });
    }
    await prisma.$disconnect();
  });

  it("lists only the client's own plants", async () => {
    const plants = await listPlants(clientScope(clientAId));
    expect(plants.map((plant) => plant.id).sort()).toEqual(
      [plantA1Id, plantA2Id].sort(),
    );
    expect(plants.every((plant) => plant.clientId === clientAId)).toBe(true);
  });

  it("lets an admin see every plant", async () => {
    const plants = await listPlants(adminScope);
    const ids = plants.map((plant) => plant.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        plantA1Id,
        plantA2Id,
        plantB1Id,
        plantUnassignedId,
      ]),
    );
  });

  it("does not expose another tenant's plant detail, readings, or history", async () => {
    const scopeA = clientScope(clientAId);

    expect(await getPlantDetail(scopeA, plantB1Id)).toBeNull();
    expect(await getPlantDetail(scopeA, plantUnassignedId)).toBeNull();
    expect(await getPlantReadings(scopeA, plantB1Id)).toEqual([]);
    expect(await getPlantDailyStats(scopeA, plantB1Id)).toEqual([]);

    const ownDetail = await getPlantDetail(scopeA, plantA1Id);
    expect(ownDetail?.clientId).toBe(clientAId);

    const adminDetail = await getPlantDetail(adminScope, plantB1Id);
    expect(adminDetail?.clientId).toBe(clientBId);
  });

  it("scopes portfolio totals and active alarms to the client's plants", async () => {
    const summary = await getPortfolioSummary(clientScope(clientAId));

    expect(summary.plantCount).toBe(2);
    expect(summary.currentPowerKw).toBe(7);
    expect(summary.energyTodayKwh).toBe(20);
    expect(summary.activeAlarms).toBe(1);
    expect(summary.onlinePlants).toBe(2);

    const activeAlarms = await listAlarms(clientScope(clientAId), {
      activeOnly: true,
    });
    expect(activeAlarms).toHaveLength(1);
    expect(activeAlarms[0]?.plantId).toBe(plantA1Id);

    const crossTenantAlarms = await listAlarms(clientScope(clientAId), {
      plantId: plantB1Id,
    });
    expect(crossTenantAlarms).toEqual([]);
  });

  it("syncs only the selected private station and excludes it from fleet access", async () => {
    const id = randomUUID();
    const [station] = await new MockAdapter(id).listPlants();
    if (!station) throw new Error("Missing mock station");
    vi.stubEnv("MOCK_PROVIDERS", "true");
    vi.stubEnv("ENCRYPTION_KEY", "a".repeat(64));
    try {
      await prisma.connection.create({ data: {
        id, ownerClientId: clientAId, privateStationCode: station.externalCode,
        platform: "FUSIONSOLAR", label: "Private account", credentialsEnc: encryptJson({}),
      } });
      const result = await syncConnection(id, { staggerMs: 0, now });
      expect(result).toMatchObject({ status: "OK", plants: 1, label: "Private connection" });
      expect(result.readings).toBeGreaterThan(0);
      const [plant] = await prisma.plant.findMany({ where: { connectionId: id } });
      if (!plant) throw new Error("Private plant was not imported");
      expect(plant).toMatchObject({ clientId: clientAId, externalCode: station.externalCode });
      expect(await getPlantDetail(clientScope(clientAId), plant.id)).not.toBeNull();
      expect(await getPlantDetail(clientScope(clientBId), plant.id)).toBeNull();
      expect(await getPlantDetail(adminScope, plant.id)).toBeNull();
      expect(await getPlantReadings(adminScope, plant.id)).toEqual([]);
      const admin = await getDashboardData(adminScope, { now });
      expect(admin.plants.some((item) => item.id === plant.id)).toBe(false);
      expect(admin.rankings.lifetime.ranked.some((item) => item.id === plant.id)).toBe(false);
      expect((await listClients(adminScope)).find((client) => client.id === clientAId)?.plantCount).toBe(2);
      expect((await listConnections(adminScope)).some((row) => row.id === id)).toBe(false);
      expect(await listPrivateConnections(clientScope(clientBId))).toEqual([]);
      const privateConnections = await listPrivateConnections(clientScope(clientAId));
      expect(privateConnections).toEqual([expect.objectContaining({ id, plantCount: 1 })]);
      expect(privateConnections[0]).not.toHaveProperty("credentialsEnc");
      await expect(deleteConnection(adminScope, id)).rejects.toThrow("Connection not found");
      await expect(assignPlantToClient(adminScope, { plantId: plant.id, clientId: clientBId }))
        .rejects.toThrow("Plant not found");
    } finally {
      await prisma.connection.deleteMany({ where: { id } });
      vi.unstubAllEnvs();
    }
  });

  it("charts only the client's own completed days and preserves gaps", async () => {
    const { generation } = await getDashboardData(clientScope(clientAId), { now });
    expect(generation.at(-1)).toMatchObject({ energyKwh: 50, plantCount: 2 });
    expect(generation.at(-2)).toMatchObject({ energyKwh: null, plantCount: 0 });
  });

  it("only ranks the client's own plants", async () => {
    const rankings = await getAllRankings(clientScope(clientAId), { now });

    const yesterdayIds = rankings.yesterday.ranked.map((plant) => plant.id);
    expect(yesterdayIds.sort()).toEqual([plantA1Id, plantA2Id].sort());
    expect(yesterdayIds).not.toContain(plantB1Id);
    expect(yesterdayIds).not.toContain(plantUnassignedId);

    expect(rankings.yesterday.ranked[0]?.id).toBe(plantA1Id);
    expect(
      rankings.lifetime.ranked.map((plant) => plant.id).sort(),
    ).toEqual([plantA1Id, plantA2Id].sort());
  });

  it("ranks all tenants for an admin", async () => {
    const rankings = await getAllRankings(adminScope, { now });
    const ids = rankings.yesterday.ranked.map((plant) => plant.id);

    expect(ids).toEqual(
      expect.arrayContaining([
        plantA1Id,
        plantA2Id,
        plantB1Id,
        plantUnassignedId,
      ]),
    );
  });

  it("rejects client access to admin-only data and never returns credentials", async () => {
    await expect(
      listConnections(clientScope(clientAId)),
    ).rejects.toBeInstanceOf(DataAccessError);
    await expect(
      listClients(clientScope(clientAId)),
    ).rejects.toBeInstanceOf(DataAccessError);

    const connections = await listConnections(adminScope);
    const mine = connections.find((item) => item.id === connectionId);
    expect(mine).toBeDefined();
    expect(mine && "credentialsEnc" in mine).toBe(false);
    expect(JSON.stringify(connections)).not.toContain(
      "encrypted-placeholder",
    );

    const clients = await listClients(adminScope);
    const clientA = clients.find((item) => item.id === clientAId);
    expect(clientA?.users.map((user) => user.email)).toContain(userAEmail);
    expect(clientA?.plantCount).toBe(2);
  });

  it("rejects a malformed client scope at runtime", async () => {
    await expect(
      listPlants({ role: "CLIENT", clientId: "   " }),
    ).rejects.toBeInstanceOf(DataAccessError);
  });
});
