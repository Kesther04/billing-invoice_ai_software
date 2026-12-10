// server/src/modules/billing/invoices/invoice.mailer.ts
import nodemailer from "nodemailer";
import { env } from "../../../config/env";
import type { InvoiceDTO } from "./invoice.types";

// Same transporter pattern as auth.service.ts's reset emails — kept
// self-contained here rather than shared, to match how that file works.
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

/**
 * Emails an invoice to its recipient. Sent from TraqBill's own verified
 * address (not the freelancer's personal inbox) with Reply-To set to the
 * freelancer, so a client's reply goes straight to them.
 */
export async function sendInvoiceEmail(
  invoice: InvoiceDTO,
  publicUrl: string,
  senderEmail?: string
): Promise<void> {
  if (!invoice.to.email) {
    throw new Error("This invoice has no recipient email address");
  }

  const fromName = invoice.from.name || invoice.from.company || "TraqBill";

  await mailer.sendMail({
    from:    `"${fromName} via TraqBill" <${env.SMTP_FROM}>`,
    to:      invoice.to.email,
    ...(senderEmail ? { replyTo: senderEmail } : {}),
    subject: `Invoice ${invoice.invoiceNumber} from ${fromName}`,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:auto;">
        <h2 style="color:#10b981;">Invoice ${invoice.invoiceNumber}</h2>
        <p>${fromName} sent you an invoice for <strong>${money(invoice.total, invoice.currency)}</strong>, due ${invoice.dueDate}.</p>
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