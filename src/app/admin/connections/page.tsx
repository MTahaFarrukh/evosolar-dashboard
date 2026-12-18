import { SOLIS_REPORT_CONNECTION_ID } from "@/lib/providers/solis/report";
import { requireAdminDataScope } from "@/lib/authz";
import { listConnections } from "@/lib/data";
import { formatPlatform } from "@/lib/format";
import { Icon } from "@/components/dashboard/icons";
import { ConnectionForm } from "./connection-form";
import { ConnectionActions } from "./connection-actions";

export const metadata = { title: "Connections" };

export default async function ConnectionsPage() {
  const scope = await requireAdminDataScope();
  const connections = await listConnections(scope);
  const initialTime = Date.now();

  return (
    <>
      <div className="portal-heading">
        <div>
          <h1>Connections</h1>
          <p>The worker checks live accounts every ten minutes. Keep it running for manual requests.</p>
        </div>
      </div>
      <div className="management-grid">
        <section className="management-list" aria-label="Connected accounts">
          {!connections.length && (
            <div className="surface portal-message">
              <h2>No connections yet</h2>
              <p>Add an account, then test it and run your first sync.</p>
            </div>
          )}
          {connections.map((connection) => {
            const csv = connection.id === SOLIS_REPORT_CONNECTION_ID;
            return (
              <article className="surface management-card" key={connection.id}>
                <header>
                  <span className="tile-icon"><Icon name={csv ? "report" : "panel"} size={24} /></span>
                  <div>
                    <h2>{connection.label}</h2>
                    <p>{formatPlatform(connection.platform)} · {connection.plantCount} {connection.plantCount === 1 ? "plant" : "plants"}
                      {!csv && connection.region && ` · ${connection.region}`}</p>
                  </div>
                </header>
                {csv ? (
                  <div className="source-state">
                    <span className="status" data-state="csv">CSV only</span>
                    <p>Daily generation from imported reports</p>
                  </div>
                ) : (
                  <ConnectionActions connectionId={connection.id} connectionLabel={connection.label}
                    status={connection.status} lastSyncAt={connection.lastSyncAt} lastError={connection.lastError}
                    initialTime={initialTime} supportsBackfill={connection.platform === "FUSIONSOLAR"} />
                )}
              </article>
            );
          })}
        </section>
        <ConnectionForm />
      </div>
    </>
  );
}
