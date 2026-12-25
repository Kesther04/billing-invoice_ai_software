import { apiClient } from "./client";

export interface AppNotification {
  id: string;
  type: "invoice_viewed" | "payment_received" | "invoice_overdue" | "reminder_failed" | "draft_ready";
  invoiceId: string;
  invoiceNumber: string;
  clientName: string;
  currency: string;
  /** Paid, owed or billed, depending on the type. */
  amount: number | null;
  /** Payments only: what was left to pay afterwards. */
  balanceDue: number | null;
  createdAt: string;
  isNew: boolean;
}

export interface NotificationFeed {
  unread: number;
  items: AppNotification[];
}

export const notificationService = {
  list: async (): Promise<NotificationFeed> => (await apiClient.get("/notifications")).data,
  /** Everything up to this moment has been seen. */
  markSeen: async (upTo: string): Promise<void> => { await apiClient.post("/notifications/seen", { upTo }); },
};
