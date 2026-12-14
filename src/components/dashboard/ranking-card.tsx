import type { RankingResult } from "@/lib/ranking";
import { formatNumber, formatSpecificYield } from "@/lib/format";
import { EmptyState } from "@/components/ui/empty-state";

export function RankingCard({
  ranking,
  title = "Performance ranking",
  limit = 5,
}: {
  ranking: RankingResult;
  title?: string;
  limit?: number;
}) {
  const top = ranking.ranked.slice(0, limit);
  const best = top[0]?.specificYield ?? 0;

  return (
    <section className="rounded-2xl border border-white/10 bg-navy-900 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-white">{title}</h2>
          <p className="mt-1 text-xs text-slate-500">
            Specific yield, {ranking.periodLabel.toLowerCase()}
          </p>
        </div>
        <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">
          kWh/kWp
        </span>
      </div>

      {top.length === 0 ? (
        <div className="mt-5">
          <EmptyState
            title="No ranking data yet"
            description="Rankings appear after the first completed day of readings has synced."
          />
        </div>
      ) : (
        <ol className="mt-5 space-y-4">
          {top.map((plant) => {
            const width =
              best > 0
                ? Math.max(4, Math.round((plant.specificYield / best) * 100))
                : 4;
            return (
              <li key={plant.id}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/5 text-[11px] font-semibold text-slate-400">
                      {plant.rank}
                    </span>
                    <span className="truncate font-medium text-slate-200">
                      {plant.name}
                    </span>
                  </div>
                  <span className="shrink-0 font-semibold text-solar-300">
                    {plant.hasData
                      ? formatSpecificYield(plant.specificYield)
                      : "No data"}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-solar-600 to-solar-300"
                      style={{ width: `${width}%` }}
                    />
                  </div>
                  <span className="w-20 shrink-0 text-right text-[11px] text-slate-500">
                    {formatNumber(plant.energyKwh)} kWh
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {ranking.excluded.length > 0 ? (
        <p className="mt-5 border-t border-white/5 pt-4 text-[11px] text-slate-500">
          {ranking.excluded.length} plant
          {ranking.excluded.length === 1 ? "" : "s"} excluded because capacity
          is not set.
        </p>
      ) : null}
    </section>
  );
}
