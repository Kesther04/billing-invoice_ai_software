// server/src/config/scheduler.ts
import { reminderQueue, recurringInvoiceQueue, riskScoringQueue, forecastQueue } from "./queues";
import { logger } from "../shared/utils/logger";

/**
 * Registers every repeatable (cron-pattern) job via upsertJobScheduler —
 * BullMQ's current API for repeatables (the old `queue.add(name, data,
 * { repeat })` form is deprecated). upsertJobScheduler dedupes on the
 * scheduler id, so calling this on every boot is safe — it re-asserts the
 * same schedule rather than creating duplicates.
 *
 * recurring-invoices sweeps daily and is the only one that *must* run on a
 * schedule. reminders are mostly scheduled event-drivenly (see
 * reminder.listeners.ts) — "sweep-missed" here is just the safety net for
 * invoices that never got an event-driven schedule.
 */
export async function registerScheduledJobs(): Promise<void> {
  await recurringInvoiceQueue.upsertJobScheduler(
    "recurring-invoices:sweep",
    { pattern: "0 1 * * *" },
    { name: "sweep", data: {} }
  );

  await reminderQueue.upsertJobScheduler(
    "reminders:sweep-missed",
    { pattern: "*/30 * * * *" },
    { name: "sweep-missed", data: {} }
  );

  await riskScoringQueue.upsertJobScheduler(
    "risk-scoring:compute",
    { pattern: "0 2 * * *" },
    { name: "compute", data: {} }
  );

  await forecastQueue.upsertJobScheduler(
    "forecasts:compute",
    { pattern: "0 3 * * *" },
    { name: "compute", data: {} }
  );

  // Hourly, not at midnight: due dates end at midnight UTC, which isn't
  // midnight here, and a server that was off at the time would miss the day.
  await reminderQueue.upsertJobScheduler(
    "reminders:detect-overdue",
    { pattern: "0 * * * *" },
    { name: "detect-overdue", data: {} }
  );

  logger.info("[scheduler] repeatable jobs registered");
}