// server/src/modules/billing/recurring/recurring.types.ts
import type { Party, InvoiceBrand, LineItemInput } from "../invoices/invoice.types";

export type RecurrenceFrequency = "weekly" | "monthly" | "quarterly" | "yearly";
export type RecurringInvoiceStatusValue = "active" | "paused" | "cancelled" | "completed";

/**
 * Everything invoice.repository.createInvoice needs to stamp out a new
 * invoice each run, minus the per-run fields (invoiceNumber, issueDate,
 * dueDate) that recurring.generator computes fresh from dayOfMonth/
 * frequency/dueInDays on every run — never trust a stale date in here.
 *
 * lineItems only need description/quantity/unitPrice; `total` is recomputed
 * every run (invoice.calculations.computeInvoiceTotals) so a later price
 * tweak on the schedule is reflected on the very next invoice it generates.
 */
export interface RecurringInvoiceTemplate {
  from: Party;
  to: Party;
  lineItems: Omit<LineItemInput, "total">[];
  taxRate: number;
  discountAmount: number;
  currency?: string;
  notes?: string;
  brand?: InvoiceBrand;
  /** Require this amount up front on every generated invoice. */
  depositAmount?: number;
  /** How many days after issueDate the generated invoice's dueDate falls. */
  dueInDays: number;
}

export interface CreateRecurringInvoiceBody {
  clientId?: string | null; // null = new client from template.to
  frequency: RecurrenceFrequency;
  /** Every N periods — e.g. frequency="monthly", interval=2 → every 2 months. */
  interval?: number;
  /** 1–31, ignored for weekly. Defaults to startDate's day-of-month. The
   *  31st of every month lands on the last day of short months and snaps
   *  back to the 31st whenever the month has one. */
  dayOfMonth?: number;
  startDate: string;
  endDate?: string;
  maxOccurrences?: number;
  template: RecurringInvoiceTemplate;
}

export type UpdateRecurringInvoiceBody = Partial<Omit<CreateRecurringInvoiceBody, "template" | "clientId">> & {
  /** null = un-link the current client and bill the typed recipient instead. */
  clientId?: string | null;
  template?: Partial<RecurringInvoiceTemplate>;
  status?: RecurringInvoiceStatusValue;
};

export interface RecurringInvoiceDTO {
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
  status: RecurringInvoiceStatusValue;
  template: RecurringInvoiceTemplate;
  lastGeneratedInvoiceId?: string;
  createdAt: string;
  updatedAt: string;
}