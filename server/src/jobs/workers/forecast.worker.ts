// server/src/jobs/workers/forecast.worker.ts
import { Worker, type Job } from "bullmq";
import { redisConnection } from "../../config/redis";
import { QUEUE_NAMES } from "../../config/queues";
import { computeForecastForAllOrganizations } from "../../modules/revenue-intelligence/forecast/forecast.service";
import { logger } from "../../shared/utils/logger";

export function createForecastWorker(): Worker {
  return new Worker(
    QUEUE_NAMES.FORECASTS,
    async (job: Job) => {
      if (job.name !== "compute") {
        logger.warn({ jobName: job.name }, "[forecast.worker] unknown job name");
        return;
      }
      const result = await computeForecastForAllOrganizations();
      logger.info({ result }, "[forecast.worker] forecasts recomputed");
    },
    { connection: redisConnection, concurrency: 1 }
  );
}