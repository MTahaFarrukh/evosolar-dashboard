import { describe, expect, it, vi } from "vitest";
import { listGoodWeStations } from "./client";
import { ProviderError } from "../types";

const session = { uid: "fixture", token: "fixture-token", apiBase: "https://eu-gateway.semsportal.com/web/sems", tokenHeader: { uid: "fixture", token: "fixture-token" } };
const response = (data: unknown) => new Response(JSON.stringify({ code: "00000", data }), { status: 200 });

describe("GoodWe station discovery", () => {
  it("requests pages and returns only safe plant fields", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response({ dataList: [{ id: "a", name: "A", googleAddress: "private" }], current: 1, size: 1, total: 2 })).mockResolvedValueOnce(response({ dataList: [{ id: "b", name: "B" }], current: 2, size: 1, total: 2 }));
    const plants = await listGoodWeStations(session, fetcher, () => 1000);
    expect(plants.map((plant) => plant.externalCode)).toEqual(["a", "b"]);
    expect(JSON.stringify(plants)).not.toContain("private");
    expect(fetcher.mock.calls[0]![1].redirect).toBe("error");
  });
  it("never sends the token to an unapproved host", async () => {
    const fetcher = vi.fn();
    await expect(listGoodWeStations({ ...session, apiBase: "https://attacker.example" }, fetcher)).rejects.toBeInstanceOf(ProviderError);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("rejects repeated pages and duplicate stations", async () => {
    const fetcher = vi.fn().mockResolvedValue(response({ dataList: [{ id: "a", name: "A" }], current: 1, size: 1, total: 2 }));
    await expect(listGoodWeStations(session, fetcher)).rejects.toBeInstanceOf(ProviderError);
  });
});
