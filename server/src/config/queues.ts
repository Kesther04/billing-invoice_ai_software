// server/src/config/queues.ts
import { Queue, QueueEvents, type QueueOptions, type JobsOptions } from "bullmq";
import { redisConnection } from "./redis";
import { logger } from "../shared/utils/logger";

export const QUEUE_NAMES = {
  REMINDERS:           "reminders",
  RECURRING_INVOICES:  "recurring-invoices",
  RISK_SCORING:        "risk-scoring",
  FORECASTS:           "forecasts",
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

const defaultJobOptions: JobsOptions = {
  attempts: 5,
  backoff: { type: "exponential", delay: 10_000 },
  // Keep a trail of recent completions/failures instead of wiping them
  // immediately — that history is what the "stuck jobs" view below reads.
  removeOnComplete: { age: 24 * 60 * 60, count: 500 },
  removeOnFail: { age: 7 * 24 * 60 * 60, count: 2000 },
};

const queueOptions: QueueOptions = {
  connection: redisConnection,
  defaultJobOptions,
};

export const reminderQueue         = new Queue(QUEUE_NAMES.REMINDERS, queueOptions);
export const recurringInvoiceQueue = new Queue(QUEUE_NAMES.RECURRING_INVOICES, queueOptions);
export const riskScoringQueue      = new Queue(QUEUE_NAMES.RISK_SCORING, queueOptions);
export const forecastQueue         = new Queue(QUEUE_NAMES.FORECASTS, queueOptions);

export const allQueues: Queue[] = [reminderQueue, recurringInvoiceQueue, riskScoringQueue, forecastQueue];

/**
 * One QueueEvents listener per queue — this is what actually logs
 * failures and stalls as they happen. A "stalled" job is one BullMQ's own
 * lock-renewal detected as abandoned (its worker died mid-processing) and
 * moved back to waiting (or to failed, once stalled `maxStalledCount`
 * times); without this listener both are invisible until someone thinks
 * to go dig through Redis.
 */
export const queueEvents: QueueEvents[] = allQueues.map((queue) => {
  const events = new QueueEvents(queue.name, { connection: redisConnection });

  events.on("failed", ({ jobId, failedReason }) => {
    logger.error({ queue: queue.name, jobId, failedReason }, "[queue] job failed");
  });

  events.on("stalled", ({ jobId }) => {
    logger.warn({ queue: queue.name, jobId }, "[queue] job stalled — worker may have died mid-job");
  });

  return events;
});

// A job "stuck" longer than this is still technically active (BullMQ's own
// stall detection hasn't kicked in), but is taking far longer than a
// reminder send / sweep / scoring pass reasonably should.
const STUCK_THRESHOLD_MS = 10 * 60 * 1000;

export interface QueueHealth {
  queue: string;
  counts: Record<string, number>;
  stuck: { id: string | undefined; name: string; data: unknown; processingForMs: number }[];
  recentFailures: { id: string | undefined; name: string; attemptsMade: number; failedReason?: string; finishedOn?: number }[];
}

export async function getQueueHealth(queue: Queue): Promise<QueueHealth> {
  const [counts, active, failed] = await Promise.all([
    queue.getJobCounts("waiting", "active", "completed", "failed", "delayed"),
    queue.getJobs(["active"], 0, 50),
    queue.getJobs(["failed"], 0, 20),
  ]);

  const now = Date.now();
  const stuck = active
    .filter((job) => job.processedOn != null && now - job.processedOn > STUCK_THRESHOLD_MS)
    .map((job) => ({
      id: job.id,
      name: job.name,
      data: job.data,
      processingForMs: now - (job.processedOn as number),
    }));

  return {
    queue: queue.name,
    counts,
    stuck,
    recentFailures: failed.map((job) => ({
      id: job.id,
      name: job.name,
      attemptsMade: job.attemptsMade,
      failedReason: job.failedReason,
      finishedOn: job.finishedOn,
    })),
  };
}

export async function getAllQueuesHealth(): Promise<QueueHealth[]> {
  return Promise.all(allQueues.map(getQueueHealth));
}