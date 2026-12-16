import { prisma } from "@/lib/prisma";
import { testConnection } from "@/lib/data/admin";
import { syncConnection } from "@/lib/sync/sync";
import { backfillConnectionHistory } from "@/lib/sync/backfill";

// Only the single worker calls this function. A conditional update prevents
// two consumers from executing the same job if the deployment is misconfigured.
export async function processNextVendorJob(): Promise<boolean> {
  const job = await prisma.vendorJob.findFirst({
    where: { status: "PENDING" }, orderBy: { createdAt: "asc" },
  });
  if (!job) return false;
  const claimed = await prisma.vendorJob.updateMany({
    where: { id: job.id, status: "PENDING" },
    data: { status: "RUNNING", startedAt: new Date() },
  });
  if (!claimed.count) return true;
  let ok = false;
  let message = "Action failed. Please retry.";
  try {
    if (job.type === "TEST") {
      const result = await testConnection({ role: "ADMIN" }, job.connectionId);
      ok = result.ok;
      message = result.message;
    } else if (job.type === "SYNC") {
      const result = await syncConnection(job.connectionId, { force: true });
      ok = result.status === "OK";
      message = ok ? `Sync complete: ${result.plants} plants, ${result.readings} readings, ${result.alarms} alarms.` : `Sync failed (${result.status}). Check the connection and retry.`;
    } else {
      const result = await backfillConnectionHistory(job.connectionId);
      ok = result.status === "OK";
      message = ok ? `History imported: ${result.created} new days and ${result.corrected} corrected days.` : `History import failed (${result.status}). Check the connection and retry.`;
    }
  } catch {
    // Avoid storing raw exceptions, which can contain vendor or database secrets.
  }
  await prisma.vendorJob.updateMany({
    where: { id: job.id, status: "RUNNING" },
    data: { status: ok ? "SUCCEEDED" : "FAILED", message, finishedAt: new Date() },
  });
  return true;
}

