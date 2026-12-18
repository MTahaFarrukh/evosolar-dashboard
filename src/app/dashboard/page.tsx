import { overviewData } from "@/components/dashboard/overview-data";
import { DashboardOverview } from "@/components/dashboard/client-overview";
import { requireClientDataScope } from "@/lib/authz";
import { getDashboardData } from "@/lib/data";

export const metadata = { title: "My plants" };

export default async function ClientDashboardPage() {
  const scope = await requireClientDataScope();
  const now = new Date();
  const data = await getDashboardData(scope, { now, alarmLimit: 5 });
  return <DashboardOverview data={overviewData(data)} initialTime={now.getTime()} />;
}
