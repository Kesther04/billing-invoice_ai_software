// server/src/modules/revenue-automation/payments/payment.events.ts
import { EventEmitter } from "node:events";

export interface InvoicePaidEvent {
  invoiceId: string;
  paymentId: string;
  amount:    number;
  currency:  string;
  txRef:     string;
}

/**
 * Tiny in-process event bus for payment outcomes. payment.service only
 * needs to *emit* on confirmation — reminder-stopping, notifications,
 * revenue-analytics refresh, etc. can subscribe later without this module
 * knowing anything about them.
 */
class PaymentEvents extends EventEmitter {
  emitInvoicePaid(payload: InvoicePaidEvent): void {
    this.emit("invoice.paid", payload);
  }
}

export const paymentEvents = new PaymentEvents();

// Baseline subscriber so the event isn't a silent no-op before anything
// else hooks in.
paymentEvents.on("invoice.paid", (payload: InvoicePaidEvent) => {
  console.log("[payment.events] invoice.paid", payload);
});