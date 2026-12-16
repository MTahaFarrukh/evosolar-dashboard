import Link from "next/link";
import { AlarmList } from "@/components/dashboard/alarm-list";
import { PlantsTable } from "@/components/dashboard/plants-table";
import { RankingCard } from "@/components/dashboard/ranking-card";
import { SummaryGrid } from "@/components/dashboard/summary-grid";
import { ConnectionStatusBadge } from "@/components/ui/status-badges";
import { EmptyState } from "@/components/ui/empty-state";
import { FreshnessBadge } from "@/components/ui/freshness-badge";
import { requireAdminDataScope } from "@/lib/authz";
import { getDashboardData, listConnections } from "@/lib/data";
import { formatDateTime } from "@/lib/format";

export const metadata = {
  title: "Overview",
};

export default async function AdminOverviewPage() {
  const scope = await requireAdminDataScope();
  const [dashboard, connections] = await Promise.all([
    getDashboardData(scope, { alarmLimit: 5 }),
    listConnections(scope),
  ]);

  const { overview, plants, rankings, activeAlarms } = dashboard;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Fleet overview
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {overview.plantCount > 0
              ? `Latest fleet reading ${formatDateTime(overview.lastReadingAt)}.`
              : "Add a connection to start monitoring your fleet."}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/admin/plants"
            className="rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-white/20 hover:text-white"
          >
            View plants
          </Link>
          <Link
            href="/admin/connections"
            className="rounded-lg bg-solar-400 px-3 py-2 text-xs font-semibold text-navy-950 transition-colors hover:bg-solar-300"
          >
            Connections
          </Link>
        </div>
      </div>

      <SummaryGrid summary={overview} />

      {plants.length === 0 ? (
        <EmptyState
          title="Your fleet is empty"
          description="Add a FusionSolar connection, test it, then sync to import plants. Create client logins and assign plants to share the right view."
          action={
            <Link
              href="/admin/connections"
              className="inline-flex rounded-lg bg-solar-400 px-3.5 py-2 text-xs font-semibold text-navy-950 transition-colors hover:bg-solar-300"
            >
              Add a connection
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
            <RankingCard rankings={rankings} />

            <section className="animate-card-in rounded-2xl border border-white/10 bg-navy-900 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Active alarms
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Unresolved issues across all plants
                  </p>
                </div>
                <Link
                  href="/admin/alarms"
                  className="text-xs font-medium text-solar-300 transition-colors hover:text-solar-200"
                >
                  View all
                </Link>
              </div>
              <div className="mt-5">
                <AlarmList
                  alarms={activeAlarms}
                  showClient
                  emptyTitle="Fleet is clear"
                  emptyDescription="No unresolved alarms across managed plants."
                />
              </div>
            </section>
          </div>

          <PlantsTable
            plants={plants}
            ranking={rankings.yesterday}
            detailBasePath="/admin/plants"
            showClient
          />
        </>
      )}

      <section className="animate-card-in rounded-2xl border border-white/10 bg-navy-900 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Connection health
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Vendor accounts used by the sync worker
            </p>
          </div>
          <Link
            href="/admin/connections"
            className="text-xs font-medium text-solar-300 transition-colors hover:text-solar-200"
          >
            Manage
          </Link>
        </div>

        {connections.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            No connections configured.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {connections.map((connection) => (
              <div
                key={connection.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-200">
                    {connection.label}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                    <span>{connection.plantCount} plants ·</span>
                    <FreshnessBadge
                      label="Synced"
                      lastAt={connection.lastSyncAt?.toISOString() ?? null}
                      title={
                        connection.lastSyncAt
                          ? `Last sync ${formatDateTime(connection.lastSyncAt)}`
                          : undefined
                      }
                    />
                  </p>
                </div>
                <ConnectionStatusBadge status={connection.status} />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
