import { assignPlantToClientAction } from "@/app/admin/actions";
import { SubmitButton } from "@/components/ui/submit-button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireAdminDataScope } from "@/lib/authz";
import { listClients, listUnassignedPlants } from "@/lib/data";
import { ClientForm } from "./client-form";

export const metadata = {
  title: "Clients",
};

export default async function ClientsPage() {
  const scope = await requireAdminDataScope();
  const [clients, unassignedPlants] = await Promise.all([
    listClients(scope),
    listUnassignedPlants(scope),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Clients
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Client logins can only see plants assigned to their account.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_0.85fr]">
        <section className="space-y-4">
          {clients.length === 0 ? (
            <EmptyState
              title="No clients yet"
              description="Create the first client, then assign plants from this page or the Plants page."
            />
          ) : (
            clients.map((client) => (
              <article
                key={client.id}
                className="rounded-2xl border border-white/10 bg-navy-900 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      {client.name}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {client.userCount} user
                      {client.userCount === 1 ? "" : "s"} ·{" "}
                      {client.plantCount} plant
                      {client.plantCount === 1 ? "" : "s"}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {client.users.map((user) => (
                    <span
                      key={user.id}
                      className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-400"
                    >
                      {user.email}
                    </span>
                  ))}
                  {client.users.length === 0 ? (
                    <span className="text-xs text-amber-300">
                      No login attached
                    </span>
                  ) : null}
                </div>

                <div className="mt-4 border-t border-white/5 pt-4">
                  <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
                    Assigned plants
                  </p>
                  {client.plants.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {client.plants.map((plant) => (
                        <span
                          key={plant.id}
                          className="rounded-md bg-white/5 px-2 py-1 text-[11px] text-slate-300"
                          title={plant.externalCode}
                        >
                          {plant.name}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500">
                      No plants assigned yet.
                    </p>
                  )}
                </div>

                {unassignedPlants.length > 0 ? (
                  <form
                    action={assignPlantToClientAction}
                    className="mt-4 flex flex-col gap-2 border-t border-white/5 pt-4 sm:flex-row sm:items-center"
                  >
                    <input
                      type="hidden"
                      name="clientId"
                      value={client.id}
                    />
                    <select
                      name="plantId"
                      required
                      defaultValue=""
                      className="min-w-0 flex-1 rounded-lg border border-white/10 bg-navy-950/60 px-3 py-2 text-xs text-white focus:border-solar-400/50 focus:outline-none focus:ring-1 focus:ring-solar-400/40"
                    >
                      <option value="" disabled>
                        Choose an unassigned plant...
                      </option>
                      {unassignedPlants.map((plant) => (
                        <option key={plant.id} value={plant.id}>
                          {plant.name} ({plant.externalCode})
                        </option>
                      ))}
                    </select>
                    <SubmitButton variant="secondary" pendingLabel="Assigning...">
                      Assign plant
                    </SubmitButton>
                  </form>
                ) : null}
              </article>
            ))
          )}

          {unassignedPlants.length > 0 ? (
            <p className="text-xs text-slate-500">
              {unassignedPlants.length} plant
              {unassignedPlants.length === 1 ? " is" : "s are"} still
              unassigned. Clients cannot see unassigned plants.
            </p>
          ) : null}
        </section>

        <div>
          <ClientForm />
        </div>
      </div>
    </div>
  );
}
