// server/src/modules/billing/recurring/recurring.dates.ts
//
// Pure date math for recurring-invoice scheduling — no Prisma, no I/O — so
// the "what's the next run date" edge cases (the 31st, leap-year Februarys,
// quarter/year anchors) can be unit tested without a database. See
// recurring.dates.test.ts.
import type { RecurrenceFrequency } from "./recurring.types";

function daysInMonth(year: number, monthIndex0: number): number {
  // Day 0 of "the month after" is the last day of monthIndex0.
  return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
}

/**
 * Adds `monthsToAdd` calendar months to `date`'s (year, month) bucket, then
 * sets the day to `anchorDay`, clamped to that target month's actual last
 * day.
 *
 * Critically, `anchorDay` is always the fixed day stored on the
 * RecurringInvoice (e.g. 31) — never re-derived from a previously clamped
 * result. That's what makes "the 31st of every month" land on
 * Jan 31 → Feb 28/29 → Mar 31 → Apr 30 → May 31 → ... instead of
 * permanently sliding down to the 28th the first time it hits February.
 */
function addMonthsClamped(date: Date, monthsToAdd: number, anchorDay: number): Date {
  const totalMonths = date.getUTCFullYear() * 12 + date.getUTCMonth() + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const day = Math.min(anchorDay, daysInMonth(targetYear, targetMonth));
  // Noon UTC so no DST/timezone shift can push the stored instant onto the
  // wrong calendar day.
  return new Date(Date.UTC(targetYear, targetMonth, day, 12, 0, 0));
}

/** The anchor day a schedule should store at creation time — explicit
 *  dayOfMonth if given, otherwise derived once from startDate. Recompute
 *  from "the current run's day" is exactly the bug this guards against:
 *  always call this once, store the result, and pass that same value into
 *  every computeNextRunDate call for this schedule's lifetime. */
export function resolveAnchorDay(startDate: Date, dayOfMonth?: number): number {
  return dayOfMonth ?? startDate.getUTCDate();
}

export function computeFirstRunDate(
  startDate: Date,
  frequency: RecurrenceFrequency,
  dayOfMonth?: number
): Date {
  if (frequency === "weekly") {
    return new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate(), 12, 0, 0));
  }
  const first = addMonthsClamped(startDate, 0, resolveAnchorDay(startDate, dayOfMonth));
  // "The 5th, starting on the 24th" means the 5th of next month, not a
  // 5th that has already gone by.
  const startDay = Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate());
  return first.getTime() < startDay ? addMonthsClamped(startDate, 1, resolveAnchorDay(startDate, dayOfMonth)) : first;
}

/**
 * Given the schedule's *previous* run date, returns its next one.
 * `dayOfMonth` must be the schedule's fixed anchor (see resolveAnchorDay) —
 * falling back to `current`'s own day-of-month is only a safety net for
 * malformed data and will drift a short-month clamp forward permanently if
 * relied on, so callers should always pass the stored anchor explicitly.
 */
export function computeNextRunDate(
  current: Date,
  frequency: RecurrenceFrequency,
  interval: number,
  dayOfMonth?: number
): Date {
  switch (frequency) {
    case "weekly":
      return new Date(current.getTime() + interval * 7 * 24 * 60 * 60 * 1000);
    case "monthly":
      return addMonthsClamped(current, interval, dayOfMonth ?? current.getUTCDate());
    case "quarterly":
      return addMonthsClamped(current, interval * 3, dayOfMonth ?? current.getUTCDate());
    case "yearly":
      return addMonthsClamped(current, interval * 12, dayOfMonth ?? current.getUTCDate());
    default: {
      const exhaustive: never = frequency;
      throw new Error(`Unknown recurrence frequency: ${exhaustive}`);
    }
  }
}