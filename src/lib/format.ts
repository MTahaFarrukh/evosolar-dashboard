import type { Platform } from "@prisma/client";

const numberFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
});

const integerFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Karachi",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Karachi",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const dateKeyFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "2-digit",
  month: "short",
});

export const PLATFORM_LABELS: Record<Platform, string> = {
  FUSIONSOLAR: "FusionSolar",
  SOLIS: "SolisCloud",
  GOODWE: "GoodWe",
};

export function formatPlatform(platform: Platform): string {
  return PLATFORM_LABELS[platform];
}

export function formatDateKey(key: string): string {
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
  return dateKeyFormatter.format(date);
}

export function formatNumber(value: number): string {
  return numberFormatter.format(Number.isFinite(value) ? value : 0);
}

export function formatInteger(value: number): string {
  return integerFormatter.format(Number.isFinite(value) ? value : 0);
}

export function formatKwh(value: number): string {
  return `${formatNumber(value)} kWh`;
}

export function formatKw(value: number | null): string {
  if (value === null) return "--";
  return `${formatNumber(value)} kW`;
}

export function formatKwp(value: number | null): string {
  if (value === null) return "Not set";
  return `${formatNumber(value)} kWp`;
}

export function formatSpecificYield(value: number): string {
  return `${formatNumber(value)} kWh/kWp`;
}

export function formatDate(date: Date | null): string {
  return date ? dateFormatter.format(date) : "Never";
}

export function formatDateTime(date: Date | null): string {
  return date ? dateTimeFormatter.format(date) : "Never";
}

export function formatPercent(value: number, digits = 0): string {
  return `${value.toFixed(digits)}%`;
}
