import type { PortfolioSummary } from "@/lib/data";
import { formatInteger, formatKwh } from "@/lib/format";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { LivePowerCard } from "./live-power-card";
import { StatCard } from "./stat-card";

export function SummaryGrid({ summary }: { summary: PortfolioSummary }) {
  const attention = summary.faultPlants + summary.offlinePlants;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Installed capacity"
        value={
          <AnimatedNumber
            value={summary.totalCapacityKwp}
            decimals={1}
            suffix=" kWp"
          />
        }
        hint={`${formatInteger(summary.plantCount)} plant${
          summary.plantCount === 1 ? "" : "s"
        } monitored`}
        tone="solar"
        delay={0}
      />
      <LivePowerCard summary={summary} delay={60} />
      <StatCard
        label="Energy today"
        value={
          <AnimatedNumber
            value={summary.energyTodayKwh}
            decimals={1}
            suffix=" kWh"
          />
        }
        hint={`${formatKwh(summary.energyMonthKwh)} this month`}
        tone="blue"
        delay={120}
      />
      <StatCard
        label="Active alarms"
        value={
          <AnimatedNumber value={summary.activeAlarms} decimals={0} />
        }
        hint={
          attention > 0
            ? `${attention} plant${attention === 1 ? "" : "s"} need attention`
            : "All clear right now"
        }
        tone={summary.activeAlarms > 0 ? "red" : "green"}
        delay={180}
      />
    </div>
  );
}
