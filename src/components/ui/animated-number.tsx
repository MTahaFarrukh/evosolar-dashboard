"use client";

import { useEffect, useMemo, useState } from "react";
import { animate, useReducedMotion } from "motion/react";

export function AnimatedNumber({
  value,
  decimals = 1,
  suffix = "",
  className,
}: {
  value: number;
  decimals?: number;
  suffix?: string;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  const safeValue = Number.isFinite(value) ? value : 0;
  const [display, setDisplay] = useState(safeValue);
  const formatter = useMemo(
    () =>
      new Intl.NumberFormat("en-US", {
        maximumFractionDigits: decimals,
      }),
    [decimals],
  );

  useEffect(() => {
    if (reduceMotion) {
      setDisplay(safeValue);
      return;
    }

    const controls = animate(0, safeValue, {
      duration: 0.9,
      ease: "easeOut",
      onUpdate: (latest) => setDisplay(latest),
    });

    return () => controls.stop();
  }, [safeValue, reduceMotion]);

  return (
    <span
      className={className}
      aria-label={`${formatter.format(safeValue)}${suffix}`}
    >
      <span aria-hidden>
        {formatter.format(Number.isFinite(display) ? display : 0)}
        {suffix}
      </span>
    </span>
  );
}
