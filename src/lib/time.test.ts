import { describe, expect, it } from "vitest";
import {
  addDaysToLocalDate,
  dateKeyFromDbDate,
  dateOnlyToUtc,
  getLastNCompletedDateKeys,
  getLocalDateKey,
  getLocalDateParts,
  getMonthToDateKeys,
  getPreviousLocalDateKey,
  getUtcRangeForLocalDate,
} from "./time";

const KARACHI = "Asia/Karachi";

describe("time helpers", () => {
  it("resolves the local date across the UTC midnight boundary", () => {
    const afterLocalMidnight = new Date("2026-06-14T19:30:00.000Z");
    const parts = getLocalDateParts(afterLocalMidnight, KARACHI);

    expect(parts).toEqual({ year: 2026, month: 6, day: 15 });
    expect(getLocalDateKey(parts)).toBe("2026-06-15");
    expect(getPreviousLocalDateKey(afterLocalMidnight, KARACHI)).toBe(
      "2026-06-14",
    );
  });

  it("builds UTC boundaries for a local calendar date", () => {
    const range = getUtcRangeForLocalDate(
      { year: 2026, month: 6, day: 14 },
      KARACHI,
    );

    expect(range.start.toISOString()).toBe("2026-06-13T19:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-06-14T19:00:00.000Z");
  });

  it("adds days across month boundaries", () => {
    expect(addDaysToLocalDate({ year: 2026, month: 3, day: 1 }, -1)).toEqual({
      year: 2026,
      month: 2,
      day: 28,
    });
    expect(addDaysToLocalDate({ year: 2026, month: 12, day: 31 }, 1)).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
  });

  it("returns completed days only for last-N and month-to-date windows", () => {
    const now = new Date("2026-06-15T10:00:00.000Z");

    expect(getLastNCompletedDateKeys(now, KARACHI, 3)).toEqual([
      "2026-06-12",
      "2026-06-13",
      "2026-06-14",
    ]);

    const mtd = getMonthToDateKeys(now, KARACHI);
    expect(mtd).toHaveLength(14);
    expect(mtd[0]).toBe("2026-06-01");
    expect(mtd.at(-1)).toBe("2026-06-14");
  });

  it("uses UTC midnight for date-only database values", () => {
    const date = dateOnlyToUtc({ year: 2026, month: 6, day: 14 });
    expect(date.toISOString()).toBe("2026-06-14T00:00:00.000Z");
    expect(dateKeyFromDbDate(date)).toBe("2026-06-14");
  });
});
