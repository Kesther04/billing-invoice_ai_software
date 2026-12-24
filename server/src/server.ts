// server/src/server.ts
import "dotenv/config";
import app from "./app";
import { startJobSystem, stopJobSystem } from "./jobs";
import { env } from "./config/env";
import { logger } from "./shared/utils/logger";
import { captureError, registerProcessErrorHandlers } from "./shared/utils/monitoring";

const PORT = env.PORT;

const httpServer = app.listen(PORT, () => {
  logger.info({ port: PORT, env: env.NODE_ENV }, `[server] listening on http://localhost:${PORT}`);
});

startJobSystem().catch((err) => {
  captureError(err, { source: "startup:jobs" });
});

let stopping = false;
async function shutdown(reason: string, exitCode = 0): Promise<void> {
  if (stopping) return;
  stopping = true;
  logger.info({ reason }, "[server] shutting down");
  // Don't let one stuck job keep a broken process alive.
  setTimeout(() => process.exit(exitCode || 1), 15_000).unref();
  httpServer.close();
  await stopJobSystem().catch((err) => logger.error({ err }, "[server] job system did not stop cleanly"));
  process.exit(exitCode);
}

registerProcessErrorHandlers((reason, code) => void shutdown(reason, code));

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT",  () => void shutdown("SIGINT"));