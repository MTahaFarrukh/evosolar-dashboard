"use client";

import type { PortfolioSummary } from "@/lib/data";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { motion, useReducedMotion } from "motion/react";

const RADIUS = 40;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function LivePowerCard({
  summary,
  delay = 0,
}: {
  summary: PortfolioSummary;
  delay?: number;
}) {
  const reduceMotion = useReducedMotion();
  const ratio =
    summary.totalCapacityKwp > 0
      ? Math.min(Math.max(summary.currentPowerKw / summary.totalCapacityKwp, 0), 1)
      : 0;
  const statusHint = [
    `${summary.onlinePlants} online`,
    ...(summary.faultPlants > 0 ? [`${summary.faultPlants} fault`] : []),
    ...(summary.offlinePlants > 0 ? [`${summary.offlinePlants} offline`] : []),
    ...(summary.unknownPlants > 0
      ? [`${summary.unknownPlants} awaiting data`]
      : []),
  ].join(", ");

  return (
    <div
      className="animate-card-in relative overflow-hidden rounded-2xl border border-white/10 bg-navy-900 p-5"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-emerald-400/12 via-emerald-400/[0.03] to-transparent"
      />
      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              aria-hidden
              className="h-1.5 w-6 rounded-full bg-emerald-400"
            />
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">
              Current output
            </p>
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            <AnimatedNumber value={summary.currentPowerKw} decimals={1} suffix=" kW" />
          </p>
          <p className="mt-2 text-xs text-slate-400">{statusHint}</p>
        </div>

        <div className="relative h-24 w-24 shrink-0">
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            className="h-24 w-24 -rotate-90"
          >
            <defs>
              <linearGradient id="power-gauge" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#34d399" />
                <stop offset="100%" stopColor="#fbbf24" />
              </linearGradient>
            </defs>
            <circle
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              stroke="rgba(255,255,255,0.07)"
              strokeWidth="7"
            />
            <motion.circle
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              stroke="url(#power-gauge)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              initial={
                reduceMotion
                  ? false
                  : { strokeDashoffset: CIRCUMFERENCE }
              }
              animate={{
                strokeDashoffset: CIRCUMFERENCE * (1 - ratio),
              }}
              transition={{ duration: 1, ease: "easeOut" }}
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="animate-slow-spin h-10 w-10 text-solar-300 motion-reduce:animate-none"
            >
              <g
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              >
                <path d="M12 2v2.5" />
                <path d="M12 19.5V22" />
                <path d="M2 12h2.5" />
                <path d="M19.5 12H22" />
                <path d="m4.9 4.9 1.8 1.8" />
                <path d="m17.3 17.3 1.8 1.8" />
                <path d="m19.1 4.9-1.8 1.8" />
                <path d="m6.7 17.3-1.8 1.8" />
              </g>
              <circle cx="12" cy="12" r="4" fill="currentColor" />
            </svg>
          </div>
        </div>
      </div>

      <svg
        aria-hidden
        viewBox="0 0 200 16"
        preserveAspectRatio="none"
        className="relative mt-4 h-4 w-full"
      >
        <path
          d="M0 8h200"
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1.5"
          strokeDasharray="3 7"
        />
        {reduceMotion ? null : (
          <motion.path
            d="M0 8h200"
            fill="none"
            stroke="#34d399"
            strokeOpacity="0.7"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="28 172"
            animate={{ strokeDashoffset: [0, -200] }}
            transition={{
              duration: 3.2,
              repeat: Infinity,
              ease: "linear",
            }}
          />
        )}
      </svg>
    </div>
  );
}
