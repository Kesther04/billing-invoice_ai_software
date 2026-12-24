// server/src/modules/revenue-automation/payments/payment.service.ts
import { nanoid } from "nanoid";
import * as paymentRepository from "./payment.repository";
import * as invoiceRepository from "../../billing/invoices/invoice.repository";
import { createPaymentLink, verifyTransaction } from "../../../config/payment";
import { logger } from "../../../shared/utils/logger";
import { captureError } from "../../../shared/utils/monitoring";
import { frontendUrl } from "../../../shared/utils/mailer";
import { safeEqual } from "../../../shared/utils/safeEqual";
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
  if (invoice.status === "cancelled") throw new ValidationError("This invoice is cancelled, so it can't be paid");
  if (invoice.status === "draft")     throw new ValidationError("Send this invoice first. Sending creates its payment link.");
  if (!invoice.to.email)              throw new ValidationError("This invoice has no recipient email address");

  const balanceDue = round2(invoice.balanceDue ?? invoice.total);
  if (balanceDue <= 0) throw new ValidationError("This invoice has no remaining balance");

  const amount = round2(requestedAmount ?? balanceDue);
  if (amount <= 0) throw new ValidationError("Enter an amount above zero");
  if (amount > balanceDue) {
    throw new ValidationError(`The most you can request is the remaining balance of ${balanceDue} ${invoice.currency}`);
  }

  let kind: PaymentKindValue = "full";
  if (invoice.depositAmount && invoice.amountPaid === 0 && amount === round2(invoice.depositAmount)) {
    kind = "deposit";
  } else if (amount < balanceDue) {
    kind = "partial";
  }

  const txRef = `${invoice.invoiceNumber}-${nanoid(8)}`;
  const redirectUrl = frontendUrl(`/invoice/${invoice.publicToken}`);

  const { link } = await createPaymentLink({
    email:            invoice.to.email,
    name:             invoice.to.name,
    amountMajorUnits: amount,
    currency:         invoice.currency,
    txRef,
    redirectUrl,
    meta: { invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, kind },
  });

  const payment = await paymentRepository.createPayment({
    invoiceId:      invoice.id,
    organizationId,
    txRef,
    amount,
    currency:       invoice.currency,
    checkoutUrl:    link,
    kind,
  });
  // The public page and reminders should offer this link, not an older one.
  await invoiceRepository.setPaymentLink(invoice.id, organizationId, link, txRef);
  return payment;
}

/* ── GET /payment-links ──────────────────────────────────────────────────── */
export async function listPaymentLinks(organizationId: string): Promise<PaymentLinkDTO[]> {
  return paymentRepository.listPayments(organizationId);
}

/* ── POST /payments/webhook — Flutterwave → us ───────────────────────────
   Two checks before any money is recorded:
   1. The "verif-hash" header must match our secret. It's a fixed string that
      doesn't sign the body, so it only proves the caller knows the secret.
   2. We ask Flutterwave directly about the transaction and trust only that
      answer for status, amount and currency.
   A non-2xx reply asks Flutterwave to try again, so it's used only when a
   retry could help. */
export async function handleWebhook(
  rawBody: unknown,
  signatureHeader: string | undefined
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!safeEqual(signatureHeader, env.FLUTTERWAVE_WEBHOOK_HASH)) {
    logger.warn("[payment] webhook rejected: missing or wrong verif-hash");
    return { status: 401, body: { message: "Invalid signature" } };
  }

  const parsed = flutterwaveWebhookSchema.safeParse(rawBody);
  if (!parsed.success) {
    logger.warn({ issues: parsed.error.issues }, "[payment] webhook rejected: malformed payload");
    return { status: 400, body: { message: "Malformed payload" } };
  }

  const { event, data } = parsed.data;
  if (event !== "charge.completed") {
    return { status: 200, body: { message: "Ignored (unhandled event type)" } };
  }

  const payment = await paymentRepository.findByTxRef(data.tx_ref);
  if (!payment) {
    logger.warn({ txRef: data.tx_ref }, "[payment] webhook for an unknown reference");
    return { status: 200, body: { message: "No matching payment" } };
  }
  const context = { paymentId: payment.id, invoiceId: payment.invoiceId, organizationId: payment.organizationId, transactionId: data.id };

  let verified;
  try {
    verified = await verifyTransaction(data.id);
  } catch (err) {
    captureError(err, { source: "payment:verify", ...context });
    return { status: 503, body: { message: "Could not verify the payment yet" } };
  }

  if (verified.tx_ref !== payment.txRef) {
    captureError(new Error("Webhook transaction belongs to a different reference"), { source: "payment:mismatch", ...context });
    return { status: 200, body: { message: "Payment does not match" } };
  }

  const status = mapFlutterwaveStatus(verified.status);
  if (status !== "paid" && status !== "failed") {
    await paymentRepository.markPending(payment.id);
    return { status: 200, body: { message: "Payment still pending" } };
  }

  if (status === "paid" && (verified.currency !== payment.currency || round2(verified.amount) < round2(payment.amount))) {
    // Real money may have moved, so a person needs to look at this one.
    captureError(new Error("Payment amount or currency doesn't match what was requested"), {
      source: "payment:mismatch", ...context,
      expected: { amount: payment.amount, currency: payment.currency },
      received: { amount: verified.amount, currency: verified.currency },
    });
    return { status: 200, body: { message: "Payment does not match" } };
  }

  const outcome = await paymentRepository.applyPaymentResult({
    paymentId:             payment.id,
    invoiceId:             payment.invoiceId,
    providerTransactionId: String(data.id),
    eventType:             event,
    status,
    payload:               parsed.data,
  });
  if (!outcome.applied) return { status: 200, body: { message: "Already processed" } };

  if (status === "paid" && outcome.invoiceStatus) {
    const eventPayload = {
      invoiceId:      payment.invoiceId,
      organizationId: payment.organizationId,
      paymentId:      payment.id,
      amount:         payment.amount,
      currency:       payment.currency,
      txRef:          payment.txRef,
      amountPaid:     outcome.amountPaid,
      balanceDue:     outcome.balanceDue,
    };
    if (outcome.invoiceStatus === "paid") {
      paymentEvents.emitInvoicePaid(eventPayload);
    } else {
      paymentEvents.emitInvoicePartiallyPaid(eventPayload);
      // The link just paid is spent. Prepare one for the rest so the client
      // can finish from the same page; not worth delaying the reply for.
      generatePaymentLink(payment.invoiceId, payment.organizationId).catch((err) =>
        logger.error({ err, ...context }, "[payment] could not create a link for the remaining balance")
      );
    }
  }

  return { status: 200, body: { message: "Webhook processed" } };
}
