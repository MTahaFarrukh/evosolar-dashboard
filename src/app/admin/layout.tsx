import "./management.css";
import "../dashboard/overview.css";
import { AppShell } from "@/components/layout/app-shell";
import { requireAdminSession } from "@/lib/session";

const nav = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/plants", label: "Plants" },
  { href: "/admin/alarms", label: "Alarms" },
  { href: "/admin/clients", label: "Clients" },
  { href: "/admin/connections", label: "Connections" },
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
    >
      {children}
    </AppShell>
  );
}
