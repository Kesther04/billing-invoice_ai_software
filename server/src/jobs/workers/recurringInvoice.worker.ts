// server/src/jobs/workers/recurringInvoice.worker.ts
import { Worker, type Job } from "bullmq";
import { redisConnection } from "../../config/redis";
import { QUEUE_NAMES } from "../../config/queues";
import { generateDueInvoices } from "../../modules/billing/recurring/recurring.generator";
import { logger } from "../../shared/utils/logger";

/**
 * Replaces the node-cron based billing/recurring/recurring.cron.ts, which
 * was never wired into server.ts — the daily sweep now runs as a BullMQ
 * repeatable job (registered in config/scheduler.ts) so it gets the same
 * retry/backoff/failure-logging as every other background job.
 */
export function createRecurringInvoiceWorker(): Worker {
  return new Worker(
    QUEUE_NAMES.RECURRING_INVOICES,
    async (job: Job) => {
      if (job.name !== "sweep") {
        logger.warn({ jobName: job.name }, "[recurringInvoice.worker] unknown job name");
        return;
      }

      const result = await generateDueInvoices();
      if (result.generated > 0 || result.errors.length > 0) {
        logger.info({ result }, "[recurringInvoice.worker] sweep complete");
      }

      if (result.errors.length > 0) {
        // Surface per-schedule failures through BullMQ's own retry path
        // rather than swallowing them — schedules that succeeded already
        // advanced their own nextRunDate, so a retry only re-attempts the
        // ones that actually failed.
        throw new Error(`${result.errors.length} schedule(s) failed: ${JSON.stringify(result.errors)}`);
      }
    },
    { connection: redisConnection, concurrency: 1 }
  );
}