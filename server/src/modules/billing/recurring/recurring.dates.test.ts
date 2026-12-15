// server/src/modules/billing/recurring/recurring.dates.test.ts
import { describe, it, expect } from "vitest";
import { computeFirstRunDate, computeNextRunDate } from "./recurring.dates";

const iso = (d: Date) => d.toISOString().slice(0, 10);

describe("monthly recurrence anchored on the 31st", () => {
  it("clamps February to the 28th in a non-leap year, then snaps back to the 31st in March", () => {
    const jan31 = computeFirstRunDate(new Date("2026-01-31T00:00:00Z"), "monthly", 31);
    expect(iso(jan31)).toBe("2026-01-31");

    const feb = computeNextRunDate(jan31, "monthly", 1, 31);
    expect(iso(feb)).toBe("2026-02-28"); // 2026 is not a leap year

    const mar = computeNextRunDate(feb, "monthly", 1, 31);
    expect(iso(mar)).toBe("2026-03-31"); // snaps back once March has a 31st

    const apr = computeNextRunDate(mar, "monthly", 1, 31);
    expect(iso(apr)).toBe("2026-04-30"); // April only has 30 days
  });

  it("clamps to the 29th in a leap-year February", () => {
    const jan31 = new Date("2028-01-31T12:00:00Z");
    const feb = computeNextRunDate(jan31, "monthly", 1, 31);
    expect(iso(feb)).toBe("2028-02-29");
  });
});

describe("other frequencies and anchor days", () => {
  it("advances weekly by 7 × interval days", () => {
    const start = new Date("2026-12-11T12:00:00Z");
    expect(iso(computeNextRunDate(start, "weekly", 2))).toBe("2026-12-25");
  });

  it("advances quarterly (3 months per interval), honoring the day-of-month anchor", () => {
    const start = new Date("2026-01-30T12:00:00Z");
    expect(iso(computeNextRunDate(start, "quarterly", 1, 30))).toBe("2026-04-30");
  });

  it("advances yearly and still clamps a Feb 29 anchor landing in a non-leap year", () => {
    const start = new Date("2028-02-29T12:00:00Z");
    expect(iso(computeNextRunDate(start, "yearly", 1, 29))).toBe("2029-02-28");
  });

  it("handles an ordinary mid-month date with no clamping needed", () => {
    const start = new Date("2026-03-15T12:00:00Z");
    expect(iso(computeNextRunDate(start, "monthly", 1, 15))).toBe("2026-04-15");
  });

  it("an interval > 1 skips the right number of periods (every 2 months)", () => {
    const start = new Date("2026-01-31T12:00:00Z");
    expect(iso(computeNextRunDate(start, "monthly", 2, 31))).toBe("2026-03-31");
  });
});