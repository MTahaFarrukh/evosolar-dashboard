"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Icon } from "@/components/dashboard/icons";

import { ThemeSwitch, Wordmark } from "./portal-controls";

const sections = [
  ["overview", "Overview", "overview"],
  ["performance", "Performance", "chart"],
  ["plants", "My plants", "panel"],
] as const;

type ShellProps = {
  email: string;
  children: React.ReactNode;
  pathname: string;
  adminNav?: { href: string; label: string }[];
};

export function OverviewShell({ email, children, pathname, adminNav }: ShellProps) {
  const home = adminNav ? "/admin" : "/dashboard";
  const detail = pathname.startsWith(home + "/plants/");
  const connections = pathname === "/dashboard/connections";
  const overview = pathname === "/dashboard";
  const account = useRef<HTMLDetailsElement>(null);
  const [section, setSection] = useState("overview");

  useEffect(() => {
    function updateSection() {
      setSection(location.hash.slice(1) || "overview");
    }
    function close(event: PointerEvent) {
      if (account.current && !account.current.contains(event.target as Node)) {
        account.current.open = false;
      }
    }
    updateSection();
    window.addEventListener("hashchange", updateSection);
    document.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("hashchange", updateSection);
      document.removeEventListener("pointerdown", close);
    };
  }, []);

  return (
    <div id="overview" className="portal" data-admin={!!adminNav} data-detail={detail || connections}>
      <header className="portal-bar">
        <div className="portal-width">
          <Link className="wordmark" href={home}>
            <Wordmark />
          </Link>
          <nav aria-label="Dashboard">
            {adminNav ? adminNav.map(({ href, label }) => (
              <Link key={href} href={href}
                aria-current={pathname === href || (detail && href === "/admin/plants") ? "page" : undefined}>
                {label}
              </Link>
            )) : <>
            {sections.map(([id, title, icon]) => (
              <a key={id} href={overview ? `#${id}` : `/dashboard#${id}`}
                aria-current={(detail ? id === "plants" : overview && section === id) ? "location" : undefined}>
                <Icon name={icon} />{title}
              </a>
            ))}
            <Link href="/dashboard/connections" aria-current={connections ? "page" : undefined}>Connections</Link>
            </>}
          </nav>
          <div className="portal-tools">
            <ThemeSwitch />
            <a className="icon-button" href={adminNav ? "/admin/alarms" : connections ? "/dashboard#alarms" : "#alarms"} aria-label="View alarms"><Icon name="bell" size={21} /></a>
            <details ref={account} onKeyDown={(event) => {
              if (event.key === "Escape" && account.current) {
                account.current.open = false;
                account.current.querySelector("summary")?.focus();
              }
            }}>
              <summary aria-label={adminNav ? "Administrator account" : "Client account"}>
                <span>{email.slice(0, 2).toUpperCase()}</span><Icon name="down" size={15} />
              </summary>
              <div className="surface"><p>{email}</p><SignOutButton /></div>
            </details>
          </div>
        </div>
      </header>
      <main className="portal-width">{children}</main>
    </div>
  );
}
