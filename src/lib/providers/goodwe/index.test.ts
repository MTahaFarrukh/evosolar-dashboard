import { expect, it, vi } from "vitest";
import { GoodWeAdapter } from "./index";
import { ProviderError } from "../types";

const json = (data: unknown) => new Response(JSON.stringify({ code: "00000", data }), { status: 200 });
it("discovers and reads a station without persisting vendor details", async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(json({ uid: "user", token: "token", api: "https://hk-gateway.semsportal.com/web/sems" }))
    .mockResolvedValueOnce(json({ dataList: [{ id: "a", name: "A" }], current: 1, size: 50, total: 1 }))
    .mockResolvedValueOnce(json({ deviceDetailList: [{ deviceType: "INVERTER", statusDetailList: [{ snList: ["fixture-serial"] }] }] }))
    .mockResolvedValueOnce(json([{ factors: [{ code: "proPvStatsToday", data: 5 }] }]))
    .mockResolvedValueOnce(json([{ factors: [{ code: "proPvStatsMonth", data: 50 }] }]))
    .mockResolvedValueOnce(json([{ factors: [{ code: "proPvStatsTotal", data: 500 }] }]))
    .mockResolvedValueOnce(json({ pSystem: 2.5, pAc: 5.47 }));
  const adapter = new GoodWeAdapter({ userName: "fixture", password: "fixture" }, fetcher);
  expect((await adapter.listPlants())[0]?.name).toBe("A");
  const readings = await adapter.getRealtime(["a"]);
  expect(readings[0]).toMatchObject({ energyTodayKwh: 5, energyMonthKwh: 50, energyTotalKwh: 500, powerKw: 2.5, health: "UNKNOWN", raw: {} });
  const requestedGroups = fetcher.mock.calls.slice(3, 6).map(([url]) =>
    new URL(url).searchParams.getAll("groups"),
  );
  expect(requestedGroups).toEqual([
    ["telecounting_real", "telecounting_today"],
    ["telecounting_real", "telecounting_month"],
    ["telecounting_real", "telecounting_lifetime"],
  ]);
  expect(JSON.stringify(readings)).not.toContain("fixture-serial");
  expect(adapter.supportsAlarms).toBe(false);
});
it("does not manufacture readings when the device response is incomplete", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ uid: "user", token: "token", api: "https://eu-gateway.semsportal.com/web/sems" })).mockResolvedValueOnce(json({ dataList: [{ id: "a", name: "A" }], current: 1, size: 50, total: 1 })).mockResolvedValueOnce(json({}));
  const adapter = new GoodWeAdapter({ userName: "fixture", password: "fixture" }, fetcher);
  await adapter.listPlants();
  await expect(adapter.getRealtime(["a"])).rejects.toBeInstanceOf(ProviderError);
});
