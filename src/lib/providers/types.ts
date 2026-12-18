export type ProviderPlatform = "FUSIONSOLAR" | "SOLIS" | "GOODWE";

export type ProviderHealth = "ONLINE" | "OFFLINE" | "FAULT" | "UNKNOWN";

export type ProviderAlarmSeverity = "CRITICAL" | "WARNING" | "INFO";

export type NormalizedPlant = {
  externalCode: string;
  name: string;
  capacityKwp: number | null;
  latitude: number | null;
  longitude: number | null;
};

export type NormalizedReading = {
  externalCode: string;
  ts: Date;
  energyTodayKwh: number;
  energyMonthKwh: number;
  energyTotalKwh: number;
  powerKw: number | null;
  health: ProviderHealth;
  raw: unknown;
};

/** Energy a plant produced on one (completed) day, as reported by the vendor. */
export type NormalizedDailyEnergy = {
  externalCode: string;
  /** Any instant inside that plant-local day (the vendor's day marker). */
  collectedAt: Date;
  energyKwh: number;
};

export type NormalizedAlarm = {
  plantExternalCode: string;
  externalId: string;
  severity: ProviderAlarmSeverity;
  message: string;
  device: string | null;
  raisedAt: Date;
  resolvedAt: Date | null;
  raw: unknown;
};

export interface ProviderAdapter {
  /** False means alarms are unavailable, not that every alarm is resolved. */
  readonly supportsAlarms?: boolean;
  listPlants(): Promise<NormalizedPlant[]>;
  getRealtime(codes: string[]): Promise<NormalizedReading[]>;
  getAlarms(
    codes: string[],
    from: Date,
    to: Date,
  ): Promise<NormalizedAlarm[]>;
  /**
   * Optional: daily energy history, used to backfill ranking history.
   * Adapters that cannot provide it simply leave it out.
   */
  getDailyEnergy?(
    codes: string[],
    from: Date,
    to: Date,
  ): Promise<NormalizedDailyEnergy[]>;
}

export class ProviderError extends Error {
  readonly platform: ProviderPlatform;

  constructor(platform: ProviderPlatform, message: string) {
    super(message);
    this.name = "ProviderError";
    this.platform = platform;
  }
}

export class ProviderAuthError extends ProviderError {
  constructor(platform: ProviderPlatform, message: string) {
    super(platform, message);
    this.name = "ProviderAuthError";
  }
}

export class ProviderRateLimitError extends ProviderError {
  readonly retryAfterMs: number;

  constructor(
    platform: ProviderPlatform,
    message: string,
    retryAfterMs: number,
  ) {
    super(platform, message);
    this.name = "ProviderRateLimitError";
    this.retryAfterMs = retryAfterMs;
  }
}

export class NotImplementedError extends Error {
  constructor(platformName: string) {
    super(`${platformName} integration is not available yet.`);
    this.name = "NotImplementedError";
  }
}
