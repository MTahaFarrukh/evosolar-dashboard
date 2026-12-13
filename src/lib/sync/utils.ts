import type { Prisma } from "@prisma/client";

export function toJsonInput(value: unknown): Prisma.InputJsonValue {
  if (value === undefined || value === null) return {};
  try {
    return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
  } catch {
    return {};
  }
}

export function sanitizeSyncError(
  error: unknown,
  secrets: Array<string | null | undefined> = [],
): string {
  let message = "Sync failed.";

  if (error instanceof Error && error.message) {
    message = error.message;
  } else if (typeof error === "string" && error.length > 0) {
    message = error;
  }

  for (const secret of secrets) {
    if (secret && secret.length > 0) {
      message = message.split(secret).join("[redacted]");
    }
  }

  message = message.replace(/\s+/g, " ").trim();
  return message.slice(0, 500) || "Sync failed.";
}
