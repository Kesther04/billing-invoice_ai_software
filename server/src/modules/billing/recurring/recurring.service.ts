// server/src/modules/billing/recurring/recurring.service.ts
import * as recurringRepository from "./recurring.repository";
import { generateDueInvoices as runGenerator, type GenerateDueInvoicesResult } from "./recurring.generator";
import { computeInvoiceTotals } from "../invoices/invoice.calculations";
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
  if (new Date(body.startDate).toString() === "Invalid Date") throw new ValidationError("startDate is invalid");
  if (body.endDate && new Date(body.endDate) < new Date(body.startDate)) {
    throw new ValidationError("endDate cannot be before startDate");
  }
  const { total } = computeInvoiceTotals(body.template.lineItems, body.template.taxRate, body.template.discountAmount);
  if (body.template.depositAmount != null && (body.template.depositAmount <= 0 || body.template.depositAmount > total)) {
    throw new ValidationError("template.depositAmount must be greater than 0 and no more than the computed total");
  }
  return recurringRepository.createRecurringInvoice(body, organizationId, createdById);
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
  const updated = await recurringRepository.updateRecurringInvoice(id, organizationId, body);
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

/** Runs the generator immediately for every organization's due schedules —
 *  exposed via POST /billing/recurring-invoices/run-now so this can be
 *  tested (or manually triggered) without waiting for the daily cron. */
export async function runNow(now?: Date): Promise<GenerateDueInvoicesResult> {
  return runGenerator(now);
}