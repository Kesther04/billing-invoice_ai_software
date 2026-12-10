// client/src/modules/billing/types.ts — only the changed parts
export type InvoiceStatus = "draft" | "pending" | "viewed" | "paid" | "overdue" | "cancelled";

export interface Invoice {
  id: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  from: Party;
  to: Party;
  issueDate: string;
  dueDate: string;
  lineItems: LineItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  currency: string;
  notes?: string;
  brand?: InvoiceBrand;
  publicToken?: string;
  paymentLink?: string;
  sentAt?: string;
  viewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type InvoiceTemplateVariant = "classic" | "modern" | "minimal";

export interface InvoiceBrand {
  /** Data-URL (or hosted URL, once a real upload endpoint exists) of the business logo. */
  logoUrl?: string;
  /** Hex color driving the document's accent — header band, totals, dividers. */
  color?: string;
  template?: InvoiceTemplateVariant;
}

export interface Party {
  name?: string;
  email?: string;
  company?: string;
  address?: string;
}

export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

/* AI generation — a prompt run that produced (or attempted) an invoice draft.
   Persisted separately from invoices themselves; promotion to a real Invoice
   only happens when the user saves it via the normal invoice save path. */
export interface PromptRun {
  id: string;
  prompt: string;
  createdAt: string;
  status: "success" | "error";
  /* Present only when status === "success" — the parsed draft, not yet saved. */
  draft?: ParsedInvoiceDraft;
  error?: string;
}

export interface ParsedInvoiceDraft {
  fromParty: Party;
  toParty: Party;
  lineItems: LineItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  currency: string;
  issueDate?: string;
  dueDate?: string;
  notes?: string;
  aiConfidence?: number;
}