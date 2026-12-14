import type { AlarmListItem } from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import { EmptyState } from "@/components/ui/empty-state";
import { SeverityBadge } from "@/components/ui/status-badges";

export function AlarmHistory({ alarms }: { alarms: AlarmListItem[] }) {
  if (alarms.length === 0) {
    return (
      <EmptyState
        title="No alarms recorded"
        description="Alarms reported by the vendor will appear here with their resolution state."
      />
    );
  }

  return (
    <ul className="divide-y divide-white/5">
      {alarms.map((alarm) => (
        <li
          key={alarm.id}
          className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
        >
          <div className="flex min-w-0 items-start gap-3">
            <span
              aria-hidden
              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                alarm.severity === "CRITICAL"
                  ? "bg-red-400"
                  : alarm.severity === "WARNING"
                    ? "bg-amber-400"
                    : "bg-sky-400"
              }`}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <SeverityBadge severity={alarm.severity} />
                <span className="text-sm font-medium text-slate-200">
                  {alarm.message}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                {alarm.device ?? "Plant"} · Raised{" "}
                {formatDateTime(alarm.raisedAt)}
              </p>
            </div>
          </div>
          <span
            className={`shrink-0 text-xs font-medium sm:pt-1 ${
              alarm.resolvedAt ? "text-emerald-300" : "text-red-300"
            }`}
          >
            {alarm.resolvedAt
              ? `Resolved ${formatDateTime(alarm.resolvedAt)}`
              : "Active"}
          </span>
        </li>
      ))}
    </ul>
  );
}
