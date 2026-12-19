import { requireClientDataScope } from "@/lib/authz";
import { listPrivateConnections } from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import { getFreshness } from "@/lib/freshness";
import { connectionErrors } from "@/components/dashboard/overview-data";
import { PrivateConnectionForm } from "./connection-form";
import "../../admin/management.css";

export const metadata = { title: "Private connections" };

export default async function PrivateConnectionsPage() {
  const scope = await requireClientDataScope();
  const connections = await listPrivateConnections(scope);

  return (
    <>
      <div className="portal-heading">
        <div>
          <h1>Private connections</h1>
          <p>Plants from these connections are visible only to your client account.</p>
        </div>
      </div>
      <div className="management-grid">
        <section className="management-list" aria-label="Private FusionSolar accounts">
          {!connections.length && <div className="surface portal-message">No private connections yet.</div>}
          {connections.map((connection) => {
            const age = getFreshness(connection.lastSyncAt);
            const error = connection.status === "OK" ? null : connectionErrors[connection.status];
            return (
              <article key={connection.id} className="surface management-card">
                <h2>{connection.label}</h2>
                <div className="source-state">
                  <span className="status" data-state={error ? "issue" : age.state}>
                    {error ?? { none: "Awaiting first sync", fresh: "Healthy", stale: "Stale" }[age.state]}
                  </span>
                  {connection.lastSyncAt && <p>Last attempt {formatDateTime(connection.lastSyncAt)} PKT</p>}
                </div>
                {error && <p className="mt-3">
                  {connection.status === "AUTH_ERROR" ? "The API account could not sign in." :
                    "Check that the API account can see the selected station."}
                </p>}
              </article>
            );
          })}
        </section>
        <PrivateConnectionForm />
      </div>
    </>
  );
}
