// server/src/modules/billing/invoices/invoice.service.ts
import * as invoiceRepository from "./invoice.repository";
import * as paymentRepository from "../../revenue-automation/payments/payment.repository";
import { isValidTransition, isTerminal } from "./invoice.status";
import { createPaymentLink } from "../../../config/payment";
import { sendInvoiceEmail } from "./invoice.mailer";
import * as invoiceTracker from "./invoice.tracker";
import { invoiceEvents } from "./invoice.events";
import * as clientService from "../../clients/client.service";
import type { CreateInvoiceBody, InvoiceDTO, Party, UpdateInvoiceBody } from "./invoice.types";

/* ── Recipient ↔ Client linking ───────────────────────────────────────────
   Every invoice recipient is a saved Client. Given an explicit clientId,
   the "to" block is copied from that client; otherwise the typed/AI-drafted
   party is matched to an existing client (email, then unique name) or
   recorded as a new one. Either way the stored "to" is the client's own
   details, so it can only be changed from the Clients module. */
export async function linkRecipient(
  organizationId: string,
  clientId: string | null | undefined,
  to: Party | undefined
): Promise<{ clientId?: string; to: Party }> {
  if (clientId) {
    try {
      const client = await clientService.getClientRecord(clientId, organizationId);
      return { clientId: client.id, to: clientService.partyFromClient(client) };
    } catch {
      throw new ValidationError("The selected client no longer exists");
    }
  }
  const client = await clientService.resolveClientForParty(organizationId, to);
  return client
    ? { clientId: client.id, to: clientService.partyFromClient(client) }
    : { to: to ?? {} };
}

export async function createInvoice(body: CreateInvoiceBody, organizationId: string, createdById?: string): Promise<InvoiceDTO> {
  validateCreateBody(body);
  const recipient = await linkRecipient(organizationId, body.clientId, body.to);
  return invoiceRepository.createInvoice({ ...body, ...recipient }, organizationId, createdById);
}

export async function listInvoices(organizationId: string, filters?: { status?: string; clientId?: string }): Promise<InvoiceDTO[]> {
  return invoiceRepository.listInvoices(organizationId, filters);
}

export async function getInvoice(id: string, organizationId: string): Promise<InvoiceDTO> {
  const invoice = await invoiceRepository.getInvoice(id, organizationId);
  if (!invoice) throw new NotFoundError("Invoice not found");
  return invoice;
}

export async function updateInvoice(id: string, organizationId: string, body: UpdateInvoiceBody): Promise<InvoiceDTO> {
  const existing = await invoiceRepository.getInvoice(id, organizationId);
  if (!existing) throw new NotFoundError("Invoice not found");
  if (isTerminal(existing.status)) throw new ValidationError(`Invoice is ${existing.status} and cannot be modified`);
  if (body.status && body.status !== existing.status && !isValidTransition(existing.status, body.status)) {
    throw new ValidationError(`Cannot transition invoice from "${existing.status}" to "${body.status}"`);
  }
  const updated = await invoiceRepository.updateInvoice(id, organizationId, await lockRecipient(existing, organizationId, body));
  if (!updated) throw new NotFoundError("Invoice not found");
  if (
    (body.status === "paid" || body.status === "cancelled") &&
    existing.status !== body.status
  ) {
    invoiceEvents.emitInvoiceSettled({ invoiceId: id, organizationId, status: body.status });
  }
  return updated;
}

/** Applies the recipient rules to an update body:
 *  - switching to another saved client (clientId given) → copy that client
 *  - clientId: null → the user un-linked the client to bill someone new:
 *    match/record a client from the typed recipient (an email match still
 *    copies the saved client, so typed text never edits an existing one)
 *  - already linked → ignore any edited "to"; drafts re-copy the client so
 *    they pick up edits made in the Clients module
 *  - an older, unlinked invoice → link it now from its current recipient */
async function lockRecipient(existing: InvoiceDTO, organizationId: string, body: UpdateInvoiceBody): Promise<UpdateInvoiceBody> {
  const { to, clientId, ...rest } = body;

  if (clientId === null) {
    return { ...rest, ...(await linkRecipient(organizationId, undefined, to ?? existing.to)) };
  }
  if (clientId && clientId !== existing.clientId) {
    return { ...rest, ...(await linkRecipient(organizationId, clientId, undefined)) };
  }
  if (existing.clientId) {
    if (existing.status !== "draft") return rest;
    return { ...rest, ...(await linkRecipient(organizationId, existing.clientId, undefined)) };
  }
  return { ...rest, ...(await linkRecipient(organizationId, undefined, to ?? existing.to)) };
}

export async function deleteInvoice(id: string, organizationId: string): Promise<void> {
  const existing = await invoiceRepository.getInvoice(id, organizationId);
  if (!existing) throw new NotFoundError("Invoice not found");
  if (isTerminal(existing.status)) throw new ValidationError(`Cannot delete a ${existing.status} invoice`);
  await invoiceRepository.deleteInvoice(id, organizationId);
}

/* ── Send invoice ─────────────────────────────────────────────────────────
   draft → pending. Generates the public token + Paystack payment link,
   then emails the client. If the email fails, the invoice is NOT marked
   sent — the caller sees the error and can retry. */
export async function sendInvoice(
  id: string,
  organizationId: string,
  senderEmail?: string
): Promise<InvoiceDTO> {
  const existing = await invoiceRepository.getInvoice(id, organizationId);
  if (!existing) throw new NotFoundError("Invoice not found");
  if (existing.status !== "draft") {
    throw new ValidationError(`Only draft invoices can be sent. This invoice is "${existing.status}"`);
  }
  if (!existing.to.email) {
    throw new ValidationError("This invoice has no recipient email address");
  }

  const publicToken = invoiceRepository.generatePublicToken();
  const publicUrl   = `${process.env.FRONTEND_URL?.replace(/\/+$/, "") ?? "https://traqbill.vercel.app"}/invoice/${publicToken}`;

  let paymentLink: string | undefined;
  let flutterwaveReference: string | undefined;
  try {
    const link = await createPaymentLink({
      email:            existing.to.email,
      name:             existing.to.name,
      amountMajorUnits: existing.total,
      currency:         existing.currency,
      txRef:            `${existing.invoiceNumber}-${publicToken.slice(0, 8)}`,
      redirectUrl:      publicUrl,
      meta:             { invoiceId: existing.id, invoiceNumber: existing.invoiceNumber },
    });
    paymentLink = link.link;
    flutterwaveReference = link.txRef;

    await paymentRepository.createPayment({
      invoiceId:      existing.id,
      organizationId,
      txRef:          link.txRef,
      amount:         existing.total,
      currency:       existing.currency,
      checkoutUrl:    link.link,
    });
  } catch (err) {
    console.error("[invoice.service] Flutterwave link generation failed:", err);
  }

  const sent = await invoiceRepository.markSent(id, organizationId, { publicToken, paymentLink, flutterwaveReference });
  if (!sent) throw new NotFoundError("Invoice not found");

  try {
    await sendInvoiceEmail(sent, publicUrl, senderEmail);
  } catch (err) {
    console.error("[invoice.service] Invoice email failed to send:", err);
    throw new ValidationError("Invoice was prepared but the email failed to send — please retry.");
  }

  invoiceEvents.emitInvoiceSent({ invoiceId: sent.id, organizationId, dueDate: sent.dueDate, clientId: sent.clientId, });

  return sent;
}

/* ── Public read (no org scoping — token IS the auth) ───────────────────── */
export async function getPublicInvoice(token: string): Promise<InvoiceDTO> {
  const invoice = await invoiceRepository.findByPublicToken(token);
  if (!invoice) throw new NotFoundError("Invoice not found");
  return invoice;
}

/* ── Public view tracking ─────────────────────────────────────────────── */
export async function trackPublicView(
  token: string,
  meta: { ip?: string; userAgent?: string }
): Promise<void> {
  const invoice = await invoiceRepository.findByPublicToken(token);
  if (!invoice) throw new NotFoundError("Invoice not found");

  await invoiceTracker.recordView({
    invoiceId: invoice.id,
    viewedAt:  new Date(),
    ip:        meta.ip,
    userAgent: meta.userAgent,
  });
}

function validateCreateBody(body: CreateInvoiceBody): void {
  if (!body.from) throw new ValidationError("from (sender) is required");
  if (!body.to)   throw new ValidationError("to (recipient) is required");
  if (!body.issueDate) throw new ValidationError("issueDate is required");
  if (!body.dueDate)   throw new ValidationError("dueDate is required");
  if (!body.lineItems || body.lineItems.length === 0) throw new ValidationError("At least one line item is required");
  if (new Date(body.dueDate) < new Date(body.issueDate)) throw new ValidationError("dueDate cannot be before issueDate");
}

export class NotFoundError extends Error { constructor(message: string) { super(message); this.name = "NotFoundError"; } }
export class ValidationError extends Error { constructor(message: string) { super(message); this.name = "ValidationError"; } }


