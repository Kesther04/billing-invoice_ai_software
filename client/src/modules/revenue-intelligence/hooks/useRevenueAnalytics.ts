import { useCallback, useEffect, useState } from "react";
import { isAxiosError } from "axios";
import type { OrganizationForecast, RevenueAnalytics } from "../types";
import { dashboardServices } from "../api";
import { useAuth } from "../../auth/context/AuthContext";

function errorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) return err.response?.data?.message ?? fallback;
  return fallback;
}

/**
 * Dashboard analytics + cash flow forecast.
 *
 * No mock fallback: this is cash flow data, so a failed request shows an
 * error, never invented numbers. The forecast loads alongside; if only the
 * forecast fails, analytics still render.
 */
export function useRevenueAnalytics() {
  const { loading: authLoading, accessToken } = useAuth();

  const [data, setData] = useState<RevenueAnalytics | null>(null);
  const [forecast, setForecast] = useState<OrganizationForecast | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forecastError, setForecastError] = useState<string | null>(null);

  const load = useCallback(async (options: { refreshForecast?: boolean } = {}) => {
    setLoading(true);
    setError(null);
    setForecastError(null);

    const [analytics, fc] = await Promise.allSettled([
      dashboardServices.fetchRevenueAnalytics(),
      options.refreshForecast ? dashboardServices.refreshForecast() : dashboardServices.fetchForecast(),
    ]);

    if (analytics.status === "fulfilled") setData(analytics.value);
    else setError(errorMessage(analytics.reason, "Failed to load analytics"));

    if (fc.status === "fulfilled") setForecast(fc.value);
    else setForecastError(errorMessage(fc.reason, "Failed to load the cash flow forecast"));

    setLoading(false);
  }, []);

  useEffect(() => {
    // Wait until AuthProvider finishes restoring the session
    if (authLoading) return;
    if (!accessToken) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- nothing to fetch when signed out
      setLoading(false);
      return;
    }
    void load();
  }, [authLoading, accessToken, load]);

  return {
    data,
    forecast,
    loading,
    error,
    forecastError,
    /** Reload everything and recompute the forecast. */
    refresh: () => load({ refreshForecast: true }),
    /** Swap in a forecast the server just returned (e.g. after saving settings). */
    setForecast,
    reloadAnalytics: () => load(),
  };
}
