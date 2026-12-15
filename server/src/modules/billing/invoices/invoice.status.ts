// server/src/modules/billing/invoices/invoice.status.ts
type InvoiceStatus = "draft" | "pending" | "viewed" | "partially_paid" | "paid" | "overdue" | "cancelled";

const VALID_TRANSITIONS: Record<InvoiceStatus, InvoiceStatus[]> = {
  draft:          ["pending", "cancelled"],
  pending:        ["viewed", "partially_paid", "paid", "overdue", "cancelled"],
  viewed:         ["partially_paid", "paid", "overdue", "cancelled"],
  partially_paid: ["paid", "overdue", "cancelled"],
  overdue:        ["partially_paid", "paid", "cancelled"],
  paid:           [],
  cancelled:      [],
};

export function isValidTransition(from: InvoiceStatus, to: InvoiceStatus): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Computes the effective status for an invoice based on its due date.
 * Unpaid invoices (pending, viewed OR partially_paid) flip to overdue once
 * the due date passes, without a background job. The underlying
 * amountPaid/balanceDue fields still tell you how much of it was paid —
 * "overdue" here only describes the due-date relationship, same as it
 * always did for pending/viewed.
 */
export function resolveStatus(status: InvoiceStatus, dueDate: Date): InvoiceStatus {
  if ((status === "pending" || status === "viewed" || status === "partially_paid") && dueDate < new Date()) {
    return "overdue";
  }
  return status;
}

export function isTerminal(status: InvoiceStatus): boolean {
  return status === "paid" || status === "cancelled";
}