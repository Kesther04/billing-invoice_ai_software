// src/shared/middlewares/validate.middleware.ts

import type { Request, Response, NextFunction } from "express";
import type { ZodSchema, ZodError } from "zod";

interface ValidateOptions {
  /** Send the first problem as `message`, for forms that display it directly. */
  firstErrorAsMessage?: boolean;
}

export function validateBody(schema: ZodSchema, options: ValidateOptions = {}) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const errors = (result.error as ZodError).issues.map((e) => ({
        field:   e.path.join("."),
        message: e.message,
      }));
      const message = (options.firstErrorAsMessage && errors[0]?.message) || "Validation failed";
      res.status(422).json({ success: false, message, errors });
      return;
    }
    // Replace body with the parsed/coerced version (e.g. default values applied)
    req.body = result.data;
    next();
  };
}