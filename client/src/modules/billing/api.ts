// client/src/modules/billing/api.ts
import { apiClient } from "../../shared/api/client";
import type { PromptRun, Invoice, ParsedInvoiceDraft, RecurringInvoice, CreateRecurringInvoiceInput } from "./types";

export const aiBillingService = {
  generate: async (prompt: string): Promise<{ draft: ParsedInvoiceDraft; promptRunId: string }> => {
    const response = await apiClient.post("/billing/ai/generate", { prompt });
    return response.data;
  },
  listPromptHistory: async (): Promise<PromptRun[]> => {
    const response = await apiClient.get("/billing/ai/history");
    return response.data;
  },
};

export const invoiceBillingService = {
  create: async (invoice: Partial<Invoice>): Promise<Invoice> => {
    const response = await apiClient.post("/billing/invoices", invoice);
    return response.data;
  },
  getInvoice: async (id: string): Promise<Invoice> => {
    const response = await apiClient.get(`/billing/invoices/${id}`);
    return response.data;
  },
  update: async (id: string, data: Partial<Invoice>): Promise<Invoice> => {
    const response = await apiClient.patch(`/billing/invoices/${id}`, data);
    return response.data;
  },
  listInvoices: async (): Promise<Invoice[]> => {
    const response = await apiClient.get("/billing/invoices");
    return response.data;
  },
  send: async (id: string): Promise<Invoice> => {
    const response = await apiClient.post(`/billing/invoices/${id}/send`);
    return response.data;
  },
  /** Phase 10 — request a payment link for a specific amount (a deposit,
   *  or any other partial amount up to the invoice's balanceDue). Omit
   *  `amount` to request the full outstanding balance. */
  requestPaymentLink: async (invoiceId: string, amount?: number): Promise<{ url: string; amount: number; kind: string }> => {
    const response = await apiClient.post("/payment-links", { invoiceId, amount });
    return response.data;
  },
};

/** Unauthenticated endpoints — used by the public invoice page clients open
 *  straight from their email, with no login. */
export const publicInvoiceService = {
  getByToken: async (token: string): Promise<Invoice> => {
    const response = await apiClient.get(`/billing/invoices/public/${token}`);
    return response.data;
  },
  trackView: async (token: string): Promise<void> => {
    await apiClient.post(`/billing/invoices/public/${token}/view`);
  },
};

/* ── Phase 10 — Recurring invoices ───────────────────────────────────────── */
export const recurringInvoiceService = {
  create: async (input: CreateRecurringInvoiceInput): Promise<RecurringInvoice> => {
    const response = await apiClient.post("/billing/recurring-invoices", input);
    return response.data;
  },
  list: async (): Promise<RecurringInvoice[]> => {
    const response = await apiClient.get("/billing/recurring-invoices");
    return response.data;
  },
  get: async (id: string): Promise<RecurringInvoice> => {
    const response = await apiClient.get(`/billing/recurring-invoices/${id}`);
    return response.data;
  },
  update: async (id: string, data: Partial<CreateRecurringInvoiceInput> & { status?: string }): Promise<RecurringInvoice> => {
    const response = await apiClient.patch(`/billing/recurring-invoices/${id}`, data);
    return response.data;
  },
  remove: async (id: string): Promise<void> => {
    await apiClient.delete(`/billing/recurring-invoices/${id}`);
  },
  pause: async (id: string): Promise<RecurringInvoice> => {
    const response = await apiClient.post(`/billing/recurring-invoices/${id}/pause`);
    return response.data;
  },
  resume: async (id: string): Promise<RecurringInvoice> => {
    const response = await apiClient.post(`/billing/recurring-invoices/${id}/resume`);
    return response.data;
  },
  cancel: async (id: string): Promise<RecurringInvoice> => {
    const response = await apiClient.post(`/billing/recurring-invoices/${id}/cancel`);
    return response.data;
  },
};