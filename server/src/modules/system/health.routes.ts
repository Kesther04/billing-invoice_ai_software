// server/src/modules/system/health.routes.ts
import { Router } from "express";
import prisma from "../../config/prisma";
import { redisConnection } from "../../config/redis";
import { logger } from "../../shared/utils/logger";

const CHECK_TIMEOUT_MS = 3000;

async function check(name: string, run: () => Promise<unknown>): Promise<"ok" | "down"> {
  let timer: NodeJS.Timeout | undefined;
  try {
    // Redis commands queue forever while disconnected, hence the timeout.
    await Promise.race([
      run(),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timed out")), CHECK_TIMEOUT_MS); }),
    ]);
    return "ok";
  } catch (err) {
    logger.error({ err, check: name }, "[health] check failed");
    return "down";
  } finally {
    clearTimeout(timer);
  }
}

const router = Router();

/** GET /health: point an uptime monitor here. 503 when something we need is down. */
router.get("/", async (_req, res) => {
  const [database, redis] = await Promise.all([
    check("database", () => prisma.$queryRaw`SELECT 1`),
    check("redis", () => redisConnection.ping()),
  ]);
  const ok = database === "ok" && redis === "ok";
  res.status(ok ? 200 : 503).json({ status: ok ? "ok" : "degraded", database, redis });
});

export default router;
