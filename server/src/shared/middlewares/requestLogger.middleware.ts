// server/src/shared/middlewares/requestLogger.middleware.ts
import { randomUUID } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { logger } from "../utils/logger";

declare global {
  namespace Express {
    interface Request { id: string }
  }
}

/** A public invoice's token is its password, so it's kept out of the logs. */
export function safePath(originalUrl: string): string {
  return originalUrl.split("?")[0].replace(/(\/invoices\/public\/)[^/]+/, "$1[token]");
}

/** Gives every request an id (returned as X-Request-Id) and logs one line when it finishes. */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  req.id = randomUUID();
  res.setHeader("X-Request-Id", req.id);
  const startedAt = process.hrtime.bigint();

  res.on("finish", () => {
    if (req.path === "/health") return; // uptime checks would drown everything else
    const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";
    logger[level]({
      requestId: req.id,
      method: req.method,
      path: safePath(req.originalUrl),
      status: res.statusCode,
      durationMs: Math.round(Number(process.hrtime.bigint() - startedAt) / 1e6),
      organizationId: req.user?.organizationId,
    }, "[http] request");
  });
  next();
}

/** The headers that matter for a JSON API. */
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  next();
}
