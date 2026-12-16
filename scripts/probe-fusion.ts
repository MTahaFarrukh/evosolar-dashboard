/**
 * One-off discovery script for the FusionSolar Northbound API.
 *
 * It answers: which devices does each plant have, which field carries the
 * live power (kW), what does the daily history call return, and what do
 * alarm records look like. It prints ONLY field names and a few numeric
 * values. It never prints credentials, tokens, device serial numbers,
 * contact details or raw payloads.
 *
 * IMPORTANT: stop `npm run worker` (and do not use Test / Sync now in the
 * admin panel) while this runs. FusionSolar allows one active session per
 * Northbound user, and this script logs in with the same user.
 *
 * Run:  npm run probe:fusion -- --yes
 */
import "dotenv/config";
import { z } from "zod";
import { decryptJson } from "@/lib/encryption";
import { prisma } from "@/lib/prisma";
import { resolveBaseUrl } from "@/lib/providers/fusionsolar";

const PAUSE_MS = 3000;
const MAX_DEVICE_TYPES = 4;

const credentialsSchema = z.object({
  userName: z.string().min(1),
  systemCode: z.string().min(1),
});

type Json = Record<string, unknown>;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function asRecord(value: unknown): Json | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Json)
    : null;
}

function asList(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  const record = asRecord(value);
  if (record && Array.isArray(record.list)) return record.list;
  return [];
}

function extractToken(headers: Headers): string | null {
  const direct = headers.get("xsrf-token");
  if (direct) return direct;

  const withCookies = headers as Headers & { getSetCookie?: () => string[] };
  for (const cookie of withCookies.getSetCookie?.() ?? []) {
    const pair = cookie.split(";")[0] ?? "";
    const index = pair.indexOf("=");
    if (index > 0 && pair.slice(0, index).trim().toLowerCase() === "xsrf-token") {
      return decodeURIComponent(pair.slice(index + 1).trim());
    }
  }
  return null;
}

/** Prints "key = value" for short scalar values only. */
function describeMap(map: Json | null, indent = "      "): void {
  if (!map) {
    console.log(`${indent}(no dataItemMap)`);
    return;
  }
  const keys = Object.keys(map).sort();
  if (keys.length === 0) {
    console.log(`${indent}(empty dataItemMap)`);
    return;
  }
  for (const key of keys) {
    const value = map[key];
    if (typeof value === "number") {
      console.log(`${indent}${key} = ${value}`);
    } else if (typeof value === "string" && value.length <= 24) {
      console.log(`${indent}${key} = "${value}"`);
    } else {
      console.log(`${indent}${key} = (${typeof value})`);
    }
  }
}

async function main(): Promise<void> {
  if (process.env.MOCK_PROVIDERS === "true") {
    console.error("FusionSolar probe is disabled while MOCK_PROVIDERS=true.");
    process.exitCode = 1;
    return;
  }

  if (!process.argv.includes("--yes")) {
    console.log(
      [
        "Probe for the FusionSolar Northbound API (read-only, about 8 calls, ~30 seconds).",
        "Before you run it: stop `npm run worker` and do not press Test / Sync now.",
        "Run it with:  npm run probe:fusion -- --yes",
      ].join("\n"),
    );
    return;
  }

  const connection = await prisma.connection.findFirst({
    where: { platform: "FUSIONSOLAR" },
    orderBy: { createdAt: "asc" },
    select: { label: true, baseUrl: true, credentialsEnc: true },
  });
  if (!connection) {
    console.log("No FusionSolar connection found in the database.");
    return;
  }

  const credentials = credentialsSchema.parse(
    decryptJson<unknown>(connection.credentialsEnc),
  );
  const baseUrl = resolveBaseUrl(connection.baseUrl);

  let token: string | null = null;

  async function login(): Promise<void> {
    const response = await fetch(`${baseUrl}/login`, {
      method: "POST",
      redirect: "error",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        userName: credentials.userName,
        systemCode: credentials.systemCode,
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const payload = asRecord(await response.json().catch(() => null));
    if (!response.ok || payload?.success !== true) {
      throw new Error(
        `Login failed (HTTP ${response.status}, failCode ${String(payload?.failCode ?? "n/a")}).`,
      );
    }
    token = extractToken(response.headers);
    if (!token) throw new Error("Login worked but no session token came back.");
  }

  async function call(path: string, body: Json, relogin = true): Promise<unknown> {
    if (!token) await login();
    const response = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      redirect: "error",
      headers: {
        "content-type": "application/json",
        "XSRF-TOKEN": token ?? "",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const payload = asRecord(await response.json().catch(() => null));
    if (!response.ok || !payload) {
      throw new Error(`${path}: HTTP ${response.status}`);
    }
    if (payload.success === true) return payload.data;

    const failCode = Number(payload.failCode);
    if (failCode === 305 && relogin) {
      token = null;
      return call(path, body, false);
    }
    if (failCode === 407) {
      throw new Error(
        `${path}: rate limited (failCode 407). Wait 10 minutes and run again.`,
      );
    }
    throw new Error(
      `${path}: failed (failCode ${String(payload.failCode)}, message "${String(payload.message ?? "")}").`,
    );
  }

  async function safe(title: string, run: () => Promise<void>): Promise<void> {
    console.log(`\n=== ${title}`);
    try {
      await run();
    } catch (error) {
      console.log(`  ERROR: ${error instanceof Error ? error.message : "unknown error"}`);
    }
    await sleep(PAUSE_MS);
  }

  console.log(`Probing FusionSolar via connection "${connection.label}"`);

  let codes: string[] = [];
  await safe("1. Plants (/stations)", async () => {
    const data = await call("/stations", { pageNo: 1, pageSize: 100 });
    for (const entry of asList(data)) {
      const plant = asRecord(entry);
      const code = plant?.plantCode ?? plant?.stationCode;
      if (typeof code === "string") codes.push(code);
    }
    console.log(`  plants found: ${codes.length}`);
  });
  codes = [...new Set(codes)];
  if (codes.length === 0) {
    console.log("\nNo plants, stopping.");
    return;
  }

  const devicesByType = new Map<number, string[]>();
  await safe("2. Devices (/getDevList)", async () => {
    const data = await call("/getDevList", { stationCodes: codes.join(",") });
    const list = asList(data);
    console.log(`  devices found: ${list.length}`);
    let firstKeys: string[] | null = null;
    for (const entry of list) {
      const device = asRecord(entry);
      if (!device) continue;
      firstKeys ??= Object.keys(device).sort();
      const type = Number(device.devTypeId);
      const id = device.id ?? device.devId;
      if (!Number.isFinite(type) || (typeof id !== "number" && typeof id !== "string")) {
        continue;
      }
      const ids = devicesByType.get(type) ?? [];
      ids.push(String(id));
      devicesByType.set(type, ids);
    }
    if (firstKeys) console.log(`  device record keys: ${firstKeys.join(", ")}`);
    for (const [type, ids] of devicesByType) {
      console.log(`  devTypeId ${type}: ${ids.length} device(s)`);
    }
  });

  let probed = 0;
  for (const [type, ids] of devicesByType) {
    if (probed >= MAX_DEVICE_TYPES) break;
    probed += 1;
    await safe(`3.${probed} Live values for devTypeId ${type} (/getDevRealKpi)`, async () => {
      const data = await call("/getDevRealKpi", {
        devIds: ids.slice(0, 100).join(","),
        devTypeId: type,
      });
      const list = asList(data);
      console.log(`  records returned: ${list.length}`);
      const first = asRecord(list[0]);
      describeMap(asRecord(first?.dataItemMap));
    });
  }

  await safe("4. Daily history this month (/getKpiStationDay)", async () => {
    const now = new Date();
    const karachi = new Date(now.getTime() + 5 * 3600_000);
    const monthStart = Date.UTC(karachi.getUTCFullYear(), karachi.getUTCMonth(), 1) - 5 * 3600_000;
    const data = await call("/getKpiStationDay", {
      stationCodes: codes.join(","),
      collectTime: monthStart,
    });
    const list = asList(data);
    console.log(`  daily records returned (all plants): ${list.length}`);
    const first = asRecord(list[0]);
    if (first) console.log(`  record keys: ${Object.keys(first).sort().join(", ")}`);
    describeMap(asRecord(first?.dataItemMap));
  });

  await safe("5. Alarms, last 7 days (/getAlarmList)", async () => {
    const to = Date.now();
    const data = await call("/getAlarmList", {
      stationCodes: codes.join(","),
      beginTime: to - 7 * 24 * 3600_000,
      endTime: to,
      language: "en_UK",
      types: "1,2,3,4,5,6",
    });
    const list = asList(data);
    console.log(`  alarms returned: ${list.length}`);
    for (const entry of list.slice(0, 3)) {
      const alarm = asRecord(entry);
      if (!alarm) continue;
      console.log(`  alarm keys: ${Object.keys(alarm).sort().join(", ")}`);
      for (const key of ["lev", "alarmLevel", "status", "alarmName", "raiseTime", "recoverTime"]) {
        if (key in alarm) console.log(`    ${key} = ${JSON.stringify(alarm[key])}`);
      }
    }
  });

  console.log("\nDone. Copy everything above (it contains no passwords or tokens).");
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Probe failed.");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
