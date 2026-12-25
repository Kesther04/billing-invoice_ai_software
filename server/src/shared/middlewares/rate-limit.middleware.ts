// src/shared/middlewares/rate-limit.middleware.ts
//
// Counts are kept in this process's memory. That's right for one server; if
// you ever run several, move them to Redis (rate-limit-redis) or each server
// will allow the full amount.

import type { Request } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";

const MINUTE = 60_000;

const byIp = (req: Request) => ipKeyGenerator(req.ip ?? "unknown");

export function rateLimitMiddleware(options: {
  windowMs: number;
  max:      number;
  message?: string;
  key?:     (req: Request) => string;
  /** Count only failed requests, e.g. wrong passwords. */
  failuresOnly?: boolean;
}) {
  return rateLimit({
    windowMs: options.windowMs,
    limit:    options.max,
    // An object, so the client gets JSON with `message` like every other error.
    message:  { success: false, message: options.message ?? "Too many requests. Please wait a moment and try again." },
    standardHeaders: true,
    legacyHeaders:   false,
    skipSuccessfulRequests: options.failuresOnly ?? false,
    keyGenerator: options.key ?? ((req) => (req as any).user?.id ?? byIp(req)),
  });
}

/** Per IP across the whole API; generous, it only stops floods. */
export const generalLimiter = rateLimitMiddleware({ windowMs: MINUTE, max: 300, key: byIp });

/** Password guessing: per account from one address, plus a wider net per address. */
export const loginLimiters = [
  rateLimitMiddleware({
    windowMs: 15 * MINUTE, max: 10, failuresOnly: true,
    key: (req) => `${byIp(req)}|${String(req.body?.email ?? "").trim().toLowerCase()}`,
    message: "Too many failed sign-in attempts. Please try again in 15 minutes, or reset your password.",
  }),
  rateLimitMiddleware({
    windowMs: 15 * MINUTE, max: 50, failuresOnly: true, key: byIp,
    message: "Too many failed sign-in attempts. Please try again in 15 minutes.",
  }),
];

export const registerLimiter = rateLimitMiddleware({
  windowMs: 60 * MINUTE, max: 20, key: byIp, message: "Too many sign-ups from this network. Please try again in an hour.",
});

export const passwordResetLimiter = rateLimitMiddleware({
  windowMs: 60 * MINUTE, max: 5, key: byIp, message: "Too many password reset requests. Please try again in an hour.",
});

/** Guessing the current password from a session someone left open. */
export const changePasswordLimiter = rateLimitMiddleware({
  windowMs: 15 * MINUTE, max: 10, failuresOnly: true,
  key: (req) => req.user?.sub ?? byIp(req),
  message: "Too many wrong passwords. Please try again in 15 minutes.",
});

export const aiLimiter = rateLimitMiddleware({
  windowMs: 10 * MINUTE, max: 20, message: "You've drafted a lot of invoices with AI in a short time. Please try again in 10 minutes.",
});

/** Emails and payment links go out in the sender's name, so cap abuse. */
export const sendLimiter = rateLimitMiddleware({
  windowMs: 60 * MINUTE, max: 100, message: "You've reached the hourly sending limit. Please try again in an hour.",
});
