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
