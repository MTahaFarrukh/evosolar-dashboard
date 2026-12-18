import type { AlarmListItem } from "@/lib/data";
import { formatDateTime } from "@/lib/format";

export function AlarmHistory({ alarms }: { alarms: AlarmListItem[] }) {
  if (alarms.length === 0) return <p>No alarms recorded.</p>;
  return (
    <ul>
      {alarms.map((alarm) => (
        <li key={alarm.id}>
          <div>
            <strong>{alarm.severity} · {alarm.message}</strong>
            <p>{formatDateTime(alarm.raisedAt)} PKT {alarm.device && `· ${alarm.device}`}</p>
          </div>
          <span data-state={alarm.resolvedAt ? "fresh" : "issue"}>
            {alarm.resolvedAt ? `Resolved ${formatDateTime(alarm.resolvedAt)} PKT` : "Active"}
          </span>
        </li>
      ))}
    </ul>
  );
}
