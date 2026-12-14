import Link from "next/link";
import {
  assignPlantToClientAction,
  unassignPlantAction,
} from "@/app/admin/actions";
import { EmptyState } from "@/components/ui/empty-state";
import { HealthBadge } from "@/components/ui/status-badges";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireAdminDataScope } from "@/lib/authz";
import { listClients, listPlants } from "@/lib/data";
import {
  formatDateTime,
  formatKwh,
  formatKwp,
  formatKw,
} from "@/lib/format";

export const metadata = {
  title: "Plants",
};

export default async function AdminPlantsPage() {
  const scope = await requireAdminDataScope();
  const [plants, clients] = await Promise.all([
    listPlants(scope),
    listClients(scope),
  ]);

  const assigned = plants.filter((plant) => plant.clientId).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Plants
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {plants.length} plants, {assigned} assigned to clients. Unassigned
            plants are only visible to admins.
          </p>
        </div>
        <Link
          href="/admin/connections"
          className="rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-white/20 hover:text-white"
        >
          Manage connections
        </Link>
      </div>

      {plants.length === 0 ? (
        <EmptyState
          title="No plants synced yet"
          description="Add a connection and run Sync now. Plants are created automatically from the vendor account."
          action={
            <Link
              href="/admin/connections"
              className="inline-flex rounded-lg bg-solar-400 px-3.5 py-2 text-xs font-semibold text-navy-950 transition-colors hover:bg-solar-300"
            >
              Add a connection
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-navy-900">
          <div className="overflow-x-auto">
            <table className="min-w-[980px] w-full text-left text-sm">
              <thead className="border-b border-white/10 bg-white/[0.02] text-[10px] uppercase tracking-[0.12em] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Plant</th>
                  <th className="px-4 py-3 font-medium">Client</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Capacity</th>
                  <th className="px-4 py-3 text-right font-medium">Power</th>
                  <th className="px-4 py-3 text-right font-medium">Today</th>
                  <th className="px-4 py-3 text-right font-medium">Alarms</th>
                  <th className="px-4 py-3 font-medium">Last reading</th>
                  <th className="px-4 py-3 font-medium">Assignment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {plants.map((plant) => (
                  <tr key={plant.id} className="align-top">
                    <td className="px-4 py-4">
                      <Link
                        href={`/admin/plants/${plant.id}`}
                        className="font-medium text-slate-200 transition-colors hover:text-solar-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-solar-400/60"
                      >
                        {plant.name}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {plant.externalCode}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-xs">
                      {plant.clientName ? (
                        <span className="text-slate-300">
                          {plant.clientName}
                        </span>
                      ) : (
                        <span className="text-amber-300">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <HealthBadge health={plant.health} />
                    </td>
                    <td className="px-4 py-4 text-right text-xs text-slate-300">
                      {formatKwp(plant.capacityKwp)}
                    </td>
                    <td className="px-4 py-4 text-right text-xs text-slate-300">
                      {formatKw(plant.powerKw)}
                    </td>
                    <td className="px-4 py-4 text-right text-xs text-slate-300">
                      {formatKwh(plant.energyTodayKwh)}
                    </td>
                    <td className="px-4 py-4 text-right text-xs">
                      <span
                        className={
                          plant.activeAlarms > 0
                            ? "font-medium text-red-300"
                            : "text-slate-500"
                        }
                      >
                        {plant.activeAlarms}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-400">
                      {plant.lastReadingAt
                        ? formatDateTime(plant.lastReadingAt)
                        : "Awaiting sync"}
                    </td>
                    <td className="px-4 py-4">
                      {plant.clientId ? (
                        <form action={unassignPlantAction}>
                          <input
                            type="hidden"
                            name="plantId"
                            value={plant.id}
                          />
                          <SubmitButton
                            variant="secondary"
                            pendingLabel="Removing..."
                          >
                            Unassign
                          </SubmitButton>
                        </form>
                      ) : (
                        <form
                          action={assignPlantToClientAction}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="hidden"
                            name="plantId"
                            value={plant.id}
                          />
                          <select
                            name="clientId"
                            required
                            defaultValue=""
                            className="max-w-40 rounded-lg border border-white/10 bg-navy-950/60 px-2.5 py-1.5 text-xs text-white focus:border-solar-400/50 focus:outline-none focus:ring-1 focus:ring-solar-400/40"
                          >
                            <option value="" disabled>
                              Select client
                            </option>
                            {clients.map((client) => (
                              <option key={client.id} value={client.id}>
                                {client.name}
                              </option>
                            ))}
                          </select>
                          <SubmitButton
                            variant="secondary"
                            pendingLabel="Assigning..."
                          >
                            Assign
                          </SubmitButton>
                        </form>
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
