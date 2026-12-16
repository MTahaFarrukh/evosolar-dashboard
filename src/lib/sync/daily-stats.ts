import { prisma } from "@/lib/prisma";
import {
  dateOnlyToUtc,
  getLocalDateKey,
  getPreviousLocalDate,
  getUtcRangeForLocalDate,
  type LocalDateParts,
} from "@/lib/time";

export type DailyStatsSummary = {
  computed: number;
  plantsWithoutReadings: number;
};

type PlantForStats = {
  id: string;
  timezone: string;
  capacityKwp: number | null;
};

const DEFAULT_TIMEZONE = "Asia/Karachi";

function safePreviousDate(
  now: Date,
  timeZone: string,
): { timeZone: string; date: LocalDateParts } {
  try {
    return {
      timeZone,
      date: getPreviousLocalDate(now, timeZone),
    };
  } catch {
    return {
      timeZone: DEFAULT_TIMEZONE,
      date: getPreviousLocalDate(now, DEFAULT_TIMEZONE),
    };
  }
}

export async function computeDailyStatsForPlants(
  plantIds: string[],
  options?: { now?: Date },
): Promise<DailyStatsSummary> {
  if (plantIds.length === 0) {
    return { computed: 0, plantsWithoutReadings: 0 };
  }

  const now = options?.now ?? new Date();
  const plants = await prisma.plant.findMany({
    where: { id: { in: plantIds } },
    select: { id: true, timezone: true, capacityKwp: true },
  });

  const groups = new Map<
    string,
    { timeZone: string; date: LocalDateParts; plants: PlantForStats[] }
  >();

  for (const plant of plants) {
    const resolved = safePreviousDate(
      now,
      plant.timezone?.trim() || DEFAULT_TIMEZONE,
    );
    const key = `${resolved.timeZone}|${getLocalDateKey(resolved.date)}`;
    const group = groups.get(key);
    if (group) {
      group.plants.push(plant);
    } else {
      groups.set(key, {
        timeZone: resolved.timeZone,
        date: resolved.date,
        plants: [plant],
      });
    }
  }

  let computed = 0;
  let plantsWithoutReadings = 0;

  for (const group of groups.values()) {
    const ids = group.plants.map((plant) => plant.id);
    const { start, end } = getUtcRangeForLocalDate(group.date, group.timeZone);

    const readings = await prisma.reading.findMany({
      where: {
        plantId: { in: ids },
        ts: { gte: start, lt: end },
      },
      orderBy: [{ plantId: "asc" }, { ts: "asc" }],
      select: { plantId: true, energyTodayKwh: true },
    });

    const lastEnergyByPlant = new Map<string, number>();
    for (const reading of readings) {
      lastEnergyByPlant.set(reading.plantId, reading.energyTodayKwh);
    }

    const dateValue = dateOnlyToUtc(group.date);
    const operations = [];

    // A day's energy only ever grows. If a larger value is already stored
    // (for example imported from the vendor's own daily history), a partial
    // day of our own readings must never replace it.
    const existing = await prisma.dailyStat.findMany({
      where: { plantId: { in: ids }, date: dateValue },
      select: { plantId: true, energyKwh: true },
    });
    const existingEnergyByPlant = new Map(
      existing.map((row) => [row.plantId, row.energyKwh]),
    );

    for (const plant of group.plants) {
      const energy = lastEnergyByPlant.get(plant.id);
      if (energy === undefined) {
        plantsWithoutReadings += 1;
        continue;
      }

      const stored = existingEnergyByPlant.get(plant.id);
      if (stored !== undefined && stored >= energy) {
        continue;
      }

      const specificYield =
        plant.capacityKwp !== null &&
        Number.isFinite(plant.capacityKwp) &&
        plant.capacityKwp > 0
          ? energy / plant.capacityKwp
          : null;

      operations.push(
        prisma.dailyStat.upsert({
          where: {
            plantId_date: {
              plantId: plant.id,
              date: dateValue,
            },
          },
          create: {
            plantId: plant.id,
            date: dateValue,
            energyKwh: energy,
            specificYield,
          },
          update: {
            energyKwh: energy,
            specificYield,
          },
        }),
      );
      computed += 1;
    }

    if (operations.length > 0) {
      await prisma.$transaction(operations);
    }
  }

  return { computed, plantsWithoutReadings };
}

export async function runDailyStatsForAllPlants(options?: {
  now?: Date;
}): Promise<DailyStatsSummary> {
  const plants = await prisma.plant.findMany({ select: { id: true } });
  return computeDailyStatsForPlants(
    plants.map((plant) => plant.id),
    options,
  );
}
