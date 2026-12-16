import type {
  NormalizedAlarm,
  NormalizedDailyEnergy,
  NormalizedPlant,
  NormalizedReading,
  ProviderAdapter,
  ProviderAlarmSeverity,
  ProviderHealth,
} from "../types";

const KARACHI_OFFSET_MS = 5 * 60 * 60 * 1000;
const SLOT_MS = 30 * 60 * 1000;

type MockPlantSeed = {
  name: string;
  capacityKwp: number;
  latitude: number;
  longitude: number;
  health: ProviderHealth;
};

const MOCK_PLANT_SEEDS: MockPlantSeed[] = [
  {
    name: "EvoSolar Villa - DHA Phase 6",
    capacityKwp: 10.5,
    latitude: 24.8036,
    longitude: 67.0321,
    health: "ONLINE",
  },
  {
    name: "EvoSolar Rooftop - Gulberg",
    capacityKwp: 7.2,
    latitude: 31.5178,
    longitude: 74.3482,
    health: "ONLINE",
  },
  {
    name: "EvoSolar Farmhouse - Bedian Road",
    capacityKwp: 15,
    latitude: 31.4698,
    longitude: 74.4012,
    health: "OFFLINE",
  },
  {
    name: "EvoSolar Residence - F-7",
    capacityKwp: 5.4,
    latitude: 33.7215,
    longitude: 73.0433,
    health: "FAULT",
  },
  {
    name: "EvoSolar Site - Capacity Pending",
    capacityKwp: 0,
    latitude: 30.1978,
    longitude: 71.4697,
    health: "ONLINE",
  },
];

const ALARM_MESSAGES: Record<ProviderAlarmSeverity, string[]> = {
  CRITICAL: [
    "Inverter communication lost",
    "Grid voltage out of range",
    "String current imbalance detected",
  ],
  WARNING: [
    "Low string current on input 2",
    "Battery temperature above warning threshold",
    "Grid frequency fluctuation detected",
  ],
  INFO: [
    "Inverter firmware update available",
    "Planned grid outage acknowledged",
    "Daily self-check completed",
  ],
};

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function karachiDateParts(ts: Date) {
  const local = new Date(ts.getTime() + KARACHI_OFFSET_MS);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  const day = local.getUTCDate();
  const hours = local.getUTCHours() + local.getUTCMinutes() / 60;
  return { year, month, day, hours, local };
}

function localDayStartMs(ts: Date): number {
  const { year, month, day } = karachiDateParts(ts);
  return Date.UTC(year, month, day) - KARACHI_OFFSET_MS;
}

function localDayKey(ts: Date): string {
  const { year, month, day } = karachiDateParts(ts);
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

type GeneratedPlant = Omit<NormalizedPlant, "capacityKwp"> & {
  capacityKwp: number;
  health: ProviderHealth;
};

export class MockAdapter implements ProviderAdapter {
  private readonly plants: GeneratedPlant[];
  private readonly now: () => Date;

  constructor(connectionId: string, now: () => Date = () => new Date()) {
    this.now = now;
    const codeBase = 90_000_000 + (hashString(connectionId) % 9_000_000);
    this.plants = MOCK_PLANT_SEEDS.map((seed, index) => ({
      externalCode: `NE=${codeBase + index}`,
      name: seed.name,
      capacityKwp: seed.capacityKwp,
      latitude: seed.latitude,
      longitude: seed.longitude,
      health: seed.health,
    }));
  }

  async listPlants(): Promise<NormalizedPlant[]> {
    return this.plants.map(
      ({ externalCode, name, capacityKwp, latitude, longitude }) => ({
        externalCode,
        name,
        capacityKwp,
        latitude,
        longitude,
      }),
    );
  }

  async getRealtime(codes: string[]): Promise<NormalizedReading[]> {
    const wanted = new Set(codes);
    const now = this.now();
    const readings: NormalizedReading[] = [];

    for (const plant of this.plants) {
      if (!wanted.has(plant.externalCode)) continue;
      readings.push(...this.generateDayReadings(plant, now));
    }

    return readings;
  }

  /** Deterministic fake history so "Backfill history" can be tried in mock mode. */
  async getDailyEnergy(
    codes: string[],
    from: Date,
    to: Date,
  ): Promise<NormalizedDailyEnergy[]> {
    const wanted = new Set(codes);
    const DAY_MS = 24 * 60 * 60 * 1000;
    const rows: NormalizedDailyEnergy[] = [];

    for (const plant of this.plants) {
      if (!wanted.has(plant.externalCode)) continue;

      for (let t = from.getTime(); t <= to.getTime(); t += DAY_MS) {
        // Noon in Karachi (07:00 UTC) is inside that local day.
        const day = new Date(t);
        const collectedAt = new Date(
          Date.UTC(
            day.getUTCFullYear(),
            day.getUTCMonth(),
            day.getUTCDate(),
            7,
          ),
        );
        const variation =
          (hashString(`${plant.externalCode}|${collectedAt.toISOString()}`) %
            120) /
          100;
        const factor = plant.health === "ONLINE" ? 2.4 + variation : 1.1;
        rows.push({
          externalCode: plant.externalCode,
          collectedAt,
          energyKwh: Math.round(plant.capacityKwp * factor * 100) / 100,
        });
      }
    }

    return rows;
  }

  async getAlarms(
    codes: string[],
    from: Date,
    _to: Date,
  ): Promise<NormalizedAlarm[]> {
    const wanted = new Set(codes);
    const now = this.now();
    const alarms: NormalizedAlarm[] = [];

    for (const plant of this.plants) {
      if (!wanted.has(plant.externalCode)) continue;
      alarms.push(...this.generateAlarms(plant, from, now));
    }

    return alarms;
  }

  private generateDayReadings(
    plant: GeneratedPlant,
    now: Date,
  ): NormalizedReading[] {
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    return [
      ...this.generateCompletedDay(plant, yesterday),
      ...this.generateCurrentDay(plant, now),
    ];
  }

  private generateCompletedDay(
    plant: GeneratedPlant,
    dayRef: Date,
  ): NormalizedReading[] {
    return this.generateDaySlots(plant, dayRef, 18.5).readings;
  }

  private generateCurrentDay(
    plant: GeneratedPlant,
    now: Date,
  ): NormalizedReading[] {
    const { hours } = karachiDateParts(now);
    const slice = this.generateDaySlots(plant, now, Math.max(hours, 0));
    const slots = slice.readings;
    const livePower =
      plant.health === "ONLINE"
        ? this.powerAt(hours, slice.usableCapacity, slice.weatherFactor)
        : 0;

    const liveReading: NormalizedReading = {
      externalCode: plant.externalCode,
      ts: now,
      energyTodayKwh: round2(slice.energyToday),
      energyMonthKwh: round2(
        slice.dailyEstimate * Math.max(slice.dayOfMonth - 1, 0) +
          slice.energyToday,
      ),
      energyTotalKwh: round2(
        slice.dailyEstimate * 365 * 2.2 + slice.dailyEstimate * slice.dayOfMonth,
      ),
      powerKw: round2(livePower),
      health: plant.health,
      raw: {
        mock: true,
        live: true,
        at: now.toISOString(),
      },
    };

    const lastSlot = slots[slots.length - 1];
    if (
      lastSlot &&
      Math.abs(lastSlot.ts.getTime() - liveReading.ts.getTime()) < 60_000
    ) {
      slots[slots.length - 1] = liveReading;
    } else {
      slots.push(liveReading);
    }

    return slots;
  }

  private generateDaySlots(
    plant: GeneratedPlant,
    dayRef: Date,
    endHour: number,
  ): {
    readings: NormalizedReading[];
    energyToday: number;
    usableCapacity: number;
    weatherFactor: number;
    dailyEstimate: number;
    dayOfMonth: number;
  } {
    const { year, month, day } = karachiDateParts(dayRef);
    const dayStart = Date.UTC(year, month, day) - KARACHI_OFFSET_MS;
    const dayKey = localDayKey(dayRef);
    const rng = mulberry32(
      hashString(`${plant.externalCode}:${dayKey}:weather`),
    );
    const weatherFactor = 0.68 + rng() * 0.28;
    const usableCapacity = plant.capacityKwp > 0 ? plant.capacityKwp : 6;
    const dailyEstimate = usableCapacity * 4.9 * weatherFactor;

    let energyToday = 0;
    const readings: NormalizedReading[] = [];

    for (
      let offset = 6 * 60 * 60 * 1000;
      offset <= endHour * 60 * 60 * 1000;
      offset += SLOT_MS
    ) {
      const slotHour = offset / (60 * 60 * 1000);
      const powerKw = this.powerAt(
        slotHour,
        usableCapacity,
        weatherFactor,
      );
      energyToday += powerKw * (SLOT_MS / (60 * 60 * 1000));

      readings.push({
        externalCode: plant.externalCode,
        ts: new Date(dayStart + offset),
        energyTodayKwh: round2(energyToday),
        energyMonthKwh: round2(
          dailyEstimate * Math.max(day - 1, 0) + energyToday,
        ),
        energyTotalKwh: round2(
          dailyEstimate * 365 * 2.2 + dailyEstimate * day,
        ),
        powerKw,
        health: "ONLINE",
        raw: {
          mock: true,
          slot: new Date(dayStart + offset).toISOString(),
          weatherFactor: round2(weatherFactor),
        },
      });
    }

    return {
      readings,
      energyToday,
      usableCapacity,
      weatherFactor,
      dailyEstimate,
      dayOfMonth: day,
    };
  }

  private powerAt(
    hour: number,
    usableCapacity: number,
    weatherFactor: number,
  ): number {
    if (hour < 6 || hour > 18.5) return 0;
    const sun = Math.sin((Math.PI * (hour - 6)) / 12.5);
    if (sun <= 0) return 0;
    return round2(usableCapacity * sun * weatherFactor);
  }

  private generateAlarms(
    plant: GeneratedPlant,
    from: Date,
    now: Date,
  ): NormalizedAlarm[] {
    const alarms: NormalizedAlarm[] = [];
    const nowDayStart = localDayStartMs(now);

    if (plant.health === "FAULT" || plant.health === "OFFLINE") {
      const severity: ProviderAlarmSeverity =
        plant.health === "FAULT" ? "CRITICAL" : "WARNING";
      const messages = ALARM_MESSAGES[severity];
      const raisedAt = new Date(now.getTime() - 90 * 60 * 1000);
      const message = messages[0] ?? "Plant health degraded";
      alarms.push({
        plantExternalCode: plant.externalCode,
        externalId: `MOCK-${plant.externalCode}-${localDayKey(now)}-active`,
        severity,
        message,
        device: "Inverter 1",
        raisedAt,
        resolvedAt: null,
        raw: { mock: true, active: true },
      });
    }

    for (let daysAgo = 1; daysAgo <= 7; daysAgo += 1) {
      const dayStart = nowDayStart - daysAgo * 24 * 60 * 60 * 1000;
      const dayTs = new Date(dayStart);
      if (dayTs < from) continue;

      const rng = mulberry32(
        hashString(`${plant.externalCode}:${localDayKey(dayTs)}:alarm`),
      );
      if (rng() > 0.32) continue;

      const severity: ProviderAlarmSeverity =
        rng() > 0.85 ? "CRITICAL" : rng() > 0.45 ? "WARNING" : "INFO";
      const messages = ALARM_MESSAGES[severity];
      const message =
        messages[Math.floor(rng() * messages.length)] ??
        "Informational system event";
      const raisedAt = new Date(
        dayStart + (9 + rng() * 6) * 60 * 60 * 1000,
      );
      const resolvedAt = new Date(
        raisedAt.getTime() + (2 + rng() * 6) * 60 * 60 * 1000,
      );

      alarms.push({
        plantExternalCode: plant.externalCode,
        externalId: `MOCK-${plant.externalCode}-${localDayKey(dayTs)}`,
        severity,
        message,
        device: "Inverter 2",
        raisedAt,
        resolvedAt,
        raw: { mock: true, historical: true },
      });
    }

    return alarms;
  }
}
