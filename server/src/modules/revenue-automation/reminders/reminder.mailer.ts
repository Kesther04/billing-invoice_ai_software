// server/src/modules/revenue-automation/reminders/reminder.mailer.ts
import nodemailer from "nodemailer";
import { env } from "../../../config/env";
import type { ReminderEligibleInvoice } from "./reminder.types";
import type { ReminderRuleDefinition } from "../../../shared/constants/reminderIntervals";

const mailer = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: Number(env.SMTP_PORT),
  secure: env.SMTP_SECURE === "true",
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
});

function money(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function defaultSubjectFor(rule: ReminderRuleDefinition, invoice: ReminderEligibleInvoice): string {
  if (rule.trigger === "before_due") return `Reminder: Invoice ${invoice.invoiceNumber} is due soon`;
  if (rule.trigger === "on_due") return `Invoice ${invoice.invoiceNumber} is due today`;
  return `Overdue: Invoice ${invoice.invoiceNumber} is ${rule.offsetDays} days past due`;
}

function defaultBodyFor(invoice: ReminderEligibleInvoice): string {
  return `You have an outstanding balance of ${money(invoice.balanceDue, invoice.currency)} on invoice ${invoice.invoiceNumber}, due ${invoice.dueDate.toISOString().split("T")[0]}.`;
}

/** Fills {{variable}} placeholders in an org's saved template with this
 *  invoice's real values — never anything the invoice itself doesn't say. */
export function renderTemplate(
  template: { subject?: string; body: string; channel?: string },
  invoice: ReminderEligibleInvoice
): { subject: string; body: string } {
  const vars: Record<string, string> = {
    clientName: invoice.clientName ?? "there",
    invoiceNumber: invoice.invoiceNumber,
    amount: money(invoice.balanceDue, invoice.currency),
    dueDate: invoice.dueDate.toISOString().split("T")[0],
    paymentLink: invoice.paymentLink ?? "",
  };
  const fill = (s: string) => s.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => vars[key] ?? "");
  return {
    subject: fill(template.subject ?? `Invoice ${invoice.invoiceNumber}`),
    body: fill(template.body),
  };
}

export async function sendReminderEmail(
  invoice: ReminderEligibleInvoice,
  rule: ReminderRuleDefinition,
  override?: { subject: string; body: string }
): Promise<{ subject: string }> {
  if (!invoice.clientEmail) {
    throw new Error("This invoice has no recipient email address");
  }

  const fromName = invoice.fromName || "TraqBill";
  const publicUrl = `${env.FRONTEND_URL.replace(/\/+$/, "")}/invoice/${invoice.publicToken ?? invoice.id}`;
  const subject = override?.subject || defaultSubjectFor(rule, invoice);
  const bodyText = override?.body || defaultBodyFor(invoice);

  await mailer.sendMail({
    from: `"${fromName} via TraqBill" <${env.SMTP_FROM}>`,
    to: invoice.clientEmail,
    subject,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:auto;">
        <h2 style="color:#10b981;">${subject}</h2>
        <p style="white-space:pre-line;">${bodyText}</p>
        <p>
          <a href="${publicUrl}" style="display:inline-block;background:#10b981;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;margin-right:8px;">
            View Invoice
          </a>
          ${invoice.paymentLink ? `
          <a href="${invoice.paymentLink}" style="display:inline-block;background:#111827;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">
            Pay Now
          </a>` : ""}
        </p>
        <p style="color:#6b7280;font-size:13px;">
          If the buttons don't work, copy this link: ${publicUrl}
        </p>
      </div>
    `,
  });

  return { subject };
}