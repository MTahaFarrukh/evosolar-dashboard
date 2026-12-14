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
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={points}
          margin={{ top: 8, right: 8, bottom: 0, left: -8 }}
          accessibilityLayer
        >
          <defs>
            <linearGradient id="power-curve-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity={0.34} />
              <stop offset="100%" stopColor="#fbbf24" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            stroke="rgba(255,255,255,0.06)"
            vertical={false}
          />
          <XAxis
            dataKey="ts"
            type="number"
            scale="time"
            domain={domain}
            tickFormatter={(value) => formatTime(Number(value))}
            tick={{ fill: "#64748b", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={36}
          />
          <YAxis
            tickFormatter={(value) => formatNumber(Number(value))}
            tick={{ fill: "#64748b", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={48}
            label={{
              value: "kW",
              angle: -90,
              position: "insideLeft",
              fill: "#64748b",
              fontSize: 11,
            }}
          />
          <Tooltip
            contentStyle={{
              background: "#081120",
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: 10,
              fontSize: 12,
              color: "#e6edf7",
            }}
            labelFormatter={(value) => formatTime(Number(value))}
            formatter={(value) => [
              `${formatNumber(Number(value))} kW`,
              "Power",
            ]}
          />
          <Area
            type="monotone"
            dataKey="powerKw"
            stroke="#fbbf24"
            strokeWidth={2}
            fill="url(#power-curve-fill)"
            connectNulls
            dot={false}
            activeDot={{ r: 4, fill: "#fbbf24", stroke: "#081120" }}
            isAnimationActive={!reduceMotion}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
