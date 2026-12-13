import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { syncAllConnections } from "@/lib/sync/sync";

async function main(): Promise<void> {
  const outcomes = await syncAllConnections({ force: true });

  if (outcomes.length === 0) {
    console.log("No connections found. Add one in the admin dashboard first.");
    return;
  }

  for (const outcome of outcomes) {
    const counts = `${outcome.plants} plants, ${outcome.readings} readings, ${outcome.alarms} alarms, ${outcome.dailyStats} daily stats`;
    console.log(
      `${outcome.status} ${outcome.label} (${outcome.platform}): ${counts}${
        outcome.error ? ` - ${outcome.error}` : ""
      }`,
    );
  }

  const failed = outcomes.some(
    (outcome) =>
      outcome.status === "ERROR" ||
      outcome.status === "AUTH_ERROR" ||
      outcome.status === "RATE_LIMITED",
  );

  if (failed) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    const name = error instanceof Error ? error.name : "UnknownError";
    console.error(`Sync failed (${name})`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
