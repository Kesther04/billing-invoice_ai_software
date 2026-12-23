// server/src/modules/revenue-automation/payments/payment.service.ts
import { nanoid } from "nanoid";
import * as paymentRepository from "./payment.repository";
import * as invoiceRepository from "../../billing/invoices/invoice.repository";
import { createPaymentLink } from "../../../config/payment";
import { env } from "../../../config/env";
import { flutterwaveWebhookSchema } from "../../../shared/validators/payment.validator";
import { mapFlutterwaveStatus } from "../../../shared/constants/paymentStatus";
import { round2 } from "../../billing/invoices/invoice.balance";
import { paymentEvents } from "./payment.events";
import type { PaymentKindValue, PaymentLinkDTO } from "./payment.types";

export class NotFoundError extends Error { constructor(message: string) { super(message); this.name = "NotFoundError"; } }
export class ValidationError extends Error { constructor(message: string) { super(message); this.name = "ValidationError"; } }

/* ── POST /payment-links ─────────────────────────────────────────────────
   Generates (or regenerates) a Flutterwave checkout link for an existing
   invoice, and records it so a later webhook can be matched back to it.

   Phase 10: defaults to the invoice's outstanding balanceDue (not its
   original total — a second link requested after a deposit only covers
   what's left) and accepts an explicit `amount` for a deposit or any other
   partial payment. */
export async function generatePaymentLink(
  invoiceId: string,
  organizationId: string,
  requestedAmount?: number
): Promise<PaymentLinkDTO> {
  if (!invoiceId) throw new ValidationError("invoiceId is required");

  const invoice = await invoiceRepository.getInvoice(invoiceId, organizationId);
  if (!invoice) throw new NotFoundError("Invoice not found");
  if (invoice.status === "paid")      throw new ValidationError("This invoice is already paid");
  if (invoice.status === "cancelled") throw new ValidationError("Cannot generate a payment link for a cancelled invoice");
  if (!invoice.to.email)              throw new ValidationError("This invoice has no recipient email address");

  const balanceDue = round2(invoice.balanceDue ?? invoice.total);
  if (balanceDue <= 0) throw new ValidationError("This invoice has no remaining balance");

  const amount = round2(requestedAmount ?? balanceDue);
  if (amount <= 0) throw new ValidationError("amount must be greater than 0");
  if (amount > balanceDue) {
    throw new ValidationError(`amount cannot exceed the outstanding balance of ${balanceDue}`);
  }

  let kind: PaymentKindValue = "full";
  if (invoice.depositAmount && invoice.amountPaid === 0 && amount === round2(invoice.depositAmount)) {
    kind = "deposit";
  } else if (amount < balanceDue) {
    kind = "partial";
  }

  const txRef = `${invoice.invoiceNumber}-${nanoid(8)}`;
  const redirectUrl = `${env.FRONTEND_URL.replace(/\/+$/, "")}/invoice/${invoice.publicToken ?? invoice.id}`;

  const { link } = await createPaymentLink({
    email:            invoice.to.email,
    name:             invoice.to.name,
    amountMajorUnits: amount,
    currency:         invoice.currency,
    txRef,
    redirectUrl,
    meta: { invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, kind },
  });

  return paymentRepository.createPayment({
    invoiceId:      invoice.id,
    organizationId,
    txRef,
    amount,
    currency:       invoice.currency,
    checkoutUrl:    link,
    kind,
  });
}

/* ── GET /payment-links ──────────────────────────────────────────────────── */
export async function listPaymentLinks(organizationId: string): Promise<PaymentLinkDTO[]> {
  return paymentRepository.listPayments(organizationId);
}

/* ── POST /payments/webhook — Flutterwave → us ───────────────────────────
   Auth is the "verif-hash" header (a shared secret you set in the
   Flutterwave dashboard), compared as a plain string — Flutterwave does
   not HMAC-sign the body, it just echoes this header back verbatim. */
export async function handleWebhook(
  rawBody: unknown,
  signatureHeader: string | undefined
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!signatureHeader || signatureHeader !== env.FLUTTERWAVE_WEBHOOK_HASH) {
    console.warn("[payment.service] Webhook rejected: missing/invalid verif-hash header");
    return { status: 401, body: { message: "Invalid signature" } };
  }

  const parsed = flutterwaveWebhookSchema.safeParse(rawBody);
  if (!parsed.success) {
    console.warn("[payment.service] Webhook rejected: malformed payload", parsed.error.issues);
    return { status: 400, body: { message: "Malformed payload" } };
  }

  const { event, data } = parsed.data;

  // Only charge outcomes move an invoice. Everything else is acknowledged
  // (200) so Flutterwave doesn't keep retrying an event we'll never act on.
  if (event !== "charge.completed") {
    return { status: 200, body: { message: "Ignored (unhandled event type)" } };
  }

  const providerTransactionId = String(data.id);
  const txRef  = data.tx_ref;
  const status = mapFlutterwaveStatus(data.status);

  const payment = await paymentRepository.findByTxRef(txRef);
  if (!payment) {
    // Nothing on our side to reconcile — still 200, a 4xx/5xx here just
    // makes Flutterwave retry forever for a tx_ref we'll never recognise.
    console.warn(`[payment.service] Webhook for unknown tx_ref: ${txRef}`);
    return { status: 200, body: { message: "No matching payment" } };
  }

  // Idempotency gate — see payment.repository.recordWebhookEventIfNew.
  const isNewEvent = await paymentRepository.recordWebhookEventIfNew({
    paymentId: payment.id,
    providerTransactionId,
    eventType: event,
    status:    data.status,
    payload:   parsed.data,
  });

  if (!isNewEvent) {
    return { status: 200, body: { message: "Already processed" } };
  }

  const { invoiceMarkedPaid, invoiceStatus, amountPaid, balanceDue } = await paymentRepository.applyPaymentResult({
    paymentId:              payment.id,
    invoiceId:              payment.invoiceId,
    confirmedTransactionId: providerTransactionId,
    status,
  });

  if (status === "paid" && invoiceStatus) {
    const eventPayload = {
      invoiceId: payment.invoiceId,
      organizationId: payment.organizationId,
      paymentId: payment.id,
      amount:    data.amount,
      currency:  data.currency,
      txRef,
      amountPaid,
      balanceDue,
    };
    if (invoiceMarkedPaid) {
      paymentEvents.emitInvoicePaid(eventPayload);
    } else if (invoiceStatus === "partially_paid") {
      // A deposit or other partial payment confirmed, but the invoice still
      // has a balance — reminder-automation/analytics can listen for this
      // separately from the fully-paid case.
      paymentEvents.emitInvoicePartiallyPaid(eventPayload);
    }
  }

  return { status: 200, body: { message: "Webhook processed" } };
}