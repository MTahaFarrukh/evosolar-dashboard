"use client";

import { useFormStatus } from "react-dom";
import { cn } from "@/lib/utils";

export function SubmitButton({
  children,
  pendingLabel = "Working...",
  className,
  variant = "primary",
}: {
  children: React.ReactNode;
  pendingLabel?: string;
  className?: string;
  variant?: "primary" | "secondary" | "danger";
}) {
  const { pending } = useFormStatus();

  const variants = {
    primary:
      "bg-solar-400 text-navy-950 hover:bg-solar-300 disabled:bg-solar-400/50",
    secondary:
      "border border-white/10 bg-white/5 text-slate-200 hover:border-white/20 hover:text-white disabled:text-slate-500",
    danger:
      "border border-red-400/20 bg-red-400/5 text-red-300 hover:bg-red-400/10 disabled:text-red-300/50",
  };

  return (
    <button
      type="submit"
      disabled={pending}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-solar-400/60 disabled:cursor-not-allowed",
        variants[variant],
        className,
      )}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
