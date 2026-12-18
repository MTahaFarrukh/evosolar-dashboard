import { prisma } from "@/lib/prisma";
import { encryptJson } from "@/lib/encryption";
import {
  SOLIS_REPORT_CONNECTION_ID,
  SOLIS_REPORT_TIME_ZONE,
  type parseSolisReport,
} from "@/lib/providers/solis/report";

export async function importSolisReport(report: ReturnType<typeof parseSolisReport>) {
  return prisma.$transaction(async (tx) => {
    const connection = await tx.connection.upsert({
      where: { id: SOLIS_REPORT_CONNECTION_ID },
      create: {
        id: SOLIS_REPORT_CONNECTION_ID,
        platform: "SOLIS",
        label: "Solis CSV reports",
        credentialsEnc: encryptJson({}),
      },
      update: {},
      select: { id: true, platform: true },
    });
    if (connection.platform !== "SOLIS") throw new Error("The CSV connection ID is already in use.");

    const plant = await tx.plant.upsert({
      where: { connectionId_externalCode: { connectionId: connection.id, externalCode: report.plantId } },
      create: {
        connectionId: connection.id,
        externalCode: report.plantId,
        name: report.name,
        capacityKwp: report.capacityKwp,
        timezone: SOLIS_REPORT_TIME_ZONE,
      },
      update: {},
      select: { id: true, capacityKwp: true },
    });
    if (plant.capacityKwp !== report.capacityKwp) throw new Error("The report capacity differs from the existing plant capacity.");

    for (const { date, energyKwh } of report.days) {
      const values = { energyKwh, specificYield: energyKwh / report.capacityKwp };
      await tx.dailyStat.upsert({
        where: { plantId_date: { plantId: plant.id, date } },
        create: { plantId: plant.id, date, ...values },
        update: values,
      });
    }
    return report.days.length;
  }, { timeout: 30000 });
}
