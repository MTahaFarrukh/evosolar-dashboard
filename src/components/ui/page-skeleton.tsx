export function PageSkeleton({
  variant = "dashboard",
}: {
  variant?: "dashboard" | "detail";
}) {
  if (variant === "detail") {
    return (
      <div
        aria-busy="true"
        aria-label="Loading plant detail"
        className="space-y-6"
      >
        <div>
          <Skeleton className="h-4 w-28" />
          <Skeleton className="mt-5 h-8 w-56" />
          <Skeleton className="mt-3 h-4 w-72 max-w-full" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div
              key={item}
              className="rounded-2xl border border-white/10 bg-navy-900 p-5"
            >
              <Skeleton className="h-3 w-24" />
              <Skeleton className="mt-5 h-8 w-32" />
              <Skeleton className="mt-3 h-3 w-20" />
            </div>
          ))}
        </div>
        <div className="rounded-2xl border border-white/10 bg-navy-900 p-5">
          <Skeleton className="h-4 w-40" />
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="space-y-2">
                <Skeleton className="h-2.5 w-16" />
                <Skeleton className="h-4 w-24" />
              </div>
            ))}
          </div>
        </div>
        <div className="grid gap-6 xl:grid-cols-2">
          {[0, 1].map((item) => (
            <div
              key={item}
              className="rounded-2xl border border-white/10 bg-navy-900 p-5"
            >
              <Skeleton className="h-4 w-40" />
              <Skeleton className="mt-6 h-64 w-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      aria-busy="true"
      aria-label="Loading dashboard"
      className="space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Skeleton className="h-8 w-52" />
          <Skeleton className="mt-3 h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-9 w-28" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="rounded-2xl border border-white/10 bg-navy-900 p-5"
          >
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-5 h-8 w-32" />
            <Skeleton className="mt-3 h-3 w-20" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        {[0, 1].map((item) => (
          <div
            key={item}
            className="rounded-2xl border border-white/10 bg-navy-900 p-5"
          >
            <Skeleton className="h-4 w-44" />
            <div className="mt-5 space-y-4">
              {[0, 1, 2, 3, 4].map((row) => (
                <Skeleton key={row} className="h-10 w-full" />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-white/10 bg-navy-900 p-5">
        <Skeleton className="h-4 w-32" />
        <div className="mt-5 space-y-3">
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-12 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

function Skeleton({ className }: { className: string }) {
  return (
    <div
      aria-hidden
      className={`animate-pulse rounded-lg bg-white/[0.06] motion-reduce:animate-none ${className}`}
    />
  );
}
