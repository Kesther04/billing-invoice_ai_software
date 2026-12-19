export type PaymentStatus = "unpaid" | "pending" | "paid" | "failed" | "refunded";
export type ReminderTrigger = "on_due" | "before_due" | "after_due" | "manual";
export type ReminderChannel = "email" | "sms" | "whatsapp";
export type ReminderStatus = "scheduled" | "sent" | "failed" | "skipped";
export type ReminderStage = "gentle" | "firm" | "formal";

export interface PaymentLink {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  clientName: string;
  amount: number;
  currency: string;
  url: string;
  status: PaymentStatus;
  expiresAt: string | null;
  createdAt: string;
  paidAt: string | null;
}

export interface ReminderTemplate {
  id: string;
  name: string;
  channel: ReminderChannel;
  subject: string;
  body: string;
  isDefault: boolean;
}

export interface ReminderRule {
  id: string;
  trigger: ReminderTrigger;
  daysOffset: number;
  stage: ReminderStage;
  channel: ReminderChannel;
  templateId: string | null;
  enabled: boolean;
}

export interface ReminderLogEntry {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  clientName: string;
  channel: ReminderChannel;
  status: ReminderStatus;
  stage: ReminderStage;
  aiGenerated: boolean;
  sentAt: string;
  subject: string;
  amount: number;
  currency: string;
  reason?: string;
}

export interface AutomationSettings {
  enabled: boolean;
  rules: ReminderRule[];
  templates: ReminderTemplate[];
}