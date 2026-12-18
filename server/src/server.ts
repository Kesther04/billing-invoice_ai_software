// server/src/server.ts
import "dotenv/config";
import app from "./app";
import { startJobSystem, stopJobSystem } from "./jobs";
import { logger } from "./shared/utils/logger";

const PORT = process.env.PORT || 5000;

const httpServer = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Local: http://localhost:${PORT}`);
});

startJobSystem().catch((err) => {
  logger.error({ err }, "[server] failed to start job system");
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, "[server] shutting down");
  httpServer.close();
  await stopJobSystem();
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT",  () => void shutdown("SIGINT"));