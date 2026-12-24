// src/shared/validators/ai.validator.ts

import { z } from "zod";

export const generateInvoiceSchema = z.object({
  prompt: z
    .string("Describe the invoice you need")
    .trim()
    .min(5,    "Tell us a bit more about the invoice")
    .max(2000, "Keep the description under 2,000 characters"),
});
