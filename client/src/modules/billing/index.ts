// Pages
export { default as AiInvoicePage } from "./pages/AiInvoicePage";
export { default as InvoiceListPage } from "./pages/InvoiceListPage";
export { default as InvoiceDetailsPage } from "./pages/InvoiceDetailsPage";

export { default as InvoiceEditor } from "./components/InvoiceEditor";
export { default as InvoicePreview } from "./components/InvoicePreview";
export { default as InvoiceLineItems } from "./components/InvoiceLineItems";
export { default as InvoiceStatusBadge } from "./components/InvoiceStatusBadge";
export { default as InvoicePromptInput } from "./components/InvoicePromptInput";
export { default as PromptHistoryList } from "./components/PromptHistoryList";
export { HighRiskInvoiceAlert } from "./components/HighRiskInvoiceAlert";

export { useAI } from "./hooks/useAI";
export { useInvoice } from "./hooks/useInvoice";
export { useBrandSettings } from "./hooks/useBrandSettings";

// client/src/modules/billing/index.ts — add these two lines
export { default as PublicInvoicePage } from "./pages/PublicInvoicePage";
export { default as InvoiceViewReceipt } from "./components/InvoiceViewReceipt";


export { default as RecurringInvoiceForm } from "./components/RecurringInvoiceForm";
export { default as RecurringInvoicesPage } from "./pages/RecurringInvoicesPage";
export { useRecurringInvoices } from "./hooks/useRecurringInvoices";
export { recurringInvoiceService } from "./api";
export type {
  RecurrenceFrequency,
  RecurringInvoiceStatus,
  RecurringInvoiceLineItem,
  RecurringInvoiceTemplate,
  RecurringInvoice,
  CreateRecurringInvoiceInput,
} from "./types";

export * from "./types";
export * from "./api";
