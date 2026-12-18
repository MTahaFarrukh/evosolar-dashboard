import { SOLIS_REPORT_CONNECTION_ID } from "@/lib/providers/solis/report";
import { requireAdminDataScope } from "@/lib/authz";
import { listConnections } from "@/lib/data";
import { formatDateTime, formatPlatform } from "@/lib/format";
import { EmptyState } from "@/components/ui/empty-state";
import { FreshnessBadge } from "@/components/ui/freshness-badge";
import { ConnectionStatusBadge } from "@/components/ui/status-badges";
import { ConnectionForm } from "./connection-form";
import { ConnectionActions } from "./connection-actions";

export const metadata = {
  title: "Connections",
};

export default async function ConnectionsPage() {
  const scope = await requireAdminDataScope();
  const connections = await listConnections(scope);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Connections
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Vendor accounts used to sync plants. The worker refreshes them every
          ten minutes.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_0.85fr]">
        <section className="space-y-4">
          {connections.length === 0 ? (
            <EmptyState
              title="No connections yet"
              description="Add your FusionSolar installer account to start syncing plants. Use Test after saving, then Sync now."
            />
          ) : (
            connections.map((connection) => (
              <article
                key={connection.id}
                className="rounded-2xl border border-white/10 bg-navy-900 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-white">
                        {connection.label}
                      </h2>
                      <ConnectionStatusBadge status={connection.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatPlatform(connection.platform)} ·{" "}
                      {connection.region ?? "global endpoint"} ·{" "}
                      {connection.plantCount} plant
                      {connection.plantCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  <p className="text-xs text-slate-500">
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

                {connection.lastError ? (
                  <p className="mt-4 rounded-lg border border-red-400/15 bg-red-400/5 px-3 py-2 text-xs text-red-300/90">
                    {connection.lastError}
                  </p>
                ) : null}

                {connection.id === SOLIS_REPORT_CONNECTION_ID ? (
                  <p className="mt-4 text-xs text-slate-400">Daily history from CSV reports</p>
                ) : (
                  <ConnectionActions
                    connectionId={connection.id}
                    connectionLabel={connection.label}
                  />
                )}
              </article>
            ))
          )}
        </section>

        <div className="space-y-4">
          <ConnectionForm />
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 text-xs leading-relaxed text-slate-500">
            <p className="font-medium text-slate-400">How syncing works</p>
            <p className="mt-2">
              Credentials are encrypted with AES-256-GCM before storage. The
              worker creates plants, stores only new readings, resolves alarms
              that disappear, and computes daily stats.
            </p>
            <p className="mt-2">
              Manual requests run through the worker and may take a few minutes.
              Keep the worker running to process them.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
