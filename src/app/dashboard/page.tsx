import { AlarmList } from "@/components/dashboard/alarm-list";
import { PlantCard } from "@/components/dashboard/plant-card";
import { PlantsTable } from "@/components/dashboard/plants-table";
import { RankingCard } from "@/components/dashboard/ranking-card";
import { SummaryGrid } from "@/components/dashboard/summary-grid";
import { EmptyState } from "@/components/ui/empty-state";
import { requireClientDataScope } from "@/lib/authz";
import { getDashboardData } from "@/lib/data";
import { formatDateTime } from "@/lib/format";

export const metadata = {
  title: "My plants",
};

export default async function ClientDashboardPage() {
  const scope = await requireClientDataScope();
  const { overview, plants, rankings, activeAlarms } =
    await getDashboardData(scope, { alarmLimit: 5 });

  const clientName = plants[0]?.clientName;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-solar-400">
          Client portal
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
          {clientName ?? "My solar"}
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          {plants.length > 0
            ? `Latest reading ${formatDateTime(overview.lastReadingAt)}.`
            : "Your plants will appear here once EvoSolar assigns them."}
        </p>
      </div>

      <SummaryGrid summary={overview} />

      {plants.length === 0 ? (
        <EmptyState
          title="No plants assigned yet"
          description="Your EvoSolar administrator has not connected any plants to your account. Contact EvoSolar support if this looks wrong."
        />
      ) : (
        <>
          <section>
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Your plants
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Live status and energy for each system
                </p>
              </div>
              <p className="text-xs text-slate-500">
                {overview.onlinePlants} of {overview.plantCount} online
              </p>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {plants.map((plant, index) => (
                <PlantCard
                  key={plant.id}
                  plant={plant}
                  href={`/dashboard/plants/${plant.id}`}
                  delay={index * 50}
                />
              ))}
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
            <RankingCard rankings={rankings} />

            <section className="animate-card-in rounded-2xl border border-white/10 bg-navy-900 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Active alarms
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Unresolved issues on your plants
                  </p>
                </div>
              </div>
              <div className="mt-5">
                <AlarmList
                  alarms={activeAlarms}
                  emptyTitle="No active alarms"
                  emptyDescription="Your plants have no unresolved alarms right now."
                />
              </div>
            </section>
          </div>

          <PlantsTable
            plants={plants}
            ranking={rankings.yesterday}
            detailBasePath="/dashboard/plants"
            title="Plant performance"
          />
        </>
      )}
    </div>
  );
}
