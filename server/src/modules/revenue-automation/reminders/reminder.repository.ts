// server/src/modules/revenue-automation/reminders/reminder.repository.ts
import prisma from "../../../config/prisma";
import { REMINDER_RULES } from "../../../shared/constants/reminderIntervals";
import type {
  ReminderEligibleInvoice,
  AutomationSettingsDTO,
  AutomationRuleDTO,
  ReminderTemplateDTO,
  ReminderLogEntryDTO,
} from "./reminder.types";

const UNPAID_STATUSES = ["pending", "viewed", "partially_paid", "overdue"];

function toEligibleInvoice(row: {
  id: string;
  organizationId: string;
  clientId: string | null;
  invoiceNumber: string;
  status: string;
  dueDate: Date;
  balanceDue: number;
  total: number;
  currency: string;
  fromParty: unknown;
  toParty: unknown;
  sentAt: Date | null;
  publicToken: string | null;
  paymentLink: string | null;
  organization?: { email: string };
}): ReminderEligibleInvoice {
  const to = row.toParty as { name?: string; email?: string } | null;
  const from = row.fromParty as { name?: string; company?: string; email?: string } | null;

  return {
    id: row.id,
    organizationId: row.organizationId,
    clientId: row.clientId ?? undefined,
    invoiceNumber: row.invoiceNumber,
    status: row.status,
    dueDate: row.dueDate,
    sentAt: row.sentAt ?? undefined,
    balanceDue: row.balanceDue,
    total: row.total,
    currency: row.currency,
    clientEmail: to?.email,
    clientName: to?.name,
    fromName: from?.name ?? from?.company,
    fromEmail: from?.email || row.organization?.email, // clients are asked to reply
    publicToken: row.publicToken ?? undefined,
    paymentLink: row.paymentLink ?? undefined,
  };
}

export async function getInvoiceForReminder(invoiceId: string): Promise<ReminderEligibleInvoice | null> {
  const row = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { organization: { select: { email: true } } },
  });
  return row ? toEligibleInvoice(row) : null;
}

export async function findReminderCandidates(): Promise<ReminderEligibleInvoice[]> {
  const rows = await prisma.invoice.findMany({
    where: {
      status: { in: UNPAID_STATUSES } as any,
      balanceDue: { gt: 0 },
    },
  });
  return rows.map(toEligibleInvoice);
}

/** A rule was pointed at a template this organization doesn't have. */
export class UnknownTemplateError extends Error {}

/* ── Automation settings ──────────────────────────────────────────────── */

const DEFAULT_TEMPLATES: Array<Pick<ReminderTemplateDTO, "name" | "channel" | "subject" | "body" | "isDefault">> = [
  {
    name: "Friendly Nudge",
    channel: "email",
    subject: "Quick reminder: Invoice {{invoiceNumber}} is due soon",
    body: "Hi {{clientName}},\n\nJust a friendly heads-up that invoice {{invoiceNumber}} for {{amount}} is due on {{dueDate}}.\n\nPay now: {{paymentLink}}\n\nThanks!",
    isDefault: true,
  },
  {
    name: "Firm Follow-up",
    channel: "email",
    subject: "Invoice {{invoiceNumber}} is now overdue",
    body: "Hi {{clientName}},\n\nInvoice {{invoiceNumber}} for {{amount}} was due on {{dueDate}} and remains unpaid. Please settle it or let us know a timeline.\n\nPay now: {{paymentLink}}",
    isDefault: false,
  },
  {
    name: "Final Notice",
    channel: "email",
    subject: "Final notice: Invoice {{invoiceNumber}}",
    body: "Hi {{clientName}},\n\nThis is a final notice that invoice {{invoiceNumber}} for {{amount}} (due {{dueDate}}) remains unpaid. Please resolve this immediately to avoid further escalation.\n\nPay now: {{paymentLink}}",
    isDefault: false,
  },
];

const STAGE_TEMPLATE: Record<string, string> = { gentle: "Friendly Nudge", firm: "Firm Follow-up", formal: "Final Notice" };

async function toSettingsDTO(settingsRow: {
  enabled: boolean;
  rules: { ruleKey: string; enabled: boolean; channel: string; templateId: string | null }[];
  templates: { id: string; name: string; channel: string; subject: string | null; body: string; isDefault: boolean }[];
}): Promise<AutomationSettingsDTO> {
  const rules: AutomationRuleDTO[] = REMINDER_RULES.map((def) => {
    const override = settingsRow.rules.find((r) => r.ruleKey === def.id);
    return {
      id: def.id,
      trigger: def.trigger,
      daysOffset: def.offsetDays,
      stage: def.stage,
      channel: override?.channel ?? "email",
      templateId: override?.templateId ?? null,
      enabled: override?.enabled ?? true,
    };
  });

  return {
    enabled: settingsRow.enabled,
    rules,
    templates: settingsRow.templates.map((t) => ({
      id: t.id,
      name: t.name,
      channel: t.channel,
      subject: t.subject ?? "",
      body: t.body,
      isDefault: t.isDefault,
    })),
  };
}

async function createDefaultSettings(organizationId: string) {
  try {
    return await prisma.automationSettings.create({
      data: { organizationId, enabled: true, templates: { create: DEFAULT_TEMPLATES } },
      include: { rules: true, templates: true },
    });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2002") return null;
    throw err;
  }
}

export async function getOrCreateAutomationSettings(organizationId: string): Promise<AutomationSettingsDTO> {
  let settings = await prisma.automationSettings.findUnique({
    where: { organizationId },
    include: { rules: true, templates: true },
  });

  if (!settings) {
    const created = await createDefaultSettings(organizationId);
    // Null: a request at the same moment created them first, so just read those.
    if (created) {
      // "Friendly Nudge" says "due soon", which is wrong once it's overdue, so
      // each stage starts with the template written for it.
      const templateFor = (stage: string) =>
        created.templates.find((t) => t.name === STAGE_TEMPLATE[stage])?.id ?? created.templates[0]?.id ?? null;

      await prisma.automationRule.createMany({
        data: REMINDER_RULES.map((def) => ({
          automationSettingsId: created.id,
          ruleKey: def.id,
          enabled: true,
          channel: "email",
          templateId: templateFor(def.stage),
        })),
      });
    }

    settings = await prisma.automationSettings.findUniqueOrThrow({
      where: { organizationId },
      include: { rules: true, templates: true },
    });
  }

  return toSettingsDTO(settings);
}

export async function updateAutomationSettings(
  organizationId: string,
  patch: {
    enabled?: boolean;
    rules?: Array<{ id: string; enabled?: boolean; channel?: string; templateId?: string | null }>;
  }
): Promise<AutomationSettingsDTO> {
  // Ensures the row (and its default rules/templates) exists before we try
  // to patch it — a brand-new org PATCHing before its first GET would
  // otherwise hit a missing row.
  await getOrCreateAutomationSettings(organizationId);
  const settings = await prisma.automationSettings.findUniqueOrThrow({ where: { organizationId } });

  if (patch.enabled !== undefined) {
    await prisma.automationSettings.update({ where: { id: settings.id }, data: { enabled: patch.enabled } });
  }

  if (patch.rules) {
    const templateIds = [...new Set(patch.rules.map((r) => r.templateId).filter((id): id is string => !!id))];
    const owned = await prisma.reminderTemplate.count({ where: { id: { in: templateIds }, automationSettingsId: settings.id } });
    if (owned !== templateIds.length) throw new UnknownTemplateError();

    for (const rule of patch.rules) {
      if (!REMINDER_RULES.some((def) => def.id === rule.id)) continue; // ignore unknown rule ids
      await prisma.automationRule.upsert({
        where: { automationSettingsId_ruleKey: { automationSettingsId: settings.id, ruleKey: rule.id } },
        create: {
          automationSettingsId: settings.id,
          ruleKey: rule.id,
          enabled: rule.enabled ?? true,
          channel: rule.channel ?? "email",
          templateId: rule.templateId ?? null,
        },
        update: {
          ...(rule.enabled !== undefined ? { enabled: rule.enabled } : {}),
          ...(rule.channel !== undefined ? { channel: rule.channel } : {}),
          ...(rule.templateId !== undefined ? { templateId: rule.templateId } : {}),
        },
      });
    }
  }

  const refreshed = await prisma.automationSettings.findUniqueOrThrow({
    where: { organizationId },
    include: { rules: true, templates: true },
  });
  return toSettingsDTO(refreshed);
}

/** What the sending pipeline actually needs at send time — whether
 *  automation is on at all, and this one rule's enabled/template override. */
export async function getRuleOverride(
  organizationId: string,
  ruleId: string
): Promise<{ automationEnabled: boolean; ruleEnabled: boolean; template: ReminderTemplateDTO | null }> {
  const settings = await getOrCreateAutomationSettings(organizationId);
  const rule = settings.rules.find((r) => r.id === ruleId);
  const template = rule?.templateId ? settings.templates.find((t) => t.id === rule.templateId) ?? null : null;
  return {
    automationEnabled: settings.enabled,
    ruleEnabled: rule?.enabled ?? true,
    template,
  };
}

/* ── Templates ─────────────────────────────────────────────────────────── */

export async function createTemplate(
  organizationId: string,
  input: { name: string; channel: string; subject?: string; body: string; isDefault?: boolean }
): Promise<ReminderTemplateDTO> {
  await getOrCreateAutomationSettings(organizationId); // ensures the row exists
  const settings = await prisma.automationSettings.findUniqueOrThrow({ where: { organizationId } });

  const template = await prisma.reminderTemplate.create({
    data: {
      automationSettingsId: settings.id,
      name: input.name,
      channel: input.channel,
      subject: input.subject,
      body: input.body,
      isDefault: input.isDefault ?? false,
    },
  });

  return { id: template.id, name: template.name, channel: template.channel, subject: template.subject ?? "", body: template.body, isDefault: template.isDefault };
}

export async function updateTemplate(
  organizationId: string,
  templateId: string,
  input: { name?: string; channel?: string; subject?: string; body?: string; isDefault?: boolean }
): Promise<ReminderTemplateDTO | null> {
  const settings = await prisma.automationSettings.findUnique({ where: { organizationId } });
  if (!settings) return null;

  const existing = await prisma.reminderTemplate.findFirst({ where: { id: templateId, automationSettingsId: settings.id } });
  if (!existing) return null;

  const template = await prisma.reminderTemplate.update({
    where: { id: templateId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.channel !== undefined ? { channel: input.channel } : {}),
      ...(input.subject !== undefined ? { subject: input.subject } : {}),
      ...(input.body !== undefined ? { body: input.body } : {}),
      ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
    },
  });

  return { id: template.id, name: template.name, channel: template.channel, subject: template.subject ?? "", body: template.body, isDefault: template.isDefault };
}

/* ── Reminder log ──────────────────────────────────────────────────────── */

/** Which reminders this invoice has already had (or deliberately skipped).
 *  The log is the lasting record: finished queue jobs vanish after a day. */
export async function getHandledRuleIds(invoiceId: string): Promise<Set<string>> {
  const rows = await prisma.reminderLog.findMany({
    where: { invoiceId, status: { in: ["sent", "skipped"] } },
    select: { ruleId: true },
  });
  return new Set(rows.map((r) => r.ruleId));
}

export async function wasReminderSent(invoiceId: string, ruleId: string): Promise<boolean> {
  return (await prisma.reminderLog.count({ where: { invoiceId, ruleId, status: "sent" } })) > 0;
}

export async function createReminderLog(entry: {
  invoiceId: string;
  organizationId: string;
  ruleId: string;
  stage: "gentle" | "firm" | "formal";
  channel: string;
  status: "sent" | "skipped" | "failed";
  subject?: string;
  reason?: string;
  aiGenerated?: boolean;
}): Promise<void> {
  await prisma.reminderLog.create({
    data: {
      invoiceId: entry.invoiceId,
      organizationId: entry.organizationId,
      ruleId: entry.ruleId,
      stage: entry.stage as any,
      channel: entry.channel,
      status: entry.status as any,
      subject: entry.subject,
      reason: entry.reason,
      aiGenerated: entry.aiGenerated ?? false,
    },
  });
}

export async function listReminderLog(organizationId: string, limit = 50): Promise<ReminderLogEntryDTO[]> {
  const rows = await prisma.reminderLog.findMany({
    where: { organizationId },
    include: { invoice: { select: { invoiceNumber: true, toParty: true, total: true, currency: true } } },
    orderBy: { sentAt: "desc" },
    take: limit,
  });

  return rows.map((row) => {
    const to = row.invoice.toParty as { name?: string } | null;
    return {
      id: row.id,
      invoiceId: row.invoiceId,
      invoiceNumber: row.invoice.invoiceNumber,
      clientName: to?.name ?? "—",
      channel: row.channel,
      status: row.status as ReminderLogEntryDTO["status"],
      stage: row.stage as ReminderLogEntryDTO["stage"],
      aiGenerated: row.aiGenerated,
      sentAt: row.sentAt.toISOString(),
      subject: row.subject ?? "",
      amount: row.invoice.total,
      currency: row.invoice.currency,
      reason: row.reason ?? undefined,
    };
  });
}