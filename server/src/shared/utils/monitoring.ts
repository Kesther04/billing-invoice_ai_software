// server/src/shared/utils/monitoring.ts
//
// Basic error monitoring. Every unexpected error goes through captureError,
// which logs it with context and, when ERROR_ALERT_WEBHOOK_URL is set, posts
// a short alert to Slack or Discord. This is the one place to plug in
// Sentry or similar later.

import { env } from "../../config/env";
import { logger } from "./logger";

export interface ErrorContext {
  /** Where it happened, e.g. "http" or "job:reminders". */
  source: string;
  requestId?: string;
  organizationId?: string;
  [key: string]: unknown;
}

/** The same error alerts at most once per window, so an outage doesn't flood the channel. */
const ALERT_WINDOW_MS = 10 * 60 * 1000;
const MAX_TRACKED = 500;
const lastAlertAt = new Map<string, number>();

export function shouldAlert(key: string, now = Date.now()): boolean {
  const last = lastAlertAt.get(key);
  if (last !== undefined && now - last < ALERT_WINDOW_MS) return false;
  if (lastAlertAt.size >= MAX_TRACKED) lastAlertAt.clear();
  lastAlertAt.set(key, now);
  return true;
}

export function captureError(err: unknown, context: ErrorContext): void {
  const error = err instanceof Error ? err : new Error(String(err));
  logger.error({ err: error, ...context }, `[error] ${context.source}`);

  if (!env.ERROR_ALERT_WEBHOOK_URL || !shouldAlert(`${context.source}:${error.name}`)) return;

  // Only the error's type and where it happened leave our systems: messages
  // can contain customer data. The request id finds the full log entry.
  const text = `TraqBill ${env.NODE_ENV}: ${error.name} in ${context.source}` +
    (context.requestId ? ` (request ${context.requestId})` : "");
  fetch(env.ERROR_ALERT_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, content: text }), // Slack reads text, Discord reads content
    signal: AbortSignal.timeout(5000),
  }).catch((alertErr) => logger.warn({ err: alertErr }, "[monitoring] alert could not be delivered"));
}

/** Errors nothing else caught. Node's state is unknown after an uncaught
 *  exception, so log it, then let the host restart the process. */
export function registerProcessErrorHandlers(shutdown: (reason: string, exitCode: number) => void): void {
  process.on("unhandledRejection", (reason) => captureError(reason, { source: "unhandledRejection" }));
  process.on("uncaughtException", (err) => {
    captureError(err, { source: "uncaughtException" });
    shutdown("uncaughtException", 1);
  });
}
