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

export interface CreateInvoiceBody {
  invoiceNumber?:  string;
  status?:         "draft" | "pending" | "viewed" | "paid" | "overdue" | "cancelled";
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
}

export type UpdateInvoiceBody = Partial<CreateInvoiceBody>;

export interface InvoiceDTO {
  id:                string;
  invoiceNumber:     string;
  status:            "draft" | "pending" | "viewed" | "paid" | "overdue" | "cancelled";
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
  createdAt:         string;
  updatedAt:         string;
}

export type InvoiceCreateInput = Prisma.InvoiceCreateInput;
export type InvoiceUpdateInput = Prisma.InvoiceUpdateInput;