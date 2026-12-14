import type { PortfolioSummary } from "@/lib/data";
import {
  formatInteger,
  formatKwh,
  formatKwp,
  formatKw,
} from "@/lib/format";
import { StatCard } from "./stat-card";

export function SummaryGrid({ summary }: { summary: PortfolioSummary }) {
  const attention = summary.faultPlants + summary.offlinePlants;
  const statusHint = [
    `${summary.onlinePlants} online`,
    ...(summary.faultPlants > 0 ? [`${summary.faultPlants} fault`] : []),
    ...(summary.offlinePlants > 0 ? [`${summary.offlinePlants} offline`] : []),
    ...(summary.unknownPlants > 0
      ? [`${summary.unknownPlants} awaiting data`]
      : []),
  ].join(", ");

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Installed capacity"
        value={formatKwp(summary.totalCapacityKwp)}
        hint={`${formatInteger(summary.plantCount)} plant${
          summary.plantCount === 1 ? "" : "s"
        } monitored`}
        tone="solar"
      />
      <StatCard
        label="Current output"
        value={formatKw(summary.currentPowerKw)}
        hint={statusHint}
        tone="green"
      />
      <StatCard
        label="Energy today"
        value={formatKwh(summary.energyTodayKwh)}
        hint={`${formatKwh(summary.energyMonthKwh)} this month`}
        tone="blue"
      />
      <StatCard
        label="Active alarms"
        value={formatInteger(summary.activeAlarms)}
        hint={
          attention > 0
            ? `${attention} plant${attention === 1 ? "" : "s"} need attention`
            : "All clear right now"
        }
        tone={summary.activeAlarms > 0 ? "red" : "green"}
      />
    </div>
  );
}
