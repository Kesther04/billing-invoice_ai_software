// server/src/modules/revenue-intelligence/analytics/analytics.ai.ts
//
// Plain-language cash-flow insights, e.g.
//   "45% of your overdue balance comes from one client, Eze Ventures."
//
// Two steps, so the model can never invent a figure:
//   1. buildInsightFacts(): deterministic. Picks what's worth saying from the
//      computed analytics/forecast and writes it with a template. Every
//      number shown is in here.
//   2. rewordInsights(): optional. Asks Groq to make the wording friendlier.
//      Each rewrite is checked: any number not present in that insight's own
//      template text, or a changed client name, and the template is kept.
// The result is cached in Redis by a hash of the facts, so an unchanged
// dashboard never calls the model twice.

import crypto from "node:crypto";
import Groq from "groq-sdk";
import { env } from "../../../config/env";
import { cacheGet, cacheSet } from "../../../config/redisCache";
import { formatMoney } from "../../../shared/utils/currency";
import { logger } from "../../../shared/utils/logger";
import type { OrganizationForecast } from "../forecast/forecast.types";
import type { CashFlowAnalytics, Insight, InsightType } from "./analytics.types";

/** Minimum share of the overdue balance before one client is called out. */
export const CONCENTRATION_THRESHOLD = 0.3;
/** Average days late before a client is called a slow payer. */
export const SLOW_PAYER_DAYS = 7;
/** Collections must move at least this much month on month to be mentioned. */
export const GROWTH_THRESHOLD = 0.1;
const MAX_INSIGHTS = 5;
const CACHE_TTL_SECONDS = 6 * 60 * 60;
const AI_TIMEOUT_MS = 8_000;

export interface InsightFact {
  id:       string;
  type:     InsightType;
  priority: number;          // lower = shown first
  title:    string;
  body:     string;
  metric:   string;
  /** Names that must survive a rewrite unchanged. */
  names:    string[];
}

const pct = (share: number) => `${Math.round(share * 100)}%`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function buildInsightFacts(cashFlow: CashFlowAnalytics, forecast: OrganizationForecast | null): InsightFact[] {
  const c = cashFlow.currency;
  const m = (n: number) => formatMoney(n, c);
  const o = cashFlow.overall;
  const facts: InsightFact[] = [];

  // 1. Cash shortage: the most urgent thing we can say.
  const shortage = forecast?.cashShortage;
  if (shortage && (shortage.status === "shortage" || shortage.status === "already_below")) {
    facts.push({
      id: "cash-shortage",
      type: "warning",
      priority: 0,
      title: shortage.status === "already_below" ? "Cash is below your safety buffer" : "Cash shortage ahead",
      body: shortage.message,
      metric: shortage.shortageDate ?? "",
      names: [],
    });
  }

  // 2. Overdue concentration.
  const top = cashFlow.clients.find((cl) => cl.overdue > 0);
  const overdueClients = cashFlow.clients.filter((cl) => cl.overdue > 0).length;
  if (top && o.overdue > 0 && top.overdueShare >= CONCENTRATION_THRESHOLD && overdueClients >= 2) {
    facts.push({
      id: "overdue-concentration",
      type: "warning",
      priority: 1,
      title: "One client holds most of your overdue money",
      body: `${pct(top.overdueShare)} of your overdue balance comes from one client, ${top.clientName} (${m(top.overdue)} of ${m(o.overdue)}).`,
      metric: pct(top.overdueShare),
      names: [top.clientName],
    });
  } else if (top && overdueClients === 1) {
    facts.push({
      id: "overdue-concentration",
      type: "warning",
      priority: 1,
      title: "All your overdue money sits with one client",
      body: `All of your overdue balance (${m(o.overdue)}) is owed by ${top.clientName}.`,
      metric: m(o.overdue),
      names: [top.clientName],
    });
  }

  // 3. Overdue total.
  if (o.overdue > 0) {
    const share = o.outstanding > 0 ? o.overdue / o.outstanding : 0;
    facts.push({
      id: "overdue-total",
      type: "warning",
      priority: 2,
      title: `${plural(o.overdueInvoiceCount, "invoice")} overdue`,
      body: `${m(o.overdue)} is past its due date, ${pct(share)} of the ${m(o.outstanding)} you're owed.`,
      metric: m(o.overdue),
      names: [],
    });
  }

  // 4. Expected collections, next 14 days.
  const w14 = forecast?.forecast.windows.find((w) => w.days === 14);
  if (w14 && w14.ifAllOnTime > 0) {
    facts.push({
      id: "forecast-14",
      type: "info",
      priority: 3,
      title: "Expected in the next 14 days",
      body: `${w14.headline}. If every client paid on time it would be ${m(w14.ifAllOnTime)}.`,
      metric: m(w14.expected),
      names: [],
    });
  }

  // 5. Slowest payer (needs real payment history).
  const slow = cashFlow.clients
    .filter((cl) => cl.avgPaymentDelayDays !== null && cl.avgPaymentDelayDays >= SLOW_PAYER_DAYS && cl.totalCollected > 0 && cl.invoiceCount >= 2)
    .sort((a, b) => (b.avgPaymentDelayDays ?? 0) - (a.avgPaymentDelayDays ?? 0))[0];
  if (slow) {
    const days = Math.round(slow.avgPaymentDelayDays!);
    facts.push({
      id: "slow-payer",
      type: "warning",
      priority: 4,
      title: `${slow.clientName} pays late`,
      body: `${slow.clientName} pays ${plural(days, "day")} after the due date on average. Consider a deposit or shorter payment terms.`,
      metric: `${days}d`,
      names: [slow.clientName],
    });
  }

  // 6. Month-on-month collections.
  const prev = cashFlow.collectedPrevious30Days;
  const last = cashFlow.collectedLast30Days;
  if (prev > 0) {
    const change = (last - prev) / prev;
    if (Math.abs(change) >= GROWTH_THRESHOLD) {
      const up = change > 0;
      facts.push({
        id: "collections-trend",
        type: up ? "celebration" : "warning",
        priority: 5,
        title: up ? "Collections are up" : "Collections are down",
        body: `You collected ${m(last)} in the last 30 days, ${pct(Math.abs(change))} ${up ? "more" : "less"} than the 30 days before (${m(prev)}).`,
        metric: `${up ? "+" : "-"}${pct(Math.abs(change))}`,
        names: [],
      });
    }
  }

  // 7. Low collection rate.
  if (o.collectionRate !== null && o.collectionRate < 0.7) {
    facts.push({
      id: "collection-rate",
      type: "warning",
      priority: 6,
      title: "Low collection rate",
      body: `You've collected ${pct(o.collectionRate)} of the money that has come due so far.`,
      metric: pct(o.collectionRate),
      names: [],
    });
  }

  // 8. Reliable client: an opportunity, not a problem.
  const reliable = cashFlow.clients
    .filter((cl) => cl.onTimeRate !== null && cl.onTimeRate >= 0.9 && cl.invoiceCount >= 3 && cl.overdue === 0)
    .sort((a, b) => b.totalCollected - a.totalCollected)[0];
  if (reliable) {
    facts.push({
      id: "reliable-client",
      type: "opportunity",
      priority: 7,
      title: `${reliable.clientName} always pays on time`,
      body: `${reliable.clientName} has paid ${pct(reliable.onTimeRate!)} of their invoices on time. A good client to offer more work or a retainer.`,
      metric: pct(reliable.onTimeRate!),
      names: [reliable.clientName],
    });
  }

  return facts.sort((a, b) => a.priority - b.priority).slice(0, MAX_INSIGHTS);
}

/** Numbers appearing in a text, normalised ("₦850,000" → "850000", "45%" → "45"). */
export function extractNumbers(text: string): string[] {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => String(Number(n.replace(/,/g, ""))));
}

/** A rewrite is safe when it introduces no number the template didn't
 *  contain and keeps every client name intact. */
export function isSafeRewrite(fact: InsightFact, rewrite: { title: string; body: string }): boolean {
  const allowed = new Set(extractNumbers(`${fact.title} ${fact.body}`));
  const text = `${rewrite.title} ${rewrite.body}`;
  if (!extractNumbers(text).every((n) => allowed.has(n))) return false;
  if (!fact.names.every((name) => text.includes(name))) return false;
  // Money figures must keep their amounts: every amount in the template body must still be there.
  const required = extractNumbers(fact.body).filter((n) => Number(n) >= 100);
  const present = new Set(extractNumbers(text));
  return required.every((n) => present.has(n));
}

let groq: Groq | null = null;
function groqClient(): Groq | null {
  if (!env.GROQ_API_KEY) return null;
  groq ??= new Groq({ apiKey: env.GROQ_API_KEY, timeout: AI_TIMEOUT_MS, maxRetries: 0 });
  return groq;
}

async function rewordInsights(facts: InsightFact[]): Promise<Map<string, { title: string; body: string }>> {
  const result = new Map<string, { title: string; body: string }>();
  const client = groqClient();
  if (!client || facts.length === 0) return result;

  const completion = await client.chat.completions.create({
    model: env.GROQ_MODEL,
    temperature: 0.3,
    max_tokens: 900,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "You rewrite cash-flow insights for a small business owner using an invoicing app. Make each one clear, warm and direct, " +
          "in plain everyday English. Title at most 8 words; body at most 2 short sentences.\n" +
          "Hard rules: keep every number, amount, percentage, date and client name exactly as given (same currency symbol and digits). " +
          "Do not add any number, date, advice or fact that is not in the input. " +
          'Respond with JSON only: {"insights":[{"id":string,"title":string,"body":string}]} with the same ids.',
      },
      { role: "user", content: JSON.stringify({ insights: facts.map(({ id, title, body }) => ({ id, title, body })) }) },
    ],
  });

  const raw = completion.choices[0]?.message?.content ?? "";
  const parsed = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")) as {
    insights?: { id?: unknown; title?: unknown; body?: unknown }[];
  };
  for (const item of parsed.insights ?? []) {
    const fact = facts.find((f) => f.id === item.id);
    if (!fact || typeof item.title !== "string" || typeof item.body !== "string") continue;
    const rewrite = { title: item.title.trim(), body: item.body.trim() };
    if (rewrite.title && rewrite.body && isSafeRewrite(fact, rewrite)) result.set(fact.id, rewrite);
    else logger.warn({ id: fact.id }, "[analytics.ai] rewrite failed fact-check, keeping template");
  }
  return result;
}

export async function generateInsights(
  organizationId: string,
  cashFlow: CashFlowAnalytics,
  forecast: OrganizationForecast | null,
  options: { useAi?: boolean } = {}
): Promise<Insight[]> {
  const facts = buildInsightFacts(cashFlow, forecast);
  const createdAt = new Date().toISOString();
  const toInsight = (f: InsightFact, rewrite?: { title: string; body: string }): Insight => ({
    id: f.id,
    type: f.type,
    title: rewrite?.title ?? f.title,
    body: rewrite?.body ?? f.body,
    metric: f.metric,
    createdAt,
    aiWritten: !!rewrite,
  });

  if (options.useAi === false || facts.length === 0) return facts.map((f) => toInsight(f));

  const hash = crypto
    .createHash("sha1")
    .update(JSON.stringify(facts.map(({ id, title, body }) => [id, title, body])))
    .digest("hex");
  const key = `insights:${organizationId}:${hash}`;

  try {
    const cached = await cacheGet<Insight[]>(key);
    if (cached) return cached;
  } catch { /* cache is optional */ }

  let rewrites = new Map<string, { title: string; body: string }>();
  try {
    rewrites = await rewordInsights(facts);
  } catch (err) {
    logger.warn({ err }, "[analytics.ai] AI rewording failed, using template wording");
  }

  const insights = facts.map((f) => toInsight(f, rewrites.get(f.id)));
  // Only cache once the model has answered; a failed call should retry next load.
  if (rewrites.size > 0) await cacheSet(key, insights, CACHE_TTL_SECONDS).catch(() => undefined);
  return insights;
}

/**
 * The dashboard's plain-language narration: 2–4 sentences, template-only
 * (every figure comes straight from the computed numbers), e.g.
 *   "You're owed $18,100 across 6 open invoices, and $14,500 of it is
 *    overdue. $9,466 is likely to arrive in the next 14 days. …"
 */
export function buildNarrative(cashFlow: CashFlowAnalytics, forecast: OrganizationForecast | null): string {
  const m = (n: number) => formatMoney(n, cashFlow.currency);
  const o = cashFlow.overall;

  if (cashFlow.invoiceCount === 0 && cashFlow.activeScheduleCount === 0) {
    return "You haven't sent any invoices yet. Once you do, this page will show what you're owed, when it's likely to arrive, and which clients pay late.";
  }

  const sentences: string[] = [];
  if (o.outstanding > 0) {
    const open = plural(o.openInvoiceCount, "open invoice");
    sentences.push(
      o.overdue > 0
        ? `You're owed ${m(o.outstanding)} across ${open}, and ${m(o.overdue)} of it is overdue.`
        : `You're owed ${m(o.outstanding)} across ${open}, and none of it is overdue.`
    );
  } else {
    sentences.push("Nothing is outstanding right now: every sent invoice has been paid.");
  }

  const w14 = forecast?.forecast.windows.find((w) => w.days === 14);
  if (w14 && w14.expected > 0) sentences.push(`${m(w14.expected)} is likely to arrive in the next 14 days.`);

  if (cashFlow.collectedThisMonth > 0) sentences.push(`You've collected ${m(cashFlow.collectedThisMonth)} so far this month.`);
  else if (o.totalCollected === 0) sentences.push("No payments have come in yet.");

  const shortage = forecast?.cashShortage;
  if (shortage && (shortage.status === "shortage" || shortage.status === "already_below")) {
    sentences.push(`Heads up: ${shortage.message.split(". ")[0].replace(/\.$/, "")}.`);
  }
  return sentences.join(" ");
}
