// server/src/modules/billing/recurring/recurring.repository.ts
import prisma from "../../../config/prisma";
import { computeFirstRunDate, resolveAnchorDay } from "./recurring.dates";
import type {
  CreateRecurringInvoiceBody,
  RecurringInvoiceDTO,
  RecurringInvoiceStatusValue,
  UpdateRecurringInvoiceBody,
} from "./recurring.types";

type RecurringInvoiceRow = {
  id: string;
  clientId: string | null;
  frequency: string;
  interval: number;
  dayOfMonth: number | null;
  startDate: Date;
  endDate: Date | null;
  nextRunDate: Date;
  occurrencesCount: number;
  maxOccurrences: number | null;
  status: string;
  template: unknown;
  lastGeneratedInvoiceId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

function toDTO(row: RecurringInvoiceRow): RecurringInvoiceDTO {
  return {
    id:               row.id,
    clientId:         row.clientId ?? undefined,
    frequency:        row.frequency as RecurringInvoiceDTO["frequency"],
    interval:         row.interval,
    dayOfMonth:       row.dayOfMonth,
    startDate:        row.startDate.toISOString().split("T")[0],
    endDate:          row.endDate ? row.endDate.toISOString().split("T")[0] : undefined,
    nextRunDate:      row.nextRunDate.toISOString(),
    occurrencesCount: row.occurrencesCount,
    maxOccurrences:   row.maxOccurrences ?? undefined,
    status:           row.status as RecurringInvoiceStatusValue,
    template:         row.template as RecurringInvoiceDTO["template"],
    lastGeneratedInvoiceId: row.lastGeneratedInvoiceId ?? undefined,
    createdAt:        row.createdAt.toISOString(),
    updatedAt:        row.updatedAt.toISOString(),
  };
}

export async function createRecurringInvoice(
  body: CreateRecurringInvoiceBody,
  organizationId: string,
  createdById?: string
): Promise<RecurringInvoiceDTO> {
  const startDate = new Date(body.startDate);
  const dayOfMonth = body.frequency === "weekly" ? null : resolveAnchorDay(startDate, body.dayOfMonth);
  const nextRunDate = computeFirstRunDate(startDate, body.frequency, dayOfMonth ?? undefined);

  const row = await prisma.recurringInvoice.create({
    data: {
      organizationId,
      clientId:         body.clientId,
      createdById,
      frequency:        body.frequency as any,
      interval:         body.interval ?? 1,
      dayOfMonth,
      startDate,
      endDate:          body.endDate ? new Date(body.endDate) : undefined,
      nextRunDate,
      maxOccurrences:   body.maxOccurrences,
      status:           "active",
      template:         body.template as object,
    },
  });

  return toDTO(row as unknown as RecurringInvoiceRow);
}

export async function listRecurringInvoices(organizationId: string): Promise<RecurringInvoiceDTO[]> {
  const rows = await prisma.recurringInvoice.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((r) => toDTO(r as unknown as RecurringInvoiceRow));
}

export async function getRecurringInvoice(id: string, organizationId: string): Promise<RecurringInvoiceDTO | null> {
  const row = await prisma.recurringInvoice.findFirst({ where: { id, organizationId } });
  return row ? toDTO(row as unknown as RecurringInvoiceRow) : null;
}

export async function updateRecurringInvoice(
  id: string,
  organizationId: string,
  body: UpdateRecurringInvoiceBody
): Promise<RecurringInvoiceDTO | null> {
  const existing = await prisma.recurringInvoice.findFirst({ where: { id, organizationId } });
  if (!existing) return null;

  // Changing frequency/interval/dayOfMonth/startDate re-anchors the
  // schedule from today rather than silently leaving a stale nextRunDate
  // computed under the old settings in place.
  const scheduleChanged =
    body.frequency !== undefined || body.interval !== undefined ||
    body.dayOfMonth !== undefined || body.startDate !== undefined;

  let nextRunDate = existing.nextRunDate;
  let dayOfMonth = existing.dayOfMonth;

  if (scheduleChanged) {
    const frequency = (body.frequency ?? existing.frequency) as CreateRecurringInvoiceBody["frequency"];
    const startDate = body.startDate ? new Date(body.startDate) : existing.startDate;
    dayOfMonth = frequency === "weekly" ? null : resolveAnchorDay(startDate, body.dayOfMonth ?? existing.dayOfMonth ?? undefined);
    const base = startDate > new Date() ? startDate : new Date();
    nextRunDate = computeFirstRunDate(base, frequency, dayOfMonth ?? undefined);
  }

  const row = await prisma.recurringInvoice.update({
    where: { id },
    data: {
      ...(body.clientId !== undefined ? { clientId: body.clientId } : {}),
      ...(body.frequency ? { frequency: body.frequency as any } : {}),
      ...(body.interval !== undefined ? { interval: body.interval } : {}),
      ...(scheduleChanged ? { dayOfMonth, nextRunDate } : {}),
      ...(body.startDate ? { startDate: new Date(body.startDate) } : {}),
      ...(body.endDate !== undefined ? { endDate: body.endDate ? new Date(body.endDate) : null } : {}),
      ...(body.maxOccurrences !== undefined ? { maxOccurrences: body.maxOccurrences } : {}),
      ...(body.status ? { status: body.status as any } : {}),
      ...(body.template ? { template: { ...(existing.template as object), ...body.template } as object } : {}),
    },
  });

  return toDTO(row as unknown as RecurringInvoiceRow);
}

export async function deleteRecurringInvoice(id: string, organizationId: string): Promise<boolean> {
  const existing = await prisma.recurringInvoice.findFirst({ where: { id, organizationId } });
  if (!existing) return false;
  await prisma.recurringInvoice.delete({ where: { id } });
  return true;
}

/* ── Generator-facing queries (no organizationId scoping — the cron sweeps
   every organization) ───────────────────────────────────────────────────── */

export type DueRecurringInvoiceRow = {
  id: string;
  organizationId: string;
  clientId: string | null;
  createdById: string | null;
  frequency: "weekly" | "monthly" | "quarterly" | "yearly";
  interval: number;
  dayOfMonth: number | null;
  endDate: Date | null;
  nextRunDate: Date;
  occurrencesCount: number;
  maxOccurrences: number | null;
  status: RecurringInvoiceStatusValue;
  template: unknown;
};

export async function findDueRecurringInvoices(asOf: Date): Promise<DueRecurringInvoiceRow[]> {
  const rows = await prisma.recurringInvoice.findMany({
    where: { status: "active", nextRunDate: { lte: asOf } },
  });
  return rows as unknown as DueRecurringInvoiceRow[];
}

export async function recordRun(
  id: string,
  data: {
    nextRunDate: Date;
    occurrencesCount: number;
    status: RecurringInvoiceStatusValue;
    lastGeneratedInvoiceId?: string;
  }
): Promise<void> {
  await prisma.recurringInvoice.update({
    where: { id },
    data: {
      nextRunDate:      data.nextRunDate,
      occurrencesCount: data.occurrencesCount,
      status:           data.status as any,
      ...(data.lastGeneratedInvoiceId ? { lastGeneratedInvoiceId: data.lastGeneratedInvoiceId } : {}),
    },
  });
}