import { requireClientSession } from "@/lib/session";

export const metadata = {
  title: "My plants",
};

export default async function ClientDashboardPage() {
  const session = await requireClientSession();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          My plants
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Signed in as {session.user.email}. Your assigned plants will appear
          here.
        </p>
      </div>
      <div className="rounded-2xl border border-white/10 bg-navy-900 p-6">
        <p className="text-sm text-slate-400">
          Live generation and plant health will appear here once syncing is
          enabled.
        </p>
      </div>
    </div>
  );
}
