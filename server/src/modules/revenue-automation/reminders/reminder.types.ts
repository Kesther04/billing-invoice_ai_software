// server/src/modules/revenue-automation/reminders/reminder.types.ts
import type { ReminderStage } from "../../../shared/constants/reminderIntervals";

export interface ReminderJobData {
  invoiceId: string;
  organizationId: string;
  ruleId: string;
  /** Set at schedule time when the client's payment history is high-risk —
   *  bumps the message tone up one stage at send time rather than keeping
   *  a second schedule. */
  toneBoost?: boolean;
}

export interface ReminderEligibleInvoice {
  id: string;
  organizationId: string;
  clientId?: string;
  invoiceNumber: string;
  status: string;
  dueDate: Date;
  sentAt?: Date;
  balanceDue: number;
  total: number;
  currency: string;
  clientEmail?: string;
  clientName?: string;
  fromName?: string;
  fromEmail?: string;
  publicToken?: string;
  paymentLink?: string;
}

export interface AutomationRuleDTO {
  id: string; // ruleKey, e.g. "before-3"
  trigger: "before_due" | "on_due" | "after_due";
  daysOffset: number;
  stage: ReminderStage;
  channel: string;
  templateId: string | null;
  enabled: boolean;
}

export interface ReminderTemplateDTO {
  id: string;
  name: string;
  channel: string;
  subject: string;
  body: string;
  isDefault: boolean;
}

export interface AutomationSettingsDTO {
  enabled: boolean;
  rules: AutomationRuleDTO[];
  templates: ReminderTemplateDTO[];
}

export interface ReminderLogEntryDTO {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  clientName: string;
  channel: string;
  status: "sent" | "skipped" | "failed";
  stage: ReminderStage;
  aiGenerated: boolean;
  sentAt: string;
  subject: string;
  amount: number;
  currency: string;
  reason?: string;
}