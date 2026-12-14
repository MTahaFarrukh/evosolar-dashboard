import type { AlarmSeverity } from "@prisma/client";
import { EmptyState } from "@/components/ui/empty-state";
import { SeverityBadge } from "@/components/ui/status-badges";
import { requireAdminDataScope } from "@/lib/authz";
import { listAlarms } from "@/lib/data";
import { formatDateTime } from "@/lib/format";

export const metadata = {
  title: "Alarms",
};

const severities: AlarmSeverity[] = ["CRITICAL", "WARNING", "INFO"];

const selectClass =
  "rounded-lg border border-white/10 bg-navy-950/60 px-3 py-2 text-xs text-white focus:border-solar-400/50 focus:outline-none focus:ring-1 focus:ring-solar-400/40";

export default async function AlarmsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; severity?: string }>;
}) {
  const scope = await requireAdminDataScope();
  const params = await searchParams;
  const status = params.status === "all" ? "all" : "active";
  const severityParam = params.severity?.toUpperCase();
  const severity = severities.includes(severityParam as AlarmSeverity)
    ? (severityParam as AlarmSeverity)
    : undefined;

  const alarms = await listAlarms(scope, {
    activeOnly: status === "active",
    severity,
    limit: 100,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Alarms
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Alarms across every plant. Syncs automatically resolve alarms that the
          vendor no longer reports.
        </p>
      </div>

      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-white/10 bg-navy-900 p-4"
      >
        <label className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
          Status
          <select
            name="status"
            defaultValue={status}
            className={`mt-1.5 block ${selectClass}`}
          >
            <option value="active">Active</option>
            <option value="all">All</option>
          </select>
        </label>
        <label className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
          Severity
          <select
            name="severity"
            defaultValue={params.severity?.toLowerCase() ?? "all"}
            className={`mt-1.5 block ${selectClass}`}
          >
            <option value="all">All severities</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
            <option value="info">Info</option>
          </select>
        </label>
        <button
          type="submit"
          className="rounded-lg bg-solar-400 px-3.5 py-2 text-xs font-semibold text-navy-950 transition-colors hover:bg-solar-300"
        >
          Apply filters
        </button>
        <p className="ml-auto text-xs text-slate-500">
          Showing up to 100 {alarms.length === 1 ? "alarm" : "alarms"}
        </p>
      </form>

      {alarms.length === 0 ? (
        <EmptyState
          title="No alarms match this view"
          description={
            status === "active"
              ? "There are no unresolved alarms for the selected severity."
              : "No alarms have been synced for this filter yet."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-navy-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-white/10 bg-white/[0.02] text-[10px] uppercase tracking-[0.12em] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Severity</th>
                  <th className="px-4 py-3 font-medium">Plant</th>
                  <th className="px-4 py-3 font-medium">Alarm</th>
                  <th className="px-4 py-3 font-medium">Raised</th>
                  <th className="px-4 py-3 font-medium">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {alarms.map((alarm) => (
                  <tr key={alarm.id}>
                    <td className="px-4 py-4">
                      <SeverityBadge severity={alarm.severity} />
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-xs font-medium text-slate-200">
                        {alarm.plantName}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {alarm.clientName ?? "Unassigned"}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <p className="max-w-md text-xs text-slate-300">
                        {alarm.message}
                      </p>
                      {alarm.device ? (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {alarm.device}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-400">
                      {formatDateTime(alarm.raisedAt)}
                    </td>
                    <td className="px-4 py-4 text-xs">
                      {alarm.resolvedAt ? (
                        <span className="text-slate-500">
                          Resolved {formatDateTime(alarm.resolvedAt)}
                        </span>
                      ) : (
                        <span className="font-medium text-red-300">Active</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
