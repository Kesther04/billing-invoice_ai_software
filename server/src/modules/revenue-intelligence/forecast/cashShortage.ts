// server/src/modules/revenue-intelligence/forecast/cashShortage.ts
//
// Pure cash-shortage detection: walks the bank balance forward one UTC day
// at a time (expected collections in, expenses out) and reports the first
// day it drops below the owner's minimum buffer.
//
// Balance timing rule: the entered balance is taken as of `balanceAsOf`, and
// any expense falling on that same day is assumed to be already reflected
// in it. So expenses count from the day AFTER balanceAsOf, and payments
// count if received after the balanceAsOf timestamp.

import { formatMoney, roundMoney } from "../../../shared/utils/currency";
import { addDays, daysBetween, isoDate, startOfUtcDay } from "../ledger/ledger.dates";
import type { Ledger } from "../ledger/ledger.types";
import type { CashProjectionDay, CashShortage, CollectionForecast } from "./forecast.types";

/** Average month length, for spreading a monthly bill evenly by day. */
export const DAYS_PER_MONTH = 30.4375;
const STALE_BALANCE_DAYS = 30;

/** Expense falling on a given UTC day. */
export function expenseOn(day: Date, monthlyExpenses: number, expenseDayOfMonth: number | null): number {
  if (monthlyExpenses <= 0) return 0;
  if (expenseDayOfMonth == null) return monthlyExpenses / DAYS_PER_MONTH;
  return day.getUTCDate() === expenseDayOfMonth ? monthlyExpenses : 0;
}

function formatDay(d: Date): string {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function detectCashShortage(ledger: Ledger, forecast: CollectionForecast): CashShortage {
  const currency = ledger.reportingCurrency;
  const settings = ledger.settings;
  const horizonDays = forecast.horizonDays;

  if (!settings) {
    return {
      status: "not_configured",
      currency,
      horizonDays,
      openingBalance: null,
      minimumBuffer: 0,
      shortageDate: null,
      daysUntilShortage: null,
      lowestBalance: null,
      lowestBalanceDate: null,
      shortfall: 0,
      totalInflows: 0,
      totalOutflows: 0,
      balanceIsStale: false,
      message: "Add your current bank balance and monthly expenses to get cash shortage warnings.",
      series: [],
    };
  }

  const today = startOfUtcDay(ledger.asOf);
  const asOfDay = startOfUtcDay(settings.balanceAsOf);
  const { monthlyExpenses, expenseDayOfMonth, minimumBuffer } = settings;

  // Bring the entered balance up to the start of today.
  let receivedSince = 0;
  for (const inv of ledger.invoices) {
    for (const p of inv.payments) {
      if (p.paidAt.getTime() > settings.balanceAsOf.getTime() && p.paidAt.getTime() <= ledger.asOf.getTime()) {
        receivedSince += p.amount;
      }
    }
  }
  let spentSince = 0;
  for (let d = addDays(asOfDay, 1); d.getTime() < today.getTime(); d = addDays(d, 1)) {
    spentSince += expenseOn(d, monthlyExpenses, expenseDayOfMonth);
  }
  const openingBalance = roundMoney(settings.currentBalance + receivedSince - spentSince);

  // Walk forward. Day 0 is today; skip its expense if the balance was entered today.
  const series: CashProjectionDay[] = [];
  let balance = openingBalance;
  let lowest = openingBalance;
  let lowestDate = today;
  let shortageDay: Date | null = null;
  let totalInflows = 0, totalOutflows = 0;

  forecast.daily.forEach((point, i) => {
    const day = addDays(today, i);
    const inflow = point.expected;
    const outflow = day.getTime() > asOfDay.getTime() ? expenseOn(day, monthlyExpenses, expenseDayOfMonth) : 0;
    balance += inflow - outflow;
    totalInflows += inflow;
    totalOutflows += outflow;
    series.push({ date: isoDate(day), inflow: roundMoney(inflow), outflow: roundMoney(outflow), balance: roundMoney(balance) });
    if (balance < lowest - 1e-9) { lowest = balance; lowestDate = day; }
    if (shortageDay === null && balance < minimumBuffer - 1e-9) shortageDay = day;
  });

  const alreadyBelow = openingBalance < minimumBuffer;
  const status: CashShortage["status"] = alreadyBelow ? "already_below" : shortageDay ? "shortage" : "ok";
  const shortageDate = alreadyBelow ? today : shortageDay;
  const daysUntil = shortageDate ? daysBetween(today, shortageDate) : null;
  const shortfall = roundMoney(Math.max(0, minimumBuffer - lowest));
  const bufferText = minimumBuffer > 0 ? `your ${formatMoney(minimumBuffer, currency)} buffer` : "zero";

  let message: string;
  if (status === "already_below") {
    message = `Your cash (${formatMoney(openingBalance, currency)}) is already below ${bufferText}.`;
  } else if (status === "shortage" && shortageDate) {
    const when = daysUntil === 0 ? "today" : daysUntil === 1 ? "tomorrow" : `in ${daysUntil} days`;
    message = `Cash is projected to fall below ${bufferText} on ${formatDay(shortageDate)} (${when}). `
      + `Lowest point: ${formatMoney(roundMoney(lowest), currency)} on ${formatDay(lowestDate)}.`;
  } else {
    message = `No cash shortage expected in the next ${horizonDays} days. `
      + `Lowest projected balance: ${formatMoney(roundMoney(lowest), currency)} on ${formatDay(lowestDate)}.`;
  }

  return {
    status,
    currency,
    horizonDays,
    openingBalance,
    minimumBuffer,
    shortageDate: shortageDate ? isoDate(shortageDate) : null,
    daysUntilShortage: daysUntil,
    lowestBalance: roundMoney(lowest),
    lowestBalanceDate: isoDate(lowestDate),
    shortfall,
    totalInflows: roundMoney(totalInflows),
    totalOutflows: roundMoney(totalOutflows),
    balanceIsStale: daysBetween(asOfDay, today) > STALE_BALANCE_DAYS,
    message,
    series,
  };
}
