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

export function priceLineItems<T extends TotalableLineItem>(lineItems: T[]): (T & { total: number })[] {
  return lineItems.map((li) => ({ ...li, total: round2(li.quantity * li.unitPrice) }));
}

/**
 * Computes subtotal/taxAmount/total from line items the same way the
 * client's InvoiceDetailsPage `recalc()` does. The only place invoice money
 * is worked out: typed, AI-drafted and recurring invoices all use it, and
 * totals sent by the browser or suggested by the AI model are ignored.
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