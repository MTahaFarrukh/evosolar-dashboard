import { cn } from "@/lib/utils";

type StatTone = "solar" | "green" | "blue" | "red";

const tones: Record<StatTone, string> = {
  solar: "from-solar-400/15 via-solar-400/[0.04] to-transparent",
  green: "from-emerald-400/12 via-emerald-400/[0.03] to-transparent",
  blue: "from-sky-400/12 via-sky-400/[0.03] to-transparent",
  red: "from-red-400/12 via-red-400/[0.03] to-transparent",
};

const bars: Record<StatTone, string> = {
  solar: "bg-solar-400",
  green: "bg-emerald-400",
  blue: "bg-sky-400",
  red: "bg-red-400",
};

export function StatCard({
  label,
  value,
  hint,
  tone = "solar",
  delay = 0,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: StatTone;
  delay?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "animate-card-in relative overflow-hidden rounded-2xl border border-white/10 bg-navy-900 p-5",
        className,
      )}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 bg-gradient-to-br",
          tones[tone],
        )}
      />
      <div className="relative">
        <div className="flex items-center gap-2">
          <span
            aria-hidden
            className={cn("h-1.5 w-6 rounded-full", bars[tone])}
          />
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">
            {label}
          </p>
        </div>
        <p className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          {value}
        </p>
        {hint ? (
          <p className="mt-2 text-xs text-slate-400">{hint}</p>
        ) : null}
      </div>
    </div>
  );
}
