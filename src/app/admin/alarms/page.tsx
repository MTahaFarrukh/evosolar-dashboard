import Link from "next/link";
import type { AlarmSeverity } from "@prisma/client";
import { Icon } from "@/components/dashboard/icons";
import { requireAdminDataScope } from "@/lib/authz";
import { listAlarms } from "@/lib/data";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Alarms" };

const severities: AlarmSeverity[] = ["CRITICAL", "WARNING", "INFO"];

export default async function AlarmsPage({ searchParams }: {
  searchParams: Promise<{ status?: string; severity?: string }>;
}) {
  const scope = await requireAdminDataScope();
  const params = await searchParams;
  const status = params.status === "all" ? "all" : "active";
  const severity = severities.find((level) => level === String(params.severity).toUpperCase());
  const alarms = await listAlarms(scope, { activeOnly: status === "active", severity, limit: 100 });

  return (
    <>
      <div className="portal-heading">
        <div>
          <h1>Alarms</h1>
          <p>Reported by FusionSolar · Times in PKT</p>
        </div>
      </div>
      <section className="surface alarm-register">
        <form method="get" className="alarm-controls" key={`${status}-${severity}`}>
          <label>Status
            <select name="status" defaultValue={status}>
              <option value="active">Active</option>
              <option value="all">All statuses</option>
            </select>
          </label>
          <label>Severity
            <select name="severity" defaultValue={severity?.toLowerCase() ?? "all"}>
              <option value="all">All severities</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>
          </label>
          <button className="primary" type="submit">Apply filters</button>
          <span>{alarms.length === 100 ? "Latest 100" : alarms.length} {alarms.length === 1 ? "alarm" : "alarms"}</span>
        </form>
        {!alarms.length ? (
          <div className="portal-message">
            <span className="tile-icon"><Icon name="bell" size={24} /></span>
            <h2>No alarms match these filters</h2>
            <Link href="/admin/alarms?status=all">View all reported alarms</Link>
          </div>
        ) : alarms.map((alarm) => (
          <article key={alarm.id}>
            <span className="severity" data-level={alarm.severity}>{alarm.severity.toLowerCase()}</span>
            <div>
              <Link href={`/admin/plants/${alarm.plantId}`}>{alarm.plantName} ↗</Link>
              <p>{alarm.clientName ?? "Unassigned"}</p>
            </div>
            <div>{alarm.message}{alarm.device && <p>{alarm.device}</p>}</div>
            <div>
              <span data-state={alarm.resolvedAt ? "fresh" : "issue"}>
                {alarm.resolvedAt ? `Resolved ${formatDateTime(alarm.resolvedAt)}` : "Active"}
              </span>
              <p>Raised {formatDateTime(alarm.raisedAt)}</p>
            </div>
          </article>
        ))}
      </section>
    </>
  );
}
