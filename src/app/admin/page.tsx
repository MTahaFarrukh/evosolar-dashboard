import { DashboardOverview } from "@/components/dashboard/client-overview";
import { overviewData } from "@/components/dashboard/overview-data";
import { requireAdminDataScope } from "@/lib/authz";
import { getDashboardData, listConnections } from "@/lib/data";

export const metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  const scope = await requireAdminDataScope();
  const now = new Date();
  const [dashboard, connections] = await Promise.all([
    getDashboardData(scope, { now, alarmLimit: 5 }),
    listConnections(scope),
  ]);

  const fleet = {
    clients: Object.fromEntries(dashboard.plants.map((plant) => [plant.id, plant.clientName])),
    connections: connections.map(({ id, label, platform, status, lastSyncAt, plantCount }) =>
      ({ id, label, platform, status, lastSyncAt, plantCount })),
  };

  return <DashboardOverview data={overviewData(dashboard)} initialTime={now.getTime()} fleet={fleet} />;
}
