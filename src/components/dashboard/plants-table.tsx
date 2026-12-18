"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { ConnectionListItem } from "@/lib/data";
import { formatDateTime, formatKwp, formatPlatform } from "@/lib/format";
import { getFreshness } from "@/lib/freshness";
import { SOLIS_REPORT_CONNECTION_ID } from "@/lib/providers/solis/report";
import type { RankingResult } from "@/lib/ranking";
import { Icon } from "./icons";
import { connectionErrors, type DisplayPlant } from "./overview-data";
import { PlantStatus, Reading } from "./plant-card";

export type Fleet = {
  clients: Record<string, string | null>;
  connections: Pick<ConnectionListItem, "id" | "label" | "platform" | "status" | "lastSyncAt" | "plantCount">[];
};


export function ConnectionHealth({ connections, now }: { connections: Fleet["connections"]; now: Date }) {
  if (!connections.length) return null;
  return (
    <section className="fleet-connections" aria-label="Connection health">
      {connections.map((connection) => {
        const csv = connection.id === SOLIS_REPORT_CONNECTION_ID;
        const age = getFreshness(connection.lastSyncAt, now);
        const error = connection.status !== "OK" ? connectionErrors[connection.status] : null;
        const state = { fresh: "Healthy", stale: "Stale", none: "Waiting" }[age.state];
        return (
          <Link key={connection.id} href="/admin/connections" className="surface source">
            <span className="tile-icon"><Icon name={csv ? "report" : "panel"} size={21} /></span>
            <div>
              <strong>{connection.label}</strong>
              <p title={csv ? undefined : formatDateTime(connection.lastSyncAt)}>
                {formatPlatform(connection.platform)} · {connection.plantCount} {connection.plantCount === 1 ? "plant" : "plants"}
                {!csv && connection.lastSyncAt && ` · ${age.ago}`}
              </p>
            </div>
            <span className="status" data-state={csv ? "csv" : error ? "issue" : age.state}>
              {csv ? "CSV only" : error ?? state}
            </span>
          </Link>
        );
      })}
    </section>
  );
}

export function PlantsTable({ plants, clients, ranking, assignments, codes }: {
  plants: DisplayPlant[];
  clients: Fleet["clients"];
  ranking?: RankingResult;
  assignments?: Record<string, ReactNode>;
  codes?: Record<string, string>;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const ranked = ranking?.ranked.filter((plant) => plant.hasData) ?? [];
  const scores = new Map(ranked.map((plant, index) => [plant.id, {
    yield: plant.specificYield, rank: index + 1,
  }]));
  const visible = plants.filter((plant) => {
    const terms = [plant.name, clients[plant.id], codes?.[plant.id], formatPlatform(plant.platform)].join(" ");
    if (!terms.toLowerCase().includes(query.trim().toLowerCase())) return false;
    if (filter === "unassigned") return !clients[plant.id];
    if (filter === "csv") return plant.reportOnly;
    if (filter === "attention") return !plant.reportOnly && (
      plant.freshness.state !== "fresh" || plant.health === "FAULT" ||
      plant.health === "OFFLINE" || !!plant.alarms
    );
    return true;
  });

  return (
    <section className="surface fleet-table">
      <div className="fleet-controls">
        <h2>Plants ({visible.length})</h2>
        <input type="search" value={query} aria-label="Search plants, clients or platforms"
          placeholder="Search plants or clients" onChange={(event) => setQuery(event.target.value)} />
        <label className="period">
          <select aria-label="Filter plants" value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">All plants</option>
            <option value="attention">Needs attention</option>
            <option value="unassigned">Unassigned</option>
            <option value="csv">CSV only</option>
          </select>
          <Icon name="down" size={15} />
        </label>
        {!assignments && <Link className="primary" href="/admin/plants">Manage plants</Link>}
      </div>
      {visible.length === 0 ? <p className="portal-message">No plants match these filters.</p> : (
        <table>
          <thead>
            <tr>
              <th>Plant / Platform</th><th>Client</th><th>Status</th><th>Output</th>
              <th>Today</th>{ranking && <th>Yesterday · kWh/kWp</th>}<th>Alarms</th>
              {assignments && <th>Assignment</th>}
            </tr>
          </thead>
          <tbody>
            {visible.map((plant) => {
              const score = scores.get(plant.id);
              return (
                <tr key={plant.id}>
                  <th scope="row">
                    <Link href={`/admin/plants/${plant.id}`}>{plant.name} <Icon name="arrow" size={13} /></Link>
                    <p>{formatPlatform(plant.platform)} · {formatKwp(plant.capacityKwp)}</p>
                    {codes && <p className="plant-code">{codes[plant.id]}</p>}
                  </th>
                  <td data-title="Client">{clients[plant.id] ?? "Unassigned"}</td>
                  <td data-title="Status">
                    <div>
                      <PlantStatus plant={plant} />
                      {!plant.reportOnly && plant.lastReadingAt &&
                        <p title={formatDateTime(plant.lastReadingAt)}>{plant.freshness.ago}</p>}
                    </div>
                  </td>
                  <td data-title="Output"><Reading value={plant.current} unit="kW" /></td>
                  <td data-title="Today"><Reading value={plant.today} unit="kWh" /></td>
                  {ranking && <td data-title="Yesterday · kWh/kWp">
                    {score ? `#${score.rank} · ${score.yield.toFixed(2)}` : plant.capacityKwp ? "No data" : "Capacity missing"}
                  </td>}
                  <td data-title="Alarms">{plant.alarms ?? "—"}</td>
                  {assignments && <td className="assignment-cell">{assignments[plant.id]}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
