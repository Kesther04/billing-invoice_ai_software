import { apiClient } from "../../shared/api/client";
import type {
  CashFlowSettings,
  CashFlowSettingsInput,
  OrganizationForecast,
  RevenueAnalytics,
} from "./types";

export const dashboardServices = {
  fetchRevenueAnalytics: async (): Promise<RevenueAnalytics> => {
    const response = await apiClient.get("/revenue/analytics");
    return response.data;
  },

  /** Expected collections + cash shortage check (cached server-side, ≤15 min old). */
  fetchForecast: async (): Promise<OrganizationForecast> => {
    const response = await apiClient.get("/revenue/forecast");
    return response.data;
  },

  /** Recompute now, bypassing the cache. */
  refreshForecast: async (): Promise<OrganizationForecast> => {
    const response = await apiClient.post("/revenue/forecast/refresh");
    return response.data;
  },

  fetchCashFlowSettings: async (): Promise<CashFlowSettings | null> => {
    const response = await apiClient.get("/revenue/cashflow/settings");
    return response.data.settings;
  },

  saveCashFlowSettings: async (
    input: CashFlowSettingsInput
  ): Promise<{ settings: CashFlowSettings; forecast: OrganizationForecast }> => {
    const response = await apiClient.put("/revenue/cashflow/settings", input);
    return response.data;
  },
};
