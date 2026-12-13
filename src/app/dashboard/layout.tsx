import { AppShell } from "@/components/layout/app-shell";
import { requireClientSession } from "@/lib/session";

const nav = [{ href: "/dashboard", label: "My plants" }];

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireClientSession();

  return (
    <AppShell
      nav={nav}
      userEmail={session.user.email ?? "client"}
      roleLabel="Client"
    >
      {children}
    </AppShell>
  );
}
