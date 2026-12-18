import type { DashboardData, PlantSummary } from "@/lib/data";
import { getFreshness } from "@/lib/freshness";
import { SOLIS_REPORT_CONNECTION_ID } from "@/lib/providers/solis/report";
import { getLocalDateKey, getLocalDateParts } from "@/lib/time";

export const connectionErrors = { AUTH_ERROR: "Auth error", RATE_LIMITED: "Rate limited", ERROR: "Error" };

export function plantSnapshot(plant: PlantSummary) {
  return {
    id: plant.id,
    name: plant.name,
    platform: plant.platform,
    reportOnly: plant.connectionId === SOLIS_REPORT_CONNECTION_ID,
    capacityKwp: plant.capacityKwp,
    timezone: plant.timezone,
    lastReadingAt: plant.lastReadingAt,
    health: plant.health,
    powerKw: plant.powerKw,
    energyTodayKwh: plant.energyTodayKwh,
    energyMonthKwh: plant.energyMonthKwh,
    alarms: plant.platform === "FUSIONSOLAR" ? plant.activeAlarms : null,
  };
}

// Only send the overview fields to the interactive dashboard.
export function overviewData({ plants, activeAlarms, rankings, generation }: DashboardData) {
  return {
    clientName: plants[0]?.clientName ?? "My solar",
    plants: plants.map(plantSnapshot),
    activeAlarms: activeAlarms.map(({ id, plantName, plantId, message, severity, raisedAt }) =>
      ({ id, plantName, plantId, message, severity, raisedAt })),
    rankings,
    generation,
  };
}

export type OverviewData = ReturnType<typeof overviewData>;

export function displayPlant(plant: OverviewData["plants"][number], now: Date) {
  const at = plant.reportOnly ? null : plant.lastReadingAt;
  const freshness = getFreshness(at, now);
  const date = (time: Date) => getLocalDateKey(getLocalDateParts(time, plant.timezone));
  const today = date(now);
  const lastDate = at && date(at);
  return {
    ...plant,
    freshness,
    current: freshness.state === "fresh" ? plant.powerKw : null,
    today: lastDate === today ? plant.energyTodayKwh : null,
    month: lastDate?.slice(0, 7) === today.slice(0, 7) ? plant.energyMonthKwh : null,
  };
}

export type DisplayPlant = ReturnType<typeof displayPlant>;

export function sumAvailable(values: (number | null)[]) {
  const valid = values.filter((value) => value !== null);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) : null;
}
