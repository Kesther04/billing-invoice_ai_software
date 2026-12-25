// server/src/jobs/index.ts
import type { Worker } from "bullmq";
import { allQueues, queueEvents } from "../config/queues";
import { registerScheduledJobs } from "../config/scheduler";
import { registerReminderListeners } from "../modules/revenue-automation/reminders/reminder.listeners";
import { registerRiskListeners } from "../modules/revenue-intelligence/risk/risk.listeners";
import { registerForecastListeners } from "../modules/revenue-intelligence/forecast/forecast.listeners";
import { registerNotificationListeners } from "../modules/notifications/notification.listeners";
import { createReminderWorker } from "./workers/reminder.worker";
import { createRecurringInvoiceWorker } from "./workers/recurringInvoice.worker";
import { createRiskScoringWorker } from "./workers/riskScoring.worker";
import { createForecastWorker } from "./workers/forecast.worker";
import { logger } from "../shared/utils/logger";
import { captureError } from "../shared/utils/monitoring";

let workers: Worker[] = [];

/** Starts every worker, wires the event-driven listeners, and registers
 *  the repeatable (cron) jobs. Call once at boot. */
export async function startJobSystem(): Promise<void> {
  registerReminderListeners();
  registerRiskListeners();
  registerForecastListeners();
  registerNotificationListeners();

  workers = [
    createReminderWorker(),
    createRecurringInvoiceWorker(),
    createRiskScoringWorker(),
    createForecastWorker(),
  ];

  workers.forEach((worker) => {
    worker.on("failed", (job, err) => {
      captureError(err, { source: `job:${worker.name}`, jobId: job?.id, jobName: job?.name, attempt: job?.attemptsMade });
    });
    worker.on("error", (err) => logger.error({ err, queue: worker.name }, "[jobs] worker error"));
  });

  await registerScheduledJobs();
  logger.info({ workers: workers.map((w) => w.name) }, "[jobs] job system started");
}

/** Graceful shutdown — lets in-flight jobs finish instead of being killed
 *  mid-processing (which is exactly what produces a "stalled" job). */
export async function stopJobSystem(): Promise<void> {
  await Promise.all(workers.map((worker) => worker.close()));
  await Promise.all(queueEvents.map((events) => events.close()));
  await Promise.all(allQueues.map((queue) => queue.close()));
  logger.info("[jobs] job system stopped");
}