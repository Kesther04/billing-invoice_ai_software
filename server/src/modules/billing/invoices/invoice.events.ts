// server/src/modules/billing/invoices/invoice.events.ts
import { EventEmitter } from "node:events";
import { logger } from "../../../shared/utils/logger";

export interface InvoiceSentEvent {
  invoiceId: string;
  organizationId: string;
  dueDate: string;
  clientId?: string;
}

export interface InvoiceSettledEvent {
  invoiceId: string;
  organizationId: string;
  status: "paid" | "cancelled";
}

export interface InvoicesOverdueEvent {
  organizationId: string;
  invoices: { id: string; balanceDue: number }[];
}

export interface InvoiceViewedEvent {
  invoiceId: string;
  organizationId: string;
}

export interface RecurringDraftEvent {
  invoiceId: string;
  organizationId: string;
  total: number;
}

class InvoiceEvents extends EventEmitter {
  /** The client opened their invoice for the first time. */
  emitInvoiceViewed(payload: InvoiceViewedEvent): void {
    this.emit("invoice.viewed", payload);
  }
  /** A recurring schedule made a draft, which still has to be sent. */
  emitRecurringDraft(payload: RecurringDraftEvent): void {
    this.emit("invoice.recurring_draft", payload);
  }
  /** Fired once per organization by the hourly overdue sweep, after it has
   *  flipped that organization's past-due invoices to "overdue". */
  emitInvoicesOverdue(payload: InvoicesOverdueEvent): void {
    this.emit("invoices.overdue", payload);
  }
  emitInvoiceSent(payload: InvoiceSentEvent): void {
    this.emit("invoice.sent", payload);
  }
  /** Covers a manual status change straight to paid/cancelled (not via the
   *  Flutterwave webhook, which already emits through payment.events) — the
   *  one other place a reminder schedule needs to be torn down. */
  emitInvoiceSettled(payload: InvoiceSettledEvent): void {
    this.emit("invoice.settled", payload);
  }
}

export const invoiceEvents = new InvoiceEvents();

invoiceEvents.on("invoice.sent", (payload: InvoiceSentEvent) => {
  logger.info(payload, "[invoice.events] invoice.sent");
});

invoiceEvents.on("invoice.settled", (payload: InvoiceSettledEvent) => {
  logger.info(payload, "[invoice.events] invoice.settled");
});