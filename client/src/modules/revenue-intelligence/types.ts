export interface RevenueOverview {
  totalRevenue: number;
  pendingRevenue: number;
  overdueRevenue: number;
  collectedThisMonth: number;
  growthPercent: number;
  currency: string;
}

export interface RevenueDataPoint {
  date: string;      // "YYYY-MM-DD"
  collected: number;
  invoiced: number;
}

export interface PendingPayment {
  invoiceId: string;
  invoiceNumber: string;
  clientName: string;
  amount: number;
  currency: string;
  dueDate: string;
  daysOverdue: number; // negative = days until due
  status: "upcoming" | "due_today" | "overdue";
}

export interface TopClient {
  clientId: string;
  clientName: string;
  totalBilled: number;
  totalPaid: number;
  invoiceCount: number;
  currency: string;
  paymentRate: number; // 0-1
}

export interface AIInsight {
  id: string;
  type: "warning" | "opportunity" | "info" | "celebration";
  title: string;
  body: string;
  metric?: string;
  createdAt: string;
  /** true = wording from the AI model (numbers verified server-side). */
  aiWritten?: boolean;
}

export interface RevenueAnalytics {
  overview: RevenueOverview;
  trend: RevenueDataPoint[];
  pending: PendingPayment[];
  topClients: TopClient[];
  insights: AIInsight[];
  /** 2-4 plain-language sentences narrating the dashboard. */
  summary: string;
  cashFlow: CashFlowAnalytics;
}

/* ── Cash flow analytics (all money in `currency`) ─────────────────────── */
export interface CollectionMetrics {
  outstanding: number;
  overdue: number;
  openInvoiceCount: number;
  overdueInvoiceCount: number;
  totalBilled: number;
  totalCollected: number;
  collectionRate: number | null;      // 0-1, of money that has come due
  onTimeRate: number | null;          // 0-1
  avgPaymentDelayDays: number | null; // negative = early
}

export interface ClientCollectionMetrics extends CollectionMetrics {
  clientId: string | null;
  clientName: string;
  invoiceCount: number;
  overdueShare: number;               // 0-1
  lastPaymentAt: string | null;
}

export interface MonthlyRevenuePoint {
  month: string;                      // "YYYY-MM"
  invoiced: number;
  collected: number;
}

export interface QuarterlyRevenuePoint {
  quarter: string;                    // "2026-Q4"
  invoiced: number;
  collected: number;
}

export interface CollectionRatePoint {
  month: string;                      // "YYYY-MM", by due date
  dueAmount: number;
  collected: number;
  collectedOnTime: number;
  collectionRate: number | null;      // null = nothing fell due
  onTimeRate: number | null;
}

export interface CashFlowAnalytics {
  currency: string;
  computedAt: string;
  overall: CollectionMetrics;
  clients: ClientCollectionMetrics[];
  monthly: MonthlyRevenuePoint[];     // last 12 months
  quarterly: QuarterlyRevenuePoint[]; // last 8 quarters
  collectionByMonth: CollectionRatePoint[];
  trend: RevenueDataPoint[];
  collectedThisMonth: number;
  collectedLast30Days: number;
  collectedPrevious30Days: number;
  currencies: string[];
  invoiceCount: number;
  activeScheduleCount: number;
}

/* ── Forecast + cash shortage ──────────────────────────────────────────── */
export interface ForecastWindow {
  days: number;
  expected: number;
  fromInvoices: number;
  fromRecurring: number;
  ifAllOnTime: number;
  headline: string;
}

export interface ForecastItem {
  kind: "invoice" | "recurring";
  id: string;
  invoiceNumber: string | null;
  clientName: string;
  amount: number;
  dueDate: string;
  daysOverdue: number;
  collectibility: number;
  likelyDate: string | null;
  probabilityWithin14: number;
  probabilityWithin30: number;
  delaySource: "client" | "organization" | "default";
}

export interface CollectionForecast {
  currency: string;
  asOf: string;
  horizonDays: number;
  windows: ForecastWindow[];
  daily: { date: string; expected: number }[];
  items: ForecastItem[];
  atRisk: number;
  beyondHorizon: number;
  assumptions: string[];
}

export type CashShortageStatus = "not_configured" | "ok" | "shortage" | "already_below";

export interface CashShortage {
  status: CashShortageStatus;
  currency: string;
  horizonDays: number;
  openingBalance: number | null;
  minimumBuffer: number;
  shortageDate: string | null;
  daysUntilShortage: number | null;
  lowestBalance: number | null;
  lowestBalanceDate: string | null;
  shortfall: number;
  totalInflows: number;
  totalOutflows: number;
  balanceIsStale: boolean;
  message: string;
  series: { date: string; inflow: number; outflow: number; balance: number }[];
}

export interface OrganizationForecast {
  organizationId: string;
  currency: string;
  computedAt: string;
  forecast: CollectionForecast;
  cashShortage: CashShortage;
}

export interface CashFlowSettings {
  currency: string;
  currentBalance: number;
  balanceAsOf: string;
  monthlyExpenses: number;
  expenseDayOfMonth: number | null;
  minimumBuffer: number;
}

export type CashFlowSettingsInput = Omit<CashFlowSettings, "balanceAsOf"> & { balanceAsOf?: string };