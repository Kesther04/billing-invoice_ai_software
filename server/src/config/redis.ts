// server/src/config/redis.ts
import Redis from "ioredis";
import { env } from "./env";
import { logger } from "../shared/utils/logger";

/**
 * Single shared Redis connection for every BullMQ Queue/Worker/QueueEvents
 * in the app, plus the risk-scoring/forecast result cache. BullMQ opens its
 * own duplicate connections per Worker/QueueEvents under the hood, but they
 * all clone from this one's options, so REDIS_URL is only parsed once.
 *
 * maxRetriesPerRequest must be null — BullMQ blocks on this connection
 * (it issues blocking commands under the hood), and ioredis' default retry
 * behaviour is incompatible with that.
 */
export const redisConnection = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
});

redisConnection.on("error", (err) => {
  logger.error({ err }, "[redis] connection error");
});

redisConnection.on("connect", () => {
  logger.info("[redis] connected");
});