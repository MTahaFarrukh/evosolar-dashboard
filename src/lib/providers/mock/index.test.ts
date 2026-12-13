import { describe, expect, it } from "vitest";
import { MockAdapter } from "./index";

const NOW = new Date("2026-06-15T10:00:00.000Z");

describe("MockAdapter", () => {
  it("generates a stable, realistic plant list", async () => {
    const adapter = new MockAdapter("connection-1", () => NOW);
    const plants = await adapter.listPlants();

    expect(plants).toHaveLength(5);
    expect(new Set(plants.map((p) => p.externalCode)).size).toBe(5);
    expect(plants.some((p) => p.capacityKwp === 0)).toBe(true);
    expect(plants.every((p) => p.externalCode.startsWith("NE="))).toBe(true);
    expect(plants.every((p) => p.latitude !== null && p.longitude !== null)).toBe(
      true,
    );

    const second = await new MockAdapter("connection-1", () => NOW).listPlants();
    expect(second).toEqual(plants);
  });

  it("generates a day power curve with one live reading per plant", async () => {
    const adapter = new MockAdapter("connection-2", () => NOW);
    const plants = await adapter.listPlants();
    const codes = plants.map((p) => p.externalCode);
    const readings = await adapter.getRealtime(codes);

    expect(readings.length).toBeGreaterThan(codes.length);

    for (const code of codes) {
      const plantReadings = readings
        .filter((r) => r.externalCode === code)
        .sort((a, b) => a.ts.getTime() - b.ts.getTime());

      expect(plantReadings.length).toBeGreaterThan(1);
      expect(plantReadings.at(-1)?.ts.getTime()).toBe(NOW.getTime());

      const live = plantReadings.at(-1);
      expect(live).toBeDefined();
      expect(live?.powerKw).not.toBeNull();
      expect(live?.energyTodayKwh).toBeGreaterThanOrEqual(0);
      expect(live?.health).toMatch(/ONLINE|OFFLINE|FAULT|UNKNOWN/);
    }

    const liveHealth = new Set(
      codes.map((code) =>
        readings
          .filter((r) => r.externalCode === code)
          .sort((a, b) => a.ts.getTime() - b.ts.getTime())
          .at(-1)?.health,
      ),
    );
    expect(liveHealth.has("ONLINE")).toBe(true);
    expect(liveHealth.has("OFFLINE")).toBe(true);
    expect(liveHealth.has("FAULT")).toBe(true);

    expect(await adapter.getRealtime([])).toEqual([]);
  });

  it("generates occasional active and historical alarms", async () => {
    const adapter = new MockAdapter("connection-3", () => NOW);
    const codes = (await adapter.listPlants()).map((p) => p.externalCode);
    const alarms = await adapter.getAlarms(
      codes,
      new Date(NOW.getTime() - 7 * 24 * 60 * 60 * 1000),
      NOW,
    );

    expect(alarms.length).toBeGreaterThan(0);
    expect(new Set(alarms.map((a) => a.externalId)).size).toBe(alarms.length);
    expect(alarms.some((a) => a.resolvedAt === null)).toBe(true);
    expect(alarms.some((a) => a.severity === "CRITICAL")).toBe(true);
    expect(alarms.every((a) => codes.includes(a.plantExternalCode))).toBe(true);
  });
});
