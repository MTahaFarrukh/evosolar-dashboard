import { cn } from "@/lib/utils";

type LogoProps = {
  className?: string;
  withWordmark?: boolean;
};

/**
 * Placeholder EvoSolar mark. Swap the SVG below for the final brand asset.
 */
export function Logo({ className, withWordmark = false }: LogoProps) {
  return (
    <span className="inline-flex items-center gap-3">
      <svg
        viewBox="0 0 64 64"
        role="img"
        aria-label="EvoSolar"
        className={cn("h-9 w-9", className)}
      >
        <defs>
          <linearGradient id="evosolar-gold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fcd34d" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="12" fill="url(#evosolar-gold)" />
        <g
          stroke="url(#evosolar-gold)"
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        >
          <path d="M32 4v8" />
          <path d="M32 52v8" />
          <path d="M4 32h8" />
          <path d="M52 32h8" />
          <path d="M12.2 12.2l5.7 5.7" />
          <path d="M46.1 46.1l5.7 5.7" />
          <path d="M51.8 12.2l-5.7 5.7" />
          <path d="M17.9 46.1l-5.7 5.7" />
        </g>
      </svg>
      {withWordmark ? (
        <span className="text-lg font-semibold tracking-tight text-white">
          Evo<span className="text-solar-400">Solar</span>
        </span>
      ) : null}
    </span>
  );
}
