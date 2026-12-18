import "dotenv/config";
import cron from "node-cron";
import { isTransientDbError } from "@/lib/db-errors";
import { withDbRetry } from "@/lib/db-retry";
import { prisma } from "@/lib/prisma";
import { runDailyStatsForAllPlants } from "@/lib/sync/daily-stats";
import { purgeExpiredReadings } from "@/lib/sync/retention";
import { processNextVendorJob } from "@/lib/sync/vendor-jobs";
import { syncAllConnections } from "@/lib/sync/sync";

const TIMEZONE = "Asia/Karachi";
let syncRunning = false;
let jobRunning = false;
let jobsRecovered = false;
let scheduledSyncPending = false;
let shuttingDown = false;
let inFlight = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function dbErrorCode(error: unknown): string {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return error instanceof Error ? error.name : "UnknownError";
}

function logDbRetry(job: string): () => void {
  return () =>
    console.log(
      `[worker] database connection dropped during ${job}; retrying once`,
    );
}

function logJobFailure(job: string, error: unknown): void {
  if (isTransientDbError(error)) {
    // PC sleep or an idle pooled connection closed by Supabase. Nothing is
    // wrong with the vendor account, and the next cycle will run normally.
    console.warn(
      `[worker] ${job} skipped: database connection dropped (${dbErrorCode(error)}); will retry on the next cycle`,
    );
    return;
  }
  const name = error instanceof Error ? error.name : "UnknownError";
  console.error(`[worker] ${job} failed (${name})`);
}

function formatOutcome(outcome: {
  status: string;
  label: string;
  platform: string;
  plants: number;
  readings: number;
  alarms: number;
  dailyStats: number;
  error?: string;
}): string {
  const counts = `${outcome.plants} plants, ${outcome.readings} readings, ${outcome.alarms} alarms, ${outcome.dailyStats} daily stats`;
  const error = outcome.error ? ` - ${outcome.error}` : "";
  return `${outcome.status} ${outcome.label} (${outcome.platform}): ${counts}${error}`;
}

async function runSync(trigger: string): Promise<void> {
  if (shuttingDown || syncRunning) return;
  if (jobRunning) {
    scheduledSyncPending = true;
    console.log("[worker] scheduled sync deferred until manual processing finishes");
    return;
  }

  scheduledSyncPending = false;
  syncRunning = true;
  inFlight += 1;
  console.log(`[worker] sync started (${trigger})`);

  try {
    const outcomes = await syncAllConnections();
    for (const outcome of outcomes) {
      console.log(`[worker] ${formatOutcome(outcome)}`);
    }
    if (outcomes.length === 0) {
      console.log("[worker] no connections to sync");
    }
  } catch (error) {
    logJobFailure("sync run", error);
  } finally {
    syncRunning = false;
    inFlight -= 1;
    console.log(`[worker] sync finished (${trigger})`);
  }
}

async function runVendorJobs(): Promise<void> {
  if (syncRunning || jobRunning || shuttingDown) return;
  jobRunning = true;
  inFlight += 1;
  try {
    if (!jobsRecovered) {
      await prisma.vendorJob.updateMany({
        where: { status: "RUNNING" },
        data: { status: "FAILED", message: "Worker restarted during this request. Please retry.", finishedAt: new Date() },
      });
      jobsRecovered = true;
    }
    while (!shuttingDown && !scheduledSyncPending) {
      if (!(await processNextVendorJob())) break;
    }
  } catch (error) {
    logJobFailure("manual request", error);
  } finally {
    jobRunning = false;
    inFlight -= 1;
    if (scheduledSyncPending && !shuttingDown) {
      void runSync("deferred schedule");
    }
  }
}

async function runDailyStats(trigger: string): Promise<void> {
  inFlight += 1;
  try {
    const summary = await withDbRetry(() => runDailyStatsForAllPlants(), {
      onRetry: logDbRetry("daily stats"),
    });
    console.log(
      `[worker] daily stats (${trigger}): ${summary.computed} computed, ${summary.plantsWithoutReadings} without readings`,
    );
  } catch (error) {
    logJobFailure("daily stats", error);
  } finally {
    inFlight -= 1;
  }
}

async function runRetention(trigger: string): Promise<void> {
  inFlight += 1;
  try {
    const result = await withDbRetry(() => purgeExpiredReadings(), {
      onRetry: logDbRetry("retention"),
    });
    console.log(
      `[worker] retention (${trigger}): ${result.deleted} readings older than 60 days removed`,
    );
  } catch (error) {
    logJobFailure("retention", error);
  } finally {
    inFlight -= 1;
  }
}

const syncTask = cron.schedule("*/10 * * * *", () => void runSync("schedule"), {
  name: "evosolar-sync",
  timezone: TIMEZONE,
  noOverlap: true,
});

const dailyStatsTask = cron.schedule(
  "5 0 * * *",
  () => void runDailyStats("midnight"),
  {
    name: "evosolar-daily-stats",
    timezone: TIMEZONE,
    noOverlap: true,
  },
);

const retentionTask = cron.schedule(
  "30 3 * * *",
  () => void runRetention("daily"),
  {
    name: "evosolar-retention",
    timezone: TIMEZONE,
    noOverlap: true,
  },
);

const jobTask = cron.schedule("*/5 * * * * *", () => void runVendorJobs(), {
  name: "evosolar-manual-jobs", timezone: TIMEZONE, noOverlap: true,
});
const tasks = [syncTask, dailyStatsTask, retentionTask, jobTask];

console.log(
  `[worker] started; sync every 10 minutes, daily stats 00:05 ${TIMEZONE}, retention 03:30 ${TIMEZONE}`,
);
console.log(
  process.env.MOCK_PROVIDERS === "true"
    ? "[worker] mock providers enabled; no vendor API calls will be made"
    : "[worker] live providers enabled",
);

void runSync("startup");
void runRetention("startup");

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`[worker] received ${signal}; shutting down`);
  for (const task of tasks) {
    await task.stop();
  }

  const deadline = Date.now() + 30_000;
  while (inFlight > 0 && Date.now() < deadline) {
    await sleep(250);
  }
  if (inFlight > 0) {
    console.warn("[worker] shutdown deadline reached; aborting in-flight jobs");
  }

  await prisma.$disconnect();
  process.exit(0);
}

// A failed database write must never take the worker down. Every job above
// already catches its own errors; this is the last line of defence.
process.on("unhandledRejection", (reason) => {
  logJobFailure("background task", reason);
});

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
