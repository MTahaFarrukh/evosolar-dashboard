import { describe, expect, it } from "vitest";
import { parseStationPage } from "./stations";
import { ProviderError } from "../types";

describe("GoodWe station list parsing", () => {
  it("maps identity without persisting address or unverified capacity", () => {
    const result = parseStationPage({ dataList: [{ id: "station-a", name: "Test plant", installedPower: 3, googleAddress: "private address" }], current: 1, size: 15, total: 1 });
    expect(result).toEqual({ plants: [{ externalCode: "station-a", name: "Test plant", capacityKwp: null, latitude: null, longitude: null }], hasMore: false });
  });
  it("handles pagination and rejects malformed or incomplete pages", () => {
    expect(parseStationPage({ dataList: [{ id: "a", name: "A" }], current: 1, size: 1, total: 2 }).hasMore).toBe(true);
    expect(() => parseStationPage({ dataList: [], current: 1, size: 15, total: 1 })).toThrow(ProviderError);
    expect(() => parseStationPage({ dataList: [{ id: "a" }], current: 1, size: 1, total: 1 })).toThrow(ProviderError);
  });
});
