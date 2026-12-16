import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { FusionSolarAdapter, type FetchLike } from "./index";

const NOW = new Date("2026-12-15T07:00:00.000Z");
const CREDENTIALS = { userName: "installer@evosolar.test", systemCode: "secret-code" };

type RecordedCall = { url: URL; init: RequestInit };

function jsonResponse(body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json", ...headers },
  });
}

function ok(data: unknown): Response {
  return jsonResponse({ success: true, failCode: 0, data });
}

function fail(failCode: number): Response {
  return jsonResponse({ success: false, failCode, message: "" });
}

function buildFetcher(handler: (call: RecordedCall) => Response) {
  const calls: RecordedCall[] = [];
  const fetchImpl: FetchLike = async (input, init) => {
    const call = { url: new URL(input), init: init ?? {} };
    calls.push(call);
    return handler(call);
  };
  return { fetchImpl, calls };
}

const path = (call: RecordedCall) => call.url.pathname.replace("/thirdData", "");
const bodyOf = (call: RecordedCall) =>
  JSON.parse(String(call.init.body)) as Record<string, unknown>;
const callsTo = (calls: RecordedCall[], p: string) =>
  calls.filter((call) => path(call) === p);

function makeAdapter(fetchImpl: FetchLike) {
  return new FusionSolarAdapter({
    connectionId: randomUUID(),
    credentials: CREDENTIALS,
    fetchImpl,
    now: () => NOW,
    sleep: async () => {},
  });
}

const KPI = (code: string) => ({
  stationCode: code,
  dataItemMap: { day_power: 10, month_power: 100, total_power: 1000, real_health_state: 3 },
});

type Device = { id: number; devTypeId: number; stationCode: string };

/** A fake FusionSolar server driven by a device list and per-device values. */
function fakeServer(options: {
  devices: Device[];
  power: Record<number, number>;
  failDevKpi?: boolean;
}) {
  return buildFetcher((call) => {
    switch (path(call)) {
      case "/login":
        return jsonResponse(
          { success: true, failCode: 0, data: null },
          { "xsrf-token": "tok" },
        );
      case "/getStationRealKpi":
        return ok(
          String(bodyOf(call).stationCodes)
            .split(",")
            .map((code) => KPI(code)),
        );
      case "/getDevList":
        return ok(options.devices);
      case "/getDevRealKpi": {
        if (options.failDevKpi) return fail(20013);
        const ids = String(bodyOf(call).devIds).split(",");
        return ok(
          ids.map((id) => ({
            devId: Number(id),
            dataItemMap: { active_power: options.power[Number(id)] ?? null },
          })),
        );
      }
      default:
        return fail(404);
    }
  });
}

describe("FusionSolar live power", () => {
  it("sums inverter active_power per plant and reports the meter in kW", async () => {
    const { fetchImpl, calls } = fakeServer({
      devices: [
        { id: 1, devTypeId: 1, stationCode: "NE=A" },
        { id: 2, devTypeId: 1, stationCode: "NE=A" },
        { id: 3, devTypeId: 38, stationCode: "NE=B" },
        { id: 4, devTypeId: 47, stationCode: "NE=A" },
        { id: 5, devTypeId: 62, stationCode: "NE=A" },
        { id: 6, devTypeId: 63, stationCode: "NE=B" },
      ],
      power: { 1: 40.25, 2: 36.765, 3: 4.5, 4: -17013 },
    });

    const readings = await makeAdapter(fetchImpl).getRealtime(["NE=A", "NE=B"]);
    const a = readings.find((r) => r.externalCode === "NE=A");
    const b = readings.find((r) => r.externalCode === "NE=B");

    expect(a?.powerKw).toBe(77.015);
    expect(b?.powerKw).toBe(4.5);
    expect(a?.raw).toMatchObject({
      live: { powerKw: 77.015, inverterCount: 2, meterPowerKw: -17.013 },
    });

    // Loggers (63) and dongles (62) are never queried.
    const queriedTypes = callsTo(calls, "/getDevRealKpi").map(
      (call) => bodyOf(call).devTypeId,
    );
    expect(queriedTypes).toEqual([1, 38, 47]);
  });

  it("never reports negative inverter power", async () => {
    const { fetchImpl } = fakeServer({
      devices: [{ id: 1, devTypeId: 1, stationCode: "NE=A" }],
      power: { 1: -0.012 },
    });

    const [reading] = await makeAdapter(fetchImpl).getRealtime(["NE=A"]);
    expect(reading?.powerKw).toBe(0);
  });

  it("still returns readings (power empty) when the live step fails", async () => {
    const { fetchImpl } = fakeServer({
      devices: [{ id: 1, devTypeId: 1, stationCode: "NE=A" }],
      power: { 1: 5 },
      failDevKpi: true,
    });

    const readings = await makeAdapter(fetchImpl).getRealtime(["NE=A"]);
    expect(readings).toHaveLength(1);
    expect(readings[0]?.powerKw).toBeNull();
    expect(readings[0]?.energyTodayKwh).toBe(10);
  });

  it("does not report a partial total when a later batch fails", async () => {
    let devKpiCalls = 0;
    const devices = Array.from({ length: 150 }, (_, i) => ({
      id: i + 1,
      devTypeId: 1,
      stationCode: "NE=A",
    }));
    const { fetchImpl } = buildFetcher((call) => {
      switch (path(call)) {
        case "/login":
          return jsonResponse({ success: true, failCode: 0 }, { "xsrf-token": "t" });
        case "/getStationRealKpi":
          return ok([KPI("NE=A")]);
        case "/getDevList":
          return ok(devices);
        default:
          devKpiCalls += 1;
          if (devKpiCalls === 2) return fail(20013);
          return ok(
            String(bodyOf(call).devIds)
              .split(",")
              .map((id) => ({ devId: Number(id), dataItemMap: { active_power: 1 } })),
          );
      }
    });

    const [reading] = await makeAdapter(fetchImpl).getRealtime(["NE=A"]);
    expect(devKpiCalls).toBe(2);
    expect(reading?.powerKw).toBeNull();
  });

  it("splits more than 100 devices into batches of 100", async () => {
    const devices = Array.from({ length: 230 }, (_, i) => ({
      id: i + 1,
      devTypeId: 1,
      stationCode: "NE=A",
    }));
    const power: Record<number, number> = {};
    for (const device of devices) power[device.id] = 1;
    const { fetchImpl, calls } = fakeServer({ devices, power });

    const [reading] = await makeAdapter(fetchImpl).getRealtime(["NE=A"]);
    const batches = callsTo(calls, "/getDevRealKpi").map(
      (call) => String(bodyOf(call).devIds).split(",").length,
    );

    expect(batches).toEqual([100, 100, 30]);
    expect(reading?.powerKw).toBe(230);
  });

  it("fetches the device list once and reuses it on later syncs", async () => {
    const { fetchImpl, calls } = fakeServer({
      devices: [{ id: 1, devTypeId: 1, stationCode: "NE=A" }],
      power: { 1: 2 },
    });
    const adapter = makeAdapter(fetchImpl);

    await adapter.getRealtime(["NE=A"]);
    await adapter.getRealtime(["NE=A"]);
    expect(callsTo(calls, "/getDevList")).toHaveLength(1);

    // A plant we have never asked about forces a refresh.
    await adapter.getRealtime(["NE=A", "NE=NEW"]);
    expect(callsTo(calls, "/getDevList")).toHaveLength(2);
  });
});

describe("FusionSolar daily energy history", () => {
  function historyServer(rows: Array<Record<string, unknown>>) {
    return buildFetcher((call) => {
      if (path(call) === "/login") {
        return jsonResponse({ success: true, failCode: 0 }, { "xsrf-token": "t" });
      }
      if (path(call) === "/getKpiStationDay") return ok(rows);
      return fail(404);
    });
  }

  it("asks once per month with a mid-month marker and maps inverter_power", async () => {
    const { fetchImpl, calls } = historyServer([
      {
        stationCode: "NE=A",
        collectTime: Date.UTC(2026, 10, 30, 19),
        dataItemMap: { inverter_power: 1071.2, PVYield: 1071.2, perpower_ratio: 3.328 },
      },
      { stationCode: "NE=A", collectTime: Date.UTC(2026, 11, 1, 19), dataItemMap: { inverter_power: null } },
      { stationCode: "NE=OTHER", collectTime: Date.UTC(2026, 11, 2, 19), dataItemMap: { inverter_power: 5 } },
      { stationCode: "NE=A", collectTime: Date.UTC(2026, 11, 3, 19), dataItemMap: { PVYield: 42.5 } },
    ]);

    const rows = await makeAdapter(fetchImpl).getDailyEnergy(
      ["NE=A"],
      new Date("2026-11-20T00:00:00Z"),
      new Date("2026-12-14T00:00:00Z"),
    );

    const markers = callsTo(calls, "/getKpiStationDay").map((c) => bodyOf(c).collectTime);
    expect(markers).toEqual([Date.UTC(2026, 10, 15, 12), Date.UTC(2026, 11, 15, 12)]);

    // Null energy and plants we did not ask for are dropped; PVYield is a fallback.
    expect(rows.map((row) => [row.externalCode, row.energyKwh])).toEqual([
      ["NE=A", 1071.2],
      ["NE=A", 42.5],
      ["NE=A", 1071.2],
      ["NE=A", 42.5],
    ]);
  });

  it("returns nothing for no plants or a reversed range", async () => {
    const { fetchImpl, calls } = historyServer([]);
    const adapter = makeAdapter(fetchImpl);

    await expect(
      adapter.getDailyEnergy([], new Date("2026-12-01"), new Date("2026-12-14")),
    ).resolves.toEqual([]);
    await expect(
      adapter.getDailyEnergy(["NE=A"], new Date("2026-12-14"), new Date("2026-12-01")),
    ).resolves.toEqual([]);
    expect(calls).toHaveLength(0);
  });
});

describe("FusionSolar alarm severity field", () => {
  it("reads the severity from lev", async () => {
    const { fetchImpl } = buildFetcher((call) => {
      if (path(call) === "/login") {
        return jsonResponse({ success: true, failCode: 0 }, { "xsrf-token": "t" });
      }
      return ok([
        {
          stationCode: "NE=A",
          alarmId: 7,
          alarmName: "Grid overvoltage",
          lev: 1,
          raiseTime: Date.UTC(2026, 11, 14, 5),
        },
        {
          stationCode: "NE=A",
          alarmId: 8,
          alarmName: "Minor thing",
          lev: 3,
          raiseTime: Date.UTC(2026, 11, 14, 6),
        },
      ]);
    });

    const alarms = await makeAdapter(fetchImpl).getAlarms(
      ["NE=A"],
      new Date("2026-12-08T00:00:00Z"),
      NOW,
    );

    expect(alarms.map((alarm) => alarm.severity)).toEqual(["CRITICAL", "WARNING"]);
  });
});
