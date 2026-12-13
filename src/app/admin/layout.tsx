import { AppShell } from "@/components/layout/app-shell";
import { requireAdminSession } from "@/lib/session";

const nav = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/plants", label: "Plants" },
  { href: "/admin/connections", label: "Connections" },
  { href: "/admin/clients", label: "Clients" },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAdminSession();

  return (
    <AppShell
      nav={nav}
      userEmail={session.user.email ?? "admin"}
      roleLabel="Administrator"
    >
      {children}
    </AppShell>
  );
}
