"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { formatDateTime } from "@/lib/format";
import { getFreshness } from "@/lib/freshness";
import { Icon } from "./icons";

export function useReadingClock(initialTime: number) {
  const [time, setTime] = useState(initialTime);
  useEffect(() => {
    const timer = setInterval(() => setTime(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return new Date(Math.max(time, initialTime));
}

export function LastUpdate({ latest, now, report }: {
  latest: Date | null;
  now: Date;
  report?: string;
}) {
  const router = useRouter();
  const [pending, refresh] = useTransition();
  const stale = getFreshness(latest, now).state === "stale";
  const message = latest
    ? `${stale ? "Stale · " : ""}Last sync ${formatDateTime(latest)} PKT`
    : report ?? "Awaiting first sync";

  return (
    <div className="update" data-stale={stale}>
      <Icon name={report ? "report" : "clock"} size={16} />
      <span aria-live="polite">{pending ? "Refreshing…" : message}</span>
      <button className="icon-button" aria-label="Refresh dashboard" aria-disabled={pending}
        onClick={() => { if (!pending) refresh(() => router.refresh()); }}>
        <Icon name="refresh" />
      </button>
    </div>
  );
}
