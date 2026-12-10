// server/src/modules/billing/invoices/invoice.status.ts
type InvoiceStatus = "draft" | "pending" | "viewed" | "paid" | "overdue" | "cancelled";

const VALID_TRANSITIONS: Record<InvoiceStatus, InvoiceStatus[]> = {
  draft:     ["pending", "cancelled"],
  pending:   ["viewed", "paid", "overdue", "cancelled"],
  viewed:    ["paid", "overdue", "cancelled"],
  overdue:   ["paid", "cancelled"],
  paid:      [],
  cancelled: [],
};

export function isValidTransition(from: InvoiceStatus, to: InvoiceStatus): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Computes the effective status for an invoice based on its due date.
 * Unpaid invoices (pending OR viewed) flip to overdue once the due date
 * passes, without a background job.
 */
export function resolveStatus(status: InvoiceStatus, dueDate: Date): InvoiceStatus {
  if ((status === "pending" || status === "viewed") && dueDate < new Date()) {
    return "overdue";
  }
  return status;
}

export function isTerminal(status: InvoiceStatus): boolean {
  return status === "paid" || status === "cancelled";
}