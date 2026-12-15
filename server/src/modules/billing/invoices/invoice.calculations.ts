// server/src/modules/billing/invoices/invoice.calculations.ts
import { round2 } from "./invoice.balance";

export interface TotalableLineItem {
  quantity: number;
  unitPrice: number;
}

export interface InvoiceTotals {
  subtotal: number;
  taxAmount: number;
  total: number;
}

/**
 * Computes subtotal/taxAmount/total from line items the same way the
 * client's InvoiceDetailsPage `recalc()` does. Used by the recurring
 * invoice generator, which only ever stores unit prices/quantities in a
 * template and needs to compute fresh totals on every run (prices or
 * quantities may not have changed, but this keeps a single source of truth
 * instead of trusting a stale stored total).
 */
export function computeInvoiceTotals(
  lineItems: TotalableLineItem[],
  taxRate: number,
  discountAmount: number
): InvoiceTotals {
  const subtotal = round2(lineItems.reduce((sum, li) => sum + li.quantity * li.unitPrice, 0));
  const taxAmount = round2(subtotal * (taxRate / 100));
  const total = round2(subtotal + taxAmount - discountAmount);
  return { subtotal, taxAmount, total };
}