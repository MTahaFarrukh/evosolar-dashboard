import { z } from "zod";
import { NotImplementedError, ProviderAuthError, ProviderError, type NormalizedAlarm, type NormalizedPlant, type NormalizedReading, type ProviderAdapter } from "../types";
import { getGoodWeMonitoringData, listGoodWeStations } from "./client";
import { parseEnergyCounters, parseInverters, parseStationPvPower } from "./readings";
import { loginGoodWe, type FetchLike, type GoodWeWebSession } from "./session";

const credentialsSchema = z.object({ userName: z.string().trim().min(1), password: z.string().min(1) });

/** Experimental: not connected to the provider factory until data is verified. */
export class GoodWeAdapter implements ProviderAdapter {
  readonly supportsAlarms = false;
  private session: GoodWeWebSession | null = null;
  constructor(private readonly credentials?: unknown, private readonly fetchImpl: FetchLike = globalThis.fetch) {}

  async listPlants(): Promise<NormalizedPlant[]> {
    const credentials = credentialsSchema.safeParse(this.credentials);
    if (!credentials.success) throw new ProviderAuthError("GOODWE", "GoodWe credentials are invalid.");
    this.session ??= await loginGoodWe(credentials.data.userName, credentials.data.password, this.fetchImpl);
    return listGoodWeStations(this.session, this.fetchImpl);
  }

  async getRealtime(codes: string[]): Promise<NormalizedReading[]> {
    if (!this.session) throw new ProviderAuthError("GOODWE", "GoodWe session is unavailable.");
    const readings: NormalizedReading[] = [];
    for (const code of codes) {
      const station = encodeURIComponent(code);
      const deviceData = await getGoodWeMonitoringData(this.session, `/sems-plant/api/stations/device/all-status?stationId=${station}`, this.fetchImpl);
      const devices = parseInverters(deviceData);
      const totals = { todayKwh: 0, monthKwh: 0, totalKwh: 0 };
      for (const device of devices) {
        const serial = encodeURIComponent(device.serial);
        const counterGroups: unknown[] = [];
        // SEMS+ returns the selected period alongside the real-time group.
        for (const period of ["today", "month", "lifetime"]) {
          const query = new URLSearchParams({ deviceType: device.type, pwId: code });
          query.append("groups", "telecounting_real");
          query.append("groups", `telecounting_${period}`);
          const data = await getGoodWeMonitoringData(
            this.session,
            `/sems-plant/api/equipments/${serial}/telecounting?${query}`,
            this.fetchImpl,
          );
          if (!Array.isArray(data)) {
            throw new ProviderError("GOODWE", "GoodWe counters have an unexpected format.");
          }
          counterGroups.push(...data);
        }
        const counters = parseEnergyCounters(counterGroups);
        totals.todayKwh += counters.todayKwh;
        totals.monthKwh += counters.monthKwh;
        totals.totalKwh += counters.totalKwh;
      }
      const flow = await getGoodWeMonitoringData(this.session, `/sems-plant/api/stations/flow?stationId=${station}`, this.fetchImpl);
      readings.push({ externalCode: code, ts: new Date(), energyTodayKwh: totals.todayKwh, energyMonthKwh: totals.monthKwh, energyTotalKwh: totals.totalKwh, powerKw: parseStationPvPower(flow), health: "UNKNOWN", raw: {} });
    }
    return readings;
  }

  async getAlarms(_codes: string[], _from: Date, _to: Date): Promise<NormalizedAlarm[]> {
    throw new NotImplementedError("GoodWe alarms");
  }
}
