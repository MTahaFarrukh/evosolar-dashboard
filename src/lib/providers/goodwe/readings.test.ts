import { describe, expect, it } from "vitest";
import { parseEnergyCounters, parseStationPvPower } from "./readings";
import { ProviderError } from "../types";

describe("GoodWe energy counters", () => {
  it("reads complete observed kWh counters", () => {
    expect(parseEnergyCounters([{ factors: [
      { code: "proPvStatsToday", data: "1.2" },
      { code: "proPvStatsMonth", data: 45 },
      { code: "proPvStatsTotal", data: "1000" },
    ] }])).toEqual({ todayKwh: 1.2, monthKwh: 45, totalKwh: 1000 });
  });
  it("rejects missing or invalid values instead of inventing zero", () => {
    expect(() => parseEnergyCounters([{ factors: [{ code: "proPvStatsToday", data: "" }] }])).toThrow(ProviderError);
    expect(() => parseEnergyCounters({})).toThrow(ProviderError);
  });
});

describe("GoodWe solar power", () => {
  it("keeps real zero PV when a battery powers the load", () => {
    expect(parseStationPvPower({ pSystem: 0, pAc: 5.47, pBat: 5.47 })).toBe(0);
  });

  it("uses reported third-party PV when primary PV is missing", () => {
    expect(parseStationPvPower({ pSystem: null, pThird: "2.3", pAc: 0 })).toBe(2.3);
  });

  it("reports missing PV instead of falling back to inverter AC output", () => {
    expect(parseStationPvPower({ pAc: 5.47, pBat: 5.47 })).toBeNull();
  });
});
