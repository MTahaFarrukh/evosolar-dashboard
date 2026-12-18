import { randomInt } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { parseSolisReport, SOLIS_REPORT_CONNECTION_ID } from "@/lib/providers/solis/report";
import { syncConnection } from "@/lib/sync/sync";
import { getPlantDailyStats, listPlants } from "./index";
import { importSolisReport } from "./solis-report";

const header = "Time,Plant ID,Plant Name,Plant Address,PV Capacity(kWp),Yield(kWh),Total Yield(kWh)";
const report = (id: string, energy = 149.2) =>
  `${header}\r\n2026-12-16,${id}\t,"UF, plant","private address",50,${energy},389384\r\n`;

it("uses daily yield, parses quoted CSV, and rejects duplicate or unfinished days", () => {
  const text = report("115237");
  const parsed = parseSolisReport(text, "115237", "2026-12-17");
  expect(parsed.name).toBe("UF, plant");
  expect(parsed.days[0]?.energyKwh).toBe(149.2);
  expect(JSON.stringify(parsed)).not.toContain("private address");
  expect(() => parseSolisReport(text + text.split("\r\n")[1], "115237", "2026-12-17")).toThrow(/duplicate/);
  expect(() => parseSolisReport(text, "115237", "2026-12-16")).toThrow(/completed/);
});

const testUrl = process.env.TEST_DATABASE_URL?.trim();
describe.runIf(Boolean(testUrl))("Solis report persistence", () => {
  const id = String(randomInt(100_000_000, 999_999_999));
  let imported = false;
  afterAll(async () => {
    if (imported) await prisma.plant.deleteMany({ where: { connectionId: SOLIS_REPORT_CONNECTION_ID, externalCode: id } });
    vi.unstubAllEnvs();
  });
  it("reimports by date, excludes unassigned plants from client reads, and skips vendor sync", async () => {
    if (process.env.DATABASE_URL !== testUrl) throw new Error("Dedicated test database required.");
    vi.stubEnv("ENCRYPTION_KEY", "a".repeat(64));
    await importSolisReport(parseSolisReport(report(id), id, "2026-12-17"));
    imported = true;
    await importSolisReport(parseSolisReport(report(id, 150), id, "2026-12-17"));

    const plants = await listPlants({ role: "ADMIN" });
    const plant = plants.find((row) => row.connectionId === SOLIS_REPORT_CONNECTION_ID && row.externalCode === id);
    expect(plant).toBeDefined();
    expect(await getPlantDailyStats({ role: "ADMIN" }, plant!.id)).toEqual([
      { date: "2026-12-16", energyKwh: 150, specificYield: 3 },
    ]);
    expect(await getPlantDailyStats({ role: "CLIENT", clientId: "different-client" }, plant!.id)).toEqual([]);
    expect((await syncConnection(SOLIS_REPORT_CONNECTION_ID, { force: true })).status).toBe("SKIPPED");
  });
});
