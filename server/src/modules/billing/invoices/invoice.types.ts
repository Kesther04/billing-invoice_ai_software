// server/src/modules/billing/invoices/invoice.types.ts
import type { Prisma } from "../../../generated/client";
import type { InvoiceTotals } from "./invoice.calculations";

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
}

export interface PricedLineItem extends LineItemInput {
  total: number;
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
  from:            Party;
  to:              Party;
  issueDate:       string;
  dueDate:         string;
  lineItems:       LineItemInput[];
  taxRate:         number;
  discountAmount:  number;
  currency?:       string;
  notes?:          string;
  brand?:          InvoiceBrand;
  source?:         "manual" | "ai";
  aiPrompt?:       string;
  aiConfidence?:   number;
  promptRunId?:    string;
  clientId?:       string | null;
  /** Phase 10 — require this amount up front instead of the full total. */
  depositAmount?:  number | null;
  /** Phase 10 — set only when this invoice is being stamped out by a
   *  RecurringInvoice run; never set directly by the client. */
  recurringInvoiceId?: string;
}

export type UpdateInvoiceBody = Partial<Omit<CreateInvoiceBody, "clientId">> & {
  /** null = un-link the current client and bill the typed recipient instead. */
  clientId?: string | null;
  status?: InvoiceStatusValue;
};

/** What the repository stores: the request plus the money, worked out here
 *  on the server from the line items. */
export type PricedInvoice = Omit<CreateInvoiceBody, "lineItems"> & InvoiceTotals & {
  lineItems: PricedLineItem[];
  status?: InvoiceStatusValue;
};
export type PricedInvoicePatch = Omit<UpdateInvoiceBody, "lineItems"> & Partial<InvoiceTotals> & {
  lineItems?: PricedLineItem[];
};

/** The public page's view of an invoice: no internal ids. */
export type PublicInvoiceDTO = Omit<InvoiceDTO, "id" | "clientId" | "recurringInvoiceId" | "source" | "createdAt" | "updatedAt"> & {
  /** What the payment link charges: the deposit or remaining balance, not always the total. */
  paymentLinkAmount?: number;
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
  lineItems:         (PricedLineItem & { id: string })[];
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