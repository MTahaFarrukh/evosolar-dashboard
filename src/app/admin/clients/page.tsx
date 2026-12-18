import Link from "next/link";
import { AssignPlantToClientForm } from "@/components/admin/plant-assignment-forms";
import { Icon } from "@/components/dashboard/icons";
import { requireAdminDataScope } from "@/lib/authz";
import { listClients, listUnassignedPlants } from "@/lib/data";
import { ClientForm } from "./client-form";

export const metadata = { title: "Clients" };

export default async function ClientsPage() {
  const scope = await requireAdminDataScope();
  const [clients, unassigned] = await Promise.all([
    listClients(scope),
    listUnassignedPlants(scope),
  ]);
  const plantOptions = unassigned.map(({ id, name, externalCode }) => ({ id, name, externalCode }));

  return (
    <>
      <div className="portal-heading">
        <div>
          <h1>Clients</h1>
          <p>Each client can see only their assigned plants.</p>
        </div>
        <Link className="outline-action" href="/admin/plants">
          {unassigned.length} unassigned {unassigned.length === 1 ? "plant" : "plants"} <Icon name="arrow" size={15} />
        </Link>
      </div>
      <div className="management-grid">
        <section className="management-list" aria-label="Client accounts">
          {!clients.length && <div className="surface portal-message">Create your first client to assign plants.</div>}
          {clients.map((client) => (
            <article className="surface management-card" key={client.id}>
              <header>
                <span className="initials">{client.name.slice(0, 2).toUpperCase()}</span>
                <div>
                  <h2>{client.name}</h2>
                  <p>{client.userCount} {client.userCount === 1 ? "login" : "logins"} · {client.plantCount} {client.plantCount === 1 ? "plant" : "plants"}</p>
                </div>
              </header>
              <div className="login-list">
                {client.users.map((user) => <span key={user.id}>{user.email}</span>)}
                {!client.users.length && <span>No login attached</span>}
              </div>
              <h3>Assigned plants</h3>
              <div className="plant-links">
                {client.plants.map((plant) => (
                  <Link href={`/admin/plants/${plant.id}`} key={plant.id} title={plant.externalCode}>
                    <Icon name="panel" size={16} /> {plant.name} <Icon name="arrow" size={13} />
                  </Link>
                ))}
                {!client.plants.length && <p>No plants assigned yet.</p>}
              </div>
              {plantOptions.length > 0 && <AssignPlantToClientForm clientId={client.id} plants={plantOptions} />}
            </article>
          ))}
        </section>
        <ClientForm />
      </div>
    </>
  );
}
