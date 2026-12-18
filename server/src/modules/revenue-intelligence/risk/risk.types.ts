// server/src/modules/revenue-intelligence/risk/risk.types.ts
export interface ClientRiskScore {
  clientId:            string;
  clientName:          string;
  currency:            string;
  riskScore:           number; // 0 (safest) – 100 (riskiest)
  riskLevel:           "low" | "medium" | "high";
  outstandingAmount:   number;
  overdueAmount:       number;
  invoiceCount:        number;
  overdueInvoiceCount: number;
  lateRatio:           number; // 0–1, share of this client's invoices that were overdue or paid late
}

export interface OrganizationRiskSnapshot {
  organizationId: string;
  computedAt:     string;
  clients:        ClientRiskScore[];
}