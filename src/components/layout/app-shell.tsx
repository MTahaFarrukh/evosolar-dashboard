"use client";

import { usePathname } from "next/navigation";
import { OverviewShell } from "./overview-shell";

type AppShellProps = {
  nav?: { href: string; label: string }[];
  userEmail: string;
  children: React.ReactNode;
};

export function AppShell({ nav, userEmail, children }: AppShellProps) {
  const pathname = usePathname();
  return (
    <OverviewShell email={userEmail} adminNav={nav} pathname={pathname}>
      {children}
    </OverviewShell>
  );
}
