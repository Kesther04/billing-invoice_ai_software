// src/shared/utils/logger.ts
//
// Structured logs: one JSON object per line in production (what log hosts
// search on), pretty-printed locally. Log objects, not sentences:
//   logger.info({ invoiceId }, "[invoice] sent")

import pino from "pino";
import { env } from "../../config/env";

const pretty = env.NODE_ENV === "development";

export const logger = pino({
  level: env.LOG_LEVEL ?? (env.NODE_ENV === "production" ? "info" : "debug"),
  base: { service: "traqbill-api" },
  // Last line of defence: these never reach the logs even if someone logs a
  // whole request or config object by mistake.
  redact: {
    paths: [
      "password", "newPassword", "token", "accessToken", "refreshToken", "authorization", "cookie",
      "*.password", "*.newPassword", "*.token", "*.accessToken", "*.refreshToken", "*.authorization", "*.cookie",
      "*.headers.authorization", "*.headers.cookie", "*.headers[\"verif-hash\"]",
    ],
    censor: "[redacted]",
  },
  transport: pretty ? { target: "pino-pretty", options: { colorize: true } } : undefined,
});
