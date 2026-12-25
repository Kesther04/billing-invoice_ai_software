import { apiClient } from "./client";
import type { InvoiceStatus } from "../../modules/billing/types";

export interface SearchResults {
  invoices: { id: string; invoiceNumber: string; status: InvoiceStatus; clientName: string; total: number; currency: string }[];
  clients: { id: string; name: string; email: string | null; company: string | null }[];
  /** More matches exist than were returned. */
  hasMore: boolean;
}

export async function searchEverything(q: string, signal: AbortSignal): Promise<SearchResults> {
  const response = await apiClient.get("/search", { params: { q }, signal });
  return response.data;
}
