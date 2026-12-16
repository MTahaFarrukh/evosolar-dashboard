import { isTransientDbError } from "@/lib/db-errors";
import { withDbRetry } from "@/lib/db-retry";
import { decryptJson } from "@/lib/encryption";
import { prisma } from "@/lib/prisma";
import { createProviderAdapter } from "@/lib/providers";
import { withConnectionLock } from "@/lib/providers/locks";
import {
  ProviderAuthError,
  ProviderRateLimitError,
} from "@/lib/providers/types";
import {
  dateKeyFromDbDate,
  dateOnlyToUtc,
  getLastNCompletedDateKeys,
  getLocalDateKey,
  getLocalDateParts,
} from "@/lib/time";
import { extractSecrets } from "./sync";
import { sanitizeSyncError } from "./utils";

export const DEFAULT_BACKFILL_DAYS = 30;
const DEFAULT_TIMEZONE = "Asia/Karachi";
/** Differences below this (kWh) count as "the same value". */
const SAME_ENERGY_EPSILON = 0.0005;

export type BackfillStatus =
  | "OK"
  | "UNSUPPORTED"
  | "AUTH_ERROR"
  | "RATE_LIMITED"
  | "ERROR"
  | "DB_ERROR"
  | "SKIPPED";

export type BackfillOutcome = {
  connectionId: string;
  label: string;
  status: BackfillStatus;
  plants: number;
  created: number;
  corrected: number;
  unchanged: number;
  error?: string;
};

export type BackfillOptions = {
  days?: number;
  now?: Date;
};

function emptyOutcome(
  connectionId: string,
  label: string,
  status: BackfillStatus,
  error?: string,
): BackfillOutcome {
  return {
    connectionId,
    label,
    status,
    plants: 0,
    created: 0,
    corrected: 0,
    unchanged: 0,
    ...(error ? { error } : {}),
  };
}

function safeZone(timeZone: string | null | undefined): string {
  const zone = timeZone?.trim() || DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone }).format(new Date());
    return zone;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

type PlannedStat = {
  plantId: string;
  date: Date;
  energyKwh: number;
  specificYield: number | null;
};

/**
 * Imports the vendor's own daily energy history (default: the last 30
 * completed days) into DailyStat so rankings are useful from day one.
 *
 * Safe to run any number of times:
 * - today (an incomplete day) and anything older than the window is ignored;
 * - missing days are created, never duplicated;
 * - a stored day is only replaced when the vendor reports MORE energy (for
 *   example a day we only saw half of); it is never lowered.
 * It does not change the connection's status.
 */
export async function backfillConnectionHistory(
  connectionId: string,
  options: BackfillOptions = {},
): Promise<BackfillOutcome> {
  const days = Math.min(Math.max(options.days ?? DEFAULT_BACKFILL_DAYS, 1), 90);

  return withConnectionLock(connectionId, async () => {
    const now = options.now ?? new Date();
    const connection = await withDbRetry(() =>
      prisma.connection.findUnique({
        where: { id: connectionId },
        select: {
          id: true,
          label: true,
          platform: true,
          baseUrl: true,
          credentialsEnc: true,
        },
      }),
    );

    if (!connection) {
      return emptyOutcome(connectionId, "unknown", "SKIPPED", "Connection not found.");
    }

    let secrets: string[] = [];

    try {
      const credentials = decryptJson<unknown>(connection.credentialsEnc);
      secrets = extractSecrets(credentials);

      const adapter = createProviderAdapter({
        id: connection.id,
        platform: connection.platform,
        baseUrl: connection.baseUrl,
        credentials,
      });

      if (!adapter.getDailyEnergy) {
        return emptyOutcome(
          connection.id,
          connection.label,
          "UNSUPPORTED",
          "This platform cannot provide daily history yet.",
        );
      }

      const plants = await withDbRetry(() =>
        prisma.plant.findMany({
          where: { connectionId: connection.id },
          select: {
            id: true,
            externalCode: true,
            timezone: true,
            capacityKwp: true,
          },
        }),
      );

      if (plants.length === 0) {
        return emptyOutcome(
          connection.id,
          connection.label,
          "SKIPPED",
          "No plants yet. Run Sync now first.",
        );
      }

      const plantByCode = new Map(
        plants.map((plant) => [plant.externalCode, plant]),
      );

      // Vendor call happens once; everything after it is local and DB work.
      const dayMs = 24 * 60 * 60 * 1000;
      const history = await adapter.getDailyEnergy(
        plants.map((plant) => plant.externalCode),
        new Date(now.getTime() - (days + 2) * dayMs),
        now,
      );

      const allowedByZone = new Map<string, Set<string>>();
      const planned = new Map<string, PlannedStat>();

      for (const row of history) {
        const plant = plantByCode.get(row.externalCode);
        if (!plant) continue;

        const zone = safeZone(plant.timezone);
        let allowed = allowedByZone.get(zone);
        if (!allowed) {
          allowed = new Set(getLastNCompletedDateKeys(now, zone, days));
          allowedByZone.set(zone, allowed);
        }

        const parts = getLocalDateParts(row.collectedAt, zone);
        const key = getLocalDateKey(parts);
        if (!allowed.has(key)) continue;

        const id = `${plant.id}|${key}`;
        const previous = planned.get(id);
        if (previous && previous.energyKwh >= row.energyKwh) continue;

        const specificYield =
          plant.capacityKwp !== null &&
          Number.isFinite(plant.capacityKwp) &&
          plant.capacityKwp > 0
            ? row.energyKwh / plant.capacityKwp
            : null;

        planned.set(id, {
          plantId: plant.id,
          date: dateOnlyToUtc(parts),
          energyKwh: row.energyKwh,
          specificYield,
        });
      }

      const entries = [...planned.values()];
      if (entries.length === 0) {
        return {
          ...emptyOutcome(connection.id, connection.label, "OK"),
          plants: plants.length,
        };
      }

      const existing = await withDbRetry(() =>
        prisma.dailyStat.findMany({
          where: {
            plantId: { in: [...new Set(entries.map((entry) => entry.plantId))] },
            date: {
              in: [
                ...new Map(
                  entries.map((entry) => [entry.date.getTime(), entry.date]),
                ).values(),
              ],
            },
          },
          select: { plantId: true, date: true, energyKwh: true },
        }),
      );
      const existingEnergy = new Map(
        existing.map((row) => [
          `${row.plantId}|${dateKeyFromDbDate(row.date)}`,
          row.energyKwh,
        ]),
      );

      const toCreate: PlannedStat[] = [];
      const toCorrect: PlannedStat[] = [];
      let unchanged = 0;

      for (const entry of entries) {
        const stored = existingEnergy.get(
          `${entry.plantId}|${dateKeyFromDbDate(entry.date)}`,
        );
        if (stored === undefined) {
          toCreate.push(entry);
        } else if (entry.energyKwh > stored + SAME_ENERGY_EPSILON) {
          toCorrect.push(entry);
        } else {
          unchanged += 1;
        }
      }

      // Both writes are idempotent, so each can be retried after a dropped
      // database connection.
      let created = 0;
      if (toCreate.length > 0) {
        const result = await withDbRetry(() =>
          prisma.dailyStat.createMany({
            data: toCreate.map((entry) => ({
              plantId: entry.plantId,
              date: entry.date,
              energyKwh: entry.energyKwh,
              specificYield: entry.specificYield,
            })),
            skipDuplicates: true,
          }),
        );
        created = result.count;
      }

      if (toCorrect.length > 0) {
        await withDbRetry(() =>
          prisma.$transaction(
            toCorrect.map((entry) =>
              prisma.dailyStat.update({
                where: {
                  plantId_date: { plantId: entry.plantId, date: entry.date },
                },
                data: {
                  energyKwh: entry.energyKwh,
                  specificYield: entry.specificYield,
                },
              }),
            ),
          ),
        );
      }

      return {
        connectionId: connection.id,
        label: connection.label,
        status: "OK",
        plants: plants.length,
        created,
        corrected: toCorrect.length,
        unchanged,
      };
    } catch (error) {
      if (isTransientDbError(error)) {
        return emptyOutcome(
          connection.id,
          connection.label,
          "DB_ERROR",
          "Database connection dropped. Nothing was lost; try again.",
        );
      }

      const status: BackfillStatus =
        error instanceof ProviderAuthError
          ? "AUTH_ERROR"
          : error instanceof ProviderRateLimitError
            ? "RATE_LIMITED"
            : "ERROR";

      return emptyOutcome(
        connection.id,
        connection.label,
        status,
        sanitizeSyncError(error, secrets),
      );
    }
  });
}
