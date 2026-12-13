import { describe, expect, it } from "vitest";
import { rankPlants, type RankingPlantInput } from "./ranking";

const NOW = new Date("2026-06-15T10:00:00.000Z");

function stat(date: string, energyKwh: number) {
  return { date: new Date(`${date}T00:00:00.000Z`), energyKwh };
}

function plant(
  overrides: Partial<RankingPlantInput> & Pick<RankingPlantInput, "id">,
): RankingPlantInput {
  return {
    name: overrides.id,
    capacityKwp: 10,
    dailyStats: [],
    lifetimeEnergyKwh: 0,
    ...overrides,
  };
}

describe("rankPlants", () => {
  it("ranks by specific yield, not raw kWh", () => {
    const result = rankPlants(
      [
        plant({
          id: "big",
          capacityKwp: 100,
          dailyStats: [stat("2026-06-14", 1000)],
        }),
        plant({
          id: "small",
          capacityKwp: 5,
          dailyStats: [stat("2026-06-14", 100)],
        }),
      ],
      "yesterday",
      { now: NOW },
    );

    expect(result.ranked.map((p) => p.id)).toEqual(["small", "big"]);
    expect(result.ranked[0]?.specificYield).toBe(20);
    expect(result.ranked[1]?.specificYield).toBe(10);
  });

  it("does not rank today's partial data", () => {
    const result = rankPlants(
      [
        plant({
          id: "a",
          capacityKwp: 10,
          dailyStats: [
            stat("2026-06-14", 20),
            stat("2026-06-15", 10_000),
          ],
        }),
      ],
      "yesterday",
      { now: NOW },
    );

    expect(result.ranked[0]?.energyKwh).toBe(20);
    expect(result.ranked[0]?.specificYield).toBe(2);
  });

  it("averages per completed day for last 7 days", () => {
    const dailyStats = Array.from({ length: 7 }, (_, index) =>
      stat(`2026-06-${String(8 + index).padStart(2, "0")}`, 14),
    );

    const result = rankPlants(
      [
        plant({
          id: "seven-days",
          capacityKwp: 5,
          dailyStats,
        }),
      ],
      "last7",
      { now: NOW },
    );

    expect(result.ranked[0]?.energyKwh).toBe(98);
    expect(result.ranked[0]?.days).toBe(7);
    expect(result.ranked[0]?.specificYield).toBeCloseTo(2.8);
  });

  it("averages month-to-date using completed days only", () => {
    const stats = Array.from({ length: 14 }, (_, index) =>
      stat(`2026-06-${String(index + 1).padStart(2, "0")}`, 100),
    );
    stats.push(stat("2026-06-15", 5000));

    const result = rankPlants(
      [plant({ id: "mtd", capacityKwp: 100, dailyStats: stats })],
      "mtd",
      { now: NOW },
    );

    expect(result.ranked[0]?.days).toBe(14);
    expect(result.ranked[0]?.energyKwh).toBe(1400);
    expect(result.ranked[0]?.specificYield).toBe(1);
  });

  it("uses lifetime total over capacity for lifetime ranking", () => {
    const result = rankPlants(
      [
        plant({ id: "a", capacityKwp: 100, lifetimeEnergyKwh: 400_000 }),
        plant({ id: "b", capacityKwp: 5, lifetimeEnergyKwh: 50_000 }),
      ],
      "lifetime",
      { now: NOW },
    );

    expect(result.ranked.map((p) => p.id)).toEqual(["b", "a"]);
    expect(result.ranked[0]?.specificYield).toBe(10_000);
    expect(result.ranked[0]?.days).toBeNull();
  });

  it("excludes plants with zero or missing capacity and flags them", () => {
    const result = rankPlants(
      [
        plant({ id: "ok", capacityKwp: 10 }),
        plant({ id: "zero", capacityKwp: 0 }),
        plant({ id: "null", capacityKwp: null }),
      ],
      "yesterday",
      { now: NOW },
    );

    expect(result.ranked.map((p) => p.id)).toEqual(["ok"]);
    expect(result.excluded).toEqual([
      { id: "zero", name: "zero", capacityKwp: 0, reason: "capacity_missing" },
      {
        id: "null",
        name: "null",
        capacityKwp: null,
        reason: "capacity_missing",
      },
    ]);
  });

  it("keeps plants with no data but marks them as such", () => {
    const result = rankPlants(
      [plant({ id: "empty", capacityKwp: 10 })],
      "yesterday",
      { now: NOW },
    );

    expect(result.ranked[0]?.hasData).toBe(false);
    expect(result.ranked[0]?.specificYield).toBe(0);
  });

  it("resolves yesterday correctly across the Karachi midnight boundary", () => {
    const afterLocalMidnight = new Date("2026-06-14T19:30:00.000Z");
    const result = rankPlants(
      [
        plant({
          id: "border",
          capacityKwp: 10,
          dailyStats: [stat("2026-06-14", 50)],
        }),
      ],
      "yesterday",
      { now: afterLocalMidnight, timeZone: "Asia/Karachi" },
    );

    expect(result.ranked[0]?.energyKwh).toBe(50);
  });
});
