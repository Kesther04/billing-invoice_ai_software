import { useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle, BarChart2, RefreshCw } from "lucide-react";
import { useTheme } from "../../../shared/themes/ThemeContext";
import { useCurrency } from "../../../shared/currency/currencyContext";
import CurrencySelect from "../../../shared/currency/currencySelect";
import { useRevenueAnalytics } from "../hooks/useRevenueAnalytics";
import RevenueOverviewCard from "../components/RevenueOverviewCard";
import RevenueTrendChart from "../components/RevenueTrendChart";
import CollectionRateChart from "../components/CollectionRateChart";
import PendingPaymentsCard from "../components/PendingPaymentsCard";
import TopClientsCard from "../components/TopClientsCard";
import AIInsightsSummary from "../components/AIInsightsSummary";
import CashShortageAlert from "../components/CashShortageAlert";
import CashFlowForecastCard from "../components/CashFlowForecastCard";
import CollectionMetricsCard from "../components/CollectionMetricsCard";
import CashFlowSettingsDialog from "../components/CashFlowSettingsDialog";
import WelcomeEmptyState from "../components/WelcomeEmptyState";
import { t } from "../../../shared/utils/themeClasses";
import { useAuth } from "../../auth/context/AuthContext";

function Skeleton({ dark, className = "" }: { dark: boolean; className?: string }) {
  return <div className={`rounded-2xl animate-pulse ${dark ? "bg-slate-800" : "bg-slate-100"} ${className}`} />;
}

/** Mirrors the real layout so nothing jumps when data arrives. */
function DashboardSkeleton({ dark }: { dark: boolean }) {
  return (
    <div className="space-y-4 sm:space-y-5" aria-busy="true" aria-label="Loading dashboard">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        {[...Array(4)].map((_, i) => <Skeleton key={i} dark={dark} className="h-28" />)}
      </div>
      <Skeleton dark={dark} className="h-40" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        <Skeleton dark={dark} className="h-80" />
        <Skeleton dark={dark} className="h-80" />
      </div>
      <Skeleton dark={dark} className="h-72" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        <Skeleton dark={dark} className="h-64" />
        <Skeleton dark={dark} className="h-64" />
      </div>
    </div>
  );
}

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

const fadeUp = (delay: number) => ({
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { delay },
});

export default function DashboardPage() {
  const { dark } = useTheme();
  const { user } = useAuth();
  const { currency, setCurrency } = useCurrency();
  const { data, forecast, loading, error, forecastError, refresh, setForecast, reloadAnalytics } = useRevenueAnalytics();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const firstName = user?.name?.split(" ")[0] ?? "there";
  const isNewAccount = !!data && data.cashFlow.invoiceCount === 0 && data.cashFlow.activeScheduleCount === 0;
  const source = data?.cashFlow.currency ?? currency;

  return (
    <div className={`min-h-screen transition-colors ${t.bg(dark)}`}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-6 sm:mb-8"
        >
          <div>
            <div className="flex items-center gap-2.5 mb-1.5">
              <div className="p-2 rounded-xl bg-gradient-to-b from-emerald-500 to-teal-600 shadow-lg shadow-emerald-600/25">
                <BarChart2 className="h-5 w-5 text-white" />
              </div>
              <h1 className={`text-xl sm:text-2xl font-bold tracking-tight ${dark ? "text-slate-100" : "text-slate-900"}`}>
                Revenue Intelligence
              </h1>
            </div>
            <p className={`text-sm ${dark ? "text-slate-500" : "text-slate-400"}`}>
              {greeting()}, {firstName}. Here's your revenue snapshot.
            </p>
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-2.5">
            <CurrencySelect value={currency} onChange={setCurrency} dark={dark} variant="pill" />
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={refresh}
              disabled={loading}
              className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-medium border transition-all shrink-0 ${dark ? "border-slate-700 text-slate-300 hover:border-slate-600" : "border-slate-200 text-slate-600 hover:border-slate-300"} ${loading ? "opacity-50" : ""}`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden xs:inline sm:inline">Refresh</span>
            </motion.button>
          </div>
        </motion.div>

        {error && !loading ? (
          /* Error: never fall back to invented numbers */
          <div className={`rounded-2xl border p-6 flex items-start gap-3 ${dark ? "border-red-500/30 bg-red-500/10" : "border-red-200 bg-red-50"}`} role="alert">
            <AlertCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className={`text-sm font-semibold ${dark ? "text-red-300" : "text-red-800"}`}>Couldn't load your revenue data</p>
              <p className={`text-xs mt-1 ${dark ? "text-red-400" : "text-red-700"}`}>{error}</p>
              <button onClick={refresh} className="mt-3 text-xs font-semibold text-red-600 hover:underline">Try again</button>
            </div>
          </div>
        ) : loading && !data ? (
          <DashboardSkeleton dark={dark} />
        ) : !data ? null : isNewAccount ? (
          /* New user: guidance instead of a wall of empty charts */
          <WelcomeEmptyState dark={dark} firstName={firstName} onSetUpCashFlow={() => setSettingsOpen(true)} />
        ) : (
          <div className={`space-y-4 sm:space-y-5 transition-opacity ${loading ? "opacity-60" : ""}`}>
            {/* 1. Urgent: cash shortage */}
            {forecast && (
              <CashShortageAlert dark={dark} shortage={forecast.cashShortage} displayCurrency={currency} onConfigure={() => setSettingsOpen(true)} />
            )}

            {/* 2. Headline numbers */}
            <RevenueOverviewCard dark={dark} overview={data.overview} displayCurrency={currency} />

            {/* 3. Narration */}
            <motion.div {...fadeUp(0.1)}>
              <AIInsightsSummary dark={dark} summary={data.summary} insights={data.insights} />
            </motion.div>

            {/* 4. Forward look + how well you collect */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-start">
              <motion.div {...fadeUp(0.15)}>
                {forecast ? (
                  <CashFlowForecastCard dark={dark} forecast={forecast.forecast} displayCurrency={currency} />
                ) : (
                  <div className={`rounded-2xl border p-6 text-xs ${dark ? "border-slate-800 bg-[#0f1117] text-amber-400" : "border-slate-200 bg-white text-amber-700"}`}>
                    {forecastError ?? "Forecast unavailable."}
                  </div>
                )}
              </motion.div>
              <motion.div {...fadeUp(0.2)}>
                <CollectionRateChart
                  dark={dark}
                  points={data.cashFlow.collectionByMonth}
                  overall={data.cashFlow.overall}
                  sourceCurrency={source}
                  displayCurrency={currency}
                />
              </motion.div>
            </div>

            {/* 5. Trend: daily / monthly / quarterly */}
            <motion.div {...fadeUp(0.25)}>
              <RevenueTrendChart
                dark={dark}
                daily={data.trend}
                monthly={data.cashFlow.monthly}
                quarterly={data.cashFlow.quarterly}
                sourceCurrency={data.overview.currency}
                displayCurrency={currency}
              />
            </motion.div>

            {/* 6. Who owes what */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              <motion.div {...fadeUp(0.3)}>
                <PendingPaymentsCard dark={dark} payments={data.pending} displayCurrency={currency} />
              </motion.div>
              <motion.div {...fadeUp(0.35)}>
                <TopClientsCard dark={dark} clients={data.topClients} displayCurrency={currency} />
              </motion.div>
            </div>

            {/* 7. Detail: rates, delay, per client */}
            <motion.div {...fadeUp(0.4)}>
              <CollectionMetricsCard dark={dark} cashFlow={data.cashFlow} displayCurrency={currency} />
            </motion.div>
          </div>
        )}
      </div>

      <CashFlowSettingsDialog
        dark={dark}
        open={settingsOpen}
        defaultCurrency={source}
        onClose={() => setSettingsOpen(false)}
        onSaved={(fc) => {
          setForecast(fc);
          // The reporting currency may have changed: reload the analytics too.
          void reloadAnalytics();
        }}
      />
    </div>
  );
}
