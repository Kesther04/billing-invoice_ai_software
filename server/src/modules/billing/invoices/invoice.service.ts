// server/src/modules/billing/invoices/invoice.service.ts
import * as invoiceRepository from "./invoice.repository";
import * as paymentRepository from "../../revenue-automation/payments/payment.repository";
import { computeInvoiceTotals, priceLineItems } from "./invoice.calculations";
import { logger } from "../../../shared/utils/logger";
import { frontendUrl } from "../../../shared/utils/mailer";
import { isValidTransition, isTerminal } from "./invoice.status";
import { createPaymentLink } from "../../../config/payment";
import { sendInvoiceEmail } from "./invoice.mailer";
import * as invoiceTracker from "./invoice.tracker";
import { invoiceEvents } from "./invoice.events";
import * as clientService from "../../clients/client.service";
import type { CreateInvoiceBody, InvoiceDTO, LineItemInput, Party, PublicInvoiceDTO, UpdateInvoiceBody } from "./invoice.types";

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

const STATUSES: InvoiceDTO["status"][] = ["draft", "pending", "viewed", "partially_paid", "paid", "overdue", "cancelled"];

/** Works out the money and checks it makes sense as a whole. */
function priceInvoice(input: { lineItems: LineItemInput[]; taxRate: number; discountAmount: number; depositAmount?: number | null }) {
  const lineItems = priceLineItems(input.lineItems);
  const totals = computeInvoiceTotals(lineItems, input.taxRate, input.discountAmount);
  if (totals.total < 0) throw new ValidationError("The discount can't be more than the invoice total");
  if (input.depositAmount && input.depositAmount > totals.total) {
    throw new ValidationError("The deposit can't be more than the invoice total");
  }
  return { lineItems, ...totals };
}

function checkDates(issueDate: string, dueDate: string): void {
  if (dueDate < issueDate) throw new ValidationError("The due date can't be before the issue date");
}

/** Turns the database's "already exists" into something a person can act on. */
async function withUniqueNumber<T>(save: () => Promise<T>): Promise<T> {
  try {
    return await save();
  } catch (err) {
    if ((err as { code?: string })?.code === "P2002") {
      throw new ValidationError("That invoice number is already used. Please choose another.");
    }
    throw err;
  }
}

export async function createInvoice(body: CreateInvoiceBody, organizationId: string, createdById?: string): Promise<InvoiceDTO> {
  checkDates(body.issueDate, body.dueDate);
  const priced = priceInvoice(body);
  const recipient = await linkRecipient(organizationId, body.clientId, body.to);
  return withUniqueNumber(() =>
    invoiceRepository.createInvoice({ ...body, ...priced, ...recipient, status: "draft" }, organizationId, createdById)
  );
}

export async function listInvoices(organizationId: string, filters?: { status?: string; clientId?: string }): Promise<InvoiceDTO[]> {
  if (filters?.status && !STATUSES.includes(filters.status as InvoiceDTO["status"])) {
    throw new ValidationError(`Status must be one of: ${STATUSES.join(", ")}`);
  }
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
  if (isTerminal(existing.status)) throw new ValidationError(`This invoice is ${existing.status}, so it can't be changed`);

  // People can settle or cancel an invoice. Every other status follows from
  // something happening: sending it, the client opening it, a payment.
  const statusChange = body.status !== undefined && body.status !== existing.status;
  if (statusChange) {
    if (existing.status === "draft" && body.status === "pending") {
      throw new ValidationError("Use Send to send this invoice to your client");
    }
    if ((body.status !== "paid" && body.status !== "cancelled") || !isValidTransition(existing.status, body.status)) {
      throw new ValidationError(`This invoice is ${existing.status.replace("_", " ")} and can't be changed to ${body.status!.replace("_", " ")}`);
    }
  }

  checkDates(body.issueDate ?? existing.issueDate, body.dueDate ?? existing.dueDate);
  const priced = priceInvoice({
    lineItems:      body.lineItems      ?? existing.lineItems,
    taxRate:        body.taxRate        ?? existing.taxRate,
    discountAmount: body.discountAmount ?? existing.discountAmount,
    depositAmount:  body.depositAmount !== undefined ? body.depositAmount : existing.depositAmount,
  });
  if (existing.amountPaid > 0) {
    if (priced.total < existing.amountPaid) throw new ValidationError("The total can't be less than what the client has already paid");
    if (body.currency && body.currency !== existing.currency) throw new ValidationError("The currency can't change after a payment");
  }

  const { status, ...fields } = body;
  const patch = {
    ...(await lockRecipient(existing, organizationId, fields)),
    ...priced,
    lineItems: body.lineItems ? priced.lineItems : undefined,
    ...(statusChange ? { status } : {}),
  };
  const updated = await withUniqueNumber(() => invoiceRepository.updateInvoice(id, organizationId, patch));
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
  if (existing.status !== "draft") {
    throw new ValidationError(
      isTerminal(existing.status)
        ? `A ${existing.status} invoice is part of your records and can't be deleted`
        : "This invoice has been sent, so it can't be deleted. Cancel it instead."
    );
  }
  if (!(await invoiceRepository.deleteDraft(id, organizationId))) {
    throw new ValidationError("This invoice can't be deleted because it has just been sent or has a payment link");
  }
}

/* ── Send invoice ─────────────────────────────────────────────────────────
   draft → pending. Claims the invoice first (so a double click sends one
   email), then creates the Flutterwave link and emails the client. If the
   email fails the invoice goes back to draft and can be sent again. */
export async function sendInvoice(
  id: string,
  organizationId: string,
  senderEmail?: string
): Promise<InvoiceDTO> {
  const existing = await invoiceRepository.getInvoice(id, organizationId);
  if (!existing) throw new NotFoundError("Invoice not found");
  if (existing.status !== "draft") throw new ValidationError("This invoice has already been sent");
  if (!existing.to.email) {
    throw new ValidationError("This client has no email address. Add one on the Clients page, then send the invoice.");
  }
  if (existing.total <= 0) throw new ValidationError("Add a price before sending: this invoice's total is zero");

  const publicToken = invoiceRepository.generatePublicToken();
  const publicUrl   = frontendUrl(`/invoice/${publicToken}`);

  const claimed = await invoiceRepository.markSent(id, organizationId, publicToken);
  if (!claimed) throw new ValidationError("This invoice has already been sent");

  // No link is not a reason to hold the invoice back: the client still gets
  // it, and a link can be generated afterwards.
  const amount = existing.depositAmount ?? existing.total;
  let payment: { id: string; url: string } | undefined;
  try {
    const { link, txRef } = await createPaymentLink({
      email:            claimed.to.email!,
      name:             claimed.to.name,
      amountMajorUnits: amount,
      currency:         claimed.currency,
      txRef:            `${claimed.invoiceNumber}-${publicToken.slice(0, 8)}`,
      redirectUrl:      publicUrl,
      meta:             { invoiceId: claimed.id, invoiceNumber: claimed.invoiceNumber },
    });
    payment = await paymentRepository.createPayment({
      invoiceId:   claimed.id,
      organizationId,
      txRef,
      amount,
      currency:    claimed.currency,
      checkoutUrl: link,
      kind:        amount < claimed.total ? "deposit" : "full",
    });
    await invoiceRepository.setPaymentLink(id, organizationId, link, txRef);
  } catch (err) {
    logger.error({ err, invoiceId: id, organizationId }, "[invoice] payment link failed, sending without one");
  }

  const sent = { ...claimed, paymentLink: payment?.url };
  try {
    await sendInvoiceEmail(sent, publicUrl, senderEmail);
  } catch (err) {
    logger.error({ err, invoiceId: id, organizationId }, "[invoice] email failed, returning invoice to draft");
    if (payment) await paymentRepository.deleteUnpaidPayment(payment.id);
    await invoiceRepository.revertToDraft(id, organizationId);
    throw new UpstreamError("We couldn't email this invoice, so it's still a draft. Please try sending it again in a few minutes.");
  }

  invoiceEvents.emitInvoiceSent({ invoiceId: sent.id, organizationId, dueDate: sent.dueDate, clientId: sent.clientId });

  return sent;
}

/* ── Public read (no org scoping — token IS the auth) ───────────────────── */
export async function getPublicInvoice(token: string): Promise<PublicInvoiceDTO> {
  const invoice = await invoiceRepository.findByPublicToken(token);
  if (!invoice) throw new NotFoundError("Invoice not found");

  const { id, clientId, recurringInvoiceId, source, createdAt, updatedAt, ...visible } = invoice;
  const link = invoice.paymentLink ? await paymentRepository.findByCheckoutUrl(id, invoice.paymentLink) : null;
  // Once a link is paid it's spent; showing it would invite a second payment.
  return link?.status === "paid"
    ? { ...visible, paymentLink: undefined }
    : { ...visible, paymentLinkAmount: link?.amount };
}

/* ── Public view tracking ─────────────────────────────────────────────── */
export async function trackPublicView(
  token: string,
  meta: { ip?: string; userAgent?: string }
): Promise<void> {
  const invoice = await invoiceRepository.findByPublicToken(token);
  if (!invoice) throw new NotFoundError("Invoice not found");

  const viewed = await invoiceTracker.recordView({
    invoiceId: invoice.id,
    viewedAt:  new Date(),
    ip:        meta.ip,
    userAgent: meta.userAgent,
  });

  if (viewed?.viewedAt && !invoice.viewedAt) {
    const organizationId = await invoiceRepository.findOrganizationId(invoice.id);
    if (organizationId) invoiceEvents.emitInvoiceViewed({ invoiceId: invoice.id, organizationId });
  }
}

export class NotFoundError extends Error { constructor(message: string) { super(message); this.name = "NotFoundError"; } }
export class ValidationError extends Error { constructor(message: string) { super(message); this.name = "ValidationError"; } }
/** A service we depend on (email) failed; trying again later may work. */
export class UpstreamError extends Error { constructor(message: string) { super(message); this.name = "UpstreamError"; } }
