// server/src/jobs/workers/riskScoring.worker.ts
import { Worker, type Job } from "bullmq";
import { redisConnection } from "../../config/redis";
import { QUEUE_NAMES } from "../../config/queues";
import { computeRiskForAllOrganizations } from "../../modules/revenue-intelligence/risk/risk.service";
import { logger } from "../../shared/utils/logger";

export function createRiskScoringWorker(): Worker {
  return new Worker(
    QUEUE_NAMES.RISK_SCORING,
    async (job: Job) => {
      if (job.name !== "compute") {
        logger.warn({ jobName: job.name }, "[riskScoring.worker] unknown job name");
        return;
      }
      const result = await computeRiskForAllOrganizations();
      logger.info({ result }, "[riskScoring.worker] risk scores recomputed");
    },
    { connection: redisConnection, concurrency: 1 }
  );
}