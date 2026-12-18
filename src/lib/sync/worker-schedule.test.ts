import type { EventEmitter } from "node:events";
import { expect, it, vi } from "vitest";

const worker = vi.hoisted(() => ({
  callbacks: new Map<string, () => void>(),
  sync: vi.fn(async () => []),
  job: vi.fn<() => Promise<boolean>>(),
}));

vi.mock("dotenv/config", () => ({}));
vi.mock("node-cron", () => ({
  default: {
    schedule: (expression: string, callback: () => void) => {
      worker.callbacks.set(expression, callback);
      return { stop: vi.fn() };
    },
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { vendorJob: { updateMany: vi.fn(async () => ({ count: 0 })) } },
}));
vi.mock("@/lib/sync/sync", () => ({ syncAllConnections: worker.sync }));
vi.mock("@/lib/sync/vendor-jobs", () => ({ processNextVendorJob: worker.job }));
vi.mock("@/lib/sync/daily-stats", () => ({ runDailyStatsForAllPlants: vi.fn() }));
vi.mock("@/lib/sync/retention", () => ({
  purgeExpiredReadings: vi.fn(async () => ({ deleted: 0 })),
}));

it("syncs at startup and runs a scheduled sync after the active manual job", async () => {
  let finishJob!: (processed: boolean) => void;
  worker.job.mockReturnValueOnce(new Promise((resolve) => { finishJob = resolve; }));
  const signals = ["SIGINT", "SIGTERM", "unhandledRejection"] as const;
  const emitter: EventEmitter = process;
  const listeners = signals.map((signal) => emitter.listeners(signal));
  try {
    await import("../../../worker/index");
    expect(worker.sync).toHaveBeenCalledTimes(1);

    await vi.waitFor(() => {
      worker.callbacks.get("*/5 * * * * *")?.();
      expect(worker.job).toHaveBeenCalledTimes(1);
    });
    worker.callbacks.get("*/10 * * * *")?.();
    expect(worker.sync).toHaveBeenCalledTimes(1);

    finishJob(true);
    await vi.waitFor(() => expect(worker.sync).toHaveBeenCalledTimes(2));
    expect(worker.job).toHaveBeenCalledTimes(1);
  } finally {
    signals.forEach((signal, index) => {
      for (const listener of emitter.listeners(signal)) {
        if (!listeners[index]?.includes(listener)) {
          emitter.removeListener(signal, listener as (...args: unknown[]) => void);
        }
      }
    });
  }
});
