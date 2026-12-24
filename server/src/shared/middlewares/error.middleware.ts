// src/shared/middlewares/error.middleware.ts

import type { Request, Response, NextFunction } from "express";
import { sendUnexpectedError } from "../utils/httpError";

const FRIENDLY: Record<string, string> = {
  "entity.too.large":    "That upload is too large. Try a smaller logo.",
  "entity.parse.failed": "The request wasn't valid JSON.",
};

export function errorMiddleware(err: any, req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) return next(err);

  const status = err.status ?? err.statusCode ?? 500;
  if (status >= 500) return sendUnexpectedError(err, req, res);

  res.status(status).json({ success: false, message: FRIENDLY[err.type] ?? err.message, requestId: req.id });
}
