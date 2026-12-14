"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useReducedMotion } from "motion/react";
import { formatNumber } from "@/lib/format";

export type DailyEnergyPoint = {
  date: string;
  label: string;
  energyKwh: number | null;
  specificYield: number | null;
};

export function DailyEnergyChart({
  points,
}: {
  points: DailyEnergyPoint[];
}) {
  const reduceMotion = useReducedMotion();

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={points}
          margin={{ top: 8, right: 0, bottom: 0, left: -8 }}
          accessibilityLayer
        >
          <CartesianGrid
            stroke="rgba(255,255,255,0.06)"
            vertical={false}
          />
          <XAxis
            dataKey="label"
            tick={{ fill: "#64748b", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            yAxisId="energy"
            tickFormatter={(value) => formatNumber(Number(value))}
            tick={{ fill: "#64748b", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={44}
          />
          <YAxis
            yAxisId="yield"
            orientation="right"
            tickFormatter={(value) => formatNumber(Number(value))}
            tick={{ fill: "#64748b", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={44}
          />
          <Tooltip
            contentStyle={{
              background: "#081120",
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: 10,
              fontSize: 12,
              color: "#e6edf7",
            }}
            formatter={(value, name) => {
              const numeric = Number(value);
              return name === "specificYield"
                ? [
                    `${formatNumber(numeric)} kWh/kWp`,
                    "Specific yield",
                  ]
                : [`${formatNumber(numeric)} kWh`, "Energy"];
            }}
          />
          <Legend
            wrapperStyle={{ fontSize: 11, color: "#94a3b8" }}
            iconType="circle"
            iconSize={8}
          />
          <Bar
            yAxisId="energy"
            dataKey="energyKwh"
            name="Energy"
            fill="#fbbf24"
            fillOpacity={0.72}
            radius={[4, 4, 0, 0]}
            maxBarSize={22}
            isAnimationActive={!reduceMotion}
          />
          <Line
            yAxisId="yield"
            type="monotone"
            dataKey="specificYield"
            name="Specific yield"
            stroke="#38bdf8"
            strokeWidth={2}
            dot={false}
            connectNulls
            isAnimationActive={!reduceMotion}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
