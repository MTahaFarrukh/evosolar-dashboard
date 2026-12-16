import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_FUSIONSOLAR_BASE_URL,
  FusionSolarAdapter,
  mapFusionSolarHealth,
  type FetchLike,
} from "./index";
import {
  ProviderAuthError,
  ProviderError,
  ProviderRateLimitError,
} from "../types";

const NOW = new Date("2026-06-15T10:00:00.000Z");
const CREDENTIALS = {
  userName: "installer@evosolar.test",
  systemCode: "super-secret-system-code",
};

type RecordedCall = {
  url: URL;
  init: RequestInit;
};

function jsonResponse(
  body: unknown,
  init?: { status?: number; headers?: Record<string, string> },
): Response {
  return new Response(JSON.stringify(body), {
    status: init?.status ?? 200,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
}

function loginSuccess(token = "token-1"): Response {
  return jsonResponse(
    { success: true, failCode: 0, message: "ok", data: null },
    { headers: { "xsrf-token": token } },
  );
}

function buildFetcher(
  handler: (call: RecordedCall, index: number) => Response | Promise<Response>,
) {
  const calls: RecordedCall[] = [];
  const fetchImpl: FetchLike = async (input, init) => {
    const call = { url: new URL(input), init: init ?? {} };
    calls.push(call);
    return handler(call, calls.length);
  };
  return { fetchImpl, calls };
}

function bodyOf(call: RecordedCall): Record<string, unknown> {
  return JSON.parse(String(call.init.body)) as Record<string, unknown>;
}

function headersOf(call: RecordedCall): Record<string, string> {
  return (call.init.headers ?? {}) as Record<string, string>;
}

function isPath(call: RecordedCall, suffix: string): boolean {
  return call.url.pathname.endsWith(suffix);
}

function makeAdapter(
  fetchImpl: FetchLike,
  overrides: Partial<ConstructorParameters<typeof FusionSolarAdapter>[0]> = {},
) {
  return new FusionSolarAdapter({
    connectionId: randomUUID(),
    credentials: CREDENTIALS,
    fetchImpl,
    now: () => NOW,
    sleep: async () => {},
    ...overrides,
  });
}

describe("FusionSolarAdapter", () => {
  it("uses the documented default base URL", () => {
    expect(DEFAULT_FUSIONSOLAR_BASE_URL).toBe(
      "https://intl.fusionsolar.huawei.com/thirdData",
    );
  });

  it("maps health states with the single Huawei constant", () => {
    expect(mapFusionSolarHealth(1)).toBe("OFFLINE");
    expect(mapFusionSolarHealth("2")).toBe("FAULT");
    expect(mapFusionSolarHealth(3)).toBe("ONLINE");
    expect(mapFusionSolarHealth(99)).toBe("UNKNOWN");
    expect(mapFusionSolarHealth(null)).toBe("UNKNOWN");
  });

  it("logs in once and paginates stations with the session token", async () => {
    const stations = [
      {
        plantCode: "NE=1",
        plantName: "Plant One",
        capacity: "10.5",
        latitude: 24.8,
        longitude: "67.0",
      },
      {
        plantCode: "NE=2",
        plantName: "Plant Two",
        capacity: 7.2,
        latitude: null,
        longitude: null,
      },
      {
        plantCode: "NE=3",
        plantName: "Plant Three",
        capacity: "0",
        latitude: 31.5,
        longitude: 74.3,
      },
    ];

    const { fetchImpl, calls } = buildFetcher((call) => {
      if (isPath(call, "/login")) return loginSuccess();
      if (isPath(call, "/stations")) {
        const pageNo = Number(bodyOf(call).pageNo);
        const pageSize = Number(bodyOf(call).pageSize);
        expect(pageSize).toBe(2);
        return jsonResponse({
          success: true,
          failCode: 0,
          data: {
            list: stations.slice((pageNo - 1) * pageSize, pageNo * pageSize),
          },
        });
      }
      throw new Error(`Unexpected path ${call.url.pathname}`);
    });

    const adapter = makeAdapter(fetchImpl, { pageSize: 2 });
    const plants = await adapter.listPlants();

    expect(plants).toHaveLength(3);
    expect(plants[0]).toMatchObject({
      externalCode: "NE=1",
      name: "Plant One",
      capacityKwp: 10.5,
      latitude: 24.8,
      longitude: 67,
    });
    expect(plants[1]?.latitude).toBeNull();
    expect(plants[2]?.capacityKwp).toBe(0);

    const loginCalls = calls.filter((call) => isPath(call, "/login"));
    const stationCalls = calls.filter((call) => isPath(call, "/stations"));
    expect(loginCalls).toHaveLength(1);
    expect(stationCalls).toHaveLength(2);
    expect(headersOf(stationCalls[0]!)["XSRF-TOKEN"]).toBe("token-1");
    expect(bodyOf(stationCalls[0]!)).toEqual({ pageNo: 1, pageSize: 2 });
  });

  it("accepts the token from the XSRF-TOKEN cookie", async () => {
    const { fetchImpl, calls } = buildFetcher((call) => {
      if (isPath(call, "/login")) {
        const headers = new Headers();
        headers.append(
          "set-cookie",
          "XSRF-TOKEN=cookie-token; Path=/; HttpOnly",
        );
        headers.set("content-type", "application/json");
        return new Response(
          JSON.stringify({ success: true, failCode: 0, data: null }),
          { status: 200, headers },
        );
      }
      return jsonResponse({
        success: true,
        failCode: 0,
        data: { list: [] },
      });
    });

    const adapter = makeAdapter(fetchImpl);
    await adapter.listPlants();

    const stationCall = calls.find((call) => isPath(call, "/stations"));
    expect(headersOf(stationCall!)["XSRF-TOKEN"]).toBe("cookie-token");
  });

  it("normalizes realtime values and uses one request for all codes", async () => {
    const { fetchImpl, calls } = buildFetcher((call) => {
      if (isPath(call, "/login")) return loginSuccess();
      if (isPath(call, "/getStationRealKpi")) {
        return jsonResponse({
          success: true,
          failCode: 0,
          data: [
            {
              stationCode: "NE=1",
              dataItemMap: {
                day_power: "12.5",
                month_power: "300.25",
                total_power: "4200",
                current_power: "4.2",
                real_health_state: 3,
              },
            },
            {
              stationCode: "NE=2",
              dataItemMap: {
                day_power: 0,
                month_power: null,
                total_power: "1",
                real_health_state: "1",
              },
            },
            {
              stationCode: "NE=OTHER",
              dataItemMap: { day_power: 99 },
            },
          ],
        });
      }
      throw new Error(`Unexpected path ${call.url.pathname}`);
    });

    const adapter = makeAdapter(fetchImpl);
    const readings = await adapter.getRealtime(["NE=1", "NE=2"]);

    expect(readings).toHaveLength(2);
    expect(readings[0]).toMatchObject({
      externalCode: "NE=1",
      energyTodayKwh: 12.5,
      energyMonthKwh: 300.25,
      energyTotalKwh: 4200,
      powerKw: 4.2,
      health: "ONLINE",
      ts: NOW,
    });
    expect(readings[1]).toMatchObject({
      externalCode: "NE=2",
      energyTodayKwh: 0,
      energyMonthKwh: 0,
      powerKw: null,
      health: "OFFLINE",
    });

    const kpiCalls = calls.filter((call) =>
      isPath(call, "/getStationRealKpi"),
    );
    expect(kpiCalls).toHaveLength(1);
    expect(bodyOf(kpiCalls[0]!).stationCodes).toBe("NE=1,NE=2");
  });

  it("re-logs in once after failCode 305 and retries the call", async () => {
    let loginCount = 0;
    let kpiCount = 0;

    const { fetchImpl, calls } = buildFetcher((call) => {
      if (isPath(call, "/login")) {
        loginCount += 1;
        return loginSuccess(`token-${loginCount}`);
      }
      if (isPath(call, "/getStationRealKpi")) {
        kpiCount += 1;
        if (kpiCount === 1) {
          return jsonResponse({
            success: false,
            failCode: 305,
            message: "session expired",
          });
        }
        return jsonResponse({
          success: true,
          failCode: 0,
          data: [
            {
              stationCode: "NE=1",
              dataItemMap: {
                day_power: 1,
                month_power: 2,
                total_power: 3,
                real_health_state: 3,
              },
            },
          ],
        });
      }
      throw new Error(`Unexpected path ${call.url.pathname}`);
    });

    const adapter = makeAdapter(fetchImpl);
    const readings = await adapter.getRealtime(["NE=1"]);

    expect(readings).toHaveLength(1);
    expect(loginCount).toBe(2);
    expect(kpiCount).toBe(2);

    const kpiCalls = calls.filter((call) =>
      isPath(call, "/getStationRealKpi"),
    );
    expect(headersOf(kpiCalls[1]!)["XSRF-TOKEN"]).toBe("token-2");
  });

  it("backs off exponentially on failCode 407 and then succeeds", async () => {
    let kpiCount = 0;
    const sleeps: number[] = [];

    const { fetchImpl } = buildFetcher((call) => {
      if (isPath(call, "/login")) return loginSuccess();
      if (isPath(call, "/getDevList")) {
        // Optional live-power step: this plant has no devices.
        return jsonResponse({ success: true, failCode: 0, data: [] });
      }
      kpiCount += 1;
      if (kpiCount <= 2) {
        return jsonResponse({ success: false, failCode: 407 });
      }
      return jsonResponse({
        success: true,
        failCode: 0,
        data: [
          {
            stationCode: "NE=1",
            dataItemMap: {
              day_power: 1,
              month_power: 2,
              total_power: 3,
              real_health_state: 3,
            },
          },
        ],
      });
    });

    const adapter = makeAdapter(fetchImpl, {
      maxRateLimitRetries: 3,
      rateLimitBaseDelayMs: 100,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    });

    const readings = await adapter.getRealtime(["NE=1"]);

    expect(readings).toHaveLength(1);
    expect(sleeps).toEqual([100, 200]);
    expect(kpiCount).toBe(3);
  });

  it("raises RATE_LIMITED after exhausting backoff", async () => {
    const sleeps: number[] = [];

    const { fetchImpl } = buildFetcher((call) => {
      if (isPath(call, "/login")) return loginSuccess();
      return jsonResponse({ success: false, failCode: 407 });
    });

    const adapter = makeAdapter(fetchImpl, {
      maxRateLimitRetries: 3,
      rateLimitBaseDelayMs: 100,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    });

    await expect(adapter.getRealtime(["NE=1"])).rejects.toBeInstanceOf(
      ProviderRateLimitError,
    );
    expect(sleeps).toEqual([100, 200, 400]);
  });

  it("maps login rejection to AUTH_ERROR without leaking secrets", async () => {
    const { fetchImpl } = buildFetcher(() =>
      jsonResponse({
        success: false,
        failCode: 2001,
        message: "wrong credentials",
      }),
    );

    const adapter = makeAdapter(fetchImpl);
    const error = await adapter.listPlants().catch((err: unknown) => err);

    expect(error).toBeInstanceOf(ProviderAuthError);
    const message = (error as Error).message;
    expect(message).not.toContain(CREDENTIALS.systemCode);
    expect(message).not.toContain(CREDENTIALS.userName);
    expect(message.toLowerCase()).not.toContain("super-secret");
  });

  it("maps alarms, devices, severities and resolution times", async () => {
    const raisedAt = NOW.getTime() - 60 * 60 * 1000;
    const resolvedAt = NOW.getTime() - 30 * 60 * 1000;

    const { fetchImpl, calls } = buildFetcher((call) => {
      if (isPath(call, "/login")) return loginSuccess();
      if (isPath(call, "/getAlarmList")) {
        return jsonResponse({
          success: true,
          failCode: 0,
          data: [
            {
              alarmId: 123,
              stationCode: "NE=1",
              alarmName: "Grid voltage out of range",
              alarmLevel: 1,
              devName: "Inverter 1",
              raiseTime: raisedAt,
              recoverTime: resolvedAt,
            },
            {
              alarmId: 124,
              stationCode: "NE=OTHER",
              alarmName: "Other plant",
              alarmLevel: 4,
              raiseTime: raisedAt,
            },
          ],
        });
      }
      throw new Error(`Unexpected path ${call.url.pathname}`);
    });

    const adapter = makeAdapter(fetchImpl);
    const alarms = await adapter.getAlarms(
      ["NE=1"],
      new Date(NOW.getTime() - 86_400_000),
      NOW,
    );

    expect(alarms).toHaveLength(1);
    expect(alarms[0]).toMatchObject({
      plantExternalCode: "NE=1",
      externalId: "123",
      severity: "CRITICAL",
      message: "Grid voltage out of range",
      device: "Inverter 1",
    });
    expect(alarms[0]?.raisedAt.getTime()).toBe(raisedAt);
    expect(alarms[0]?.resolvedAt?.getTime()).toBe(resolvedAt);

    const alarmCall = calls.find((call) => isPath(call, "/getAlarmList"));
    expect(bodyOf(alarmCall!)).toMatchObject({
      stationCodes: "NE=1",
      beginTime: NOW.getTime() - 86_400_000,
      endTime: NOW.getTime(),
      language: "en_UK",
      types: "1,2,3,4,5,6",
    });
  });

  it("rejects unapproved base URLs", () => {
    expect(
      () =>
        new FusionSolarAdapter({
          connectionId: randomUUID(),
          credentials: CREDENTIALS,
          baseUrl: "http://example.com/thirdData",
        }),
    ).toThrow(ProviderError);

    expect(
      () =>
        new FusionSolarAdapter({
          connectionId: randomUUID(),
          credentials: CREDENTIALS,
          baseUrl: "http://localhost:9000/thirdData",
        }),
    ).toThrow(ProviderError);
    expect(() => new FusionSolarAdapter({ connectionId: randomUUID(), credentials: CREDENTIALS, baseUrl: "https://example.com/thirdData" })).toThrow(ProviderError);
  });
});
