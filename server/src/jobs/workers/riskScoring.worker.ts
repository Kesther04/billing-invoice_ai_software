// server/src/jobs/workers/riskScoring.worker.ts
import { Worker, type Job } from "bullmq";
import { redisConnection } from "../../config/redis";
import { QUEUE_NAMES } from "../../config/queues";
import {
  computeRiskForAllOrganizations,
  computeRiskForOrganization,
} from "../../modules/revenue-intelligence/risk/risk.service";
import type { RiskScoringJobData } from "../../modules/revenue-intelligence/risk/risk.types";
import { logger } from "../../shared/utils/logger";

/**
 * Two job types share this queue:
 *  - "compute"     nightly cron, rescores every organization
 *  - "compute-org" event-driven (payment / overdue / settled), rescores
 *                  one organization; enqueued by risk.listeners
 */
export function createRiskScoringWorker(): Worker {
  return new Worker(
    QUEUE_NAMES.RISK_SCORING,
    async (job: Job) => {
      if (job.name === "compute") {
        const result = await computeRiskForAllOrganizations();
        logger.info({ result }, "[riskScoring.worker] risk scores recomputed for all organizations");
        return;
      }

      if (job.name === "compute-org") {
        const { organizationId, reason } = job.data as RiskScoringJobData;
        const snapshot = await computeRiskForOrganization(organizationId);
        logger.info(
          { organizationId, reason, clients: snapshot.clients.length },
          "[riskScoring.worker] risk scores recomputed for organization"
        );
        return;
      }

      logger.warn({ jobName: job.name }, "[riskScoring.worker] unknown job name");
    },
    { connection: redisConnection, concurrency: 1 }
  );
}
