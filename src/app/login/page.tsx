import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function LoginPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-20%,_rgba(245,158,11,0.18),_transparent_60%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-40 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-solar-500/5 blur-3xl"
      />

      <div className="relative w-full max-w-md">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <Logo className="h-12 w-12" />
          <div>
            <p className="text-xl font-semibold tracking-tight text-white">
              Evo<span className="text-solar-400">Solar</span>
            </p>
            <p className="mt-1 text-xs uppercase tracking-[0.2em] text-slate-500">
              Plant Monitoring
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-navy-900/80 p-6 shadow-2xl shadow-black/20 backdrop-blur sm:p-8">
          <div className="mb-6 space-y-1.5">
            <h1 className="text-xl font-semibold text-white">Welcome back</h1>
            <p className="text-sm text-slate-400">
              Sign in to view live generation and plant health.
            </p>
          </div>
          <LoginForm />
        </div>

        <p className="mt-6 text-center text-xs text-slate-600">
          EvoSolar &middot; Monitoring your solar, every day.
        </p>
      </div>
    </main>
  );
}
