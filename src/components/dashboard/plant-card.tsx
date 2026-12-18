import { SOLIS_REPORT_CONNECTION_ID } from "@/lib/providers/solis/report";
import Link from "next/link";
import type { PlantSummary } from "@/lib/data";
import {
  formatDateTime,
  formatKwh,
  formatKwp,
  formatKw,
} from "@/lib/format";
import { FreshnessBadge } from "@/components/ui/freshness-badge";
import { HealthBadge } from "@/components/ui/status-badges";

export function PlantCard({
  plant,
  href,
  showClient = false,
  delay = 0,
}: {
  plant: PlantSummary;
  href: string;
  showClient?: boolean;
  delay?: number;
}) {
  const reportOnly = plant.connectionId === SOLIS_REPORT_CONNECTION_ID;
  return (
    <Link
      href={href}
      style={{ animationDelay: `${delay}ms` }}
      className="animate-card-in group relative block overflow-hidden rounded-2xl border border-white/10 bg-navy-900 p-5 transition-colors hover:border-solar-400/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-solar-400/60"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_at_top,_rgba(245,158,11,0.10),_transparent_70%)]"
      />
      <div className="relative">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-white">
              {plant.name}
            </h3>
            <p className="mt-1 truncate text-xs text-slate-500">
              {showClient
                ? (plant.clientName ?? "Unassigned")
                : plant.externalCode}
            </p>
          </div>
          {reportOnly ? <span className="text-xs text-slate-400">CSV history</span> : <HealthBadge health={plant.health} />}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
              Current
            </p>
            <p className="mt-1 text-lg font-semibold text-white">
              {formatKw(plant.powerKw)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
              Today
            </p>
            <p className="mt-1 text-lg font-semibold text-white">
              {reportOnly ? "--" : formatKwh(plant.energyTodayKwh)}
            </p>
          </div>
        </div>

        <dl className="mt-5 space-y-2 border-t border-white/5 pt-4 text-xs">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-slate-500">Capacity</dt>
            <dd className="font-medium text-slate-300">
              {formatKwp(plant.capacityKwp)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-slate-500">Active alarms</dt>
            <dd
              className={
                plant.activeAlarms > 0
                  ? "font-medium text-red-300"
                  : "font-medium text-slate-300"
              }
            >
              {reportOnly ? "--" : plant.activeAlarms}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-slate-500">Data</dt>
            <dd className="text-right font-medium">
              {reportOnly ? "Daily reports" : <FreshnessBadge
                lastAt={plant.lastReadingAt?.toISOString() ?? null}
                title={
                  plant.lastReadingAt
                    ? `Last reading ${formatDateTime(plant.lastReadingAt)}`
                    : undefined
                }
              />}
            </dd>
          </div>
        </dl>

        <p className="mt-4 text-[11px] font-medium text-slate-500 transition-colors group-hover:text-solar-300">
          View details <span aria-hidden>→</span>
        </p>
      </div>
    </Link>
  );
}
