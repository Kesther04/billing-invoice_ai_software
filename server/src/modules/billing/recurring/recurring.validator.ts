// server/src/modules/billing/recurring/recurring.validator.ts (co-located
// under the recurring module since it's the only consumer — same role as
// invoice.validator.ts/payment.validator.ts elsewhere)
import { z } from "zod";
import {
  brandSchema, currencyCode, dateString, depositAmount, discountAmount, lineItems, notes, partySchema, taxRate,
} from "../../../shared/validators/common.validator";

const templateSchema = z.object({
  from:           partySchema,
  to:             partySchema,
  lineItems,
  taxRate:        taxRate.default(0),
  discountAmount: discountAmount.default(0),
  currency:       currencyCode.default("USD"),
  notes:          notes.optional(),
  brand:          brandSchema.optional(),
  depositAmount:  depositAmount.optional(),
  dueInDays:      z.number().int("Use whole days").min(0, "Can't be negative").max(365, "Can't be more than a year").default(14),
});

// Without defaults: zod fills defaults even inside .partial(), so an update
// naming only the notes would have silently reset tax, discount and currency.
const templatePatchSchema = z.object({
  from: partySchema, to: partySchema, lineItems, taxRate, discountAmount, currency: currencyCode,
  notes, brand: brandSchema, depositAmount,
  dueInDays: z.number().int().min(0).max(365),
}).partial();

const FREQUENCIES = ["weekly", "monthly", "quarterly", "yearly"] as const;

export const createRecurringInvoiceSchema = z.object({
  clientId:       z.string().max(100).nullish(), // null = new client from template.to
  frequency:      z.enum(FREQUENCIES),
  interval:       z.number().int().positive().max(1000).optional().default(1),
  dayOfMonth:     z.number().int().min(1).max(31).optional(),
  startDate:      dateString,
  endDate:        dateString.optional(),
  maxOccurrences: z.number().int().positive().max(1000).optional(),
  // template.depositAmount <= the computed total is checked per-run in
  // recurring.generator, since totals aren't known until line items are
  // priced (unlike a one-off invoice, there's no client-submitted total here).
  template:       templateSchema,
}).refine(
  (body) => !body.endDate || body.endDate >= body.startDate,
  { message: "The end date can't be before the start date" }
);

export const updateRecurringInvoiceSchema = z.object({
  clientId:       z.string().max(100).nullish(),
  frequency:      z.enum(FREQUENCIES).optional(),
  interval:       z.number().int().positive().max(1000).optional(),
  dayOfMonth:     z.number().int().min(1).max(31).optional(),
  startDate:      dateString.optional(),
  endDate:        dateString.optional().nullable(),
  maxOccurrences: z.number().int().positive().max(1000).optional().nullable(),
  status:         z.enum(["active", "paused", "cancelled", "completed"]).optional(),
  template:       templatePatchSchema.optional(),
});

export type CreateRecurringInvoiceBody = z.infer<typeof createRecurringInvoiceSchema>;
export type UpdateRecurringInvoiceBody = z.infer<typeof updateRecurringInvoiceSchema>;