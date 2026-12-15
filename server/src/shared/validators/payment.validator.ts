// server/src/shared/validators/payment.validator.ts
import { z } from "zod";

export const createPaymentLinkSchema = z.object({
  invoiceId: z.string().min(1, "invoiceId is required"),
  // Phase 10 — request a specific amount (deposit or other partial amount)
  // instead of the invoice's full outstanding balance.
  amount: z.number().positive("amount must be greater than 0").optional(),
});

/**
 * Flutterwave's webhook body — intentionally loose (.passthrough()) so a
 * new field Flutterwave adds later doesn't start rejecting every webhook.
 * We only ever read the fields below.
 */
export const flutterwaveWebhookSchema = z.object({
  event: z.string(),
  data: z.object({
    id:       z.number(),
    tx_ref:   z.string(),
    flw_ref:  z.string().optional(),
    amount:   z.number(),
    currency: z.string(),
    status:   z.string(),
    customer: z.object({
      email: z.string().optional(),
      name:  z.string().optional(),
    }).optional(),
  }).passthrough(),
}).passthrough();