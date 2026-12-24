// server/src/modules/billing/recurring/recurring.service.ts
import * as recurringRepository from "./recurring.repository";
import { generateDueInvoices as runGenerator, type GenerateDueInvoicesResult } from "./recurring.generator";
import { computeInvoiceTotals } from "../invoices/invoice.calculations";
import { linkRecipient } from "../invoices/invoice.service";
import type {
  CreateRecurringInvoiceBody,
  RecurringInvoiceDTO,
  UpdateRecurringInvoiceBody,
} from "./recurring.types";

export class NotFoundError extends Error { constructor(message: string) { super(message); this.name = "NotFoundError"; } }
export class ValidationError extends Error { constructor(message: string) { super(message); this.name = "ValidationError"; } }

export async function createRecurringInvoice(
  body: CreateRecurringInvoiceBody,
  organizationId: string,
  createdById?: string
): Promise<RecurringInvoiceDTO> {
  if (new Date(body.startDate).toString() === "Invalid Date") throw new ValidationError("The start date isn't a real date");
  if (body.endDate && new Date(body.endDate) < new Date(body.startDate)) {
    throw new ValidationError("The end date can't be before the start date");
  }
  if (body.clientId == null && !Object.values(body.template.to).some(Boolean)) {
    throw new ValidationError("Choose a client or enter who this schedule bills");
  }
  const { total } = computeInvoiceTotals(body.template.lineItems, body.template.taxRate, body.template.discountAmount);
  if (total < 0) throw new ValidationError("The discount can't be more than the invoice total");
  if (body.template.depositAmount != null && (body.template.depositAmount <= 0 || body.template.depositAmount > total)) {
    throw new ValidationError("The deposit must be more than zero and no more than the invoice total");
  }
  const recipient = await linkRecipient(organizationId, body.clientId, body.template.to);
  return recurringRepository.createRecurringInvoice(
    { ...body, clientId: recipient.clientId, template: { ...body.template, to: recipient.to } },
    organizationId,
    createdById
  );
}

export async function listRecurringInvoices(organizationId: string): Promise<RecurringInvoiceDTO[]> {
  return recurringRepository.listRecurringInvoices(organizationId);
}

export async function getRecurringInvoice(id: string, organizationId: string): Promise<RecurringInvoiceDTO> {
  const rec = await recurringRepository.getRecurringInvoice(id, organizationId);
  if (!rec) throw new NotFoundError("Recurring invoice not found");
  return rec;
}

export async function updateRecurringInvoice(
  id: string,
  organizationId: string,
  body: UpdateRecurringInvoiceBody
): Promise<RecurringInvoiceDTO> {
  const existing = await recurringRepository.getRecurringInvoice(id, organizationId);
  if (!existing) throw new NotFoundError("Recurring invoice not found");
  if (existing.status === "cancelled" || existing.status === "completed") {
    throw new ValidationError(`This schedule is ${existing.status} and can no longer be edited`);
  }
  // Recipient follows the same rules as invoices: a linked schedule's "to"
  // always mirrors its client; an unlinked one gets linked now.
  let patch = body;
  if (body.template || body.clientId !== undefined) {
    // clientId: null means "bill someone else": resolve from the typed recipient.
    const recipient = await linkRecipient(
      organizationId,
      body.clientId === null ? undefined : (body.clientId ?? existing.clientId),
      body.template?.to ?? existing.template.to
    );
    patch = {
      ...body,
      clientId: recipient.clientId,
      template: { ...(body.template ?? existing.template), to: recipient.to },
    };
  }
  const updated = await recurringRepository.updateRecurringInvoice(id, organizationId, patch);
  if (!updated) throw new NotFoundError("Recurring invoice not found");
  return updated;
}

export async function pauseRecurringInvoice(id: string, organizationId: string): Promise<RecurringInvoiceDTO> {
  return updateRecurringInvoice(id, organizationId, { status: "paused" });
}

export async function resumeRecurringInvoice(id: string, organizationId: string): Promise<RecurringInvoiceDTO> {
  const existing = await recurringRepository.getRecurringInvoice(id, organizationId);
  if (!existing) throw new NotFoundError("Recurring invoice not found");
  if (existing.status !== "paused") throw new ValidationError(`Only a paused schedule can be resumed (this one is ${existing.status})`);
  const updated = await recurringRepository.updateRecurringInvoice(id, organizationId, { status: "active" });
  if (!updated) throw new NotFoundError("Recurring invoice not found");
  return updated;
}

export async function cancelRecurringInvoice(id: string, organizationId: string): Promise<RecurringInvoiceDTO> {
  const existing = await recurringRepository.getRecurringInvoice(id, organizationId);
  if (!existing) throw new NotFoundError("Recurring invoice not found");
  const updated = await recurringRepository.updateRecurringInvoice(id, organizationId, { status: "cancelled" });
  if (!updated) throw new NotFoundError("Recurring invoice not found");
  return updated;
}

export async function deleteRecurringInvoice(id: string, organizationId: string): Promise<void> {
  const existing = await recurringRepository.getRecurringInvoice(id, organizationId);
  if (!existing) throw new NotFoundError("Recurring invoice not found");
  await recurringRepository.deleteRecurringInvoice(id, organizationId);
}

/** Runs the generator now for one organization's due schedules. */
export async function runNow(organizationId: string): Promise<GenerateDueInvoicesResult> {
  return runGenerator(new Date(), organizationId);
}