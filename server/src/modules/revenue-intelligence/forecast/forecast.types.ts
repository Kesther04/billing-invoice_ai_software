// server/src/modules/revenue-intelligence/forecast/forecast.types.ts
export interface ForecastBreakdown {
  recurring:       number;
  pendingInvoices: number;
  trailingAverage: number;
}

export interface OrganizationForecast {
  organizationId: string;
  currency:       string;
  computedAt:     string;
  horizon30:      number;
  horizon60:      number;
  horizon90:      number;
  breakdown30:    ForecastBreakdown;
}