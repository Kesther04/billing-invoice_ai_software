// server/src/modules/revenue-automation/reminders/reminder.ai.ts
import Groq from "groq-sdk";
import { env } from "../../../config/env";
import { logger } from "../../../shared/utils/logger";
import type { ReminderEligibleInvoice } from "./reminder.types";
import type { ReminderRuleDefinition, ReminderStage } from "../../../shared/constants/reminderIntervals";

const client = new Groq({ apiKey: env.GROQ_API_KEY! });

export interface ClientHistoryContext {
  daysPastDue: number;
  riskLevel?: "low" | "medium" | "high";
  lateRatio?: number; // 0-1 — share of this client's invoices historically paid late/overdue
  overdueInvoiceCount?: number; // how many OTHER invoices from this client are overdue right now
}

export interface ReminderDraft {
  subject: string;
  body: string;
  aiGenerated: true;
}

const FORBIDDEN_PHRASES = [
  "lawsuit", "sue you", "legal action", "court", "attorney", "collections agency",
  "debt collector", "credit bureau", "credit score", "garnish", "seize", "police",
];

function money(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function toneInstruction(stage: ReminderStage): string {
  if (stage === "gentle") {
    return "Tone: warm and friendly, assume good faith — a courteous heads-up, not a complaint.";
  }
  if (stage === "firm") {
    return "Tone: direct and professional. Make the overdue status clear and ask for a specific next step (pay now, or reply with a timeline). No apologetic softening, but stay respectful.";
  }
  return "Tone: formal and serious, a final notice before this is escalated internally. State the facts plainly, no apology. Do not threaten any specific legal, credit, or collections action — you may only say that continued non-payment will be escalated.";
}

function systemPrompt(stage: ReminderStage): string {
  return `You are drafting a payment reminder email on behalf of a freelancer/agency using TraqBill, an invoicing tool.

Respond with a valid JSON object only: { "subject": string, "body": string }.
"body" is plain text (no HTML, no markdown), a short email of 3-6 sentences, with no signature block (the system appends one).

Hard rules — breaking any of these makes the message unusable, so never do it:
- Use ONLY the facts given to you in the user message. Never invent, estimate, or round a different amount, a different date, a late fee, an interest charge, or any other number not explicitly given.
- Never invent or imply a threat you were not explicitly authorized to make: no lawsuits, courts, attorneys, debt collectors, credit bureaus, credit scores, garnishment, or any other legal/collections consequence.
- Never promise a discount, refund, extension, or payment plan — you have no authority to offer one.
- Do not fabricate history ("as we discussed", "per our call") unless it is given to you explicitly.

${toneInstruction(stage)}`;
}

function buildUserMessage(
  invoice: ReminderEligibleInvoice,
  rule: ReminderRuleDefinition,
  history: ClientHistoryContext
): string {
  const facts = {
    clientName: invoice.clientName ?? "there",
    senderName: invoice.fromName ?? "the sender",
    invoiceNumber: invoice.invoiceNumber,
    amountDue: money(invoice.balanceDue, invoice.currency),
    dueDate: invoice.dueDate.toISOString().split("T")[0],
    trigger: rule.trigger,
    daysPastDue: Math.max(0, history.daysPastDue),
    otherOverdueInvoicesFromThisClient: history.overdueInvoiceCount ?? 0,
  };

  return `Write the reminder using ONLY these facts — do not add any number, date, or name not listed here:\n${JSON.stringify(facts, null, 2)}`;
}

/** Defence-in-depth: even a well-prompted model can slip, so the model's
 *  own output is re-checked against the facts it was given before it ever
 *  reaches a client's inbox. An empty array means the draft is safe. */
export function findDraftViolations(
  draft: { subject: string; body: string },
  invoice: ReminderEligibleInvoice
): string[] {
  const violations: string[] = [];
  const text = `${draft.subject}\n${draft.body}`.toLowerCase();

  for (const phrase of FORBIDDEN_PHRASES) {
    if (text.includes(phrase)) violations.push(`contains forbidden phrase "${phrase}"`);
  }

  // Any currency-looking number in the draft must match the invoice's own
  // balance or total (format-tolerant) — anything else is an invented amount.
  const allowedAmounts = new Set([invoice.balanceDue, invoice.total].map((n) => n.toFixed(2)));
  const amountMatches = text.match(/(?:[$£€₦₵]|usd|ngn|eur|gbp|ghs|kes|ksh|zar|cad)\s?[\d,]+(?:\.\d{1,2})?/gi) ?? [];
  for (const raw of amountMatches) {
    const numeric = raw.replace(/[^\d.]/g, "");
    if (!numeric) continue;
    const normalized = Number(numeric).toFixed(2);
    if (!allowedAmounts.has(normalized)) {
      violations.push(`contains an amount ("${raw.trim()}") that doesn't match this invoice`);
    }
  }

  return violations;
}

export async function draftReminderMessage(params: {
  invoice: ReminderEligibleInvoice;
  rule: ReminderRuleDefinition;
  stage: ReminderStage;
  history: ClientHistoryContext;
}): Promise<ReminderDraft | null> {
  const { invoice, rule, stage, history } = params;

  try {
    const completion = await client.chat.completions.create({
      model: env.GROQ_MODEL ?? "openai/gpt-oss-20b",
      temperature: 0.4,
      max_tokens: 400,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt(stage) },
        { role: "user", content: buildUserMessage(invoice, rule, history) },
      ],
    });

    const raw = completion.choices[0]?.message?.content;
    if (!raw) return null;

    const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    const parsed = JSON.parse(cleaned) as { subject?: unknown; body?: unknown };

    if (typeof parsed.subject !== "string" || typeof parsed.body !== "string" || !parsed.subject.trim() || !parsed.body.trim()) {
      logger.warn({ invoiceId: invoice.id }, "[reminder.ai] draft missing subject/body, falling back to template");
      return null;
    }

    const draft = { subject: parsed.subject.trim(), body: parsed.body.trim() };
    const violations = findDraftViolations(draft, invoice);
    if (violations.length > 0) {
      logger.warn({ invoiceId: invoice.id, violations }, "[reminder.ai] draft failed fact-check, falling back to template");
      return null;
    }

    return { ...draft, aiGenerated: true };
  } catch (err) {
    logger.warn({ err, invoiceId: invoice.id }, "[reminder.ai] AI drafting failed, falling back to template");
    return null;
  }
}