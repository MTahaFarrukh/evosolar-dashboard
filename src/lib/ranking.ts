import {
  dateKeyFromDbDate,
  getLastNCompletedDateKeys,
  getMonthToDateKeys,
  getPreviousLocalDateKey,
} from "./time";

export type RankingPeriod = "yesterday" | "last7" | "mtd" | "lifetime";

export type RankingDailyStat = {
  date: Date;
  energyKwh: number;
};

export type RankingPlantInput = {
  id: string;
  name: string;
  capacityKwp: number | null;
  dailyStats: RankingDailyStat[];
  lifetimeEnergyKwh: number | null;
};

export type RankedPlant = {
  id: string;
  name: string;
  capacityKwp: number;
  energyKwh: number;
  specificYield: number;
  days: number | null;
  rank: number;
  hasData: boolean;
};

export type ExcludedPlant = {
  id: string;
  name: string;
  capacityKwp: number | null;
  reason: "capacity_missing";
};

export type RankingResult = {
  period: RankingPeriod;
  periodLabel: string;
  ranked: RankedPlant[];
  excluded: ExcludedPlant[];
};

export type RankingOptions = {
  now?: Date;
  timeZone?: string;
};

const PERIOD_LABELS: Record<RankingPeriod, string> = {
  yesterday: "Yesterday",
  last7: "Last 7 days",
  mtd: "Month to date",
  lifetime: "Lifetime",
};

function isUsableCapacity(
  capacity: number | null,
): capacity is number {
  return (
    capacity !== null && Number.isFinite(capacity) && capacity > 0
  );
}

export function rankPlants(
  plants: RankingPlantInput[],
  period: RankingPeriod,
  options: RankingOptions = {},
): RankingResult {
  const now = options.now ?? new Date();
  const timeZone = options.timeZone ?? "Asia/Karachi";

  let keys: string[];
  let days: number;

  switch (period) {
    case "yesterday":
      keys = [getPreviousLocalDateKey(now, timeZone)];
      days = 1;
      break;
    case "last7":
      keys = getLastNCompletedDateKeys(now, timeZone, 7);
      days = 7;
      break;
    case "mtd":
      keys = getMonthToDateKeys(now, timeZone);
      days = keys.length;
      break;
    case "lifetime":
      keys = [];
      days = 0;
      break;
  }

  const ranked: RankedPlant[] = [];
  const excluded: ExcludedPlant[] = [];

  for (const plant of plants) {
    if (!isUsableCapacity(plant.capacityKwp)) {
      excluded.push({
        id: plant.id,
        name: plant.name,
        capacityKwp: plant.capacityKwp,
        reason: "capacity_missing",
      });
      continue;
    }

    if (period === "lifetime") {
      const energy = plant.lifetimeEnergyKwh ?? 0;
      ranked.push({
        id: plant.id,
        name: plant.name,
        capacityKwp: plant.capacityKwp,
        energyKwh: energy,
        specificYield: energy / plant.capacityKwp,
        days: null,
        rank: 0,
        hasData: plant.lifetimeEnergyKwh !== null,
      });
      continue;
    }

    const wanted = new Set(keys);
    let energy = 0;
    let hasData = false;

    for (const stat of plant.dailyStats) {
      if (!wanted.has(dateKeyFromDbDate(stat.date))) continue;
      energy += stat.energyKwh;
      hasData = true;
    }

    const averagePerDay = days > 0 ? energy / days : 0;

    ranked.push({
      id: plant.id,
      name: plant.name,
      capacityKwp: plant.capacityKwp,
      energyKwh: energy,
      specificYield: averagePerDay / plant.capacityKwp,
      days,
      rank: 0,
      hasData,
    });
  }

  ranked.sort(
    (a, b) =>
      b.specificYield - a.specificYield || a.name.localeCompare(b.name),
  );
  ranked.forEach((plant, index) => {
    plant.rank = index + 1;
  });

  return {
    period,
    periodLabel: PERIOD_LABELS[period],
    ranked,
    excluded,
  };
}
