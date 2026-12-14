import type { AlarmListItem } from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import { EmptyState } from "@/components/ui/empty-state";
import { SeverityBadge } from "@/components/ui/status-badges";

export function AlarmList({
  alarms,
  showClient = false,
  emptyTitle = "No active alarms",
  emptyDescription = "There are no unresolved alarms in the current view.",
}: {
  alarms: AlarmListItem[];
  showClient?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  if (alarms.length === 0) {
    return (
      <EmptyState title={emptyTitle} description={emptyDescription} />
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
                  {alarm.plantName}
                </span>
                {showClient && alarm.clientName ? (
                  <>
                    <span aria-hidden className="text-slate-600">
                      ·
                    </span>
                    <span className="text-xs text-slate-500">
                      {alarm.clientName}
                    </span>
                  </>
                ) : null}
              </div>
              <p className="mt-1.5 text-sm text-slate-300">{alarm.message}</p>
              {alarm.device ? (
                <p className="mt-1 text-xs text-slate-500">{alarm.device}</p>
              ) : null}
            </div>
          </div>
          <p className="shrink-0 text-xs text-slate-500 sm:pt-1">
            {formatDateTime(alarm.raisedAt)}
          </p>
        </li>
      ))}
    </ul>
  );
}
