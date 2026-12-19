import type { Prisma } from "@prisma/client";
import { isTransientDbError } from "@/lib/db-errors";
import { withDbRetry } from "@/lib/db-retry";
import { decryptJson } from "@/lib/encryption";
import { prisma } from "@/lib/prisma";
import {
  clearProviderSession,
  createProviderAdapter,
} from "@/lib/providers";
import { SOLIS_REPORT_CONNECTION_ID } from "@/lib/providers/solis/report";
import { withConnectionLock } from "@/lib/providers/locks";
import {
  NotImplementedError,
  ProviderAuthError,
  ProviderRateLimitError,
  type NormalizedPlant,
  type ProviderAdapter,
} from "@/lib/providers/types";
import { computeDailyStatsForPlants } from "./daily-stats";
import { sanitizeSyncError, toJsonInput } from "./utils";

export const DEFAULT_SYNC_STAGGER_MS = 3_000;
const ALARM_LOOKBACK_DAYS = 7;

export type SyncStatus =
  | "OK"
  | "AUTH_ERROR"
  | "RATE_LIMITED"
  | "ERROR"
  | "DB_ERROR"
  | "SKIPPED";

export type SyncOutcome = {
  connectionId: string;
  label: string;
  platform: string;
  status: SyncStatus;
  plants: number;
  readings: number;
  alarms: number;
  dailyStats: number;
  error?: string;
};

export type SyncConnectionOptions = {
  force?: boolean;
  staggerMs?: number;
  now?: Date;
};

export type SyncAllOptions = SyncConnectionOptions & {
  connectionId?: string;
  pauseBetweenConnectionsMs?: number;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function extractSecrets(credentials: unknown): string[] {
  if (!credentials || typeof credentials !== "object") return [];
  return Object.values(credentials as Record<string, unknown>).filter(
    (value): value is string => typeof value === "string" && value.length > 0,
  );
}

function statusForError(
  error: unknown,
): Exclude<SyncStatus, "OK" | "SKIPPED" | "DB_ERROR"> {
  if (error instanceof ProviderAuthError) return "AUTH_ERROR";
  if (error instanceof ProviderRateLimitError) return "RATE_LIMITED";
  if (error instanceof NotImplementedError) return "ERROR";
  return "ERROR";
}

function dedupePlants(plants: NormalizedPlant[]): NormalizedPlant[] {
  const byCode = new Map<string, NormalizedPlant>();
  for (const plant of plants) {
    if (plant.externalCode) byCode.set(plant.externalCode, plant);
  }
  return [...byCode.values()];
}

function plantUpdate(plant: NormalizedPlant): Prisma.PlantUpdateInput {
  return {
    name: plant.name,
    ...(plant.capacityKwp === null ? {} : { capacityKwp: plant.capacityKwp }),
    ...(plant.latitude === null ? {} : { latitude: plant.latitude }),
    ...(plant.longitude === null ? {} : { longitude: plant.longitude }),
  };
}

function safeNumber(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

async function upsertPlants(
  connectionId: string,
  plants: NormalizedPlant[],
  ownerClientId: string | null,
): Promise<Array<{ id: string; externalCode: string }>> {
  if (plants.length === 0) return [];

  // Upserts are idempotent, so a retry after a dropped DB connection is safe.
  return withDbRetry(() =>
    prisma.$transaction(
      plants.map((plant) =>
        prisma.plant.upsert({
          where: {
            connectionId_externalCode: {
              connectionId,
              externalCode: plant.externalCode,
            },
          },
          create: {
            connectionId,
            clientId: ownerClientId,
            externalCode: plant.externalCode,
            name: plant.name,
            capacityKwp: plant.capacityKwp,
            latitude: plant.latitude,
            longitude: plant.longitude,
          },
          update: ownerClientId
            ? { ...plantUpdate(plant), client: { connect: { id: ownerClientId } } }
            : plantUpdate(plant),
          select: { id: true, externalCode: true },
        }),
      ),
    ),
  );
}

async function insertReadings(
  plants: Array<{ id: string; externalCode: string }>,
  adapter: ProviderAdapter,
  codes: string[],
): Promise<number> {
  if (codes.length === 0) return 0;

  // Vendor call happens exactly once, even if the DB write has to retry.
  const readings = await adapter.getRealtime(codes);
  if (readings.length === 0) return 0;

  // The latest-timestamp check below makes this idempotent: if a first
  // attempt actually reached the database before the connection dropped, the
  // retry sees those rows and skips them, so no duplicates are created.
  return withDbRetry(() => persistReadings(plants, readings));
}

async function persistReadings(
  plants: Array<{ id: string; externalCode: string }>,
  readings: Awaited<ReturnType<ProviderAdapter["getRealtime"]>>,
): Promise<number> {
  const plantByCode = new Map(plants.map((plant) => [plant.externalCode, plant]));
  const plantIds = plants.map((plant) => plant.id);

  const latestRows = await prisma.reading.groupBy({
    by: ["plantId"],
    where: { plantId: { in: plantIds } },
    _max: { ts: true },
  });
  const latestByPlant = new Map<string, number>();
  for (const row of latestRows) {
    const ts = row._max.ts;
    latestByPlant.set(row.plantId, ts ? ts.getTime() : 0);
  }

  const data = new Map<string, Prisma.ReadingCreateManyInput>();

  for (const reading of readings) {
    const plant = plantByCode.get(reading.externalCode);
    if (!plant) continue;

    const ts = reading.ts;
    if (!(ts instanceof Date) || Number.isNaN(ts.getTime())) continue;
    if (ts.getTime() <= (latestByPlant.get(plant.id) ?? 0)) continue;

    data.set(`${plant.id}:${ts.getTime()}`, {
      plantId: plant.id,
      ts,
      energyTodayKwh: safeNumber(reading.energyTodayKwh),
      energyMonthKwh: safeNumber(reading.energyMonthKwh),
      energyTotalKwh: safeNumber(reading.energyTotalKwh),
      powerKw:
        reading.powerKw === null ? null : safeNumber(reading.powerKw),
      health: reading.health,
      raw: toJsonInput(reading.raw),
    });
  }

  if (data.size === 0) return 0;

  const result = await prisma.reading.createMany({
    data: [...data.values()],
  });
  return result.count;
}

async function syncAlarms(
  plants: Array<{ id: string; externalCode: string }>,
  adapter: ProviderAdapter,
  codes: string[],
  now: Date,
): Promise<number> {
  if (codes.length === 0 || adapter.supportsAlarms === false) return 0;

  const from = new Date(
    now.getTime() - ALARM_LOOKBACK_DAYS * 24 * 60 * 60 * 1000,
  );
  // Vendor call happens exactly once, even if the DB writes have to retry.
  const alarms = await adapter.getAlarms(codes, from, now);

  // Upserts and the resolve step use the same inputs on every attempt, so a
  // retry after a dropped DB connection is safe.
  return withDbRetry(() => persistAlarms(plants, alarms, from, now));
}

async function persistAlarms(
  plants: Array<{ id: string; externalCode: string }>,
  alarms: Awaited<ReturnType<ProviderAdapter["getAlarms"]>>,
  from: Date,
  now: Date,
): Promise<number> {
  const plantByCode = new Map(plants.map((plant) => [plant.externalCode, plant]));
  const fetchedByPlant = new Map<string, Set<string>>();
  const upserted = new Set<string>();

  for (const alarm of alarms) {
    const plant = plantByCode.get(alarm.plantExternalCode);
    if (!plant) continue;
    if (
      !(alarm.raisedAt instanceof Date) ||
      Number.isNaN(alarm.raisedAt.getTime())
    ) {
      continue;
    }

    let fetchedIds = fetchedByPlant.get(plant.id);
    if (!fetchedIds) {
      fetchedIds = new Set<string>();
      fetchedByPlant.set(plant.id, fetchedIds);
    }
    fetchedIds.add(alarm.externalId);

    const key = `${plant.id}:${alarm.externalId}`;
    if (upserted.has(key)) continue;
    upserted.add(key);

    await prisma.alarm.upsert({
      where: {
        plantId_externalId: {
          plantId: plant.id,
          externalId: alarm.externalId,
        },
      },
      create: {
        plantId: plant.id,
        externalId: alarm.externalId,
        severity: alarm.severity,
        message: alarm.message,
        device: alarm.device,
        raisedAt: alarm.raisedAt,
        resolvedAt: alarm.resolvedAt,
        raw: toJsonInput(alarm.raw),
      },
      update: {
        severity: alarm.severity,
        message: alarm.message,
        device: alarm.device,
        raisedAt: alarm.raisedAt,
        resolvedAt: alarm.resolvedAt,
        raw: toJsonInput(alarm.raw),
      },
    });
  }

  for (const plant of plants) {
    const fetchedIds = fetchedByPlant.get(plant.id);
    await prisma.alarm.updateMany({
      where: {
        plantId: plant.id,
        resolvedAt: null,
        raisedAt: { gte: from },
        ...(fetchedIds && fetchedIds.size > 0
          ? { externalId: { notIn: [...fetchedIds] } }
          : {}),
      },
      data: { resolvedAt: now },
    });
  }

  return upserted.size;
}

export async function syncConnection(
  connectionId: string,
  options: SyncConnectionOptions = {},
): Promise<SyncOutcome> {
  const staggerMs = Math.max(0, options.staggerMs ?? DEFAULT_SYNC_STAGGER_MS);

  return withConnectionLock(connectionId, async () => {
    const startedAt = options.now ?? new Date();
    const connection = await withDbRetry(() =>
      prisma.connection.findUnique({
        where: { id: connectionId },
        select: {
          id: true,
          label: true,
          platform: true,
          baseUrl: true,
          credentialsEnc: true,
          status: true,
          ownerClientId: true,
          privateStationCode: true,
        },
      }),
    );

    if (!connection || connectionId === SOLIS_REPORT_CONNECTION_ID) {
      return {
        connectionId,
        label: "unknown",
        platform: "unknown",
        status: "SKIPPED",
        plants: 0,
        readings: 0,
        alarms: 0,
        dailyStats: 0,
      };
    }

    if (!options.force && connection.status === "AUTH_ERROR") {
      return {
        connectionId,
        label: connection.ownerClientId ? "Private connection" : connection.label,
        platform: connection.platform,
        status: "SKIPPED",
        plants: 0,
        readings: 0,
        alarms: 0,
        dailyStats: 0,
      };
    }

    let secrets: string[] = [];
    let plants = 0;
    let readings = 0;
    let alarms = 0;
    let dailyStats = 0;

    try {
      const credentials = decryptJson<unknown>(connection.credentialsEnc);
      secrets = extractSecrets(credentials);

      const adapter = createProviderAdapter({
        id: connection.id,
        platform: connection.platform,
        baseUrl: connection.baseUrl,
        credentials,
      });

      const discovered = dedupePlants(await adapter.listPlants());
      const normalizedPlants = connection.privateStationCode
        ? discovered.filter((plant) => plant.externalCode === connection.privateStationCode)
        : discovered;
      if (connection.privateStationCode && normalizedPlants.length === 0) {
        throw new Error("The selected plant is unavailable to this API account.");
      }

      if (staggerMs > 0 && normalizedPlants.length > 0) {
        await sleep(staggerMs);
      }

      const upsertedPlants = await upsertPlants(
        connection.id,
        normalizedPlants,
        connection.ownerClientId,
      );
      plants = upsertedPlants.length;
      const codes = upsertedPlants.map((plant) => plant.externalCode);

      readings = await insertReadings(upsertedPlants, adapter, codes);

      if (staggerMs > 0 && codes.length > 0) {
        await sleep(staggerMs);
      }

      alarms = await syncAlarms(upsertedPlants, adapter, codes, startedAt);

      const statSummary = await withDbRetry(() =>
        computeDailyStatsForPlants(
          upsertedPlants.map((plant) => plant.id),
          { now: startedAt },
        ),
      );
      dailyStats = statSummary.computed;

      await withDbRetry(() =>
        prisma.connection.update({
          where: { id: connection.id },
          data: {
            status: "OK",
            lastSyncAt: startedAt,
            lastError: null,
          },
        }),
      );

      return {
        connectionId: connection.id,
        label: connection.ownerClientId ? "Private connection" : connection.label,
        platform: connection.platform,
        status: "OK",
        plants,
        readings,
        alarms,
        dailyStats,
      };
    } catch (error) {
      // A dropped database connection is not the vendor's fault. Leave the
      // stored status untouched (never ERROR or AUTH_ERROR) and let the next
      // scheduled sync try again.
      if (isTransientDbError(error)) {
        return {
          connectionId: connection.id,
          label: connection.ownerClientId ? "Private connection" : connection.label,
          platform: connection.platform,
          status: "DB_ERROR",
          plants,
          readings,
          alarms,
          dailyStats,
          error:
            "Database connection dropped. This sync will be retried automatically.",
        };
      }

      const status = statusForError(error);
      const lastError = sanitizeSyncError(error, secrets);

      if (status === "AUTH_ERROR") {
        clearProviderSession(connection.id);
      }

      await prisma.connection
        .update({
          where: { id: connection.id },
          data: {
            status,
            lastSyncAt: startedAt,
            lastError,
          },
        })
        .catch(() => undefined);

      return {
        connectionId: connection.id,
        label: connection.ownerClientId ? "Private connection" : connection.label,
        platform: connection.platform,
        status,
        plants,
        readings,
        alarms,
        dailyStats,
        error: connection.ownerClientId ? "Private connection sync failed." : lastError,
      };
    }
  });
}

export async function syncAllConnections(
  options: SyncAllOptions = {},
): Promise<SyncOutcome[]> {
  const staggerMs = Math.max(0, options.staggerMs ?? DEFAULT_SYNC_STAGGER_MS);
  const betweenConnections =
    options.pauseBetweenConnectionsMs ?? staggerMs;

  // First query after the PC sleeps is the one most likely to hit a dead
  // pooled connection, so it gets a retry.
  const connections = await withDbRetry(() =>
    prisma.connection.findMany({
      where: options.connectionId
        ? { id: options.connectionId }
        : {
            id: { not: SOLIS_REPORT_CONNECTION_ID },
            ...(options.force ? {} : { status: { not: "AUTH_ERROR" } }),
          },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    }),
  );

  const outcomes: SyncOutcome[] = [];

  for (let index = 0; index < connections.length; index += 1) {
    const connection = connections[index];
    if (!connection) continue;

    outcomes.push(
      await syncConnection(connection.id, {
        force: options.force,
        staggerMs,
        now: options.now,
      }),
    );

    if (
      index < connections.length - 1 &&
      betweenConnections > 0
    ) {
      await sleep(betweenConnections);
    }
  }

  return outcomes;
}
