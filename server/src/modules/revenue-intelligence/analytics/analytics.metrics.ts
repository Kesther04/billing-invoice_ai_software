// server/src/modules/revenue-intelligence/analytics/analytics.metrics.ts
//
// Pure cash-flow analytics over a Ledger: no Prisma, no Redis. Every number
// on the dashboard and in the AI insights comes from here.

import { roundMoney } from "../../../shared/utils/currency";
import { addDays, daysBetween, exactDaysBetween, isoDate, monthKey, startOfUtcDay } from "../ledger/ledger.dates";
import type { Ledger, LedgerInvoice } from "../ledger/ledger.types";
import type {
  CashFlowAnalytics,
  ClientCollectionMetrics,
  CollectionMetrics,
  CollectionRatePoint,
  MonthlyRevenuePoint,
  QuarterlyRevenuePoint,
  PendingPayment,
  TrendPoint,
} from "./analytics.types";

/** Paying within a day of the due date still counts as on time. */
const ON_TIME_GRACE_DAYS = 1;

const round4 = (n: number) => Math.round(n * 10000) / 10000;

export function computeCollectionMetrics(invoices: LedgerInvoice[], asOf: Date): CollectionMetrics {
  const today = startOfUtcDay(asOf);

  let outstanding = 0, overdue = 0, openInvoiceCount = 0, overdueInvoiceCount = 0;
  let totalBilled = 0, totalCollected = 0;
  let dueValue = 0, dueCollected = 0, dueCollectedOnTime = 0;
  let delayWeighted = 0, delayWeight = 0;

  for (const inv of invoices) {
    totalBilled += inv.total;
    totalCollected += inv.amountPaid;

    const isOpen = inv.balanceDue > 0;
    const isPastDue = inv.dueDate.getTime() < today.getTime();

    if (isOpen) {
      outstanding += inv.balanceDue;
      openInvoiceCount += 1;
      if (isPastDue) {
        overdue += inv.balanceDue;
        overdueInvoiceCount += 1;
      }
    }

    // Collection rate only judges money that has actually come due.
    if (isPastDue) {
      dueValue += inv.total;
      dueCollected += Math.min(inv.amountPaid, inv.total);
      const onTimeCutoff = addDays(inv.dueDate, ON_TIME_GRACE_DAYS + 1).getTime();
      dueCollectedOnTime += inv.payments
        .filter((p) => p.paidAt.getTime() < onTimeCutoff)
        .reduce((s, p) => s + p.amount, 0);
    }

    for (const p of inv.payments) {
      delayWeighted += exactDaysBetween(inv.dueDate, p.paidAt) * p.amount;
      delayWeight += p.amount;
    }
  }

  return {
    outstanding: roundMoney(outstanding),
    overdue: roundMoney(overdue),
    openInvoiceCount,
    overdueInvoiceCount,
    totalBilled: roundMoney(totalBilled),
    totalCollected: roundMoney(totalCollected),
    collectionRate: dueValue > 0 ? round4(dueCollected / dueValue) : null,
    onTimeRate: dueValue > 0 ? round4(Math.min(dueCollectedOnTime, dueValue) / dueValue) : null,
    avgPaymentDelayDays: delayWeight > 0 ? Math.round((delayWeighted / delayWeight) * 10) / 10 : null,
  };
}

export function clientKey(inv: { clientId: string | null; clientName: string }): string {
  return inv.clientId ?? `name:${inv.clientName.toLowerCase()}`;
}

export function computeClientMetrics(ledger: Ledger, orgOverdue: number): ClientCollectionMetrics[] {
  const groups = new Map<string, LedgerInvoice[]>();
  for (const inv of ledger.invoices) {
    const key = clientKey(inv);
    groups.set(key, [...(groups.get(key) ?? []), inv]);
  }

  return Array.from(groups.values())
    .map((invoices) => {
      const m = computeCollectionMetrics(invoices, ledger.asOf);
      const lastPayment = invoices.flatMap((i) => i.payments).sort((a, b) => b.paidAt.getTime() - a.paidAt.getTime())[0];
      return {
        ...m,
        clientId: invoices[0].clientId,
        clientName: invoices[0].clientName,
        invoiceCount: invoices.length,
        overdueShare: orgOverdue > 0 ? round4(m.overdue / orgOverdue) : 0,
        lastPaymentAt: lastPayment ? lastPayment.paidAt.toISOString() : null,
      };
    })
    .sort((a, b) => b.overdue - a.overdue || b.outstanding - a.outstanding || b.totalBilled - a.totalBilled);
}

export function computeMonthly(ledger: Ledger, months = 12): MonthlyRevenuePoint[] {
  const asOf = ledger.asOf;
  const points: MonthlyRevenuePoint[] = [];
  const index = new Map<string, MonthlyRevenuePoint>();
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth() - i, 1));
    const point = { month: monthKey(d), invoiced: 0, collected: 0 };
    points.push(point);
    index.set(point.month, point);
  }
  for (const inv of ledger.invoices) {
    const ip = index.get(monthKey(inv.issueDate));
    if (ip) ip.invoiced += inv.total;
    for (const p of inv.payments) {
      const pp = index.get(monthKey(p.paidAt));
      if (pp) pp.collected += p.amount;
    }
  }
  return points.map((p) => ({ ...p, invoiced: roundMoney(p.invoiced), collected: roundMoney(p.collected) }));
}

function quarterKey(d: Date): string {
  return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
}

export function computeQuarterly(ledger: Ledger, quarters = 8): QuarterlyRevenuePoint[] {
  const asOf = ledger.asOf;
  const currentQuarterStart = Math.floor(asOf.getUTCMonth() / 3) * 3;
  const points: QuarterlyRevenuePoint[] = [];
  const index = new Map<string, QuarterlyRevenuePoint>();
  for (let i = quarters - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(asOf.getUTCFullYear(), currentQuarterStart - i * 3, 1));
    const point = { quarter: quarterKey(d), invoiced: 0, collected: 0 };
    points.push(point);
    index.set(point.quarter, point);
  }
  for (const inv of ledger.invoices) {
    const ip = index.get(quarterKey(inv.issueDate));
    if (ip) ip.invoiced += inv.total;
    for (const p of inv.payments) {
      const pp = index.get(quarterKey(p.paidAt));
      if (pp) pp.collected += p.amount;
    }
  }
  return points.map((p) => ({ ...p, invoiced: roundMoney(p.invoiced), collected: roundMoney(p.collected) }));
}

/** Per due-month collection and on-time rates, using the same rules as
 *  computeCollectionMetrics (only invoices already past due count). */
export function computeCollectionByMonth(ledger: Ledger, months = 12): CollectionRatePoint[] {
  const today = startOfUtcDay(ledger.asOf);
  const asOf = ledger.asOf;
  const index = new Map<string, { due: number; collected: number; onTime: number }>();
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const key = monthKey(new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth() - i, 1)));
    keys.push(key);
    index.set(key, { due: 0, collected: 0, onTime: 0 });
  }
  for (const inv of ledger.invoices) {
    if (inv.dueDate.getTime() >= today.getTime()) continue;
    const bucket = index.get(monthKey(inv.dueDate));
    if (!bucket) continue;
    bucket.due += inv.total;
    bucket.collected += Math.min(inv.amountPaid, inv.total);
    const cutoff = addDays(inv.dueDate, ON_TIME_GRACE_DAYS + 1).getTime();
    bucket.onTime += inv.payments.filter((p) => p.paidAt.getTime() < cutoff).reduce((s, p) => s + p.amount, 0);
  }
  return keys.map((month) => {
    const b = index.get(month)!;
    return {
      month,
      dueAmount: roundMoney(b.due),
      collected: roundMoney(b.collected),
      collectedOnTime: roundMoney(Math.min(b.onTime, b.due)),
      collectionRate: b.due > 0 ? round4(b.collected / b.due) : null,
      onTimeRate: b.due > 0 ? round4(Math.min(b.onTime, b.due) / b.due) : null,
    };
  });
}

export function computeDailyTrend(ledger: Ledger, days = 30): TrendPoint[] {
  const today = startOfUtcDay(ledger.asOf);
  const index = new Map<string, TrendPoint>();
  const points: TrendPoint[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const point = { date: isoDate(addDays(today, -i)), collected: 0, invoiced: 0 };
    points.push(point);
    index.set(point.date, point);
  }
  for (const inv of ledger.invoices) {
    const ip = index.get(isoDate(inv.issueDate));
    if (ip) ip.invoiced += inv.total;
    for (const p of inv.payments) {
      const pp = index.get(isoDate(p.paidAt));
      if (pp) pp.collected += p.amount;
    }
  }
  return points.map((p) => ({ ...p, invoiced: roundMoney(p.invoiced), collected: roundMoney(p.collected) }));
}

/** Money received in [from, to). */
export function collectedBetween(ledger: Ledger, from: Date, to: Date): number {
  let sum = 0;
  for (const inv of ledger.invoices) {
    for (const p of inv.payments) {
      const t = p.paidAt.getTime();
      if (t >= from.getTime() && t < to.getTime()) sum += p.amount;
    }
  }
  return roundMoney(sum);
}

export function computePending(ledger: Ledger): PendingPayment[] {
  const today = startOfUtcDay(ledger.asOf);
  return ledger.invoices
    .filter((inv) => inv.balanceDue > 0)
    .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())
    .map((inv) => {
      const daysOverdue = daysBetween(inv.dueDate, today);
      return {
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        clientName: inv.clientName,
        amount: inv.balanceDue,
        currency: ledger.reportingCurrency,
        dueDate: isoDate(inv.dueDate),
        daysOverdue,
        status: daysOverdue > 0 ? "overdue" : daysOverdue === 0 ? "due_today" : "upcoming",
      };
    });
}

export function computeCashFlowAnalytics(ledger: Ledger): CashFlowAnalytics {
  const overall = computeCollectionMetrics(ledger.invoices, ledger.asOf);
  const tomorrow = addDays(startOfUtcDay(ledger.asOf), 1);
  const monthStart = new Date(Date.UTC(ledger.asOf.getUTCFullYear(), ledger.asOf.getUTCMonth(), 1));

  return {
    currency: ledger.reportingCurrency,
    computedAt: ledger.asOf.toISOString(),
    overall,
    clients: computeClientMetrics(ledger, overall.overdue),
    monthly: computeMonthly(ledger),
    quarterly: computeQuarterly(ledger),
    collectionByMonth: computeCollectionByMonth(ledger),
    trend: computeDailyTrend(ledger),
    collectedThisMonth: collectedBetween(ledger, monthStart, tomorrow),
    collectedLast30Days: collectedBetween(ledger, addDays(tomorrow, -30), tomorrow),
    collectedPrevious30Days: collectedBetween(ledger, addDays(tomorrow, -60), addDays(tomorrow, -30)),
    currencies: ledger.currencies,
    invoiceCount: ledger.invoices.length,
    activeScheduleCount: ledger.schedules.length,
  };
}
