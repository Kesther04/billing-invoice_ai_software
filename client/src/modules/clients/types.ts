// src/modules/clients/types.ts

export interface Client {
  id:             string;
  organizationId: string;
  name:           string;
  email:          string | null;
  phone:          string | null;
  company:        string | null;
  address:        string | null;
  createdAt:      string;
  updatedAt:      string;
}

export interface CreateClientPayload {
  name:     string;
  email?:   string;
  phone?:   string;
  company?: string;
  address?: string;
}

export interface UpdateClientPayload {
  name?:    string;
  email?:   string;
  phone?:   string;
  company?: string;
  address?: string;
}

// What ClientForm actually produces — name is always required,
// everything else optional. Structurally assignable to both
// CreateClientPayload and UpdateClientPayload.
export interface ClientFormValues {
  name:     string;
  email?:   string;
  phone?:   string;
  company?: string;
  address?: string;
}

export interface ListClientsParams {
  search?: string;
  page?:   number;
  limit?:  number;
}

/* ── Client risk scoring (mirrors server risk.types.ts) ─────────────── */

export type RiskLevel = "low" | "medium" | "high";

export interface RiskInputs {
  paymentSpeed:       { avgDaysLate: number; score: number };
  reminderFrequency:  { remindersPerInvoice: number; totalReminders: number; score: number };
  outstandingBalance: { outstandingRatio: number; overdueRatio: number; score: number };
  reliability:        { lateCount: number; dueCount: number; smoothedLateRate: number; score: number };
}

export interface ClientRiskScore {
  clientId:            string;
  clientName:          string;
  clientEmail:         string | null;
  currency:            string;
  riskScore:           number;   // 0–100
  riskLevel:           RiskLevel;
  lateProbability:     number;   // 0–1
  probabilityLabel:    string;   // "67% chance of late payment"
  confidence:          "low" | "medium" | "high";
  inputs:              RiskInputs;
  factors:             string[];
  outstandingAmount:   number;
  overdueAmount:       number;
  invoiceCount:        number;
  overdueInvoiceCount: number;
  lateRatio:           number;
}

export interface OrganizationRiskSnapshot {
  organizationId: string;
  computedAt:     string;
  clients:        ClientRiskScore[];
}

export interface PaginatedClients {
  data:       Client[];
  total:      number;
  page:       number;
  limit:      number;
  totalPages: number;
}