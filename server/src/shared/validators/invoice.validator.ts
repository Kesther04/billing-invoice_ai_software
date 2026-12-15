// src/shared/validators/invoice.validator.ts

import { z } from "zod";

const partySchema = z.object({
  name:    z.string().optional(),
  email:   z.string().email().optional().or(z.literal("")),
  address: z.string().optional(),
  phone:   z.string().optional(),
  company: z.string().optional(),
});

const lineItemSchema = z.object({
  id:          z.string().optional(),
  description: z.string().min(1, "Description is required"),
  quantity:    z.number().positive("Quantity must be positive"),
  unitPrice:   z.number().min(0, "Unit price must be >= 0"),
});

/* Logo comes in as a data URL from the frontend's file upload — cap the
   string length (~1.1MB of base64, matching the editor's 600KB file limit
   plus encoding overhead) so an oversized payload fails validation instead
   of bloating the row or the request body. */
const brandSchema = z.object({
  logoUrl:  z.string().max(1_500_000, "Logo is too large").optional(),
  color:    z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Expected a hex color").optional(),
  template: z.enum(["classic", "modern", "minimal"]).optional(),
});

const INVOICE_STATUSES = ["draft", "pending", "viewed", "partially_paid", "paid", "overdue", "cancelled"] as const;

export const createInvoiceSchema = z.object({
  invoiceNumber:  z.string().optional(),
  status:         z.enum(INVOICE_STATUSES).optional(),
  from:           partySchema,
  to:             partySchema,
  issueDate:      z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD"),
  dueDate:        z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD"),
  lineItems:      z.array(lineItemSchema).min(1, "At least one line item required"),
  taxRate:        z.number().min(0).max(100).optional().default(0),
  discountAmount: z.number().min(0).optional().default(0),
  currency:       z.string().length(3).optional().default("USD"),
  notes:          z.string().optional(),
  brand:          brandSchema.optional(),
  clientId:       z.string().uuid().optional(),
  // Phase 10 — deposit invoices. depositAmount <= total is checked in
  // invoice.service, once the total is known (this body doesn't carry a
  // client-trusted total — see invoice.service.validateCreateBody).
  depositAmount:  z.number().positive("depositAmount must be greater than 0").optional(),
});

export const updateInvoiceSchema = z.object({
  invoiceNumber:  z.string().optional(),
  status:         z.enum(INVOICE_STATUSES).optional(),
  from:           partySchema.optional(),
  to:             partySchema.optional(),
  issueDate:      z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dueDate:        z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  lineItems:      z.array(lineItemSchema).optional(),
  taxRate:        z.number().min(0).max(100).optional(),
  discountAmount: z.number().min(0).optional(),
  currency:       z.string().length(3).optional(),
  notes:          z.string().optional(),
  brand:          brandSchema.optional(),
  clientId:       z.string().uuid().optional().nullable(),
  // Phase 10 — deposit invoices
  depositAmount:  z.number().positive("depositAmount must be greater than 0").optional().nullable(),
});

export type CreateInvoiceBody = z.infer<typeof createInvoiceSchema>;
export type UpdateInvoiceBody = z.infer<typeof updateInvoiceSchema>;