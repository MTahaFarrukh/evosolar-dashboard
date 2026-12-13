import { requireAdminSession } from "@/lib/session";

export const metadata = {
  title: "Overview",
};

export default async function AdminOverviewPage() {
  const session = await requireAdminSession();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Overview
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Signed in as {session.user.email}. Fleet monitoring is being set up.
        </p>
      </div>
      <div className="rounded-2xl border border-white/10 bg-navy-900 p-6">
        <p className="text-sm text-slate-400">
          Connections, plants and live metrics will appear here.
        </p>
      </div>
    </div>
  );
}
