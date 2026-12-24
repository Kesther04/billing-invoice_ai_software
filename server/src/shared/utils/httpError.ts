// server/src/shared/utils/httpError.ts
import type { Request, Response } from "express";
import { captureError } from "./monitoring";

/** For a controller's "none of the errors I know" branch: records the real
 *  error and tells the user something safe. Internal messages (Prisma's
 *  include file paths and query details) must never reach the browser. */
export function sendUnexpectedError(
  err: unknown,
  req: Request,
  res: Response,
  message = "Something went wrong on our side. Please try again."
): void {
  captureError(err, {
    source: "http",
    requestId: req.id,
    organizationId: req.user?.organizationId,
    method: req.method,
    route: req.baseUrl + (req.route?.path ?? ""),
  });
  res.status(500).json({ success: false, message, requestId: req.id });
}
