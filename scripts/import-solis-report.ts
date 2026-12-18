import { readFile } from "node:fs/promises";
import { parseSolisReport, solisReportToday } from "@/lib/providers/solis/report";

async function main() {
  const [file, plantId, mode, ...extra] = process.argv.slice(2);
  if (!file || !plantId || extra.length || (mode !== undefined && mode !== "--apply")) {
    throw new Error('Usage: npx tsx scripts/import-solis-report.ts "path-to-report.csv" <plant-id> [--apply]');
  }
  const fileBytes = await readFile(file);
  const encoding = fileBytes[0] === 0xff && fileBytes[1] === 0xfe ? "utf-16le"
    : fileBytes[0] === 0xfe && fileBytes[1] === 0xff ? "utf-16be" : "utf-8";
  const report = parseSolisReport(new TextDecoder(encoding, { fatal: true }).decode(fileBytes), plantId, solisReportToday());
  console.table(report.days.map(({ date, energyKwh }) => ({
    Date: date.toISOString().slice(0, 10), kWh: energyKwh, kWhPerKWp: energyKwh / report.capacityKwp,
  })));
  if (mode !== "--apply") return;

  await import("dotenv/config");
  const { importSolisReport } = await import("@/lib/data/solis-report");
  const { prisma } = await import("@/lib/prisma");
  try {
    console.log(`Saved ${await importSolisReport(report)} daily Solis rows for plant ${report.plantId}.`);
  } catch {
    throw new Error("Solis import failed. Check the database and existing plant capacity.");
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error && !("code" in error) ? error.message : "Unable to read the Solis report.");
  process.exitCode = 1;
});
