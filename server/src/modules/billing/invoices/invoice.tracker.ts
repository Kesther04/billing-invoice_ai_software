// server/src/modules/billing/invoices/invoice.tracker.ts
import * as invoiceRepository from "./invoice.repository";
import type { InvoiceDTO } from "./invoice.types";

export interface ViewEvent {
  invoiceId:  string;
  viewedAt:   Date;
  ip?:        string;
  userAgent?: string;
}

/**
 * Records the moment a client opens the public invoice page and moves
 * status pending → viewed. Called from the public /view endpoint, so it
 * takes no organizationId — the invoice was already resolved by token.
 */
export async function recordView(event: ViewEvent): Promise<InvoiceDTO | null> {
  // TODO: once there's an events table, also insert `event` as its own row
  // (ip/userAgent) rather than only keeping the single viewedAt timestamp.
  return invoiceRepository.markViewed(event.invoiceId);
}