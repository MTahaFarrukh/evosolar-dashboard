import type {
  AlarmSeverity,
  ConnectionStatus,
  HealthStatus,
  Platform,
  Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  rankPlants,
  type RankingPeriod,
  type RankingPlantInput,
  type RankingResult,
} from "@/lib/ranking";
import {
  addDaysToLocalDate,
  dateKeyFromDbDate,
  dateOnlyToUtc,
  getLastNCompletedDateKeys,
  getMonthToDateKeys,
  getLocalDateKey,
  getLocalDateParts,
  getPreviousLocalDate,
} from "@/lib/time";

const RANKING_TIME_ZONE = "Asia/Karachi";

export type DataScope =
  | { role: "ADMIN" }
  | { role: "CLIENT"; clientId: string };

export class DataAccessError extends Error {
  constructor(message = "Access denied") {
    super(message);
    this.name = "DataAccessError";
  }
}

function clientIdFromScope(scope: DataScope): string | null {
  switch ((scope as { role?: unknown }).role) {
    case "ADMIN":
      return null;
    case "CLIENT": {
      const clientId = (scope as { clientId?: unknown }).clientId;
      if (typeof clientId !== "string" || clientId.trim().length === 0) {
        throw new DataAccessError("Client scope requires a clientId");
      }
      return clientId;
    }
    default:
      throw new DataAccessError("Unknown data scope");
  }
}

function plantWhere(scope: DataScope): Prisma.PlantWhereInput {
  const clientId = clientIdFromScope(scope);
  if (clientId === null) return { connection: { ownerClientId: null } };
  return {
    clientId,
    connection: { OR: [{ ownerClientId: null }, { ownerClientId: clientId }] },
  };
}

function plantRelationWhere(
  scope: DataScope,
): { plant: Prisma.PlantWhereInput } {
  return { plant: plantWhere(scope) };
}

export function assertAdminScope(scope: DataScope): void {
  if ((scope as { role?: unknown }).role !== "ADMIN") {
    throw new DataAccessError("Admin access required");
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

const plantSummarySelect = {
  id: true,
  connectionId: true,
  externalCode: true,
  name: true,
  capacityKwp: true,
  timezone: true,
  clientId: true,
  client: { select: { name: true } },
  connection: { select: { platform: true, label: true } },
  readings: {
    orderBy: { ts: "desc" },
    take: 1,
    select: {
      ts: true,
      powerKw: true,
      energyTodayKwh: true,
      energyMonthKwh: true,
      energyTotalKwh: true,
      health: true,
    },
  },
  _count: {
    select: { alarms: { where: { resolvedAt: null } } },
  },
} satisfies Prisma.PlantSelect;

const plantDetailSelect = {
  ...plantSummarySelect,
  latitude: true,
  longitude: true,
  connection: {
    select: {
      id: true,
      label: true,
      platform: true,
      region: true,
      status: true,
      lastSyncAt: true,
    },
  },
} satisfies Prisma.PlantSelect;

type PlantSummaryRow = Prisma.PlantGetPayload<{
  select: typeof plantSummarySelect;
}>;

export type PlantSummary = {
  id: string;
  connectionId: string;
  externalCode: string;
  name: string;
  capacityKwp: number | null;
  timezone: string;
  clientId: string | null;
  clientName: string | null;
  platform: Platform;
  connectionLabel: string;
  health: HealthStatus;
  powerKw: number | null;
  energyTodayKwh: number;
  energyMonthKwh: number;
  energyTotalKwh: number;
  lastReadingAt: Date | null;
  activeAlarms: number;
};

export type PlantDetail = PlantSummary & {
  latitude: number | null;
  longitude: number | null;
  connection: {
    id: string;
    label: string;
    platform: Platform;
    region: string | null;
    status: ConnectionStatus;
    lastSyncAt: Date | null;
  };
};

export type PortfolioSummary = {
  plantCount: number;
  assignedPlantCount: number;
  totalCapacityKwp: number;
  currentPowerKw: number;
  energyTodayKwh: number;
  energyMonthKwh: number;
  energyTotalKwh: number;
  activeAlarms: number;
  onlinePlants: number;
  offlinePlants: number;
  faultPlants: number;
  unknownPlants: number;
  lastReadingAt: Date | null;
};

export type ReadingPoint = {
  ts: Date;
  powerKw: number | null;
  energyTodayKwh: number;
  energyMonthKwh: number;
  energyTotalKwh: number;
  health: HealthStatus;
};

export type DailyStatPoint = {
  date: string;
  energyKwh: number;
  specificYield: number | null;
};

export type AlarmListItem = {
  id: string;
  plantId: string;
  plantName: string;
  clientName: string | null;
  externalId: string;
  severity: AlarmSeverity;
  message: string;
  device: string | null;
  raisedAt: Date;
  resolvedAt: Date | null;
};

export type ListAlarmsOptions = {
  activeOnly?: boolean;
  plantId?: string;
  severity?: AlarmSeverity;
  limit?: number;
};

export type PeriodRankings = Record<RankingPeriod, RankingResult>;

export type GenerationDay = {
  date: string;
  energyKwh: number | null;
  plantCount: number;
};

export type DashboardData = {
  generation: GenerationDay[];
  overview: PortfolioSummary;
  plants: PlantSummary[];
  rankings: PeriodRankings;
  activeAlarms: AlarmListItem[];
};

export type ConnectionListItem = {
  id: string;
  platform: Platform;
  label: string;
  region: string | null;
  status: ConnectionStatus;
  lastSyncAt: Date | null;
  lastError: string | null;
  createdAt: Date;
  plantCount: number;
};

export type ClientListItem = {
  id: string;
  name: string;
  createdAt: Date;
  plantCount: number;
  userCount: number;
  users: Array<{ id: string; email: string }>;
  plants: Array<{ id: string; name: string; externalCode: string }>;
};

function readingIsToday(
  readingAt: Date,
  now: Date,
  timeZone: string,
): boolean {
  return (
    getLocalDateKey(getLocalDateParts(readingAt, timeZone)) ===
    getLocalDateKey(getLocalDateParts(now, timeZone))
  );
}

function mapPlantSummary(row: PlantSummaryRow, now: Date): PlantSummary {
  const latest = row.readings[0] ?? null;
  const isToday = latest
    ? readingIsToday(latest.ts, now, row.timezone)
    : false;

  return {
    id: row.id,
    connectionId: row.connectionId,
    externalCode: row.externalCode,
    name: row.name,
    capacityKwp: row.capacityKwp,
    timezone: row.timezone,
    clientId: row.clientId,
    clientName: row.client?.name ?? null,
    platform: row.connection.platform,
    connectionLabel: row.connection.label,
    health: latest?.health ?? "UNKNOWN",
    powerKw: latest?.powerKw ?? null,
    energyTodayKwh: isToday ? (latest?.energyTodayKwh ?? 0) : 0,
    energyMonthKwh: latest?.energyMonthKwh ?? 0,
    energyTotalKwh: latest?.energyTotalKwh ?? 0,
    lastReadingAt: latest?.ts ?? null,
    activeAlarms: row._count.alarms,
  };
}

export function summarizePlants(
  plants: PlantSummary[],
): PortfolioSummary {
  let totalCapacityKwp = 0;
  let currentPowerKw = 0;
  let energyTodayKwh = 0;
  let energyMonthKwh = 0;
  let energyTotalKwh = 0;
  let activeAlarms = 0;
  let assignedPlantCount = 0;
  let lastReadingAt: Date | null = null;

  for (const plant of plants) {
    if (plant.capacityKwp !== null && plant.capacityKwp > 0) {
      totalCapacityKwp += plant.capacityKwp;
    }
    currentPowerKw += plant.powerKw ?? 0;
    energyTodayKwh += plant.energyTodayKwh;
    energyMonthKwh += plant.energyMonthKwh;
    energyTotalKwh += plant.energyTotalKwh;
    activeAlarms += plant.activeAlarms;
    if (plant.clientId) assignedPlantCount += 1;
    if (
      plant.lastReadingAt &&
      (!lastReadingAt || plant.lastReadingAt > lastReadingAt)
    ) {
      lastReadingAt = plant.lastReadingAt;
    }
  }

  return {
    plantCount: plants.length,
    assignedPlantCount,
    totalCapacityKwp,
    currentPowerKw,
    energyTodayKwh,
    energyMonthKwh,
    energyTotalKwh,
    activeAlarms,
    onlinePlants: plants.filter((plant) => plant.health === "ONLINE").length,
    offlinePlants: plants.filter((plant) => plant.health === "OFFLINE").length,
    faultPlants: plants.filter((plant) => plant.health === "FAULT").length,
    unknownPlants: plants.filter((plant) => plant.health === "UNKNOWN")
      .length,
    lastReadingAt,
  };
}

export async function listPlants(
  scope: DataScope,
  options: { now?: Date } = {},
): Promise<PlantSummary[]> {
  const now = options.now ?? new Date();
  const rows = await prisma.plant.findMany({
    where: plantWhere(scope),
    orderBy: { name: "asc" },
    select: plantSummarySelect,
  });

  return rows.map((row) => mapPlantSummary(row, now));
}

export async function getPortfolioSummary(
  scope: DataScope,
  options: { now?: Date } = {},
): Promise<PortfolioSummary> {
  const plants = await listPlants(scope, options);
  return summarizePlants(plants);
}

export async function getPlantDetail(
  scope: DataScope,
  plantId: string,
): Promise<PlantDetail | null> {
  const row = await prisma.plant.findFirst({
    where: { id: plantId, ...plantWhere(scope) },
    select: plantDetailSelect,
  });

  if (!row) return null;

  return {
    ...mapPlantSummary(row, new Date()),
    latitude: row.latitude,
    longitude: row.longitude,
    connection: row.connection,
  };
}

export async function getPlantReadings(
  scope: DataScope,
  plantId: string,
  options: {
    now?: Date;
    days?: number;
    limit?: number;
    from?: Date;
    to?: Date;
  } = {},
): Promise<ReadingPoint[]> {
  const now = options.to ?? options.now ?? new Date();
  const days = clamp(Math.trunc(options.days ?? 1), 1, 60);
  const limit = clamp(Math.trunc(options.limit ?? 1_000), 1, 5_000);
  const start =
    options.from ?? new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  const rows = await prisma.reading.findMany({
    where: {
      plantId,
      ts: { gte: start, lte: now },
      ...plantRelationWhere(scope),
    },
    orderBy: { ts: "desc" },
    take: limit,
    select: {
      ts: true,
      powerKw: true,
      energyTodayKwh: true,
      energyMonthKwh: true,
      energyTotalKwh: true,
      health: true,
    },
  });

  return rows.reverse().map((row) => ({
    ts: row.ts,
    powerKw: row.powerKw,
    energyTodayKwh: row.energyTodayKwh,
    energyMonthKwh: row.energyMonthKwh,
    energyTotalKwh: row.energyTotalKwh,
    health: row.health,
  }));
}

export async function getPlantDailyStats(
  scope: DataScope,
  plantId: string,
  options: { days?: number } = {},
): Promise<DailyStatPoint[]> {
  const days = clamp(Math.trunc(options.days ?? 30), 1, 365);

  const rows = await prisma.dailyStat.findMany({
    where: {
      plantId,
      ...plantRelationWhere(scope),
    },
    orderBy: { date: "desc" },
    take: days,
    select: {
      date: true,
      energyKwh: true,
      specificYield: true,
    },
  });

  return rows.reverse().map((row) => ({
    date: dateKeyFromDbDate(row.date),
    energyKwh: row.energyKwh,
    specificYield: row.specificYield,
  }));
}

export async function listAlarms(
  scope: DataScope,
  options: ListAlarmsOptions = {},
): Promise<AlarmListItem[]> {
  const limit = clamp(Math.trunc(options.limit ?? 50), 1, 200);

  const where: Prisma.AlarmWhereInput = {
    ...(options.activeOnly ? { resolvedAt: null } : {}),
    ...(options.plantId ? { plantId: options.plantId } : {}),
    ...(options.severity ? { severity: options.severity } : {}),
    ...plantRelationWhere(scope),
  };

  const rows = await prisma.alarm.findMany({
    where,
    orderBy: { raisedAt: "desc" },
    take: limit,
    select: {
      id: true,
      plantId: true,
      externalId: true,
      severity: true,
      message: true,
      device: true,
      raisedAt: true,
      resolvedAt: true,
      plant: {
        select: {
          name: true,
          client: { select: { name: true } },
        },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    plantId: row.plantId,
    plantName: row.plant.name,
    clientName: row.plant.client?.name ?? null,
    externalId: row.externalId,
    severity: row.severity,
    message: row.message,
    device: row.device,
    raisedAt: row.raisedAt,
    resolvedAt: row.resolvedAt,
  }));
}

async function loadRankingInputs(
  scope: DataScope,
  now: Date,
): Promise<RankingPlantInput[]> {
  const plants = await prisma.plant.findMany({
    where: plantWhere(scope),
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      capacityKwp: true,
      readings: {
        orderBy: { ts: "desc" },
        take: 1,
        select: { energyTotalKwh: true },
      },
    },
  });

  if (plants.length === 0) return [];

  const yesterday = getPreviousLocalDate(now, RANKING_TIME_ZONE);
  const start = new Date(
    Math.min(
      dateOnlyToUtc(
        addDaysToLocalDate(yesterday, -6),
      ).getTime(),
      dateOnlyToUtc({
        year: yesterday.year,
        month: yesterday.month,
        day: 1,
      }).getTime(),
      dateOnlyToUtc(yesterday).getTime(),
    ),
  );

  const stats = await prisma.dailyStat.findMany({
    where: {
      plantId: { in: plants.map((plant) => plant.id) },
      date: { gte: start },
    },
    select: {
      plantId: true,
      date: true,
      energyKwh: true,
    },
  });

  const statsByPlant = new Map<
    string,
    Array<{ date: Date; energyKwh: number }>
  >();
  for (const stat of stats) {
    const list = statsByPlant.get(stat.plantId) ?? [];
    list.push({ date: stat.date, energyKwh: stat.energyKwh });
    statsByPlant.set(stat.plantId, list);
  }

  return plants.map((plant) => ({
    id: plant.id,
    name: plant.name,
    capacityKwp: plant.capacityKwp,
    dailyStats: statsByPlant.get(plant.id) ?? [],
    lifetimeEnergyKwh: plant.readings[0]?.energyTotalKwh ?? null,
  }));
}

export async function getRankings(
  scope: DataScope,
  period: RankingPeriod,
  options: { now?: Date } = {},
): Promise<RankingResult> {
  const now = options.now ?? new Date();
  const inputs = await loadRankingInputs(scope, now);
  return rankPlants(inputs, period, {
    now,
    timeZone: RANKING_TIME_ZONE,
  });
}

export async function getAllRankings(
  scope: DataScope,
  options: { now?: Date } = {},
): Promise<PeriodRankings> {
  const now = options.now ?? new Date();
  const inputs = await loadRankingInputs(scope, now);
  return rankAllPeriods(inputs, now);
}

function rankAllPeriods(inputs: RankingPlantInput[], now: Date): PeriodRankings {
  const periods: RankingPeriod[] = [
    "yesterday",
    "last7",
    "mtd",
    "lifetime",
  ];

  const entries = periods.map((period) => [
    period,
    rankPlants(inputs, period, {
      now,
      timeZone: RANKING_TIME_ZONE,
    }),
  ]);

  return Object.fromEntries(entries) as PeriodRankings;
}

// Reuse the scoped ranking rows. A day with no reports must stay a gap.
function dailyGeneration(inputs: RankingPlantInput[], now: Date): GenerationDay[] {
  const week = getLastNCompletedDateKeys(now, RANKING_TIME_ZONE, 7);
  const month = getMonthToDateKeys(now, RANKING_TIME_ZONE);
  const days = new Map<string, GenerationDay>();
  for (const date of month.length > week.length ? month : week) {
    days.set(date, { date, energyKwh: null, plantCount: 0 });
  }
  for (const plant of inputs) {
    for (const stat of plant.dailyStats) {
      const day = days.get(dateKeyFromDbDate(stat.date));
      if (!day) continue;
      day.energyKwh = (day.energyKwh ?? 0) + stat.energyKwh;
      day.plantCount++;
    }
  }
  return Array.from(days.values());
}

export async function getDashboardData(
  scope: DataScope,
  options: { now?: Date; alarmLimit?: number } = {},
): Promise<DashboardData> {
  const now = options.now ?? new Date();
  const plants = await listPlants(scope, { now });

  const [inputs, activeAlarms] = await Promise.all([
    loadRankingInputs(scope, now),
    listAlarms(scope, {
      activeOnly: true,
      limit: options.alarmLimit ?? 5,
    }),
  ]);

  return {
    overview: summarizePlants(plants),
    plants,
    rankings: rankAllPeriods(inputs, now),
    generation: dailyGeneration(inputs, now),
    activeAlarms,
  };
}

export async function listConnections(
  scope: DataScope,
): Promise<ConnectionListItem[]> {
  assertAdminScope(scope);

  return readConnections({ ownerClientId: null });
}

export async function listPrivateConnections(scope: DataScope): Promise<ConnectionListItem[]> {
  const clientId = clientIdFromScope(scope);
  if (clientId === null) throw new DataAccessError("Client access required");
  return readConnections({ ownerClientId: clientId });
}

async function readConnections(where: Prisma.ConnectionWhereInput): Promise<ConnectionListItem[]> {
  const rows = await prisma.connection.findMany({
    where,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      platform: true,
      label: true,
      region: true,
      status: true,
      lastSyncAt: true,
      lastError: true,
      createdAt: true,
      _count: { select: { plants: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    platform: row.platform,
    label: row.label,
    region: row.region,
    status: row.status,
    lastSyncAt: row.lastSyncAt,
    lastError: row.lastError,
    createdAt: row.createdAt,
    plantCount: row._count.plants,
  }));
}

export async function listClients(
  scope: DataScope,
): Promise<ClientListItem[]> {
  assertAdminScope(scope);

  const rows = await prisma.client.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      createdAt: true,
      users: {
        orderBy: { email: "asc" },
        select: { id: true, email: true },
      },
      plants: {
        where: plantWhere(scope),
        orderBy: { name: "asc" },
        select: { id: true, name: true, externalCode: true },
      },
      _count: {
        select: { plants: { where: plantWhere(scope) }, users: true },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    createdAt: row.createdAt,
    plantCount: row._count.plants,
    userCount: row._count.users,
    users: row.users,
    plants: row.plants,
  }));
}

export async function listUnassignedPlants(
  scope: DataScope,
): Promise<PlantSummary[]> {
  assertAdminScope(scope);

  const rows = await prisma.plant.findMany({
    where: { clientId: null, ...plantWhere(scope) },
    orderBy: { name: "asc" },
    select: plantSummarySelect,
  });

  return rows.map((row) => mapPlantSummary(row, new Date()));
}
