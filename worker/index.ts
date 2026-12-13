import "dotenv/config";
import cron from "node-cron";
import { prisma } from "@/lib/prisma";
import { runDailyStatsForAllPlants } from "@/lib/sync/daily-stats";
import { purgeExpiredReadings } from "@/lib/sync/retention";
import { syncAllConnections } from "@/lib/sync/sync";

const TIMEZONE = "Asia/Karachi";
let syncRunning = false;
let inFlight = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
  if (syncRunning) {
    console.log(`[worker] sync still running; skipping ${trigger} trigger`);
    return;
  }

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
    const name = error instanceof Error ? error.name : "UnknownError";
    console.error(`[worker] sync run failed (${name})`);
  } finally {
    syncRunning = false;
    inFlight -= 1;
    console.log(`[worker] sync finished (${trigger})`);
  }
}

async function runDailyStats(trigger: string): Promise<void> {
  inFlight += 1;
  try {
    const summary = await runDailyStatsForAllPlants();
    console.log(
      `[worker] daily stats (${trigger}): ${summary.computed} computed, ${summary.plantsWithoutReadings} without readings`,
    );
  } catch (error) {
    const name = error instanceof Error ? error.name : "UnknownError";
    console.error(`[worker] daily stats failed (${name})`);
  } finally {
    inFlight -= 1;
  }
}

async function runRetention(trigger: string): Promise<void> {
  inFlight += 1;
  try {
    const result = await purgeExpiredReadings();
    console.log(
      `[worker] retention (${trigger}): ${result.deleted} readings older than 60 days removed`,
    );
  } catch (error) {
    const name = error instanceof Error ? error.name : "UnknownError";
    console.error(`[worker] retention failed (${name})`);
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

const tasks = [syncTask, dailyStatsTask, retentionTask];

console.log(
  `[worker] started; sync every 10 minutes, daily stats 00:05 ${TIMEZONE}, retention 03:30 ${TIMEZONE}`,
);
console.log(
  process.env.MOCK_PROVIDERS === "true"
    ? "[worker] mock providers enabled; no vendor API calls will be made"
    : "[worker] live providers enabled",
);

void runRetention("startup");

let shuttingDown = false;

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

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
