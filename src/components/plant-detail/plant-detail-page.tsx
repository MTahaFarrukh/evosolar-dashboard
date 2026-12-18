import { SOLIS_REPORT_CONNECTION_ID } from "@/lib/providers/solis/report";
import { notFound } from "next/navigation";
import type { DataScope } from "@/lib/data";
import {
  getPlantDailyStats,
  getPlantDetail,
  getPlantReadings,
  getRankings,
  listAlarms,
} from "@/lib/data";
import {
  formatDateKey,
  formatDate,
  formatKwh,
  formatKwp,
  formatSpecificYield,
} from "@/lib/format";
import {
  getLastNCompletedDateKeys,
  getLocalDateParts,
  getUtcRangeForLocalDate,
} from "@/lib/time";
import { plantSnapshot } from "@/components/dashboard/overview-data";
import { PlantOutput } from "./plant-output";
import { AlarmHistory } from "./alarm-history";
import { DailyEnergyChart } from "./daily-energy-chart";
import { PowerCurveChart } from "./power-curve-chart";

export async function PlantDetailPage({
  scope,
  plantId,
  backHref,
  backLabel,
  showConnection = false,
}: {
  scope: DataScope;
  plantId: string;
  backHref: string;
  backLabel: string;
  showConnection?: boolean;
}) {
  const now = new Date();
  const plant = await getPlantDetail(scope, plantId);

  if (!plant) {
    notFound();
  }

  const localDay = getLocalDateParts(now, plant.timezone);
  const range = getUtcRangeForLocalDate(localDay, plant.timezone);
  const endOfToday = new Date(
    Math.min(now.getTime(), range.end.getTime()),
  );

  const [readings, stats, alarms, ranking] = await Promise.all([
    getPlantReadings(scope, plant.id, {
      from: range.start,
      to: endOfToday,
      limit: 2_000,
    }),
    getPlantDailyStats(scope, plant.id, { days: 30 }),
    listAlarms(scope, { plantId: plant.id, limit: 100 }),
    getRankings(scope, "yesterday", { now }),
  ]);

  const ranked = ranking.ranked.find((item) => item.id === plant.id);
  const capacityMissing = ranking.excluded.some(
    (item) => item.id === plant.id,
  );
  const reportOnly = plant.connectionId === SOLIS_REPORT_CONNECTION_ID;
  const latestReport = stats.at(-1);
  const statByDate = new Map(stats.map((stat) => [stat.date, stat]));
  const dailyPoints = getLastNCompletedDateKeys(
    now,
    plant.timezone,
    30,
  ).map((date) => {
    const stat = statByDate.get(date);
    return {
      date,
      label: formatDateKey(date),
      energyKwh: stat?.energyKwh ?? null,
      specificYield: stat?.specificYield ?? null,
    };
  });
  const powerPoints = readings.map((reading) => ({
    ts: reading.ts.getTime(),
    powerKw: reading.powerKw,
  }));
  const hasPowerData = readings.some(
    (reading) => reading.powerKw !== null,
  );
  const recorded = dailyPoints.filter((day) => day.energyKwh !== null);
  const recordedEnergy = recorded.reduce((sum, day) => sum + (day.energyKwh ?? 0), 0);
  const yesterday = dailyPoints.at(-1);
  const rankedPlants = ranking.ranked.filter((item) => item.hasData);
  const index = rankedPlants.findIndex((item) => item.id === plant.id);
  const snapshot = plantSnapshot(plant);
  const coordinates = plant.latitude !== null && plant.longitude !== null
    ? `${plant.latitude.toFixed(4)}, ${plant.longitude.toFixed(4)}`
    : "Not set";
  const facts = [
    ["Capacity", formatKwp(plant.capacityKwp)],
    ["Yesterday’s yield", yesterday?.energyKwh != null ? formatKwh(yesterday.energyKwh) : "No data"],
    ["Specific yield", ranked?.hasData ? formatSpecificYield(ranked.specificYield) : "No data"],
    ["Yesterday’s rank", capacityMissing ? "Capacity missing" :
      index >= 0 ? `#${index + 1} of ${rankedPlants.length}` : "No data"],
    ["Days recorded", `${recorded.length} of 30`],
    ["30-day energy", recorded.length ? formatKwh(recordedEnergy) : "No data"],
    ["Active alarms", snapshot.alarms ?? "Unavailable"],
    ["Coordinates", coordinates],
  ];

  return (
    <>
      <PlantOutput snapshot={snapshot} initialTime={now.getTime()}
        lifetime={plant.lastReadingAt ? plant.energyTotalKwh : null}
        latestReport={latestReport && {
          date: formatDate(new Date(latestReport.date)), energyKwh: latestReport.energyKwh,
        }}
        backHref={backHref} backLabel={backLabel}
        connection={showConnection && scope.role === "ADMIN"
          ? `${plant.connection.label} · ${reportOnly ? "CSV only" : plant.connection.status.replace("_", " ")}`
          : undefined} />

      <div className={reportOnly ? "detail-charts" : "detail-charts portal-grid"}>
        {!reportOnly && (
          <section className="surface analysis">
            <h2>Today’s power curve</h2>
            <p>PV output (kW) · {readings.length} readings · PKT</p>
            {hasPowerData ? <PowerCurveChart points={powerPoints} /> :
              <div className="no-history">No power readings today</div>}
          </section>
        )}
        <DailyEnergyChart points={dailyPoints} />
      </div>

      <section className="surface detail-facts">
        <h2>Plant information</h2>
        <p>{plant.externalCode} · {plant.timezone}</p>
        <dl>
          {facts.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
      </section>

      <section id="alarms" className="surface alarm-panel">
        <h2>Alarm history</h2>
        {snapshot.alarms === null
          ? <p>{reportOnly ? "Daily CSV reports exclude alarms." : "Alarm reporting is unavailable for this connection."}</p>
          : <AlarmHistory alarms={alarms} />}
      </section>
    </>
  );
}
