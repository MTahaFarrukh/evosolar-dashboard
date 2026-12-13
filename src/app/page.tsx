import { Logo } from "@/components/brand/logo";

export default function HomePage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-6">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(245,158,11,0.12),_transparent_55%)]"
      />
      <div className="relative flex flex-col items-center gap-6 text-center">
        <Logo className="h-16 w-16" />
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            EvoSolar Dashboard
          </h1>
          <p className="max-w-md text-sm text-slate-400 sm:text-base">
            Solar monitoring for every plant you install. Setup in progress.
          </p>
        </div>
      </div>
    </main>
  );
}
