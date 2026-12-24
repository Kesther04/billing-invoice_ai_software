// server/src/modules/revenue-intelligence/forecast/forecast.types.ts
//
// All money is in `currency` (the organization's reporting currency).
// Dates are UTC calendar days ("YYYY-MM-DD").

/** Where an invoice's payment-timing assumption came from. */
export type DelaySource = "client" | "organization" | "default";

export interface ForecastWindow {
  days:          number;
  /** Probability-weighted cash expected from today through today + `days`. */
  expected:      number;
  fromInvoices:  number;
  fromRecurring: number;
  /** What would arrive if every client paid exactly on the due date (and
   *  every overdue invoice were paid today). The ceiling, not a prediction. */
  ifAllOnTime:   number;
  /** e.g. "₦850,000 likely to arrive in the next 14 days" */
  headline:      string;
}

export interface ForecastItem {
  kind:            "invoice" | "recurring";
  /** Invoice id, or the recurring schedule id for a projected occurrence. */
  id:              string;
  invoiceNumber:   string | null;
  clientName:      string;
  amount:          number;            // balance still due
  dueDate:         string;
  daysOverdue:     number;            // negative = days until due
  /** Share of the amount we expect to collect at all (aging discount). */
  collectibility:  number;
  /** The day by which half of the expected money has arrived. null when it
   *  falls beyond the forecast horizon. */
  likelyDate:      string | null;
  probabilityWithin14: number;        // 0–1
  probabilityWithin30: number;        // 0–1
  delaySource:     DelaySource;
}

export interface ForecastDay {
  date:     string;
  expected: number;
}

export interface CollectionForecast {
  currency:     string;
  asOf:         string;
  horizonDays:  number;
  windows:      ForecastWindow[];      // 7, 14, 30, 60, 90
  daily:        ForecastDay[];         // today … today + horizonDays
  items:        ForecastItem[];        // earliest due first
  /** Overdue money we don't expect to see at all (1 − collectibility). */
  atRisk:       number;
  /** Expected money that lands after the horizon. */
  beyondHorizon: number;
  assumptions:  string[];
}

export type CashShortageStatus = "not_configured" | "ok" | "shortage" | "already_below";

export interface CashProjectionDay {
  date:    string;
  inflow:  number;
  outflow: number;
  balance: number;   // end of day
}

export interface CashShortage {
  status:             CashShortageStatus;
  currency:           string;
  horizonDays:        number;
  /** Balance at the start of today: entered balance + payments received
   *  since − expenses since. null when not configured. */
  openingBalance:     number | null;
  minimumBuffer:      number;
  /** First day the end-of-day balance drops below the buffer. */
  shortageDate:       string | null;
  daysUntilShortage:  number | null;
  lowestBalance:      number | null;
  lowestBalanceDate:  string | null;
  /** How far below the buffer the lowest point goes (0 when it never does). */
  shortfall:          number;
  totalInflows:       number;
  totalOutflows:      number;
  /** true when the entered balance is more than 30 days old. */
  balanceIsStale:     boolean;
  message:            string;
  series:             CashProjectionDay[];
}

/** Cached per organization and served by GET /revenue/forecast. */
export interface OrganizationForecast {
  organizationId: string;
  currency:       string;
  computedAt:     string;
  forecast:       CollectionForecast;
  cashShortage:   CashShortage;
}

export interface ForecastJobData {
  organizationId: string;
  reason:         string;
}
