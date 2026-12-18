"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { GenerationDay, PeriodRankings } from "@/lib/data";
import type { RankingPeriod } from "@/lib/ranking";
import { formatDateKey, formatKwh, formatNumber } from "@/lib/format";
import { getMonthToDateKeys } from "@/lib/time";
import type { OverviewData } from "./overview-data";
import { Icon } from "./icons";

function Generation({ days, plantCount, initialTime }: {
  days: GenerationDay[];
  plantCount: number;
  initialTime: number;
}) {
  const [period, setPeriod] = useState("week");
  const reduce = useReducedMotion();
  const month = getMonthToDateKeys(new Date(initialTime), "Asia/Karachi");
  const rows = days.slice(period === "week" ? -7 : -month.length);
  const hasData = rows.some((day) => day.energyKwh !== null);
  const partial = rows.some((day) => day.plantCount > 0 && day.plantCount < plantCount);

  return (
    <section className="surface analysis">
      <div className="analysis-head">
        <h2>Energy generation</h2>
        <label className="period">
          <select aria-label="Generation period" value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option value="week">Last 7 days</option>
            <option value="month">Month to date</option>
          </select>
          <Icon name="down" size={15} />
        </label>
      </div>
      <p>Daily energy (kWh){partial && " · Available reports only"}</p>
      {hasData ? (
        <div className="generation-chart">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={rows} margin={{ top: 10, right: 21, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="daily-fill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#ffb11c" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="#ffb11c" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4" />
              <XAxis dataKey="date" tickFormatter={formatDateKey} tickLine={false} axisLine={false}
                tickMargin={11} minTickGap={8} tick={{ fill: "var(--muted)", fontSize: 12 }} />
              <YAxis tickLine={false} axisLine={false} width={44} tickMargin={8}
                tick={{ fill: "var(--muted)", fontSize: 12 }}
                tickFormatter={(value) => value >= 1000 ? formatNumber(value / 1000) + "k" : String(value)} />
              <Tooltip filterNull={false} isAnimationActive={false} cursor={{ stroke: "var(--muted)", strokeDasharray: "4 4" }}
                content={({ active, label }) => {
                  const day = rows.find((row) => row.date === label);
                  if (!active || !day) return null;
                  return (
                    <div className="surface chart-tip">
                      {formatDateKey(day.date)}
                      <strong>{day.energyKwh === null ? "No reports" : formatKwh(day.energyKwh)}</strong>
                      {day.plantCount} of {plantCount} plants
                    </div>
                  );
                }} />
              <Area type="monotone" dataKey="energyKwh" name="Daily energy" unit=" kWh"
                stroke="var(--chart)" strokeWidth={3} fill="url(#daily-fill)"
                dot={{ r: 4, fill: "var(--surface)", strokeWidth: 2.5 }}
                activeDot={{ r: 6 }} isAnimationActive={reduce === false} animationDuration={400} />
            </AreaChart>
          </ResponsiveContainer>
          <table className="sr-only">
            <caption>Daily generation</caption>
            <tbody>{rows.map((day) => (
              <tr key={day.date}>
                <th>{day.date}</th><td>{day.energyKwh === null ? "No reports" : formatKwh(day.energyKwh)}</td>
                <td>{day.plantCount} of {plantCount} plants</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <div className="no-history">No daily reports for this period</div>}
    </section>
  );
}

function Ranking({ rankings }: { rankings: PeriodRankings }) {
  const [period, setPeriod] = useState<RankingPeriod>("yesterday");
  const reduce = useReducedMotion();
  const { ranked, excluded } = rankings[period];
  const results = ranked.filter((plant) => plant.hasData);
  const missing = ranked.filter((plant) => !plant.hasData);
  const best = results[0]?.specificYield ?? 0;
  const daily = period === "last7" || period === "mtd";

  return (
    <section className="surface analysis">
      <div className="analysis-head">
        <h2>Plant ranking</h2>
        <label className="period">
          <select aria-label="Ranking period" value={period}
            onChange={(e) => setPeriod(e.target.value as RankingPeriod)}>
            {Object.values(rankings).map(({ period, periodLabel }) => (
              <option key={period} value={period}>{periodLabel}</option>
            ))}
          </select>
          <Icon name="down" size={15} />
        </label>
      </div>
      <p>{daily ? "Average daily specific yield" : "Specific yield"} (kWh/kWp)</p>
      <div className="ranking" aria-live="polite">
        {results.map((plant, index) => (
          <motion.div className="rank-row" key={plant.id} layout={reduce ? false : "position"}>
            <span>{index + 1}</span>
            <div>
              <div className="rank-label">
                <strong>{plant.name}</strong>
                <b>{plant.specificYield.toFixed(2)}</b>
              </div>
              <div className="track">
                <motion.div initial={false}
                  animate={{ width: best > 0 ? `${100 * plant.specificYield / best}%` : "0%" }}
                  transition={{ duration: reduce ? 0 : 0.35 }} />
              </div>
            </div>
          </motion.div>
        ))}
        {[...missing, ...excluded].map((plant) => (
          <div className="rank-row unranked" key={plant.id}>
            <span>—</span>
            <div className="rank-label">
              <strong>{plant.name}</strong>
              <span>{"reason" in plant ? "Capacity missing" : "No data"}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Performance({ data, initialTime }: { data: OverviewData; initialTime: number }) {
  return (
    <div id="performance" className="portal-grid">
      <Generation days={data.generation} plantCount={data.plants.length} initialTime={initialTime} />
      <Ranking rankings={data.rankings} />
    </div>
  );
}
