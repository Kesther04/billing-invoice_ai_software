// server/src/modules/revenue-intelligence/risk/risk.service.ts
import * as riskRepository from "./risk.repository";
import type { ClientInvoiceRow } from "./risk.repository";
import { cacheGet, cacheSet } from "../../../config/redisCache";
import type { ClientRiskScore, OrganizationRiskSnapshot } from "./risk.types";

const CACHE_TTL_SECONDS = 25 * 60 * 60; // outlives the daily job by a margin
const cacheKey = (organizationId: string) => `risk:${organizationId}`;

function scoreClient(invoices: ClientInvoiceRow[]): Omit<ClientRiskScore, "clientId" | "clientName" | "currency"> {
  const now = new Date();
  let outstandingAmount = 0;
  let overdueAmount = 0;
  let overdueInvoiceCount = 0;
  let lateCount = 0;
  const invoiceCount = invoices.length;

  for (const inv of invoices) {
    if (inv.status !== "paid" && inv.status !== "cancelled") {
      outstandingAmount += inv.balanceDue;
      if (inv.dueDate < now) {
        overdueAmount += inv.balanceDue;
        overdueInvoiceCount += 1;
      }
    }
    // Proxy for "paid late": paid status but updatedAt (≈ payment time) is
    // after dueDate — the same proxy analytics.repository relies on,
    // pending a real paidAt field on Invoice.
    if (inv.status === "paid" && inv.updatedAt > inv.dueDate) {
      lateCount += 1;
    }
  }

  const lateRatio = invoiceCount > 0 ? (lateCount + overdueInvoiceCount) / invoiceCount : 0;
  const overdueRatio = invoiceCount > 0 ? overdueInvoiceCount / invoiceCount : 0;
  const totalBilled = invoices.reduce((sum, i) => sum + i.total, 0);
  const outstandingRatio = totalBilled > 0 ? outstandingAmount / totalBilled : 0;

  const riskScore = Math.round(Math.min(100, overdueRatio * 50 + lateRatio * 30 + outstandingRatio * 20));
  const riskLevel: ClientRiskScore["riskLevel"] = riskScore >= 60 ? "high" : riskScore >= 30 ? "medium" : "low";

  return { riskScore, riskLevel, outstandingAmount, overdueAmount, invoiceCount, overdueInvoiceCount, lateRatio };
}

export async function computeRiskForOrganization(organizationId: string): Promise<OrganizationRiskSnapshot> {
  const rows = await riskRepository.getInvoicesWithClientsForOrganization(organizationId);

  const byClient = new Map<string, { name: string; currency: string; invoices: ClientInvoiceRow[] }>();
  for (const row of rows) {
    if (!row.client) continue;
    const bucket = byClient.get(row.client.id) ?? { name: row.client.name, currency: row.currency, invoices: [] };
    bucket.invoices.push(row);
    byClient.set(row.client.id, bucket);
  }

  const clients: ClientRiskScore[] = Array.from(byClient.entries())
    .map(([clientId, bucket]) => ({
      clientId,
      clientName: bucket.name,
      currency: bucket.currency,
      ...scoreClient(bucket.invoices),
    }))
    .sort((a, b) => b.riskScore - a.riskScore);

  const snapshot: OrganizationRiskSnapshot = {
    organizationId,
    computedAt: new Date().toISOString(),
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