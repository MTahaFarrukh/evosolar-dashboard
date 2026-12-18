"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useReducedMotion } from "motion/react";
import { formatNumber } from "@/lib/format";

export type PowerCurvePoint = {
  ts: number;
  powerKw: number | null;
};

const timeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Karachi",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function formatTime(value: number): string {
  return timeFormatter.format(new Date(value));
}

export function PowerCurveChart({
  points,
}: {
  points: PowerCurvePoint[];
}) {
  const reduceMotion = useReducedMotion();
  const timestamps = points.map((point) => point.ts);
  const min = Math.min(...timestamps);
  const max = Math.max(...timestamps);
  const domain: [number, number] =
    min === max ? [min - 30 * 60 * 1000, max + 30 * 60 * 1000] : [min, max];

  return (
    <div className="detail-chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={points}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          accessibilityLayer
        >
          <defs>
            <linearGradient id="power-curve-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity={0.34} />
              <stop offset="100%" stopColor="#fbbf24" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            stroke="var(--line)" strokeDasharray="4 4"
            vertical={false}
          />
          <XAxis
            dataKey="ts"
            type="number"
            scale="time"
            domain={domain}
            tickFormatter={(value) => formatTime(Number(value))}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={36}
          />
          <YAxis
            tickFormatter={(value) => formatNumber(Number(value))}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={40}
          />
          <Tooltip
            contentStyle={{
              background: "var(--surface)",
              border: "1px solid var(--line)",
              borderRadius: 10,
              fontSize: 12,
              color: "var(--ink)",
            }}
            itemStyle={{ color: "var(--ink)" }}
            isAnimationActive={false}
            labelFormatter={(value) => formatTime(Number(value))}
            formatter={(value) => [
              `${formatNumber(Number(value))} kW`,
              "Power",
            ]}
          />
          <Area
            type="monotone"
            dataKey="powerKw"
            stroke="var(--chart)"
            strokeWidth={2}
            fill="url(#power-curve-fill)"
            dot={points.length < 25 ? { r: 3, fill: "var(--surface)" } : false}
            activeDot={{ r: 4, fill: "#fbbf24", stroke: "var(--surface)" }}
            isAnimationActive={reduceMotion === false} animationDuration={550}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
