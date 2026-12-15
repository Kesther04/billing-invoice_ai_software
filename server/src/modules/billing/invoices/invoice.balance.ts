// server/src/modules/billing/invoices/invoice.balance.ts
//
// Pure balance math — no Prisma, no I/O — so it can be unit tested without
// a database and reused by anything that needs to know "what happens to
// this invoice's balance if a payment of X lands on it" (the webhook
// handler today; a manual "record payment" action later).

export type BalanceAffectingStatus =
  | "draft"
  | "pending"
  | "viewed"
  | "partially_paid"
  | "paid"
  | "overdue"
  | "cancelled";

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface InvoiceBalanceSnapshot {
  total: number;
  amountPaid: number;
  status: BalanceAffectingStatus;
}

export interface InvoiceBalanceResult {
  amountPaid: number;
  balanceDue: number;
  status: BalanceAffectingStatus;
  /** False when nothing was applied (e.g. the invoice was already cancelled). */
  changed: boolean;
}

/** Recomputes balanceDue from total/amountPaid — used whenever total changes
 *  (line items edited) without a new payment having been made, and as the
 *  last step after any amountPaid change. */
export function recomputeBalanceDue(total: number, amountPaid: number): number {
  return Math.max(0, round2(total - amountPaid));
}

/** A zero (or negative, which should never happen — clamped upstream)
 *  balance means the invoice is fully paid; anything else means it's
 *  carrying a partial payment. The one and only place this decision is
 *  made, so the webhook path (which applies it via an atomic DB increment,
 *  to stay race-safe under concurrent payments) and this pure function
 *  (used directly by invoice.balance.test.ts) can never disagree. */
export function statusForBalance(balanceDue: number): "paid" | "partially_paid" {
  return balanceDue <= 0 ? "paid" : "partially_paid";
}

/**
 * Given an invoice's current total/amountPaid/status and a newly confirmed
 * payment amount, returns what amountPaid/balanceDue/status should become.
 *
 * - A payment that covers less than the remaining balance → "partially_paid".
 * - A payment that brings the balance to (effectively) zero → "paid".
 * - Called once per confirmed payment — a deposit, a later partial payment
 *   and a final balance payment are each just another call with the
 *   invoice's latest amountPaid as the starting point, which is what makes
 *   "partial payment followed by a full/remaining payment" converge on
 *   "paid" with a zero balance instead of double counting anything.
 * - A cancelled invoice is left untouched: the money still arrived, but
 *   resurrecting a cancelled invoice automatically is a refund/manual
 *   reconciliation decision, not something a webhook should do silently.
 */
export function computeInvoiceAfterPayment(
  invoice: InvoiceBalanceSnapshot,
  paymentAmount: number
): InvoiceBalanceResult {
  if (invoice.status === "cancelled") {
    return {
      amountPaid: invoice.amountPaid,
      balanceDue: recomputeBalanceDue(invoice.total, invoice.amountPaid),
      status: invoice.status,
      changed: false,
    };
  }

  const amountPaid = round2(invoice.amountPaid + paymentAmount);
  const balanceDue = recomputeBalanceDue(invoice.total, amountPaid);

  return { amountPaid, balanceDue, status: statusForBalance(balanceDue), changed: true };
}