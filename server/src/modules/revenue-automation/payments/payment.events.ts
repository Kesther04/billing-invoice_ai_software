// server/src/modules/revenue-automation/payments/payment.events.ts
import { EventEmitter } from "node:events";
import { logger } from "../../../shared/utils/logger";

export interface InvoicePaymentEvent {
  invoiceId:  string;
  organizationId: string;
  paymentId:  string;
  amount:     number;
  currency:   string;
  txRef:      string;
  amountPaid?: number;
  balanceDue?: number;
}

export type InvoicePaidEvent = InvoicePaymentEvent;

/**
 * Tiny in-process event bus for payment outcomes. payment.service only
 * needs to *emit* on confirmation — reminder-stopping, notifications,
 * revenue-analytics refresh, etc. can subscribe later without this module
 * knowing anything about them.
 */
class PaymentEvents extends EventEmitter {
  emitInvoicePaid(payload: InvoicePaymentEvent): void {
    this.emit("invoice.paid", payload);
  }

  /** Phase 10 — a deposit or other partial payment confirmed, but the
   *  invoice still carries a balance. Kept separate from "invoice.paid" so
   *  a listener (e.g. reminder-automation) can treat "fully settled" and
   *  "partially settled" differently instead of both looking like "done". */
  emitInvoicePartiallyPaid(payload: InvoicePaymentEvent): void {
    this.emit("invoice.partially_paid", payload);
  }
}

export const paymentEvents = new PaymentEvents();

// Baseline subscribers so neither event is a silent no-op before anything
// else hooks in.
paymentEvents.on("invoice.paid", (payload: InvoicePaymentEvent) => {
  logger.info(payload, "[payment.events] invoice.paid");
});

paymentEvents.on("invoice.partially_paid", (payload: InvoicePaymentEvent) => {
  logger.info(payload, "[payment.events] invoice.partially_paid");
});