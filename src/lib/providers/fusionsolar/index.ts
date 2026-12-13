import { z } from "zod";
import {
  ProviderAuthError,
  ProviderError,
  ProviderRateLimitError,
  type NormalizedAlarm,
  type NormalizedPlant,
  type NormalizedReading,
  type ProviderAdapter,
  type ProviderAlarmSeverity,
  type ProviderHealth,
} from "../types";
import {
  getOrCreateSessionToken,
  invalidateSessionToken,
} from "./session";

export const DEFAULT_FUSIONSOLAR_BASE_URL =
  "https://intl.fusionsolar.huawei.com/thirdData";

/**
 * Huawei real_health_state mapping. Verify against the current Northbound
 * API PDF before changing. Kept in one place on purpose.
 */
export const FUSIONSOLAR_HEALTH_STATE: Readonly<Record<string, ProviderHealth>> =
  {
    "1": "OFFLINE",
    "2": "FAULT",
    "3": "ONLINE",
  };

export function mapFusionSolarHealth(value: unknown): ProviderHealth {
  const key = toScalarString(value);
  if (!key) return "UNKNOWN";
  return FUSIONSOLAR_HEALTH_STATE[key] ?? "UNKNOWN";
}

const LOGIN_EXPIRED_FAIL_CODE = 305;
const FREQUENCY_TOO_HIGH_FAIL_CODE = 407;

const credentialsSchema = z.object({
  userName: z.string().trim().min(1).max(200),
  systemCode: z.string().min(1).max(500),
});

type ApiEnvelope = {
  success?: boolean;
  failCode?: string | number;
  message?: string;
  data?: unknown;
};

type RawResponse = {
  ok: boolean;
  status: number;
  headers: Headers;
  payload: ApiEnvelope | null;
};

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

export type FusionSolarAdapterOptions = {
  connectionId: string;
  credentials: unknown;
  baseUrl?: string | null;
  fetchImpl?: FetchLike;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  pageSize?: number;
  maxStationPages?: number;
  maxRateLimitRetries?: number;
  rateLimitBaseDelayMs?: number;
  requestTimeoutMs?: number;
};

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toScalarString(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

function toNumberOrNull(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toNumberOrZero(value: unknown): number {
  return toNumberOrNull(value) ?? 0;
}

function toDateOrNull(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === "number" || typeof value === "string") {
    if (typeof value === "string" && value.trim() === "") return null;
    const numeric =
      typeof value === "number" || /^\d+$/.test(value.trim())
        ? Number(value)
        : null;
    if (numeric !== null && Number.isFinite(numeric)) {
      const ms = numeric < 1_000_000_000_000 ? numeric * 1000 : numeric;
      const date = new Date(ms);
      return Number.isNaN(date.getTime()) ? null : date;
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function extractXsrfToken(headers: Headers): string | null {
  const direct = headers.get("xsrf-token");
  if (direct) return decodeTokenValue(direct);

  const headersWithCookies = headers as Headers & {
    getSetCookie?: () => string[];
  };
  const cookies = headersWithCookies.getSetCookie?.() ?? [];

  for (const cookie of cookies) {
    const pair = cookie.split(";")[0];
    if (!pair) continue;
    const separator = pair.indexOf("=");
    if (separator <= 0) continue;
    const name = pair.slice(0, separator).trim().toLowerCase();
    if (name === "xsrf-token") {
      const value = pair.slice(separator + 1).trim();
      if (value) return decodeTokenValue(value);
    }
  }

  return null;
}

function decodeTokenValue(value: string): string {
  const unquoted = value.replace(/^"(.*)"$/, "$1");
  try {
    return decodeURIComponent(unquoted);
  } catch {
    return unquoted;
  }
}

function mapAlarmSeverity(value: unknown): ProviderAlarmSeverity {
  const numeric = toNumberOrNull(value);
  if (numeric !== null) {
    if (numeric === 1 || numeric === 2) return "CRITICAL";
    if (numeric === 3) return "WARNING";
    return "INFO";
  }

  const text = String(value ?? "").toLowerCase();
  if (text.includes("critical") || text.includes("major")) return "CRITICAL";
  if (text.includes("warn") || text.includes("minor")) return "WARNING";
  return "INFO";
}

export class FusionSolarAdapter implements ProviderAdapter {
  private readonly connectionId: string;
  private readonly userName: string;
  private readonly systemCode: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly now: () => Date;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly pageSize: number;
  private readonly maxStationPages: number;
  private readonly maxRateLimitRetries: number;
  private readonly rateLimitBaseDelayMs: number;
  private readonly requestTimeoutMs: number;

  constructor(options: FusionSolarAdapterOptions) {
    const parsed = credentialsSchema.safeParse(options.credentials);
    if (!parsed.success) {
      throw new ProviderAuthError(
        "FUSIONSOLAR",
        "Invalid FusionSolar credentials.",
      );
    }

    this.connectionId = options.connectionId;
    this.userName = parsed.data.userName;
    this.systemCode = parsed.data.systemCode;
    this.baseUrl = resolveBaseUrl(options.baseUrl);
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.now = options.now ?? (() => new Date());
    this.sleep = options.sleep ?? defaultSleep;
    this.pageSize = Math.min(Math.max(options.pageSize ?? 100, 1), 100);
    this.maxStationPages = options.maxStationPages ?? 100;
    this.maxRateLimitRetries = options.maxRateLimitRetries ?? 3;
    this.rateLimitBaseDelayMs = options.rateLimitBaseDelayMs ?? 1500;
    this.requestTimeoutMs = options.requestTimeoutMs ?? 20_000;

    if (typeof this.fetchImpl !== "function") {
      throw new ProviderError(
        "FUSIONSOLAR",
        "No fetch implementation is available.",
      );
    }
  }

  async listPlants(): Promise<NormalizedPlant[]> {
    const plants = new Map<string, NormalizedPlant>();

    for (let pageNo = 1; pageNo <= this.maxStationPages; pageNo++) {
      const data = await this.post<unknown>("/stations", {
        pageNo,
        pageSize: this.pageSize,
      });
      const record = asRecord(data);
      const list = record && Array.isArray(record.list) ? record.list : [];

      for (const entry of list) {
        const station = asRecord(entry);
        if (!station) continue;

        const externalCode = toScalarString(
          station.plantCode ?? station.stationCode,
        );
        if (!externalCode) continue;

        plants.set(externalCode, {
          externalCode,
          name:
            toScalarString(station.plantName ?? station.stationName) ??
            externalCode,
          capacityKwp: toNumberOrNull(station.capacity),
          latitude: toNumberOrNull(station.latitude ?? station.lat),
          longitude: toNumberOrNull(station.longitude ?? station.lng),
        });
      }

      if (list.length < this.pageSize) break;
    }

    return [...plants.values()];
  }

  async getRealtime(codes: string[]): Promise<NormalizedReading[]> {
    if (codes.length === 0) return [];

    const data = await this.post<unknown>("/getStationRealKpi", {
      stationCodes: codes.join(","),
    });

    const items = Array.isArray(data) ? data : [];
    const wanted = new Set(codes);
    const readings: NormalizedReading[] = [];
    const ts = this.now();

    for (const entry of items) {
      const item = asRecord(entry);
      if (!item) continue;

      const externalCode = toScalarString(
        item.stationCode ?? item.plantCode,
      );
      if (!externalCode || !wanted.has(externalCode)) continue;

      const metrics = asRecord(item.dataItemMap) ?? {};

      readings.push({
        externalCode,
        ts,
        energyTodayKwh: toNumberOrZero(metrics.day_power),
        energyMonthKwh: toNumberOrZero(metrics.month_power),
        energyTotalKwh: toNumberOrZero(metrics.total_power),
        powerKw:
          toNumberOrNull(
            metrics.current_power ??
              metrics.active_power ??
              metrics.power,
          ) ?? null,
        health: mapFusionSolarHealth(metrics.real_health_state),
        raw: metrics,
      });
    }

    return readings;
  }

  async getAlarms(
    codes: string[],
    from: Date,
    to: Date,
  ): Promise<NormalizedAlarm[]> {
    if (codes.length === 0) return [];

    const data = await this.post<unknown>("/getAlarmList", {
      stationCodes: codes.join(","),
      beginTime: from.getTime(),
      endTime: to.getTime(),
      language: "en_UK",
      types: "1,2,3,4,5,6",
    });

    const record = asRecord(data);
    const items = Array.isArray(data)
      ? data
      : record && Array.isArray(record.list)
        ? record.list
        : [];

    const wanted = new Set(codes);
    const alarms: NormalizedAlarm[] = [];

    for (const entry of items) {
      const alarm = asRecord(entry);
      if (!alarm) continue;

      const plantExternalCode = toScalarString(
        alarm.stationCode ?? alarm.plantCode,
      );
      if (!plantExternalCode || !wanted.has(plantExternalCode)) continue;

      const raisedAt =
        toDateOrNull(
          alarm.raiseTime ?? alarm.occurTime ?? alarm.happenTime ?? alarm.time,
        ) ?? this.now();
      const resolvedAt = toDateOrNull(
        alarm.recoverTime ??
          alarm.clearTime ??
          alarm.recoveryTime ??
          alarm.resolvedAt,
      );
      const message =
        toScalarString(
          alarm.alarmName ?? alarm.alarmCause ?? alarm.description ?? alarm.message,
        ) ?? "FusionSolar alarm";
      const rawId = toScalarString(
        alarm.alarmId ?? alarm.id ?? alarm.alarmSn,
      );
      const externalId =
        rawId ??
        `${plantExternalCode}:${raisedAt.getTime()}:${message.slice(0, 80)}`;

      alarms.push({
        plantExternalCode,
        externalId,
        severity: mapAlarmSeverity(
          alarm.alarmLevel ?? alarm.severity ?? alarm.level,
        ),
        message,
        device:
          toScalarString(alarm.devName ?? alarm.deviceName ?? alarm.device) ??
          null,
        raisedAt,
        resolvedAt,
        raw: alarm,
      });
    }

    return alarms;
  }

  private async post<T>(
    path: string,
    body: Record<string, unknown>,
  ): Promise<T> {
    let rateLimitAttempt = 0;
    let authRetried = false;

    for (;;) {
      const token = await this.ensureSession();
      const response = await this.send(`${this.baseUrl}${path}`, body, token);

      if (response.status === 401 || response.status === 403) {
        if (!authRetried) {
          authRetried = true;
          invalidateSessionToken(this.connectionId);
          continue;
        }
        throw new ProviderAuthError(
          "FUSIONSOLAR",
          "FusionSolar rejected the session.",
        );
      }

      if (response.status === 429) {
        const delay = this.rateLimitDelay(rateLimitAttempt, response.headers);
        if (rateLimitAttempt < this.maxRateLimitRetries) {
          await this.sleep(delay);
          rateLimitAttempt += 1;
          continue;
        }
        throw new ProviderRateLimitError(
          "FUSIONSOLAR",
          "FusionSolar rate limit reached.",
          delay,
        );
      }

      if (!response.ok) {
        throw new ProviderError(
          "FUSIONSOLAR",
          `FusionSolar request failed (HTTP ${response.status}).`,
        );
      }

      if (!response.payload) {
        throw new ProviderError(
          "FUSIONSOLAR",
          "FusionSolar returned an invalid response.",
        );
      }

      if (response.payload.success === true) {
        return response.payload.data as T;
      }

      const failCode = toNumberOrNull(response.payload.failCode);

      if (failCode === LOGIN_EXPIRED_FAIL_CODE) {
        if (!authRetried) {
          authRetried = true;
          invalidateSessionToken(this.connectionId);
          continue;
        }
        throw new ProviderAuthError(
          "FUSIONSOLAR",
          "FusionSolar session expired and re-login was rejected.",
        );
      }

      if (failCode === FREQUENCY_TOO_HIGH_FAIL_CODE) {
        const delay = this.rateLimitDelay(rateLimitAttempt);
        if (rateLimitAttempt < this.maxRateLimitRetries) {
          await this.sleep(delay);
          rateLimitAttempt += 1;
          continue;
        }
        throw new ProviderRateLimitError(
          "FUSIONSOLAR",
          "FusionSolar rate limit reached.",
          delay,
        );
      }

      throw new ProviderError(
        "FUSIONSOLAR",
        `FusionSolar request failed (failCode ${failCode ?? "unknown"}).`,
      );
    }
  }

  private ensureSession(): Promise<string> {
    return getOrCreateSessionToken(this.connectionId, () => this.login());
  }

  private async login(): Promise<string> {
    let rateLimitAttempt = 0;

    for (;;) {
      const response = await this.send(`${this.baseUrl}/login`, {
        userName: this.userName,
        systemCode: this.systemCode,
      });

      if (response.status === 429) {
        const delay = this.rateLimitDelay(rateLimitAttempt, response.headers);
        if (rateLimitAttempt < this.maxRateLimitRetries) {
          await this.sleep(delay);
          rateLimitAttempt += 1;
          continue;
        }
        throw new ProviderRateLimitError(
          "FUSIONSOLAR",
          "FusionSolar login rate limit reached.",
          delay,
        );
      }

      if (response.status === 401 || response.status === 403) {
        throw new ProviderAuthError(
          "FUSIONSOLAR",
          "FusionSolar login failed. Check the username and system code.",
        );
      }

      if (!response.ok) {
        throw new ProviderError(
          "FUSIONSOLAR",
          `FusionSolar login failed (HTTP ${response.status}).`,
        );
      }

      if (!response.payload) {
        throw new ProviderAuthError(
          "FUSIONSOLAR",
          "FusionSolar login failed. Check the username and system code.",
        );
      }

      if (response.payload.success !== true) {
        const failCode = toNumberOrNull(response.payload.failCode);
        if (failCode === FREQUENCY_TOO_HIGH_FAIL_CODE) {
          const delay = this.rateLimitDelay(rateLimitAttempt);
          if (rateLimitAttempt < this.maxRateLimitRetries) {
            await this.sleep(delay);
            rateLimitAttempt += 1;
            continue;
          }
          throw new ProviderRateLimitError(
            "FUSIONSOLAR",
            "FusionSolar login rate limit reached.",
            delay,
          );
        }
        throw new ProviderAuthError(
          "FUSIONSOLAR",
          "FusionSolar login failed. Check the username and system code.",
        );
      }

      const token = extractXsrfToken(response.headers);
      if (!token) {
        throw new ProviderAuthError(
          "FUSIONSOLAR",
          "FusionSolar login succeeded but no session token was returned.",
        );
      }

      return token;
    }
  }

  private async send(
    url: string,
    body: Record<string, unknown>,
    token?: string,
  ): Promise<RawResponse> {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      accept: "application/json",
    };
    if (token) {
      headers["XSRF-TOKEN"] = token;
    }

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(this.requestTimeoutMs),
      });
    } catch {
      throw new ProviderError(
        "FUSIONSOLAR",
        "FusionSolar request failed (network error).",
      );
    }

    let payload: ApiEnvelope | null = null;
    const text = await response.text();
    if (text) {
      try {
        const parsed: unknown = JSON.parse(text);
        const record = asRecord(parsed);
        if (record) payload = record as ApiEnvelope;
      } catch {
        payload = null;
      }
    }

    return {
      ok: response.ok,
      status: response.status,
      headers: response.headers,
      payload,
    };
  }

  private rateLimitDelay(attempt: number, headers?: Headers): number {
    const retryAfter = headers?.get("retry-after");
    if (retryAfter) {
      const seconds = Number(retryAfter);
      if (Number.isFinite(seconds) && seconds >= 0) {
        return Math.min(seconds * 1000, 60_000);
      }
    }
    return Math.min(
      this.rateLimitBaseDelayMs * 2 ** attempt,
      60_000,
    );
  }
}

function resolveBaseUrl(value: string | null | undefined): string {
  const raw = (value?.trim() || DEFAULT_FUSIONSOLAR_BASE_URL).replace(
    /\/+$/,
    "",
  );

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ProviderError("FUSIONSOLAR", "Invalid FusionSolar base URL.");
  }

  const isLocal =
    parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol !== "https:" && !isLocal) {
    throw new ProviderError(
      "FUSIONSOLAR",
      "FusionSolar base URL must use HTTPS.",
    );
  }

  return raw;
}
