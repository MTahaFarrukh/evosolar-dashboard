import { SOLIS_REPORT_CONNECTION_ID } from "@/lib/providers/solis/report";
import Link from "next/link";
import type { PlantSummary } from "@/lib/data";
import type { RankingResult } from "@/lib/ranking";
import {
  formatKwh,
  formatPlatform,
  formatSpecificYield,
} from "@/lib/format";
import { EmptyState } from "@/components/ui/empty-state";
import { HealthBadge } from "@/components/ui/status-badges";

export function PlantsTable({
  plants,
  ranking,
  detailBasePath,
  showClient = false,
  title = "All plants",
}: {
  plants: PlantSummary[];
  ranking: RankingResult;
  detailBasePath: string;
  showClient?: boolean;
  title?: string;
}) {
  const rankedById = new Map(
    ranking.ranked.map((plant) => [plant.id, plant]),
  );
  const excludedIds = new Set(
    ranking.excluded.map((plant) => plant.id),
  );

  return (
    <section className="animate-card-in rounded-2xl border border-white/10 bg-navy-900">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/5 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-white">{title}</h2>
          <p className="mt-1 text-xs text-slate-500">
            Ranked by specific yield, {ranking.periodLabel.toLowerCase()}
          </p>
        </div>
        <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">
          {plants.length} plant{plants.length === 1 ? "" : "s"}
        </span>
      </div>

      {plants.length === 0 ? (
        <div className="p-5">
          <EmptyState
            title="No plants to show"
            description="Plants appear here after a provider connection syncs."
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table
            className={`w-full text-left text-sm ${
              showClient ? "min-w-[880px]" : "min-w-[760px]"
            }`}
          >
            <thead className="border-b border-white/5 bg-white/[0.02] text-[10px] uppercase tracking-[0.12em] text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Plant</th>
                {showClient ? (
                  <th className="px-4 py-3 font-medium">Client</th>
                ) : null}
                <th className="px-4 py-3 font-medium">Platform</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">
                  Today
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  Specific yield
                </th>
                <th className="px-4 py-3 text-right font-medium">Rank</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {plants.map((plant) => {
                const reportOnly = plant.connectionId === SOLIS_REPORT_CONNECTION_ID;
                const ranked = rankedById.get(plant.id);
                const excluded = excludedIds.has(plant.id);

                return (
                  <tr
                    key={plant.id}
                    className="transition-colors hover:bg-white/[0.02]"
                  >
                    <td className="px-5 py-4">
                      <Link
                        href={`${detailBasePath}/${plant.id}`}
                        className="font-medium text-slate-200 transition-colors hover:text-solar-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-solar-400/60"
                      >
                        {plant.name}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {plant.externalCode}
                      </p>
                    </td>
                    {showClient ? (
                      <td className="px-4 py-4 text-xs text-slate-400">
                        {plant.clientName ?? (
                          <span className="text-amber-300">Unassigned</span>
                        )}
                      </td>
                    ) : null}
                    <td className="px-4 py-4 text-xs text-slate-400">
                      {formatPlatform(plant.platform)}
                    </td>
                    <td className="px-4 py-4">
                      {reportOnly ? <span className="text-xs text-slate-400">CSV history</span> : <HealthBadge health={plant.health} />}
                    </td>
                    <td className="px-4 py-4 text-right text-xs text-slate-300">
                      {reportOnly ? "--" : formatKwh(plant.energyTodayKwh)}
                    </td>
                    <td className="px-4 py-4 text-right text-xs">
                      {excluded ? (
                        <span className="text-amber-300">
                          Capacity missing
                        </span>
                      ) : ranked?.hasData ? (
                        <span className="font-medium text-solar-300">
                          {formatSpecificYield(ranked.specificYield)}
                        </span>
                      ) : (
                        <span className="text-slate-500">No data</span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-right text-xs font-medium text-slate-300">
                      {ranked ? `#${ranked.rank}` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
