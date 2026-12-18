import { SOLIS_REPORT_CONNECTION_ID } from "@/lib/providers/solis/report";
import Link from "next/link";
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
  formatDateTime,
  formatKwh,
  formatKwp,
  formatPlatform,
  formatSpecificYield,
} from "@/lib/format";
import {
  getLastNCompletedDateKeys,
  getLocalDateParts,
  getUtcRangeForLocalDate,
} from "@/lib/time";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { EmptyState } from "@/components/ui/empty-state";
import { FreshnessBadge } from "@/components/ui/freshness-badge";
import { StatCard } from "@/components/dashboard/stat-card";
import {
  ConnectionStatusBadge,
  HealthBadge,
} from "@/components/ui/status-badges";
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
  const recordedDays = stats.length;
  const recordedEnergy = stats.reduce(
    (total, stat) => total + stat.energyKwh,
    0,
  );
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
  const hasDailyData = stats.length > 0;

  const rankValue = capacityMissing
    ? "Capacity missing"
    : !ranked
      ? "Not ranked"
      : ranked.hasData
        ? `#${ranked.rank}`
        : "No data";
  const yieldValue = capacityMissing
    ? "Capacity missing"
    : !ranked?.hasData
      ? "No data"
      : formatSpecificYield(ranked.specificYield);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 rounded-lg text-xs font-medium text-slate-400 transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-solar-400/60"
        >
          <span aria-hidden>←</span>
          {backLabel}
        </Link>
        <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-solar-400">
              Plant detail
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
              {plant.name}
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              {plant.externalCode} · {formatPlatform(plant.platform)}
              {showConnection ? ` · ${plant.connection.label}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {showConnection ? (
              <ConnectionStatusBadge status={plant.connection.status} />
            ) : null}
            {reportOnly ? <span className="text-xs text-slate-400">CSV history</span> : <HealthBadge health={plant.health} />}
          </div>
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span>
            {reportOnly
              ? "Daily generation from imported Solis reports"
              : plant.lastReadingAt
              ? `Last reading ${formatDateTime(plant.lastReadingAt)} · ${plant.timezone}`
              : "Waiting for the first reading"}
          </span>
          {!reportOnly && <FreshnessBadge lastAt={plant.lastReadingAt?.toISOString() ?? null} />}
        </p>
      </div>

      {reportOnly ? (
        <StatCard
          label="Latest reported daily generation"
          value={latestReport ? formatKwh(latestReport.energyKwh) : "No report yet"}
          hint={latestReport ? formatDateKey(latestReport.date) : "Solis CSV report"}
          tone="solar"
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Current output"
            value={
              plant.powerKw === null ? (
                "--"
              ) : (
                <AnimatedNumber
                  value={plant.powerKw}
                  decimals={1}
                  suffix=" kW"
                />
              )
            }
            hint={`${plant.health.charAt(0) + plant.health.slice(1).toLowerCase()} · ${formatKwp(plant.capacityKwp)}`}
            tone={
              plant.health === "FAULT" || plant.health === "OFFLINE"
                ? "red"
                : "green"
            }
            delay={0}
          />
          <StatCard
            label="Energy today"
            value={
              <AnimatedNumber
                value={plant.energyTodayKwh}
                decimals={1}
                suffix=" kWh"
              />
            }
            hint="Since local midnight"
            tone="blue"
            delay={60}
          />
          <StatCard
            label="This month"
            value={
              <AnimatedNumber
                value={plant.energyMonthKwh}
                decimals={1}
                suffix=" kWh"
              />
            }
            hint="Month to date"
            tone="solar"
            delay={120}
          />
          <StatCard
            label="Lifetime"
            value={
              <AnimatedNumber
                value={plant.energyTotalKwh}
                decimals={1}
                suffix=" kWh"
              />
            }
            hint="All-time generation"
            tone="green"
            delay={180}
          />
        </div>
      )}

      <section className="animate-card-in rounded-2xl border border-white/10 bg-navy-900 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Yesterday&apos;s standing
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Specific-yield ranking across the plants you can see.
            </p>
          </div>
          <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">
            {ranking.periodLabel}
          </span>
        </div>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <DetailFact label="Capacity" value={formatKwp(plant.capacityKwp)} />
          <DetailFact label="Specific yield" value={yieldValue} />
          <DetailFact label="Rank" value={rankValue} />
          <DetailFact
            label="Active alarms"
            value={reportOnly ? "Unavailable" : String(plant.activeAlarms)}
          />
          <DetailFact
            label="Yesterday energy"
            value={
              ranked?.hasData ? formatKwh(ranked.energyKwh) : "No data"
            }
          />
          <DetailFact
            label="Recorded days"
            value={`${recordedDays} day${recordedDays === 1 ? "" : "s"}`}
          />
          <DetailFact
            label="Recorded energy"
            value={formatKwh(recordedEnergy)}
          />
          <DetailFact
            label="Coordinates"
            value={
              plant.latitude !== null && plant.longitude !== null
                ? `${plant.latitude.toFixed(4)}, ${plant.longitude.toFixed(4)}`
                : "Not set"
            }
          />
        </dl>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="animate-card-in rounded-2xl border border-white/10 bg-navy-900 p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Today&apos;s power curve
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Vendor readings from local midnight.
              </p>
            </div>
            <span className="text-[11px] text-slate-500">
              {readings.length} reading{readings.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="mt-4">
            {hasPowerData ? (
              <PowerCurveChart points={powerPoints} />
            ) : (
              <EmptyState
                title={reportOnly ? "Live power unavailable" : "No power readings today"}
                description={reportOnly ? "Solis CSV reports contain daily generation." : "The curve appears after the vendor reports a realtime reading for this plant."}
              />
            )}
          </div>
        </section>

        <section className="animate-card-in rounded-2xl border border-white/10 bg-navy-900 p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Last 30 days
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Daily energy and specific yield.
              </p>
            </div>
            <span className="text-[11px] text-slate-500">
              {recordedDays} day{recordedDays === 1 ? "" : "s"} recorded
            </span>
          </div>
          <div className="mt-4">
            {hasDailyData ? (
              <DailyEnergyChart points={dailyPoints} />
            ) : (
              <EmptyState
                title="No daily history yet"
                description="Daily stats appear after a full local day has been synced."
              />
            )}
          </div>
        </section>
      </div>

      <section className="animate-card-in rounded-2xl border border-white/10 bg-navy-900 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Alarm history
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Active and resolved alarms reported by the vendor.
            </p>
          </div>
          <span className="text-[11px] text-slate-500">
            {alarms.length} alarm{alarms.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="mt-4">
          {reportOnly ? <p className="text-sm text-slate-400">Solis CSV reports do not include alarms.</p> : <AlarmHistory alarms={alarms} />}
        </div>
      </section>
    </div>
  );
}

function DetailFact({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div>
      <dt className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
        {label}
      </dt>
      <dd className="mt-1 text-sm font-medium text-slate-200">{value}</dd>
    </div>
  );
}
