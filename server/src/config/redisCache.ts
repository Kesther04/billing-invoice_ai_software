// server/src/config/redisCache.ts
import { redisConnection } from "./redis";

/** Thin JSON cache on top of the shared Redis connection — used by the
 *  risk-scoring and forecast jobs, which have no Prisma model of their own
 *  to persist results into. */
export async function cacheSet<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
  await redisConnection.set(key, JSON.stringify(value), "EX", ttlSeconds);
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const raw = await redisConnection.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}