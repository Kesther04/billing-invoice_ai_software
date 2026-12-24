// server/src/modules/revenue-intelligence/forecast/forecast.engine.ts
//
// Pure expected-collections forecast. No Prisma, no Redis.
//
// What it counts: money already owed (every open invoice, overdue ones
// included) plus invoices that active recurring schedules will raise. It
// deliberately does NOT add a "typical month" of new sales on top: that
// money isn't owed yet, and adding it alongside open invoices would count
// the same revenue twice.
//
// How it times each payment: by how late this client has paid before.
//   1. The client's own history, once they have settled MIN_HISTORY invoices.
//   2. Otherwise the whole organization's history (same threshold).
//   3. Otherwise DEFAULT_DELAY_PRIOR.
// History is a list of (days after due date, amount) pairs, amount-weighted.
// For an invoice that is already N days overdue we only keep history points
// later than N days: it can no longer be paid on day 3 if it's day 10.
//
// How much of each balance it expects at all: COLLECTIBILITY by age.

import { formatMoney, roundMoney } from "../../../shared/utils/currency";
import { computeNextRunDate } from "../../billing/recurring/recurring.dates";
import { addDays, daysBetween, isoDate, startOfUtcDay } from "../ledger/ledger.dates";
import type { Ledger, LedgerInvoice } from "../ledger/ledger.types";
import { clientKey } from "../analytics/analytics.metrics";
import type { CollectionForecast, DelaySource, ForecastItem, ForecastWindow } from "./forecast.types";

export const FORECAST_HORIZON_DAYS = 90;
export const FORECAST_WINDOWS = [7, 14, 30, 60, 90] as const;

/** Settled invoices needed before a client's (or the org's) own history is trusted. */
export const MIN_HISTORY = 3;

/** Only payments from the last year shape the timing. */
const HISTORY_LOOKBACK_DAYS = 365;

/** Payment delays are clamped to this range, so one freak payment can't dominate. */
const MIN_DELAY = -60;
const MAX_DELAY = 180;

/** Used when nobody has paid anything yet: most invoices settle around the
 *  due date, with a long tail of late ones. Weights sum to 1. */
export const DEFAULT_DELAY_PRIOR: DelayPoint[] = [
  { delay: 0,  weight: 0.40 },
  { delay: 7,  weight: 0.25 },
  { delay: 14, weight: 0.15 },
  { delay: 30, weight: 0.12 },
  { delay: 60, weight: 0.08 },
];

/** Share of a balance we expect to collect at all, by days overdue today.
 *  Not-yet-due money is 1.0: lateness is already in the timing model. */
export function collectibility(daysOverdue: number): number {
  if (daysOverdue <= 0) return 1;
  if (daysOverdue <= 30) return 0.95;
  if (daysOverdue <= 60) return 0.85;
  if (daysOverdue <= 90) return 0.7;
  return 0.5;
}

/** When an invoice is later than anything in its history, we have no
 *  precedent for when it will be paid; spread it evenly over this many days. */
export const NO_PRECEDENT_SPREAD_DAYS = 60;

export interface DelayPoint {
  delay:  number;   // whole days after the due date (negative = early)
  weight: number;
}

export interface DelayModel {
  byClient:     Map<string, { points: DelayPoint[]; settled: number }>;
  organization: { points: DelayPoint[]; settled: number };
}

const clampDelay = (d: number) => Math.max(MIN_DELAY, Math.min(MAX_DELAY, d));

export function buildDelayModel(invoices: LedgerInvoice[], asOf: Date): DelayModel {
  const since = addDays(startOfUtcDay(asOf), -HISTORY_LOOKBACK_DAYS).getTime();
  const byClient = new Map<string, { points: DelayPoint[]; settled: number }>();
  const organization = { points: [] as DelayPoint[], settled: 0 };

  for (const inv of invoices) {
    const recent = inv.payments.filter((p) => p.paidAt.getTime() >= since);
    if (recent.length === 0) continue;
    const key = clientKey(inv);
    const bucket = byClient.get(key) ?? { points: [], settled: 0 };
    for (const p of recent) {
      const point = { delay: clampDelay(daysBetween(inv.dueDate, p.paidAt)), weight: p.amount };
      bucket.points.push(point);
      organization.points.push(point);
    }
    if (inv.balanceDue === 0) {
      bucket.settled += 1;
      organization.settled += 1;
    }
    byClient.set(key, bucket);
  }
  return { byClient, organization };
}

export function pickDelayPoints(model: DelayModel, key: string): { points: DelayPoint[]; source: DelaySource } {
  const client = model.byClient.get(key);
  if (client && client.settled >= MIN_HISTORY) return { points: client.points, source: "client" };
  if (model.organization.settled >= MIN_HISTORY) return { points: model.organization.points, source: "organization" };
  return { points: DEFAULT_DELAY_PRIOR, source: "default" };
}

/**
 * Probability of arrival on each day offset from today, for an amount due
 * `dueOffset` days from today (negative = already overdue). Returns a sparse
 * map offset → probability, summing to 1.
 */
export function arrivalDistribution(points: DelayPoint[], dueOffset: number): Map<number, number> {
  const daysOverdue = -dueOffset;
  // Can't be paid before today, so only delays that land today or later remain.
  const eligible = points.filter((p) => p.delay >= daysOverdue && p.weight > 0);
  const total = eligible.reduce((s, p) => s + p.weight, 0);
  const dist = new Map<number, number>();

  if (total <= 0) {
    for (let d = 1; d <= NO_PRECEDENT_SPREAD_DAYS; d += 1) dist.set(d, 1 / NO_PRECEDENT_SPREAD_DAYS);
    return dist;
  }
  for (const p of eligible) {
    const offset = dueOffset + p.delay;
    dist.set(offset, (dist.get(offset) ?? 0) + p.weight / total);
  }
  return dist;
}

interface Receivable {
  kind:          "invoice" | "recurring";
  id:            string;
  invoiceNumber: string | null;
  clientKey:     string;
  clientName:    string;
  amount:        number;
  dueDate:       Date;
}

/** Future invoices from active schedules whose run date falls inside the
 *  horizon. A run date already in the past means the generator is about to
 *  catch up, so it is treated as running today. */
export function projectRecurring(ledger: Ledger, horizonDays = FORECAST_HORIZON_DAYS): Receivable[] {
  const today = startOfUtcDay(ledger.asOf);
  const horizonEnd = addDays(today, horizonDays).getTime();
  const out: Receivable[] = [];

  for (const s of ledger.schedules) {
    if (s.total <= 0) continue;
    let cursor = s.nextRunDate;
    let occurrences = s.occurrencesCount;
    for (let guard = 0; guard < 200; guard += 1) {
      const runDay = startOfUtcDay(cursor).getTime() < today.getTime() ? today : startOfUtcDay(cursor);
      if (runDay.getTime() > horizonEnd) break;
      if (s.maxOccurrences != null && occurrences >= s.maxOccurrences) break;
      if (s.endDate != null && cursor.getTime() > s.endDate.getTime()) break;

      out.push({
        kind: "recurring",
        id: s.id,
        invoiceNumber: null,
        clientKey: clientKey(s),
        clientName: s.clientName,
        amount: s.total,
        dueDate: addDays(runDay, s.dueInDays),
      });
      occurrences += 1;
      cursor = computeNextRunDate(cursor, s.frequency, s.interval, s.dayOfMonth ?? undefined);
    }
  }
  return out;
}

const round4 = (n: number) => Math.round(n * 10000) / 10000;

export function forecastHeadline(amount: number, days: number, currency: string): string {
  return `${formatMoney(amount, currency)} likely to arrive in the next ${days} days`;
}

export function computeCollectionForecast(ledger: Ledger, horizonDays = FORECAST_HORIZON_DAYS): CollectionForecast {
  const today = startOfUtcDay(ledger.asOf);
  const model = buildDelayModel(ledger.invoices, ledger.asOf);
  const currency = ledger.reportingCurrency;

  const receivables: Receivable[] = [
    ...ledger.invoices
      .filter((inv) => inv.balanceDue > 0)
      .map((inv) => ({
        kind: "invoice" as const,
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        clientKey: clientKey(inv),
        clientName: inv.clientName,
        amount: inv.balanceDue,
        dueDate: inv.dueDate,
      })),
    ...projectRecurring(ledger, horizonDays),
  ];

  // Expected amount per day offset, split by source.
  const dailyInvoices = new Array<number>(horizonDays + 1).fill(0);
  const dailyRecurring = new Array<number>(horizonDays + 1).fill(0);
  const onTime = new Array<number>(horizonDays + 1).fill(0);
  let atRisk = 0;
  let beyondHorizon = 0;
  const items: ForecastItem[] = [];

  for (const r of receivables) {
    const dueOffset = daysBetween(today, r.dueDate);
    const daysOverdue = -dueOffset;
    const factor = collectibility(daysOverdue);
    const expectedTotal = r.amount * factor;
    if (r.kind === "invoice") atRisk += r.amount - expectedTotal;

    const { points, source } = pickDelayPoints(model, r.clientKey);
    const dist = arrivalDistribution(points, dueOffset);

    const target = r.kind === "invoice" ? dailyInvoices : dailyRecurring;
    let p14 = 0, p30 = 0, cumulative = 0;
    let likelyOffset: number | null = null;
    for (const [offset, prob] of Array.from(dist.entries()).sort((a, b) => a[0] - b[0])) {
      if (offset <= horizonDays) target[offset] += expectedTotal * prob;
      else beyondHorizon += expectedTotal * prob;
      if (offset <= 14) p14 += prob;
      if (offset <= 30) p30 += prob;
      cumulative += prob;
      if (likelyOffset === null && cumulative >= 0.5 - 1e-9) likelyOffset = offset;
    }

    const onTimeOffset = Math.max(0, dueOffset);
    if (onTimeOffset <= horizonDays) onTime[onTimeOffset] += r.amount;

    items.push({
      kind: r.kind,
      id: r.id,
      invoiceNumber: r.invoiceNumber,
      clientName: r.clientName,
      amount: roundMoney(r.amount),
      dueDate: isoDate(r.dueDate),
      daysOverdue,
      collectibility: factor,
      likelyDate: likelyOffset !== null && likelyOffset <= horizonDays ? isoDate(addDays(today, likelyOffset)) : null,
      probabilityWithin14: round4(p14 * factor),
      probabilityWithin30: round4(p30 * factor),
      delaySource: source,
    });
  }

  const sumTo = (arr: number[], days: number) => arr.slice(0, days + 1).reduce((s, n) => s + n, 0);
  const windows: ForecastWindow[] = FORECAST_WINDOWS.filter((d) => d <= horizonDays).map((days) => {
    const fromInvoices = roundMoney(sumTo(dailyInvoices, days));
    const fromRecurring = roundMoney(sumTo(dailyRecurring, days));
    const expected = roundMoney(fromInvoices + fromRecurring);
    return {
      days,
      expected,
      fromInvoices,
      fromRecurring,
      ifAllOnTime: roundMoney(sumTo(onTime, days)),
      headline: forecastHeadline(expected, days, currency),
    };
  });

  const assumptions = [
    "Counts money already owed (open and overdue invoices) plus invoices your active recurring schedules will raise. New sales you haven't invoiced yet are not included.",
    "Payment timing is based on each client's past payments once they have settled 3 invoices, otherwise on your business's overall history.",
    "Overdue balances are discounted the longer they stay unpaid (95% expected at 1–30 days overdue, down to 50% past 90 days).",
  ];
  if (receivables.some((r) => pickDelayPoints(model, r.clientKey).source === "default")) {
    assumptions.push("There isn't enough payment history yet, so a typical payment pattern is used until 3 invoices have been paid.");
  }
  if (ledger.currencies.length > 1) {
    assumptions.push(`Invoices in other currencies are converted to ${currency} at fixed rates.`);
  }

  return {
    currency,
    asOf: ledger.asOf.toISOString(),
    horizonDays,
    windows,
    daily: dailyInvoices.map((v, i) => ({ date: isoDate(addDays(today, i)), expected: roundMoney(v + dailyRecurring[i]) })),
    items: items.sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    atRisk: roundMoney(atRisk),
    beyondHorizon: roundMoney(beyondHorizon),
    assumptions,
  };
}
