import { z } from "zod";
import { ProviderError } from "../types";

// SEMS+ telecounting fields reported by community captures. Values remain
// unverified for EvoSolar's installation; this module is not enabled live.
const factorSchema = z.object({ code: z.string(), data: z.union([z.string(), z.number(), z.null()]) });
const groupsSchema = z.array(z.object({ factors: z.array(factorSchema) }));

export type GoodWeEnergyCounters = { todayKwh: number; monthKwh: number; totalKwh: number };

export function parseEnergyCounters(data: unknown): GoodWeEnergyCounters {
  const groups = groupsSchema.safeParse(data);
  if (!groups.success) throw new ProviderError("GOODWE", "GoodWe counters have an unexpected format.");
  const values = new Map<string, number>();
  for (const group of groups.data) {
    for (const factor of group.factors) {
      if (factor.data === null || (typeof factor.data === "string" && !factor.data.trim())) continue;
      const value = Number(factor.data);
      if (Number.isFinite(value) && value >= 0) values.set(factor.code, value);
    }
  }
  const todayKwh = values.get("proPvStatsToday");
  const monthKwh = values.get("proPvStatsMonth");
  const totalKwh = values.get("proPvStatsTotal");
  if (todayKwh === undefined || monthKwh === undefined || totalKwh === undefined) {
    const missing = [
      ...(todayKwh === undefined ? ["today"] : []),
      ...(monthKwh === undefined ? ["month"] : []),
      ...(totalKwh === undefined ? ["lifetime"] : []),
    ];
    throw new ProviderError("GOODWE", `GoodWe energy counters are incomplete (missing: ${missing.join(", ")}).`);
  }
  return { todayKwh, monthKwh, totalKwh };
}

// Serial numbers are held only in memory to make per-device requests.
const devicesSchema = z.object({ deviceDetailList: z.array(z.object({
  deviceType: z.string(),
  statusDetailList: z.array(z.object({ snList: z.array(z.string().min(1)) })),
})) });
export function parseInverters(data: unknown): Array<{ serial: string; type: string }> {
  const parsed = devicesSchema.safeParse(data);
  if (!parsed.success) throw new ProviderError("GOODWE", "GoodWe device list has an unexpected format.");
  const devices: Array<{ serial: string; type: string }> = [];
  const seen = new Set<string>();
  for (const group of parsed.data.deviceDetailList) {
    if (group.deviceType !== "INVERTER" && group.deviceType !== "ENERGY_STORAGE_INTEGRATED_CABINET") continue;
    for (const status of group.statusDetailList) for (const serial of status.snList) {
      if (seen.has(serial)) throw new ProviderError("GOODWE", "GoodWe returned duplicate inverters.");
      seen.add(serial);
      devices.push({ serial, type: group.deviceType });
    }
  }
  if (!devices.length) throw new ProviderError("GOODWE", "GoodWe returned no supported inverters.");
  return devices;
}

const optionalPower = z.union([z.number(), z.string(), z.null()]).optional();
const stationPowerSchema = z.object({ pSystem: optionalPower, pThird: optionalPower });

function readPower(value: number | string | null | undefined): number | null {
  if (value == null || (typeof value === "string" && !value.trim())) return null;
  const power = Number(value);
  return Number.isFinite(power) && power >= 0 ? power : null;
}

export function parseStationPvPower(data: unknown): number | null {
  const parsed = stationPowerSchema.safeParse(data);
  if (!parsed.success) throw new ProviderError("GOODWE", "GoodWe power data has an unexpected format.");
  // The AC output (pAc) includes battery discharge on hybrid stations.
  return readPower(parsed.data.pSystem) ?? readPower(parsed.data.pThird);
}
