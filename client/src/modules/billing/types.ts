// client/src/modules/billing/types.ts — only the changed parts
export type InvoiceStatus = "draft" | "pending" | "viewed" | "partially_paid" | "paid" | "overdue" | "cancelled";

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
  /** Public page only: what paymentLink charges (a deposit or the balance). */
  paymentLinkAmount?: number;
  sentAt?: string;
  viewedAt?: string;
  // Phase 10 — partial/deposit payments + balance tracking
  amountPaid: number;
  balanceDue: number;
  depositAmount?: number;
  recurringInvoiceId?: string;
  /** The saved Client this invoice bills (server InvoiceDTO.clientId).
   *  null = un-linked in the editor to bill a different/new client. */
  clientId?: string | null;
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
  /** The saved client this draft bills (matched or newly recorded);
   *  toParty is that client's saved details. */
  clientId?: string;
  /** The draft invoice the server saved for this generation. */
  invoiceId?: string;
}

/* ── Phase 10 — Recurring invoices ─────────────────────────────────────── */

export type RecurrenceFrequency = "weekly" | "monthly" | "quarterly" | "yearly";
export type RecurringInvoiceStatus = "active" | "paused" | "cancelled" | "completed";

export interface RecurringInvoiceLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface RecurringInvoiceTemplate {
  from: Party;
  to: Party;
  lineItems: RecurringInvoiceLineItem[];
  taxRate: number;
  discountAmount: number;
  currency?: string;
  notes?: string;
  brand?: InvoiceBrand;
  depositAmount?: number;
  /** How many days after issueDate the generated invoice's dueDate falls. */
  dueInDays: number;
}

export interface RecurringInvoice {
  id: string;
  clientId?: string;
  frequency: RecurrenceFrequency;
  interval: number;
  dayOfMonth: number | null;
  startDate: string;
  endDate?: string;
  nextRunDate: string;
  occurrencesCount: number;
  maxOccurrences?: number;
  status: RecurringInvoiceStatus;
  template: RecurringInvoiceTemplate;
  lastGeneratedInvoiceId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRecurringInvoiceInput {
  /** null = bill a new client typed into template.to (recorded on save). */
  clientId?: string | null;
  frequency: RecurrenceFrequency;
  interval?: number;
  dayOfMonth?: number;
  startDate: string;
  endDate?: string;
  maxOccurrences?: number;
  template: RecurringInvoiceTemplate;
}