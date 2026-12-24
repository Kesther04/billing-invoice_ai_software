// src/shared/validators/invoice.validator.ts
//
// Totals, balances and amounts paid are deliberately absent, so zod drops
// them from the request: the server works them out (invoice.service).

import { z } from "zod";
import {
  brandSchema, currencyCode, dateString, depositAmount, discountAmount, lineItems, notes, partySchema, taxRate, text,
} from "./common.validator";

const invoiceNumber = text(50).min(1, "Add an invoice number");

export const createInvoiceSchema = z.object({
  invoiceNumber:  invoiceNumber.optional(),
  from:           partySchema,
  to:             partySchema,
  issueDate:      dateString,
  dueDate:        dateString,
  lineItems,
  taxRate:        taxRate.default(0),
  discountAmount: discountAmount.default(0),
  currency:       currencyCode.default("USD"),
  notes:          notes.optional(),
  brand:          brandSchema.optional(),
  clientId:       z.string().max(100).nullish(), // null = bill the typed recipient
  depositAmount:  depositAmount.nullish(),
});

export const updateInvoiceSchema = z.object({
  // The editor sends the whole invoice back, so any status is accepted
  // here; invoice.service decides which changes a person may make.
  status:         z.enum(["draft", "pending", "viewed", "partially_paid", "paid", "overdue", "cancelled"]).optional(),
  invoiceNumber:  invoiceNumber.optional(),
  from:           partySchema.optional(),
  to:             partySchema.optional(),
  issueDate:      dateString.optional(),
  dueDate:        dateString.optional(),
  lineItems:      lineItems.optional(),
  taxRate:        taxRate.optional(),
  discountAmount: discountAmount.optional(),
  currency:       currencyCode.optional(),
  notes:          notes.optional(),
  brand:          brandSchema.optional(),
  clientId:       z.string().max(100).nullable().optional(),
  depositAmount:  depositAmount.nullable().optional(),
});
