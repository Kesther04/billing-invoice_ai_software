// server/src/modules/revenue-automation/reminders/reminder.mailer.ts
import nodemailer from "nodemailer";
import { env } from "../../../config/env";
import type { ReminderEligibleInvoice } from "./reminder.types";
import type { ReminderRuleDefinition } from "../../../shared/constants/reminderIntervals";

// Same transporter pattern as invoice.mailer.ts / auth.service.ts — kept
// self-contained here rather than shared, to match how those files work.
const mailer = nodemailer.createTransport({
  host:   env.SMTP_HOST,
  port:   Number(env.SMTP_PORT),
  secure: env.SMTP_SECURE === "true",
  auth:   { user: env.SMTP_USER, pass: env.SMTP_PASS },
});

function money(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function subjectFor(rule: ReminderRuleDefinition, invoice: ReminderEligibleInvoice): string {
  if (rule.trigger === "before_due") return `Reminder: Invoice ${invoice.invoiceNumber} is due soon`;
  if (rule.trigger === "on_due")     return `Invoice ${invoice.invoiceNumber} is due today`;
  return `Overdue: Invoice ${invoice.invoiceNumber} is ${rule.offsetDays} days past due`;
}

export async function sendReminderEmail(
  invoice: ReminderEligibleInvoice,
  rule: ReminderRuleDefinition
): Promise<void> {
  if (!invoice.clientEmail) {
    throw new Error("This invoice has no recipient email address");
  }

  const fromName  = invoice.fromName || "TraqBill";
  const publicUrl = `${env.FRONTEND_URL.replace(/\/+$/, "")}/invoice/${invoice.publicToken ?? invoice.id}`;
  const subject   = subjectFor(rule, invoice);

  await mailer.sendMail({
    from:    `"${fromName} via TraqBill" <${env.SMTP_FROM}>`,
    to:      invoice.clientEmail,
    subject,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:auto;">
        <h2 style="color:#10b981;">${subject}</h2>
        <p>You have an outstanding balance of <strong>${money(invoice.balanceDue, invoice.currency)}</strong>
           on invoice ${invoice.invoiceNumber}, due ${invoice.dueDate.toISOString().split("T")[0]}.</p>
        <p>
          <a href="${publicUrl}"
             style="display:inline-block;background:#10b981;color:#fff;
                    padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;margin-right:8px;">
            View Invoice
          </a>
          ${invoice.paymentLink ? `
          <a href="${invoice.paymentLink}"
             style="display:inline-block;background:#111827;color:#fff;
                    padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">
            Pay Now
          </a>` : ""}
        </p>
        <p style="color:#6b7280;font-size:13px;">
          If the buttons don't work, copy this link: ${publicUrl}
        </p>
      </div>
    `,
  });
}