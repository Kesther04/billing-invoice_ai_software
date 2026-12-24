// server/src/modules/revenue-intelligence/forecast/forecast.service.ts
import { cacheGet, cacheSet } from "../../../config/redisCache";
import { forecastQueue } from "../../../config/queues";
import { loadLedger, listOrganizationIds, upsertCashFlowSettings, getCashFlowSettings } from "../ledger/ledger.repository";
import type { CashFlowSettingsInput, Ledger } from "../ledger/ledger.types";
import { computeCollectionForecast } from "./forecast.engine";
import { detectCashShortage } from "./cashShortage";
import type { ForecastJobData, OrganizationForecast } from "./forecast.types";

/** Outlives the nightly job by a margin; events refresh it sooner. */
const CACHE_TTL_SECONDS = 25 * 60 * 60;
/** A cached forecast older than this is recomputed on read: the numbers
 *  roll forward daily, and some edits (e.g. changing an invoice's amount)
 *  fire no event. */
const MAX_AGE_MS = 15 * 60 * 1000;
/** Collapse bursts of events (the overdue sweep, a batch of payments) into one recompute. */
const RECALC_DEBOUNCE_MS = 5_000;

// v2: the shape changed from the old horizon30/60/90 forecast.
const cacheKey = (organizationId: string) => `forecast:v2:${organizationId}`;

/** Pure part: one ledger in, the forecast + shortage check out. */
export function buildOrganizationForecast(ledger: Ledger): OrganizationForecast {
  const forecast = computeCollectionForecast(ledger);
  return {
    organizationId: ledger.organizationId,
    currency: ledger.reportingCurrency,
    computedAt: ledger.asOf.toISOString(),
    forecast,
    cashShortage: detectCashShortage(ledger, forecast),
  };
}

export async function computeForecastForOrganization(organizationId: string, ledger?: Ledger): Promise<OrganizationForecast> {
  const result = buildOrganizationForecast(ledger ?? (await loadLedger(organizationId)));
  await cacheSet(cacheKey(organizationId), result, CACHE_TTL_SECONDS);
  return result;
}

export async function computeForecastForAllOrganizations(): Promise<{ organizations: number; failed: number }> {
  const ids = await listOrganizationIds();
  let failed = 0;
  for (const id of ids) {
    // One bad organization must not stop everyone else's refresh.
    try {
      await computeForecastForOrganization(id);
    } catch {
      failed += 1;
    }
  }
  return { organizations: ids.length, failed };
}

export async function getCachedForecast(organizationId: string): Promise<OrganizationForecast | null> {
  return cacheGet<OrganizationForecast>(cacheKey(organizationId));
}

/** Fresh cache if there is one, otherwise computed now. Pass `ledger` when
 *  the caller already loaded it, to save the queries. */
export async function getForecast(organizationId: string, ledger?: Ledger): Promise<OrganizationForecast> {
  const cached = await getCachedForecast(organizationId).catch(() => null);
  const currency = ledger?.reportingCurrency;
  if (
    cached &&
    Date.now() - new Date(cached.computedAt).getTime() < MAX_AGE_MS &&
    (!currency || cached.currency === currency)
  ) {
    return cached;
  }
  return computeForecastForOrganization(organizationId, ledger);
}

/** Queues a debounced, per-organization recompute (see risk.service for
 *  the same dedup pattern: keepLastIfActive means an event landing mid-run
 *  still gets exactly one follow-up run). */
export async function enqueueForecastRecalculation(data: ForecastJobData): Promise<void> {
  await forecastQueue.add("compute-org", data, {
    delay: RECALC_DEBOUNCE_MS,
    deduplication: { id: `forecast-org:${data.organizationId}`, keepLastIfActive: true },
  });
}

export async function getSettings(organizationId: string): Promise<CashFlowSettingsInput | null> {
  return getCashFlowSettings(organizationId);
}

/** Saves the settings and recomputes straight away, so the shortage
 *  warning reflects the new balance on the next screen. */
export async function saveSettings(organizationId: string, data: CashFlowSettingsInput): Promise<{ settings: CashFlowSettingsInput; forecast: OrganizationForecast }> {
  const settings = await upsertCashFlowSettings(organizationId, data);
  const forecast = await computeForecastForOrganization(organizationId);
  return { settings, forecast };
}
