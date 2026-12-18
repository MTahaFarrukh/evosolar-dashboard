"use client";

import Link from "next/link";
import { ConnectionHealth, PlantsTable, type Fleet } from "./plants-table";
import { LastUpdate, useReadingClock } from "./live-controls";
import { formatDateTime } from "@/lib/format";
import { Icon } from "./icons";
import { displayPlant, sumAvailable, type OverviewData } from "./overview-data";
import { PlantCard, Reading } from "./plant-card";
import { Performance } from "./performance";

function SolarOutput({ power, count }: { power: number | null; count: number }) {
  return (
    <section className="solar-output" aria-label="Solar output">
      <h2>Current PV output</h2>
      <strong><Reading value={power} unit="kW" /></strong>
      <div className="solar-flow" aria-hidden="true">
        <Icon name="sun" size={25} />
        <svg width="100" height="12">
          <path d="M0 6h100" stroke="currentColor" strokeOpacity=".45" strokeWidth="2" />
          {power !== null && power > 0 && (
            <path className="flow-run" d="M0 6h100" stroke="currentColor" strokeLinecap="round"
              strokeWidth="3" strokeDasharray="4 16" />
          )}
        </svg>
        <Icon name="panel" size={25} />
      </div>
      <p>{count ? `${count} ${count === 1 ? "plant" : "plants"} reporting` : "No current readings"}</p>
    </section>
  );
}

export function DashboardOverview({ data, initialTime, fleet }: {
  data: OverviewData;
  initialTime: number;
  fleet?: Fleet;
}) {
  const now = useReadingClock(initialTime);
  const plants = data.plants.map((plant) => displayPlant(plant, now));
  const reporting = plants.filter((plant) => plant.current !== null);
  const sources = plants.filter((plant) => !plant.reportOnly);
  const latest = sources.reduce<Date | null>((last, plant) =>
    plant.lastReadingAt && (!last || plant.lastReadingAt > last) ? plant.lastReadingAt : last, null);
  const alarms = sumAvailable(plants.map((plant) => plant.alarms));
  const coverage = plants.filter((plant) => plant.alarms !== null).length;
  const todayCount = sources.filter((plant) => plant.today !== null).length;
  const monthCount = sources.filter((plant) => plant.month !== null).length;
  const capacityCount = plants.filter((plant) => plant.capacityKwp !== null).length;
  const metrics = [
    { title: "Generated today", value: sumAvailable(plants.map((p) => p.today)), unit: "kWh", icon: "bolt", count: todayCount },
    { title: "This month", value: sumAvailable(plants.map((p) => p.month)), unit: "kWh", icon: "calendar", count: monthCount },
    { title: "Installed capacity", value: sumAvailable(plants.map((p) => p.capacityKwp)), unit: "kWp", icon: "layers", count: capacityCount },
    { title: "Active alarms", value: alarms, unit: "", icon: "bell", count: coverage },
  ] as const;

  return (
    <>
      <div className="portal-heading">
        <h1>{fleet ? "Fleet overview" : data.clientName}</h1>
        <LastUpdate latest={latest} now={now} />
      </div>
      {plants.length === 0 && fleet ? (
        <>
        <section className="surface portal-message">
          <h2>Your fleet is empty</h2>
          <Link className="primary" href="/admin/connections">Manage connections</Link>
        </section>
        <ConnectionHealth connections={fleet.connections} now={now} />
        </>
      ) : plants.length === 0 ? (
        <section id="plants" className="surface portal-message">
          <h2>No plants assigned yet</h2>
          <p>Your plants will appear here when EvoSolar assigns them to your account.</p>
        </section>
      ) : (
        <>
          <div className="portal-grid">
            <SolarOutput power={sumAvailable(reporting.map((p) => p.current))} count={reporting.length} />
            <div className="metric-grid">
              {metrics.map(({ title, icon, unit, value, count }) => (
                <div key={icon} className="surface metric" data-icon={icon} data-alert={icon === "bell" && !!alarms}>
                  <div><span className="tile-icon"><Icon name={icon} size={19} /></span>{title}</div>
                  <strong><Reading value={value} unit={unit} /></strong>
                  {count < plants.length && (
                    <p>{count ? `${count} of ${plants.length} plants` : "Unavailable"}</p>
                  )}
                  {icon === "bell" && <a href="#alarms" aria-label="View alarm coverage"><Icon name="arrow" size={16} /></a>}
                </div>
              ))}
            </div>
          </div>
          {fleet && <ConnectionHealth connections={fleet.connections} now={now} />}
          <Performance data={data} initialTime={initialTime} />
          {fleet ? (
            <PlantsTable plants={plants} clients={fleet.clients} ranking={data.rankings.yesterday} />
          ) : (
          <section id="plants">
            <h2>My plants <span>{plants.length}</span></h2>
            <div className="plant-grid">
              {plants.map((plant) => <PlantCard key={plant.id} plant={plant} />)}
            </div>
          </section>
          )}
          <section id="alarms" className="surface alarm-panel">
            <div className="analysis-head">
              <h2>Active alarms</h2>
              {fleet && <Link href="/admin/alarms">View all alarms →</Link>}
            </div>
            <p>{coverage ? `FusionSolar · Alarm coverage for ${coverage} of ${plants.length} plants` : "Alarm reporting unavailable"}</p>
            {alarms === 0 && <strong>No active alarms reported</strong>}
            {data.activeAlarms.map((alarm) => (
              <Link key={alarm.id} href={`/${fleet ? "admin" : "dashboard"}/plants/${alarm.plantId}`}>
                <b>{alarm.severity} · {alarm.plantName}{fleet && fleet.clients[alarm.plantId] && ` · ${fleet.clients[alarm.plantId]}`}</b> {alarm.message}
                <span>{formatDateTime(alarm.raisedAt)} PKT</span>
              </Link>
            ))}
            {alarms !== null && alarms > data.activeAlarms.length && <p>Showing the latest {data.activeAlarms.length} alarms. Open each plant for its full history.</p>}
          </section>
        </>
      )}
    </>
  );
}
