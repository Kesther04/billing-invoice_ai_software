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
  count: number;
}

class InvoiceEvents extends EventEmitter {
  /** Fired once per organization by the daily overdue sweep, after it has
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