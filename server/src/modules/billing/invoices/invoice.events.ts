// server/src/modules/billing/invoices/invoice.events.ts
import { EventEmitter } from "node:events";

export interface InvoiceSentEvent {
  invoiceId:      string;
  organizationId: string;
  dueDate:        string; // ISO date
}

/**
 * Tiny in-process event bus for invoice lifecycle events — mirrors
 * payment.events.ts. invoice.service only needs to *emit* here; anything
 * that reacts to an invoice being sent (reminder scheduling, eventually
 * analytics refresh) subscribes on its own side, so billing never imports
 * anything from revenue-automation or revenue-intelligence.
 */
class InvoiceEvents extends EventEmitter {
  emitInvoiceSent(payload: InvoiceSentEvent): void {
    this.emit("invoice.sent", payload);
  }
}

export const invoiceEvents = new InvoiceEvents();

invoiceEvents.on("invoice.sent", (payload: InvoiceSentEvent) => {
  console.log("[invoice.events] invoice.sent", payload);
});