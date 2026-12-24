// server/src/modules/revenue-intelligence/analytics/analytics.types.ts
//
// All money is in `currency` (the reporting currency). Dates are UTC.

/* ── Shared metric block: computed overall AND per client ──────────────── */
export interface CollectionMetrics {
  /** Unpaid balance on every sent, uncancelled invoice. */
  outstanding:          number;
  /** The part of `outstanding` whose due date has passed (due today is not overdue). */
  overdue:              number;
  openInvoiceCount:     number;
  overdueInvoiceCount:  number;
  totalBilled:          number;
  totalCollected:       number;
  /** Of the money that has come due, the share collected so far (0–1).
   *  null when nothing has come due yet. */
  collectionRate:       number | null;
  /** Of the money that has come due, the share collected by its due date
   *  (1-day grace). null when nothing has come due yet. */
  onTimeRate:           number | null;
  /** Amount-weighted average days between due date and payment. Negative
   *  means paid early. null when no payments yet. */
  avgPaymentDelayDays:  number | null;
}

export interface ClientCollectionMetrics extends CollectionMetrics {
  clientId:      string | null;
  clientName:    string;
  invoiceCount:  number;
  /** This client's share of the organization's overdue balance (0–1). */
  overdueShare:  number;
  lastPaymentAt: string | null;
}

export interface MonthlyRevenuePoint {
  month:     string;   // "YYYY-MM"
  invoiced:  number;   // by issue date
  collected: number;   // by payment date
}

export interface QuarterlyRevenuePoint {
  quarter:   string;   // "2026-Q4"
  invoiced:  number;
  collected: number;
}

/** How well the money that fell due in a month has been collected. */
export interface CollectionRatePoint {
  month:           string;          // "YYYY-MM", by due date
  dueAmount:       number;          // billed on invoices that fell due this month (and are past due)
  collected:       number;          // collected on those invoices so far
  collectedOnTime: number;          // collected by due date + 1 day grace
  collectionRate:  number | null;   // null when nothing fell due
  onTimeRate:      number | null;
}

/* ── Overview stat cards (shape kept for the existing dashboard) ───────── */
export interface RevenueOverview {
  totalRevenue:       number;   // all money ever collected
  collectedThisMonth: number;   // payments received this calendar month
  pendingRevenue:     number;   // outstanding
  overdueRevenue:     number;   // overdue
  growthPercent:      number;   // collections, last 30 days vs the 30 before (0 when no prior data)
  currency:           string;
}

export type PendingStatus = "overdue" | "due_today" | "upcoming";

export interface PendingPayment {
  invoiceId:     string;
  invoiceNumber: string;
  clientName:    string;
  amount:        number;        // balance still due, reporting currency
  currency:      string;
  dueDate:       string;        // YYYY-MM-DD
  daysOverdue:   number;        // negative = days until due
  status:        PendingStatus;
}

export interface TrendPoint {
  date:      string;   // YYYY-MM-DD
  collected: number;
  invoiced:  number;
}

export interface TopClient {
  clientId:     string;
  clientName:   string;
  totalBilled:  number;
  totalPaid:    number;
  invoiceCount: number;
  currency:     string;
  paymentRate:  number;          // 0–1 (collection rate)
}

export type InsightType = "warning" | "celebration" | "opportunity" | "info";

export interface Insight {
  id:        string;
  type:      InsightType;
  title:     string;
  body:      string;
  metric:    string;
  createdAt: string;
  /** true when the wording came from the AI model (numbers are still
   *  verified against the computed facts). false = template wording. */
  aiWritten?: boolean;
}

export interface CashFlowAnalytics {
  currency:  string;
  computedAt: string;
  overall:   CollectionMetrics;
  clients:   ClientCollectionMetrics[];   // most overdue first
  monthly:   MonthlyRevenuePoint[];       // last 12 months, oldest first
  quarterly: QuarterlyRevenuePoint[];     // last 8 quarters, oldest first
  collectionByMonth: CollectionRatePoint[]; // last 12 months, oldest first
  trend:     TrendPoint[];                // last 30 days, oldest first
  collectedThisMonth: number;
  collectedLast30Days: number;
  collectedPrevious30Days: number;
  /** Currencies billed in; >1 means amounts were converted with the app's static rates. */
  currencies: string[];
  /** Sent (non-draft, non-cancelled) invoices. 0 + no schedules = a new account. */
  invoiceCount: number;
  activeScheduleCount: number;
}

/** GET /revenue/analytics */
export interface RevenueAnalytics {
  overview:   RevenueOverview;
  pending:    PendingPayment[];
  trend:      TrendPoint[];
  topClients: TopClient[];
  insights:   Insight[];
  /** 2–4 plain-language sentences narrating the dashboard. */
  summary:    string;
  cashFlow:   CashFlowAnalytics;
}
