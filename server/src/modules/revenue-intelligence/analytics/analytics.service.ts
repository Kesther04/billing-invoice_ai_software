// server/src/modules/revenue-intelligence/analytics/analytics.service.ts
import { loadLedger } from "../ledger/ledger.repository";
import type { Ledger } from "../ledger/ledger.types";
import { getForecast } from "../forecast/forecast.service";
import type { OrganizationForecast } from "../forecast/forecast.types";
import { logger } from "../../../shared/utils/logger";
import { computeCashFlowAnalytics, computePending } from "./analytics.metrics";
import { buildNarrative, generateInsights } from "./analytics.ai";
import type { CashFlowAnalytics, RevenueAnalytics, RevenueOverview, TopClient } from "./analytics.types";

export function buildOverview(cashFlow: CashFlowAnalytics): RevenueOverview {
  const prev = cashFlow.collectedPrevious30Days;
  return {
    totalRevenue: cashFlow.overall.totalCollected,
    collectedThisMonth: cashFlow.collectedThisMonth,
    pendingRevenue: cashFlow.overall.outstanding,
    overdueRevenue: cashFlow.overall.overdue,
    growthPercent: prev > 0 ? Math.round(((cashFlow.collectedLast30Days - prev) / prev) * 1000) / 10 : 0,
    currency: cashFlow.currency,
  };
}

export function buildTopClients(cashFlow: CashFlowAnalytics, limit = 5): TopClient[] {
  return [...cashFlow.clients]
    .sort((a, b) => b.totalBilled - a.totalBilled)
    .slice(0, limit)
    .map((cl) => ({
      clientId: cl.clientId ?? `name:${cl.clientName}`,
      clientName: cl.clientName,
      totalBilled: cl.totalBilled,
      totalPaid: cl.totalCollected,
      invoiceCount: cl.invoiceCount,
      currency: cashFlow.currency,
      paymentRate: cl.collectionRate ?? (cl.totalBilled > 0 ? Math.round((cl.totalCollected / cl.totalBilled) * 10000) / 10000 : 0),
    }));
}

/** The full dashboard payload: one ledger load feeds analytics, the
 *  forecast (when its cache is stale) and the insights, so all three agree. */
export async function getRevenueAnalytics(organizationId: string, ledgerOverride?: Ledger): Promise<RevenueAnalytics> {
  const ledger = ledgerOverride ?? (await loadLedger(organizationId));
  const cashFlow = computeCashFlowAnalytics(ledger);

  // The forecast and the AI wording are extras: if either fails the
  // dashboard still loads with the hard numbers.
  let forecast: OrganizationForecast | null = null;
  try {
    forecast = await getForecast(organizationId, ledger);
  } catch (err) {
    logger.error({ err, organizationId }, "[analytics.service] forecast failed");
  }

  const insights = await generateInsights(organizationId, cashFlow, forecast).catch((err) => {
    logger.error({ err, organizationId }, "[analytics.service] insights failed");
    return [];
  });

  return {
    overview: buildOverview(cashFlow),
    pending: computePending(ledger),
    trend: cashFlow.trend,
    topClients: buildTopClients(cashFlow),
    insights,
    summary: buildNarrative(cashFlow, forecast),
    cashFlow,
  };
}
