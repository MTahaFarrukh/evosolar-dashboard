import Link from "next/link";
import { AssignClientToPlantForm, UnassignPlantForm } from "@/components/admin/plant-assignment-forms";
import { plantSnapshot } from "@/components/dashboard/overview-data";
import { requireAdminDataScope } from "@/lib/authz";
import { listClients, listPlants } from "@/lib/data";
import { PlantDirectory } from "./plant-directory";

export const metadata = { title: "Plants" };

export default async function AdminPlantsPage() {
  const scope = await requireAdminDataScope();
  const [plants, clients] = await Promise.all([listPlants(scope), listClients(scope)]);
  const options = clients.map(({ id, name }) => ({ id, name }));
  const assigned = plants.filter((plant) => plant.clientId).length;

  const assignments = Object.fromEntries(plants.map((plant) => [
    plant.id,
    plant.clientId ? <UnassignPlantForm plantId={plant.id} /> :
      options.length ? <AssignClientToPlantForm plantId={plant.id} clients={options} /> :
        <Link href="/admin/clients">Create a client</Link>,
  ]));

  return (
    <>
      <div className="portal-heading">
        <div>
          <h1>Plants</h1>
          <p>{assigned} of {plants.length} assigned · Only admins can see unassigned plants.</p>
        </div>
        <Link className="primary" href="/admin/connections">Manage connections</Link>
      </div>
      {plants.length === 0 ? (
        <section className="surface portal-message">
          <h2>No plants synced yet</h2>
          <p>Add a connection and select Sync now to import plants.</p>
        </section>
      ) : (
        <PlantDirectory snapshots={plants.map(plantSnapshot)} initialTime={Date.now()}
          clients={Object.fromEntries(plants.map((plant) => [plant.id, plant.clientName]))}
          codes={Object.fromEntries(plants.map((plant) => [plant.id, plant.externalCode]))}
          assignments={assignments} />
      )}
    </>
  );
}
