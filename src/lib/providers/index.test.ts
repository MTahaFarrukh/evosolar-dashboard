import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createProviderAdapter, PROVIDER_PLATFORMS } from "./index";
import { FusionSolarAdapter } from "./fusionsolar";
import { MockAdapter } from "./mock";
import { SolisAdapter } from "./solis";
import { GoodWeAdapter } from "./goodwe";
import { NotImplementedError } from "./types";

const connection = {
  id: randomUUID(),
  platform: "FUSIONSOLAR" as const,
  baseUrl: null,
  credentials: { userName: "user", systemCode: "code" },
};

describe("provider factory", () => {
  it("uses mock adapters when enabled", () => {
    const adapter = createProviderAdapter(connection, { mock: true });
    expect(adapter).toBeInstanceOf(MockAdapter);
  });

  it("uses the FusionSolar adapter when mocks are disabled", () => {
    const adapter = createProviderAdapter(connection, { mock: false });
    expect(adapter).toBeInstanceOf(FusionSolarAdapter);
  });

  it("uses simulated data for GoodWe in mock mode", async () => {
    const adapter = createProviderAdapter({ ...connection, platform: "GOODWE" }, { mock: true });
    expect(adapter).toBeInstanceOf(MockAdapter);
    expect((await adapter.listPlants()).length).toBeGreaterThan(0);
  });

  it("keeps unavailable live integrations disabled", async () => {
    for (const platform of ["SOLIS", "GOODWE"] as const) {
      const adapter = createProviderAdapter({ ...connection, platform }, { mock: false });
      expect(adapter instanceof SolisAdapter || adapter instanceof GoodWeAdapter).toBe(true);
      if (platform === "SOLIS") {
        await expect(adapter.listPlants()).rejects.toBeInstanceOf(NotImplementedError);
      } else {
        await expect(adapter.listPlants()).rejects.toThrow();
      }
    }
  });

  it("advertises only implemented platforms", () => {
    const solis = PROVIDER_PLATFORMS.find((p) => p.id === "SOLIS");
    const goodwe = PROVIDER_PLATFORMS.find((p) => p.id === "GOODWE");
    const fusion = PROVIDER_PLATFORMS.find((p) => p.id === "FUSIONSOLAR");

    expect(solis?.available).toBe(false);
    expect(goodwe?.available).toBe(true);
    expect(fusion?.available).toBe(true);
  });
});
