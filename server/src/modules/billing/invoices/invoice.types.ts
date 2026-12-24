// server/src/modules/billing/invoices/invoice.types.ts
import type { Prisma } from "../../../generated/client";

export interface Party {
  name?:    string;
  email?:   string;
  company?: string;
  address?: string;
}

export interface LineItemInput {
  description: string;
  quantity:    number;
  unitPrice:   number;
  total:       number;
}

export interface InvoiceBrand {
  logoUrl?:  string;
  color?:    string;
  template?: "classic" | "modern" | "minimal";
}

export type InvoiceStatusValue =
  | "draft" | "pending" | "viewed" | "partially_paid" | "paid" | "overdue" | "cancelled";

export interface CreateInvoiceBody {
  invoiceNumber?:  string;
  status?:         InvoiceStatusValue;
  from:            Party;
  to:              Party;
  issueDate:       string;
  dueDate:         string;
  lineItems:       LineItemInput[];
  subtotal:        number;
  taxRate:         number;
  taxAmount:       number;
  discountAmount:  number;
  total:           number;
  currency?:       string;
  notes?:          string;
  brand?:          InvoiceBrand;
  source?:         "manual" | "ai";
  aiPrompt?:       string;
  aiConfidence?:   number;
  promptRunId?:    string;
  clientId?:       string;
  /** Phase 10 — require this amount up front instead of the full total. */
  depositAmount?:  number;
  /** Phase 10 — set only when this invoice is being stamped out by a
   *  RecurringInvoice run; never set directly by the client. */
  recurringInvoiceId?: string;
}

export type UpdateInvoiceBody = Partial<Omit<CreateInvoiceBody, "clientId">> & {
  /** null = un-link the current client and bill the typed recipient instead. */
  clientId?: string | null;
};

export interface InvoiceDTO {
  id:                string;
  invoiceNumber:     string;
  status:            InvoiceStatusValue;
  source:            "manual" | "ai";
  from:              Party;
  to:                Party;
  issueDate:         string;
  dueDate:           string;
  lineItems:         (LineItemInput & { id: string })[];
  subtotal:          number;
  taxRate:           number;
  taxAmount:         number;
  discountAmount:    number;
  total:             number;
  currency:          string;
  notes?:            string;
  brand?:            InvoiceBrand;
  clientId?:         string;
  // Sending / tracking — new for Phase 8
  publicToken?:      string;
  paymentLink?:      string;
  sentAt?:           string;
  viewedAt?:         string;
  // Phase 10 — partial/deposit payments + balance tracking
  amountPaid:        number;
  balanceDue:        number;
  depositAmount?:    number;
  recurringInvoiceId?: string;
  createdAt:         string;
  updatedAt:         string;
}

export type InvoiceCreateInput = Prisma.InvoiceCreateInput;
export type InvoiceUpdateInput = Prisma.InvoiceUpdateInput;