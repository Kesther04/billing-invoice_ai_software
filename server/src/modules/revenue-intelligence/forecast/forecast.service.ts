// server/src/modules/revenue-intelligence/forecast/forecast.service.ts
import * as forecastRepository from "./forecast.repository";
import type { ActiveRecurringRow } from "./forecast.repository";
import { computeNextRunDate } from "../../billing/recurring/recurring.dates";
import { computeInvoiceTotals } from "../../billing/invoices/invoice.calculations";
import { cacheGet, cacheSet } from "../../../config/redisCache";
import type { ForecastBreakdown, OrganizationForecast } from "./forecast.types";
import type { RecurringInvoiceTemplate } from "../../billing/recurring/recurring.types";

const CACHE_TTL_SECONDS = 25 * 60 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;
const cacheKey = (organizationId: string) => `forecast:${organizationId}`;

/** Expected revenue from active recurring schedules whose occurrences land
 *  within `days` of now — walks each schedule forward with the same
 *  computeNextRunDate the generator itself uses, so the projection and the
 *  invoices it eventually produces never disagree about *when* they land.
 *  Capped at 50 steps per schedule so a malformed interval can't loop. */
function projectRecurringRevenue(schedules: ActiveRecurringRow[], days: number): number {
  const horizon = Date.now() + days * DAY_MS;
  let total = 0;

  for (const schedule of schedules) {
    const template = schedule.template as RecurringInvoiceTemplate;
    let cursor = schedule.nextRunDate;
    let occurrences = schedule.occurrencesCount;
    let guard = 0;

    while (cursor.getTime() <= horizon && guard < 50) {
      if (schedule.maxOccurrences != null && occurrences >= schedule.maxOccurrences) break;
      if (schedule.endDate != null && cursor.getTime() > schedule.endDate.getTime()) break;

      const totals = computeInvoiceTotals(template.lineItems, template.taxRate, template.discountAmount);
      total += totals.total;

      occurrences += 1;
      guard += 1;
      cursor = computeNextRunDate(cursor, schedule.frequency, schedule.interval, schedule.dayOfMonth ?? undefined);
    }
  }

  return Math.round(total * 100) / 100;
}

async function projectPendingRevenue(organizationId: string, days: number): Promise<number> {
  const pending = await forecastRepository.getPendingBalanceDueWithin(organizationId, days);
  return Math.round(pending.reduce((sum, inv) => sum + inv.balanceDue, 0) * 100) / 100;
}

export async function computeForecastForOrganization(organizationId: string): Promise<OrganizationForecast> {
  const schedules = await forecastRepository.getActiveRecurringInvoices(organizationId);
  const trailing = await forecastRepository.getTrailingMonthlyPaidTotals(organizationId, 3);

  const currency = trailing[0]?.currency ?? "USD";
  const trailingAverage = trailing.length > 0
    ? Math.round((trailing.reduce((sum, m) => sum + m.total, 0) / trailing.length) * 100) / 100
    : 0;

  const recurring30 = projectRecurringRevenue(schedules, 30);
  const recurring60 = projectRecurringRevenue(schedules, 60);
  const recurring90 = projectRecurringRevenue(schedules, 90);

  const pending30 = await projectPendingRevenue(organizationId, 30);
  const pending60 = await projectPendingRevenue(organizationId, 60);
  const pending90 = await projectPendingRevenue(organizationId, 90);

  const breakdown30: ForecastBreakdown = { recurring: recurring30, pendingInvoices: pending30, trailingAverage };

  const forecast: OrganizationForecast = {
    organizationId,
    currency,
    computedAt: new Date().toISOString(),
    horizon30: Math.round((recurring30 + pending30 + trailingAverage) * 100) / 100,
    horizon60: Math.round((recurring60 + pending60 + trailingAverage * 2) * 100) / 100,
    horizon90: Math.round((recurring90 + pending90 + trailingAverage * 3) * 100) / 100,
    breakdown30,
  };

  await cacheSet(cacheKey(organizationId), forecast, CACHE_TTL_SECONDS);
  return forecast;
}

export async function computeForecastForAllOrganizations(): Promise<{ organizations: number }> {
  const ids = await forecastRepository.listOrganizationIds();
  for (const id of ids) {
    await computeForecastForOrganization(id);
  }
  return { organizations: ids.length };
}

export async function getCachedForecast(organizationId: string): Promise<OrganizationForecast | null> {
  return cacheGet<OrganizationForecast>(cacheKey(organizationId));
}