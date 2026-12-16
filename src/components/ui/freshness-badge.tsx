"use client";

import { useEffect, useState } from "react";
import { getFreshness, STALE_AFTER_MINUTES } from "@/lib/freshness";

/**
 * Shows how old the latest data is ("Updated 4 min ago") and flags it as
 * stale after 25 minutes, so old numbers are never mistaken for live ones.
 * Pass the timestamp as an ISO string (it crosses the server/client border).
 * The text refreshes by itself every 30 seconds.
 */
export function FreshnessBadge({
  lastAt,
  label = "Updated",
  staleAfterMinutes = STALE_AFTER_MINUTES,
  title,
}: {
  lastAt: string | null;
  label?: string;
  staleAfterMinutes?: number;
  title?: string;
}) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const freshness = getFreshness(lastAt, now, staleAfterMinutes);

  if (freshness.state === "none") {
    return <span className="text-slate-500">Awaiting first reading</span>;
  }

  if (freshness.state === "stale") {
    return (
      <span
        role="status"
        title={title}
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[11px] font-medium text-amber-300"
      >
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        Stale ·{" "}
        <span suppressHydrationWarning>
          {label} {freshness.ago}
        </span>
      </span>
    );
  }

  return (
    <span title={title} className="inline-flex items-center gap-1.5 text-slate-400">
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
      <span suppressHydrationWarning>
        {label} {freshness.ago}
      </span>
    </span>
  );
}
