// server/src/modules/revenue-automation/payments/payment.repository.ts
import prisma from "../../../config/prisma";
import { Prisma } from "../../../generated/client";
import type { PaymentLinkDTO, PaymentKindValue } from "./payment.types";
import type { PaymentStatusValue } from "../../../shared/constants/paymentStatus";
import { recomputeBalanceDue, statusForBalance, type BalanceAffectingStatus } from "../../billing/invoices/invoice.balance";

const INCLUDE_INVOICE = {
  invoice: { select: { invoiceNumber: true, toParty: true } },
} as const;

type PaymentRow = {
  id: string;
  invoiceId: string;
  amount: number;
  currency: string;
  kind: string;
  status: string;
  checkoutUrl: string;
  paidAt: Date | null;
  createdAt: Date;
  invoice: { invoiceNumber: string; toParty: unknown };
};

function toPaymentLinkDTO(row: PaymentRow): PaymentLinkDTO {
  const toParty = row.invoice.toParty as { name?: string } | null;
  return {
    id:            row.id,
    invoiceId:     row.invoiceId,
    invoiceNumber: row.invoice.invoiceNumber,
    clientName:    toParty?.name ?? "—",
    amount:        row.amount,
    currency:      row.currency,
    kind:          row.kind as PaymentLinkDTO["kind"],
    url:           row.checkoutUrl,
    status:        row.status as PaymentLinkDTO["status"],
    expiresAt:     null,
    createdAt:     row.createdAt.toISOString(),
    paidAt:        row.paidAt ? row.paidAt.toISOString() : null,
  };
}

export async function createPayment(input: {
  invoiceId:      string;
  organizationId: string;
  txRef:          string;
  amount:         number;
  currency:       string;
  checkoutUrl:    string;
  kind?:          PaymentKindValue;
}): Promise<PaymentLinkDTO> {
  const payment = await prisma.payment.create({
    data: {
      invoiceId:      input.invoiceId,
      organizationId: input.organizationId,
      txRef:          input.txRef,
      amount:         input.amount,
      currency:       input.currency,
      kind:           (input.kind ?? "full") as any,
      checkoutUrl:    input.checkoutUrl,
      status:         "unpaid",
    },
    include: INCLUDE_INVOICE,
  });
  return toPaymentLinkDTO(payment as unknown as PaymentRow);
}

export async function listPayments(organizationId: string): Promise<PaymentLinkDTO[]> {
  const payments = await prisma.payment.findMany({
    where:   { organizationId },
    include: INCLUDE_INVOICE,
    orderBy: { createdAt: "desc" },
  });
  return payments.map((p) => toPaymentLinkDTO(p as unknown as PaymentRow));
}

export async function findByTxRef(txRef: string) {
  return prisma.payment.findUnique({ where: { txRef } });
}

/**
 * Idempotency gate. Inserts a ledger row keyed uniquely on Flutterwave's
 * own transaction id *before* any state is mutated. The DB's unique
 * constraint — not application logic — is what guarantees a repeated
 * webhook delivery (retry, or Flutterwave's at-least-once guarantee) can
 * never get past this twice, even under concurrent requests.
 *
 * Returns true the first time this providerTransactionId is seen, false
 * on every subsequent delivery of the same event.
 */
export async function recordWebhookEventIfNew(params: {
  paymentId:             string;
  providerTransactionId: string;
  eventType:             string;
  status:                string;
  payload:               unknown;
}): Promise<boolean> {
  try {
    await prisma.paymentWebhookEvent.create({
      data: {
        paymentId:             params.paymentId,
        providerTransactionId: params.providerTransactionId,
        eventType:             params.eventType,
        status:                params.status,
        payload:               params.payload as Prisma.InputJsonValue,
      },
    });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return false; // duplicate delivery of an event we've already applied
    }
    throw err;
  }
}

/**
 * Applies a confirmed/failed result to the Payment row and, when the
 * payment confirms as "paid", folds payment.amount into the invoice's
 * running balance — both writes in one transaction so they can never
 * disagree.
 *
 * Phase 10: a confirmed payment no longer always flips the invoice straight
 * to "paid". It adds payment.amount to the invoice's amountPaid and only
 * reaches "paid" once that covers the full total; anything less lands on
 * "partially_paid" — which is exactly what lets a deposit, a later partial
 * payment, and a final balance payment compose correctly (deposit → still
 * partially_paid with a reduced balance; final payment → paid, balance 0).
 *
 * The amountPaid bump is applied as an atomic DB-level `increment`
 * (guarded by `status: { not: "cancelled" }` via updateMany, since
 * Prisma's unique `update()` can't carry an extra WHERE condition) rather
 * than a read-then-write, so two payments confirming for the same invoice
 * concurrently (e.g. a deposit and a same-second manual partial payment)
 * can never lose one of the increments to a race. The resulting
 * status/balanceDue are then derived from the already-incremented value
 * via the same recomputeBalanceDue/statusForBalance helpers
 * invoice.balance.test.ts exercises directly.
 *
 * Only ever called once per Flutterwave transaction id, because the
 * caller (payment.service) gates on recordWebhookEventIfNew first.
 */
export async function applyPaymentResult(params: {
  paymentId:              string;
  invoiceId:              string;
  confirmedTransactionId: string;
  status:                 PaymentStatusValue;
}): Promise<{ invoiceMarkedPaid: boolean; invoiceStatus?: BalanceAffectingStatus; amountPaid?: number; balanceDue?: number }> {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.update({
      where: { id: params.paymentId },
      data: {
        status:                 params.status,
        confirmedTransactionId: params.confirmedTransactionId,
        ...(params.status === "paid" ? { paidAt: new Date() } : {}),
      },
    });

    if (params.status !== "paid") {
      return { invoiceMarkedPaid: false };
    }

    // Atomic — never lost under concurrent confirmations for the same invoice.
    const increment = await tx.invoice.updateMany({
      where: { id: params.invoiceId, status: { not: "cancelled" } },
      data:  { amountPaid: { increment: payment.amount } },
    });

    if (increment.count === 0) {
      // Invoice missing, or already cancelled — a cancelled invoice is never
      // automatically resurrected by a late/duplicate payment confirmation.
      return { invoiceMarkedPaid: false };
    }

    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: params.invoiceId } });
    const balanceDue = recomputeBalanceDue(invoice.total, invoice.amountPaid);
    const status = statusForBalance(balanceDue);

    const updated = await tx.invoice.update({
      where: { id: params.invoiceId },
      data:  { balanceDue, status: status as any },
    });

    return {
      invoiceMarkedPaid: status === "paid",
      invoiceStatus:     updated.status as BalanceAffectingStatus,
      amountPaid:        updated.amountPaid,
      balanceDue:        updated.balanceDue,
    };
  });
}