// server/src/jobs/workers/reminder.worker.ts
import { Worker, type Job } from "bullmq";
import { redisConnection } from "../../config/redis";
import { QUEUE_NAMES } from "../../config/queues";
import * as reminderService from "../../modules/revenue-automation/reminders/reminder.service";
import type { ReminderJobData } from "../../modules/revenue-automation/reminders/reminder.types";
import { logger } from "../../shared/utils/logger";

export function createReminderWorker(): Worker {
  return new Worker(
    QUEUE_NAMES.REMINDERS,
    async (job: Job) => {
      if (job.name === "send") {
        await reminderService.processSendReminderJob(job.data as ReminderJobData);
        return;
      }
      if (job.name === "sweep-missed") {
        const result = await reminderService.runMissedReminderSweep();
        if (result.scheduled > 0) {
          logger.info({ result }, "[reminder.worker] sweep-missed scheduled catch-up reminders");
        }
        return;
      }
      if (job.name === "detect-overdue") {
        const result = await reminderService.runOverdueDetection();
        if (result.markedOverdue > 0) {
          logger.info({ result }, "[reminder.worker] marked invoices overdue");
        }
        return;
      }
      logger.warn({ jobName: job.name }, "[reminder.worker] unknown job name");
    },
    { connection: redisConnection, concurrency: 5 }
  );
}