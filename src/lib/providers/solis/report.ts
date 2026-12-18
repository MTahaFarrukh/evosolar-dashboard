import { getLocalDateKey, getLocalDateParts } from "@/lib/time";

export const SOLIS_REPORT_CONNECTION_ID = "solis-csv-import";
export const SOLIS_REPORT_TIME_ZONE = "Asia/Karachi";

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))([,]|\r?\n|$)/y;
  let row: string[] = [];
  text = text.replace(/^\uFEFF/, "");
  while (field.lastIndex < text.length) {
    const match = field.exec(text);
    if (!match) throw new Error("Invalid CSV quoting.");
    row.push((match[1]?.replace(/""/g, '"') ?? match[2] ?? "").trim());
    if (match[3] !== ",") {
      if (row.some(Boolean)) rows.push(row);
      row = [];
    }
  }
  if (row.length) throw new Error("Incomplete CSV row.");
  return rows;
}

export function parseSolisReport(text: string, plantId: string, today: string) {
  const [header, ...rows] = parseCsv(text);
  const fields = ["Plant ID", "Plant Name", "Time", "PV Capacity(kWp)", "Yield(kWh)"];
  const indexes = fields.map((name) => header?.indexOf(name) ?? -1);
  if (indexes.some((index) => index < 0)) throw new Error("Required Solis daily report columns are missing.");
  if (!/^\d+$/.test(plantId)) throw new Error("Enter a numeric Solis plant ID.");

  let name: string | undefined;
  let capacityKwp: number | undefined;
  const dailyByDate = new Map<string, { date: Date; energyKwh: number }>();
  for (const row of rows) {
    const [id, rowName, day, capacity, energy] = indexes.map((index) => row[index] ?? "");
    if (id !== plantId) continue;
    const date = new Date(`${day}T00:00:00.000Z`);
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
        !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day || day >= today) {
      throw new Error("Expected one calendar date per row for a completed Karachi day.");
    }
    const kWp = Number(capacity);
    const energyKwh = Number(energy);
    if (!rowName || !capacity || !energy || !Number.isFinite(kWp) || kWp <= 0 ||
        !Number.isFinite(energyKwh) || energyKwh < 0) {
      throw new Error("A matching row has invalid plant capacity or daily generation.");
    }
    if (capacityKwp !== undefined && kWp !== capacityKwp) throw new Error("PV capacity changes within the report.");
    if (dailyByDate.has(day)) throw new Error("The report contains duplicate daily rows for this plant.");
    name = rowName;
    capacityKwp = kWp;
    dailyByDate.set(day, { date, energyKwh });
  }
  if (!name || capacityKwp === undefined) throw new Error("No daily rows found for that plant ID.");
  return { plantId, name, capacityKwp, days: [...dailyByDate.values()].sort((a,b) => a.date.getTime() - b.date.getTime()) };
}

export function solisReportToday(now = new Date()) {
  return getLocalDateKey(getLocalDateParts(now, SOLIS_REPORT_TIME_ZONE));
}
