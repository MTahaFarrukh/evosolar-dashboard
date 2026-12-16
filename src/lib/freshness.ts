export const STALE_AFTER_MINUTES = 25;

export type FreshnessState = "none" | "fresh" | "stale";

export type Freshness = {
  state: FreshnessState;
  /** Whole minutes since the last update; null when there was none. */
  minutes: number | null;
  /** Short human text, for example "4 min ago". */
  ago: string;
};

export function formatAgo(minutes: number): string {
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h ago`;

  return `${Math.floor(hours / 24)} d ago`;
}

/**
 * Classifies how old the latest data is so stale data is never shown as
 * live. A date in the future (clock skew) counts as just now.
 */
export function getFreshness(
  lastAt: Date | string | null | undefined,
  now: Date = new Date(),
  staleAfterMinutes: number = STALE_AFTER_MINUTES,
): Freshness {
  if (!lastAt) return { state: "none", minutes: null, ago: "no data yet" };

  const last = lastAt instanceof Date ? lastAt : new Date(lastAt);
  if (Number.isNaN(last.getTime())) {
    return { state: "none", minutes: null, ago: "no data yet" };
  }

  const minutes = Math.max(
    0,
    Math.floor((now.getTime() - last.getTime()) / 60_000),
  );

  return {
    state: minutes > staleAfterMinutes ? "stale" : "fresh",
    minutes,
    ago: formatAgo(minutes),
  };
}
