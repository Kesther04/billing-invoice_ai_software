// server/src/modules/billing/recurring/recurring.generator.ts
//
// The actual "stamp out a new invoice" work, invoked daily by recurring.cron
// (and on demand via POST /billing/recurring-invoices/run-now — handy for
// testing without waiting for the cron or faking the system clock).
import * as recurringRepository from "./recurring.repository";
import * as invoiceRepository from "../invoices/invoice.repository";
import { linkRecipient } from "../invoices/invoice.service";
import { computeInvoiceTotals } from "../invoices/invoice.calculations";
import { round2 } from "../invoices/invoice.balance";
import { computeNextRunDate } from "./recurring.dates";
import type { DueRecurringInvoiceRow } from "./recurring.repository";
import type { RecurringInvoiceTemplate } from "./recurring.types";

// Safety cap on how many missed periods a single sweep will catch up in one
// go for a schedule that's fallen behind (cron didn't run for a while,
// server was down, etc.) — generates up to this many invoices for that one
// schedule in this run and picks up the rest on the next sweep, rather than
// looping indefinitely on bad data (e.g. an endDate before startDate).
const MAX_CATCHUP_RUNS_PER_SCHEDULE = 24;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface GenerateDueInvoicesResult {
  generated: number;
  errors: { recurringInvoiceId: string; error: string }[];
}

export async function generateDueInvoices(now: Date = new Date()): Promise<GenerateDueInvoicesResult> {
  const due = await recurringRepository.findDueRecurringInvoices(now);

  let generated = 0;
  const errors: GenerateDueInvoicesResult["errors"] = [];

  for (const rec of due) {
    try {
      const count = await generateForOne(rec, now);
      generated += count;
    } catch (err) {
      errors.push({ recurringInvoiceId: rec.id, error: err instanceof Error ? err.message : "Unknown error" });
    }
  }

  return { generated, errors };
}

/** Generates every invoice this one schedule owes as of `now` (usually
 *  just one; more if the cron missed a stretch of time), then advances
 *  nextRunDate/occurrencesCount/status in a single recordRun call. Returns
 *  how many invoices were created. */
async function generateForOne(rec: DueRecurringInvoiceRow, now: Date): Promise<number> {
  const template = rec.template as RecurringInvoiceTemplate;

  let cursor = rec.nextRunDate;
  let occurrences = rec.occurrencesCount;
  let created = 0;
  let lastGeneratedInvoiceId: string | undefined;

  while (cursor.getTime() <= now.getTime() && created < MAX_CATCHUP_RUNS_PER_SCHEDULE) {
    if (rec.maxOccurrences != null && occurrences >= rec.maxOccurrences) break;
    if (rec.endDate != null && cursor.getTime() > rec.endDate.getTime()) break;

    const totals = computeInvoiceTotals(template.lineItems, template.taxRate, template.discountAmount);
    const issueDate = cursor;
    const dueDate = new Date(issueDate.getTime() + template.dueInDays * DAY_MS);

    // Same recipient rules as a hand-made invoice: copy the linked client
    // (fresh, so Clients-module edits flow through) or record a new one.
    const recipient = await linkRecipient(rec.organizationId, rec.clientId, template.to);

    const invoice = await invoiceRepository.createInvoice(
      {
        from:           template.from,
        to:             recipient.to,
        issueDate:      issueDate.toISOString().slice(0, 10),
        dueDate:        dueDate.toISOString().slice(0, 10),
        lineItems:      template.lineItems.map((li) => ({ ...li, total: round2(li.quantity * li.unitPrice) })),
        subtotal:       totals.subtotal,
        taxRate:        template.taxRate,
        taxAmount:      totals.taxAmount,
        discountAmount: template.discountAmount,
        total:          totals.total,
        currency:       template.currency,
        notes:          template.notes,
        brand:          template.brand,
        source:         "manual",
        status:         "draft",
        clientId:       recipient.clientId,
        depositAmount:  template.depositAmount && template.depositAmount <= totals.total ? template.depositAmount : undefined,
        recurringInvoiceId: rec.id,
      },
      rec.organizationId,
      rec.createdById ?? undefined
    );

    lastGeneratedInvoiceId = invoice.id;
    occurrences += 1;
    created += 1;
    cursor = computeNextRunDate(cursor, rec.frequency, rec.interval, rec.dayOfMonth ?? undefined);
  }

  if (created === 0) return 0; // shouldn't happen given findDueRecurringInvoices' WHERE, but safe

  const reachedEnd =
    (rec.maxOccurrences != null && occurrences >= rec.maxOccurrences) ||
    (rec.endDate != null && cursor.getTime() > rec.endDate.getTime());

  await recurringRepository.recordRun(rec.id, {
    nextRunDate:      cursor,
    occurrencesCount: occurrences,
    status:           reachedEnd ? "completed" : rec.status,
    lastGeneratedInvoiceId,
  });

  return created;
}