"use client";

import { useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useReducedMotion } from "motion/react";
import { formatKwh, formatNumber, formatSpecificYield } from "@/lib/format";

export type DailyEnergyPoint = {
  date: string;
  label: string;
  energyKwh: number | null;
  specificYield: number | null;
};

export function DailyEnergyChart({ points }: { points: DailyEnergyPoint[] }) {
  const [period, setPeriod] = useState(30);
  const reduce = useReducedMotion();
  const days = points.slice(-period);
  const hasData = days.some((day) => day.energyKwh !== null);
  const hasYield = days.some((day) => day.specificYield !== null);
  const tick = { fill: "var(--muted)", fontSize: 11 };

  return (
    <section className="surface analysis">
      <div className="analysis-head">
        <h2>Daily history</h2>
        <div className="day-controls" role="group" aria-label="Daily history period">
          {[7, 30].map((count) => (
            <button key={count} aria-pressed={period === count} onClick={() => setPeriod(count)}>
              {count} days
            </button>
          ))}
        </div>
      </div>
      <p className="chart-key">
        <span>Energy (kWh)</span>
        {hasYield && <span>Specific yield (kWh/kWp)</span>}
      </p>
      {!hasData ? <div className="no-history">No reports in the last {period} completed days</div> : (
        <div className="detail-chart">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={days} margin={{ top: 12, right: 6, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="var(--line)" strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} minTickGap={16} />
              <YAxis yAxisId="energy" tickFormatter={formatNumber} tick={tick}
                axisLine={false} tickLine={false} width={38} />
              {hasYield && <YAxis yAxisId="yield" orientation="right" tickFormatter={formatNumber}
                tick={tick} axisLine={false} tickLine={false} width={32} />}
              <Tooltip filterNull={false} isAnimationActive={false} cursor={{ fill: "var(--soft)" }}
                content={({ active, label }) => {
                  const point = days.find((day) => day.label === label);
                  if (!active || !point) return null;
                  return (
                    <div className="surface chart-tip">
                      {point.label}
                      <strong>{point.energyKwh === null ? "No report" : formatKwh(point.energyKwh)}</strong>
                      {point.specificYield !== null && formatSpecificYield(point.specificYield)}
                    </div>
                  );
                }} />
              <Bar yAxisId="energy" dataKey="energyKwh" name="Energy" unit=" kWh" fill="var(--accent)"
                maxBarSize={32} radius={[4, 4, 0, 0]} isAnimationActive={reduce === false} animationDuration={460} />
              {hasYield && <Line yAxisId="yield" type="monotone" dataKey="specificYield" name="Specific yield"
                unit=" kWh/kWp" stroke="var(--blue)" strokeWidth={2.5} dot={{ r: 2.5, fill: "var(--surface)" }}
                isAnimationActive={reduce === false} animationDuration={520} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
