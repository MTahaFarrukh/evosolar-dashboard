import "./overview.css";
import { AppShell } from "@/components/layout/app-shell";
import { requireClientSession } from "@/lib/session";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireClientSession();

  return (
    <AppShell
      userEmail={session.user.email ?? "client"}
    >
      {children}
    </AppShell>
  );
}
