// server/src/modules/billing/invoices/invoice.mailer.ts
import { escapeHtml, mailer, money, senderAddress } from "../../../shared/utils/mailer";
import type { InvoiceDTO } from "./invoice.types";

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
  const deposit = invoice.depositAmount
    ? `<p>A deposit of <strong>${escapeHtml(money(invoice.depositAmount, invoice.currency))}</strong> is due now to get started.</p>`
    : "";

  await mailer.sendMail({
    from:    senderAddress(fromName),
    to:      invoice.to.email,
    ...(senderEmail ? { replyTo: senderEmail } : {}),
    subject: `Invoice ${invoice.invoiceNumber} from ${fromName}`,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:auto;">
        <h2 style="color:#10b981;">Invoice ${escapeHtml(invoice.invoiceNumber)}</h2>
        <p>${escapeHtml(fromName)} sent you an invoice for <strong>${escapeHtml(money(invoice.total, invoice.currency))}</strong>, due ${escapeHtml(invoice.dueDate)}.</p>
        ${deposit}
        <p>
          <a href="${escapeHtml(publicUrl)}"
             style="display:inline-block;background:#10b981;color:#fff;
                    padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;margin-right:8px;">
            View Invoice
          </a>
          ${invoice.paymentLink ? `
          <a href="${escapeHtml(invoice.paymentLink)}"
             style="display:inline-block;background:#111827;color:#fff;
                    padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">
            Pay ${deposit ? "Deposit" : "Now"}
          </a>` : ""}
        </p>
        <p style="color:#6b7280;font-size:13px;">
          If the buttons don't work, copy this link: ${escapeHtml(publicUrl)}
        </p>
      </div>
    `,
  });
}
