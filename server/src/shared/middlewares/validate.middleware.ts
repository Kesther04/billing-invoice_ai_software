// src/shared/middlewares/validate.middleware.ts

import type { Request, Response, NextFunction } from "express";
import type { ZodSchema, ZodError } from "zod";

interface ValidateOptions {
  /** Send the first problem as `message`, for forms that display it directly. */
  firstErrorAsMessage?: boolean;
}

/** "lineItems.0.description: Description is required" → "Line item 1: Description is required" */
export function describeIssue({ field, message }: { field: string; message: string }): string {
  const label = field
    .replace(/^template\./, "")
    .replace(/lineItems\.(\d+)(\.\w+)?/, (_, i) => `Line item ${Number(i) + 1}`)
    .replace(/\./g, " ")
    .replace(/([a-z])([A-Z])/g, (_, a, b) => `${a} ${b.toLowerCase()}`);
  // Zod's own wording ("Invalid input: expected string, received undefined") is for developers.
  const text = /^Invalid input|^Too (small|big)|^Invalid (string|option)/.test(message) ? "is missing or not valid" : message;
  if (!label) return text;
  const name = label[0].toUpperCase() + label.slice(1);
  return text === "is missing or not valid" ? `${name} ${text}` : `${name}: ${text}`;
}

export function validateBody(schema: ZodSchema, options: ValidateOptions = {}) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const errors = (result.error as ZodError).issues.map((e) => ({
        field:   e.path.join("."),
        message: e.message,
      }));
      const message = options.firstErrorAsMessage ? errors[0].message : describeIssue(errors[0]);
      res.status(422).json({ success: false, message, errors });
      return;
    }
    // Replace body with the parsed/coerced version (e.g. default values applied)
    req.body = result.data;
    next();
  };
}