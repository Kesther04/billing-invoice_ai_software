// server/src/shared/middlewares/adminToken.middleware.ts
import type { Request, Response, NextFunction } from "express";
import { env } from "../../config/env";
import { safeEqual } from "../utils/safeEqual";

/** For operator-only endpoints that span every tenant. An organization ADMIN
 *  is still a customer, so a login is not enough. Off (404) unless
 *  ADMIN_API_TOKEN is set. */
export function requireAdminToken(req: Request, res: Response, next: NextFunction): void {
  if (env.ADMIN_API_TOKEN && safeEqual(req.get("x-admin-token"), env.ADMIN_API_TOKEN)) return next();
  res.status(404).json({ success: false, message: "Not found" });
}
