"use client";

import Link from "next/link";
import { useReducedMotion, motion } from "motion/react";
import { formatPlatform } from "@/lib/format";
import { LastUpdate, useReadingClock } from "@/components/dashboard/live-controls";
import { Icon } from "@/components/dashboard/icons";
import { displayPlant, type OverviewData } from "@/components/dashboard/overview-data";
import { PlantStatus, Reading } from "@/components/dashboard/plant-card";

// Only PV output is measured here. The light trails stop when there is no fresh production.
function ArrayGraphic({ generating }: { generating: boolean }) {
  const reduce = useReducedMotion();
  return (
    <svg aria-hidden="true" className="array-graphic" viewBox="0 0 320 260" fill="none">
      <defs>
        <radialGradient id="sunlight">
          <stop stopColor="#ffbc49" stopOpacity=".48" />
          <stop offset="1" stopColor="#ff9b33" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="glass" x2=".8" y2="1">
          <stop stopColor="#629eda" />
          <stop offset=".55" stopColor="#28599c" />
          <stop offset="1" stopColor="#112d56" />
        </linearGradient>
        <pattern id="cells" width="26" height="21" patternUnits="userSpaceOnUse">
          <rect width="25" height="20" rx="2" stroke="#b0d6ff" strokeWidth=".65" />
          <path d="M8 0v20M17 0v20" stroke="#b0d6ff" strokeWidth=".35" />
        </pattern>
      </defs>
      <circle cx="212" cy="53" r="115" fill="url(#sunlight)" />
      <circle cx="212" cy="53" r="24" fill="#ffd06c" />
      <g stroke="#ffd16d" strokeLinecap="round">
        <g className={generating ? "solar-rays" : undefined} strokeWidth="3">
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M212 13v8" transform={`rotate(${i * 30} 212 53)`} />
          ))}
        </g>
        {generating && [-29, 0, 29].map((offset) => (
          <motion.path key={offset} d="M185 90l-40 52" transform={`translate(${offset} 0)`}
            strokeWidth="2" strokeDasharray="6 14" initial={false}
            animate={{ strokeDashoffset: reduce ? 0 : [0, -20] }}
            transition={reduce ? { duration: 0 } : { repeat: Infinity, duration: 1.2, ease: "linear" }} />
        ))}
      </g>
      <ellipse cx="162" cy="222" rx="118" ry="17" fill="#030d21" opacity=".55" />
      <path d="M79 157v53l26 6m121-44v58l-28-5M79 210l48-36m99 56-55-44" stroke="#7994b1" strokeWidth="5" />
      <g transform="matrix(1 .16 -.52 .91 91 107)">
        <rect width="208" height="84" y="5" fill="#516581" stroke="#7b9abc" strokeWidth="3" />
        <rect width="208" height="84" fill="url(#glass)" stroke="#dbeaff" strokeWidth="3" />
        <rect width="208" height="84" fill="url(#cells)" />
        <path d="M52 0v84m52 0V0m52 0v84M0 42h208" stroke="#d3e7fd" strokeWidth="1.8" />
        <path d="M69 0h52L91 84H39z" fill="white" opacity=".09" />
      </g>
    </svg>
  );
}

type OutputProps = {
  snapshot: OverviewData["plants"][number];
  initialTime: number;
  lifetime: number | null;
  latestReport?: { date: string; energyKwh: number };
  backHref: string;
  backLabel: string;
  connection?: string;
};

export function PlantOutput({ snapshot, initialTime, lifetime, latestReport, backHref, backLabel, connection }: OutputProps) {
  const now = useReadingClock(initialTime);
  const plant = displayPlant(snapshot, now);
  const csv = plant.reportOnly;
  const report = latestReport ? `Latest report · ${latestReport.date}` : "Awaiting first report";
  const metrics = [
    { icon: "bolt", title: "Generated today", value: plant.today, unit: "kWh" },
    { icon: "calendar", title: "This month", value: plant.month, unit: "kWh" },
    { icon: "layers", title: "Installed capacity", value: plant.capacityKwp, unit: "kWp" },
    { icon: "chart", title: "Lifetime energy", value: lifetime, unit: "kWh" },
  ] as const;

  return (
    <>
      <Link href={backHref} className="plant-back">← {backLabel}</Link>
      <div className="portal-heading">
        <div>
          <h1>{plant.name}</h1>
          <div className="plant-meta">
            {formatPlatform(plant.platform)}
            <PlantStatus plant={plant} />
            {connection && <Link href="/admin/connections">{connection}</Link>}
          </div>
        </div>
        <LastUpdate now={now} latest={csv ? null : plant.lastReadingAt} report={csv ? report : undefined} />
      </div>
      {csv ? (
        <section className="solar-output report-output">
          <h2>Latest daily generation</h2>
          <strong><Reading value={latestReport?.energyKwh ?? null} unit="kWh" /></strong>
          <p>Daily CSV reports · Live output unavailable</p>
        </section>
      ) : (
        <div className="portal-grid">
          <section className="solar-output detail-output">
            <ArrayGraphic generating={plant.current !== null && plant.current > 0} />
            <h2>Current PV output</h2>
            <strong><Reading value={plant.current} unit="kW" /></strong>
            <p>{plant.freshness.state === "stale" ? "Reading out of date" :
              plant.current === null ? "Output unavailable" : `Synced ${plant.freshness.ago}`}</p>
          </section>
          <div className="metric-grid">
            {metrics.map(({ icon, title, value, unit }) => (
              <div className="surface metric" key={icon} data-icon={icon}>
                <div><span className="tile-icon"><Icon name={icon} size={19} /></span>{title}</div>
                <strong><Reading value={value} unit={unit} /></strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
