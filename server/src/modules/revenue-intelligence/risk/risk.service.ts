// server/src/modules/revenue-intelligence/risk/risk.service.ts
import * as riskRepository from "./risk.repository";
import type { ClientRiskRow } from "./risk.repository";
import { scoreClientInvoices } from "./risk.scoring";
import { cacheGet, cacheSet } from "../../../config/redisCache";
import { riskScoringQueue } from "../../../config/queues";
import type { ClientRiskScore, OrganizationRiskSnapshot, RiskScoringJobData } from "./risk.types";

const CACHE_TTL_SECONDS = 25 * 60 * 60; // outlives the daily job by a margin
const cacheKey = (organizationId: string) => `risk:${organizationId}`;

/** How long to wait after a payment/overdue event before rescoring, so a
 *  burst of events (e.g. the nightly overdue sweep flipping 40 invoices)
 *  collapses into one recalculation per organization. */
const RECALC_DEBOUNCE_MS = 5_000;

export async function computeRiskForOrganization(organizationId: string): Promise<OrganizationRiskSnapshot> {
  const rows = await riskRepository.getRiskRowsForOrganization(organizationId);

  const byClient = new Map<string, { client: ClientRiskRow["client"]; currency: string; rows: ClientRiskRow[] }>();
  for (const row of rows) {
    const bucket = byClient.get(row.clientId) ?? { client: row.client, currency: row.currency, rows: [] };
    bucket.rows.push(row);
    byClient.set(row.clientId, bucket);
  }

  const now = new Date();
  const clients: ClientRiskScore[] = Array.from(byClient.entries())
    .map(([clientId, bucket]) => ({
      clientId,
      clientName:  bucket.client.name,
      clientEmail: bucket.client.email,
      currency:    bucket.currency,
      ...scoreClientInvoices(bucket.rows, now),
    }))
    .sort((a, b) => b.riskScore - a.riskScore);

  const snapshot: OrganizationRiskSnapshot = {
    organizationId,
    computedAt: now.toISOString(),
    clients,
  };

  await cacheSet(cacheKey(organizationId), snapshot, CACHE_TTL_SECONDS);
  return snapshot;
}

export async function computeRiskForAllOrganizations(): Promise<{ organizations: number }> {
  const ids = await riskRepository.listOrganizationIds();
  for (const id of ids) {
    await computeRiskForOrganization(id);
  }
  return { organizations: ids.length };
}

export async function getCachedRisk(organizationId: string): Promise<OrganizationRiskSnapshot | null> {
  return cacheGet<OrganizationRiskSnapshot>(cacheKey(organizationId));
}

/** Cached snapshot if there is one, otherwise computes it on the spot, so
 *  a brand-new organization doesn't see an empty risk page until 02:00. */
export async function getRiskSnapshot(organizationId: string): Promise<OrganizationRiskSnapshot> {
  return (await getCachedRisk(organizationId)) ?? computeRiskForOrganization(organizationId);
}

export async function getClientRisk(organizationId: string, clientId: string): Promise<ClientRiskScore | null> {
  const snapshot = await getRiskSnapshot(organizationId);
  return snapshot.clients.find((c) => c.clientId === clientId) ?? null;
}

/**
 * Queues a rescore of one organization. Deduplicated per organization:
 * events inside the debounce window share one job, and an event that
 * lands while that job is already running queues exactly one follow-up
 * (keepLastIfActive), so a payment that arrives mid-calculation is never
 * lost.
 */
export async function enqueueRiskRecalculation(data: RiskScoringJobData): Promise<void> {
  await riskScoringQueue.add("compute-org", data, {
    delay: RECALC_DEBOUNCE_MS,
    deduplication: { id: `risk-org:${data.organizationId}`, keepLastIfActive: true },
  });
}
