// server/src/jobs/workers/forecast.worker.ts
import { Worker, type Job } from "bullmq";
import { redisConnection } from "../../config/redis";
import { QUEUE_NAMES } from "../../config/queues";
import {
  computeForecastForAllOrganizations,
  computeForecastForOrganization,
} from "../../modules/revenue-intelligence/forecast/forecast.service";
import type { ForecastJobData } from "../../modules/revenue-intelligence/forecast/forecast.types";
import { logger } from "../../shared/utils/logger";

/**
 * "compute"     nightly cron: every organization's forecast rolls forward a day.
 * "compute-org" event-driven: one organization, after a payment, a sent
 *               invoice, a manual settle or the overdue sweep.
 */
export function createForecastWorker(): Worker {
  return new Worker(
    QUEUE_NAMES.FORECASTS,
    async (job: Job) => {
      if (job.name === "compute") {
        const result = await computeForecastForAllOrganizations();
        logger.info({ result }, "[forecast.worker] forecasts recomputed");
        return result;
      }
      if (job.name === "compute-org") {
        const { organizationId, reason } = job.data as ForecastJobData;
        const forecast = await computeForecastForOrganization(organizationId);
        logger.info(
          { organizationId, reason, status: forecast.cashShortage.status, expected14: forecast.forecast.windows.find((w) => w.days === 14)?.expected },
          "[forecast.worker] organization forecast refreshed"
        );
        return { organizationId };
      }
      logger.warn({ jobName: job.name }, "[forecast.worker] unknown job name");
    },
    { connection: redisConnection, concurrency: 2 }
  );
}
