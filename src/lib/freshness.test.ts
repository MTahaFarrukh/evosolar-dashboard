import { describe, expect, it } from "vitest";
import { formatAgo, getFreshness, STALE_AFTER_MINUTES } from "./freshness";

const NOW = new Date("2026-12-14T10:00:00.000Z");
const minutesBefore = (m: number) => new Date(NOW.getTime() - m * 60_000);

describe("getFreshness", () => {
  it("reports no data for null, undefined and invalid dates", () => {
    expect(getFreshness(null, NOW).state).toBe("none");
    expect(getFreshness(undefined, NOW).state).toBe("none");
    expect(getFreshness("not-a-date", NOW).state).toBe("none");
  });

  it("is fresh up to and including the stale threshold", () => {
    expect(getFreshness(minutesBefore(0), NOW)).toMatchObject({
      state: "fresh",
      minutes: 0,
      ago: "just now",
    });
    expect(getFreshness(minutesBefore(10), NOW).state).toBe("fresh");
    expect(getFreshness(minutesBefore(STALE_AFTER_MINUTES), NOW).state).toBe(
      "fresh",
    );
  });

  it("is stale once older than 25 minutes", () => {
    const result = getFreshness(minutesBefore(STALE_AFTER_MINUTES + 1), NOW);
    expect(result.state).toBe("stale");
    expect(result.minutes).toBe(26);
  });

  it("accepts ISO strings", () => {
    expect(getFreshness(minutesBefore(5).toISOString(), NOW)).toMatchObject({
      state: "fresh",
      minutes: 5,
    });
  });

  it("treats a future timestamp as just now", () => {
    const future = new Date(NOW.getTime() + 5 * 60_000);
    expect(getFreshness(future, NOW)).toMatchObject({
      state: "fresh",
      minutes: 0,
    });
  });

  it("honours a custom threshold", () => {
    expect(getFreshness(minutesBefore(12), NOW, 10).state).toBe("stale");
  });
});

describe("formatAgo", () => {
  it("formats minutes, hours and days", () => {
    expect(formatAgo(0)).toBe("just now");
    expect(formatAgo(4)).toBe("4 min ago");
    expect(formatAgo(60)).toBe("1 h ago");
    expect(formatAgo(125)).toBe("2 h ago");
    expect(formatAgo(60 * 49)).toBe("2 d ago");
  });
});
