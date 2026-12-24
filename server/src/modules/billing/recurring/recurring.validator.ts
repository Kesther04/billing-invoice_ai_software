// server/src/modules/billing/recurring/recurring.validator.ts (co-located
// under the recurring module since it's the only consumer — same role as
// invoice.validator.ts/payment.validator.ts elsewhere)
import { z } from "zod";

const partySchema = z.object({
  name:    z.string().optional(),
  email:   z.string().email().optional().or(z.literal("")),
  address: z.string().optional(),
  phone:   z.string().optional(),
  company: z.string().optional(),
});

const lineItemSchema = z.object({
  description: z.string().min(1, "Description is required"),
  quantity:    z.number().positive("Quantity must be positive"),
  unitPrice:   z.number().min(0, "Unit price must be >= 0"),
});

const brandSchema = z.object({
  logoUrl:  z.string().max(1_500_000).optional(),
  color:    z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/).optional(),
  template: z.enum(["classic", "modern", "minimal"]).optional(),
});

const templateSchema = z.object({
  from:           partySchema,
  to:             partySchema,
  lineItems:      z.array(lineItemSchema).min(1, "At least one line item is required"),
  taxRate:        z.number().min(0).max(100).default(0),
  discountAmount: z.number().min(0).default(0),
  currency:       z.string().length(3).optional().default("USD"),
  notes:          z.string().optional(),
  brand:          brandSchema.optional(),
  depositAmount:  z.number().positive().optional(),
  dueInDays:      z.number().int().min(0).default(14),
});

const FREQUENCIES = ["weekly", "monthly", "quarterly", "yearly"] as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const createRecurringInvoiceSchema = z.object({
  clientId:       z.string().uuid().optional().nullable(), // null = new client from template.to
  frequency:      z.enum(FREQUENCIES),
  interval:       z.number().int().positive().optional().default(1),
  dayOfMonth:     z.number().int().min(1).max(31).optional(),
  startDate:      z.string().regex(DATE_RE, "Expected YYYY-MM-DD"),
  endDate:        z.string().regex(DATE_RE, "Expected YYYY-MM-DD").optional(),
  maxOccurrences: z.number().int().positive().optional(),
  // template.depositAmount <= the computed total is checked per-run in
  // recurring.generator, since totals aren't known until line items are
  // priced (unlike a one-off invoice, there's no client-submitted total here).
  template:       templateSchema,
}).refine(
  (body) => !body.endDate || body.endDate >= body.startDate,
  { message: "endDate cannot be before startDate", path: ["endDate"] }
);

export const updateRecurringInvoiceSchema = z.object({
  clientId:       z.string().uuid().optional().nullable(),
  frequency:      z.enum(FREQUENCIES).optional(),
  interval:       z.number().int().positive().optional(),
  dayOfMonth:     z.number().int().min(1).max(31).optional(),
  startDate:      z.string().regex(DATE_RE).optional(),
  endDate:        z.string().regex(DATE_RE).optional().nullable(),
  maxOccurrences: z.number().int().positive().optional().nullable(),
  status:         z.enum(["active", "paused", "cancelled", "completed"]).optional(),
  template:       templateSchema.partial().optional(),
});

export type CreateRecurringInvoiceBody = z.infer<typeof createRecurringInvoiceSchema>;
export type UpdateRecurringInvoiceBody = z.infer<typeof updateRecurringInvoiceSchema>;