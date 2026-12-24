import type { ParsedInvoiceDraft } from "./ai.types";
import { computeInvoiceTotals, priceLineItems } from "../invoices/invoice.calculations";
import { round2 } from "../invoices/invoice.balance";
import { isSupportedCurrency } from "../../../shared/utils/currency";
import { dateString, optionalEmail } from "../../../shared/validators/common.validator";

export class ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ParseError";
  }
}

/**
 * Strips markdown code fences if the LLM wrapped the JSON in them,
 * then parses and validates the structure.
 */
export function parseAIResponse(raw: string, now: Date = new Date()): ParsedInvoiceDraft {
  // Strip ```json ... ``` or ``` ... ``` fences
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new ParseError(
      "We couldn't turn that into an invoice. Try rephrasing it."
    );
  }

  // Validate required fields
  if (!parsed?.lineItems || !Array.isArray(parsed.lineItems)) {
    throw new ParseError(
      "We couldn't tell what to bill for. Say what the work was and how much it cost."
    );
  }

  if ((parsed.lineItems as unknown[]).length === 0) {
    throw new ParseError(
      "We couldn't tell what to bill for. Say what the work was and how much it cost."
    );
  }

  // The model reads the prompt; it does not get to decide the money. Items
  // are cleaned up, and totals always come from our own calculation.
  const lineItems = priceLineItems((parsed.lineItems as Record<string, unknown>[]).map(toLineItem));
  const taxRate = Math.min(number(parsed.taxRate), 100);
  const gross = computeInvoiceTotals(lineItems, taxRate, 0).total;
  const discountAmount = Math.min(number(parsed.discountAmount), gross);

  const issueDate = date(parsed.issueDate) ?? isoDay(now);
  const dueDate = date(parsed.dueDate);
  const currency = String(parsed.currency ?? "").trim().toUpperCase();

  return {
    fromParty: party(parsed.fromParty),
    toParty:   party(parsed.toParty),
    lineItems,
    taxRate,
    discountAmount,
    ...computeInvoiceTotals(lineItems, taxRate, discountAmount),
    currency:  isSupportedCurrency(currency) ? currency : "USD",
    issueDate,
    dueDate:   dueDate && dueDate >= issueDate ? dueDate : isoDay(new Date(Date.parse(issueDate) + DEFAULT_TERMS_DAYS * 86_400_000)),
    notes:     string(parsed.notes, 5000),
    aiConfidence: parsed.aiConfidence == null ? 0.8 : Math.min(number(parsed.aiConfidence), 1),
  };
}

const DEFAULT_TERMS_DAYS = 14;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** A non-negative, finite number; anything else is 0. */
function number(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 1e12) : 0;
}

function string(v: unknown, max = 500): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined;
}

function date(v: unknown): string | undefined {
  const parsed = dateString.safeParse(v);
  return parsed.success ? parsed.data : undefined;
}

function toLineItem(li: Record<string, unknown>) {
  const quantity = number(li?.quantity) || 1;
  // Sometimes only the line's total is given ("logo, $500 all in").
  const unitPrice = number(li?.unitPrice) || round2(number(li?.total) / quantity);
  return { description: string(li?.description, 1000) ?? "Services", quantity, unitPrice };
}

function party(v: unknown) {
  const p = (v ?? {}) as Record<string, unknown>;
  const email = optionalEmail.safeParse(p.email);
  return {
    name:    string(p.name, 200),
    email:   email.success ? email.data || undefined : undefined,
    company: string(p.company, 200),
    address: string(p.address),
  };
}
