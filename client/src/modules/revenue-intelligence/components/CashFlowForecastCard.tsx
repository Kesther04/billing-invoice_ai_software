import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { CalendarClock, ChevronDown, Repeat } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CollectionForecast } from "../types";
import { convertAmount, formatConverted, formatCurrency } from "../../../shared/utils/formatCurrency";

interface Props {
  dark: boolean;
  forecast: CollectionForecast;
  displayCurrency: string;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });

export default function CashFlowForecastCard({ dark, forecast, displayCurrency }: Props) {
  const [days, setDays] = useState(14);
  const [showAssumptions, setShowAssumptions] = useState(false);
  const fmt = (n: number) => formatConverted(n, forecast.currency, displayCurrency);

  const win = forecast.windows.find((w) => w.days === days) ?? forecast.windows[0];

  // Running total of expected cash, for the chart.
  const chart = useMemo(() => {
    const slice = forecast.daily.slice(0, days + 1);
    const totals = slice.reduce<number[]>((acc, d) => [...acc, (acc[acc.length - 1] ?? 0) + d.expected], []);
    return slice.map((d, i) => ({
      date: shortDate(d.date),
      total: convertAmount(totals[i], forecast.currency, displayCurrency),
    }));
  }, [forecast, days, displayCurrency]);

  const soon = forecast.items
    .filter((i) => i.likelyDate !== null)
    .sort((a, b) => (a.likelyDate! < b.likelyDate! ? -1 : 1))
    .slice(0, 6);

  const cardBg = dark ? "bg-[#0f1117] border-slate-800" : "bg-white border-slate-200";
  const muted = dark ? "text-slate-500" : "text-slate-400";
  const strong = dark ? "text-slate-200" : "text-slate-800";

  if (!win) return null;

  if (forecast.items.length === 0) {
    return (
      <div className={`rounded-2xl border p-5 sm:p-6 ${cardBg}`}>
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-gradient-to-b from-sky-500/20 to-sky-500/5">
            <CalendarClock className="h-4 w-4 text-sky-500" />
          </div>
          <div>
            <h3 className={`text-sm font-semibold ${strong}`}>Expected collections</h3>
            <p className={`text-xs ${muted}`}>No unpaid invoices or recurring schedules, so nothing is expected yet. Send an invoice or set up a recurring one to see your forecast.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`rounded-2xl border p-5 sm:p-6 ${cardBg}`}>
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-gradient-to-b from-sky-500/20 to-sky-500/5">
            <CalendarClock className="h-4 w-4 text-sky-500" />
          </div>
          <div>
            <h3 className={`text-sm font-semibold ${strong}`}>Expected collections</h3>
            <p className={`text-xs ${muted}`}>Based on how each client has paid before</p>
          </div>
        </div>
        <div className={`flex rounded-xl p-0.5 self-start ${dark ? "bg-slate-800" : "bg-slate-100"}`}>
          {forecast.windows.map((w) => (
            <button
              key={w.days}
              onClick={() => setDays(w.days)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                w.days === days
                  ? dark ? "bg-slate-700 text-white" : "bg-white text-slate-900 shadow-sm"
                  : muted
              }`}
            >
              {w.days}d
            </button>
          ))}
        </div>
      </div>

      <motion.div key={days} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <p className={`text-2xl sm:text-3xl font-bold tracking-tight ${strong}`}>{fmt(win.expected)}</p>
        <p className={`text-sm mt-1 ${dark ? "text-slate-400" : "text-slate-600"}`}>
          likely to arrive in the next {win.days} days
        </p>
        <div className={`flex flex-wrap gap-x-5 gap-y-1 mt-3 text-xs ${muted}`}>
          <span>If everyone pays on time: <b className={strong}>{fmt(win.ifAllOnTime)}</b></span>
          <span>From open invoices: <b className={strong}>{fmt(win.fromInvoices)}</b></span>
          {win.fromRecurring > 0 && (
            <span className="inline-flex items-center gap-1"><Repeat className="h-3 w-3" /> Recurring: <b className={strong}>{fmt(win.fromRecurring)}</b></span>
          )}
          {forecast.atRisk > 0 && (
            <span>Overdue money unlikely to be collected: <b className="text-red-500">{fmt(forecast.atRisk)}</b></span>
          )}
        </div>
      </motion.div>

      {win.ifAllOnTime > 0 && (
        <div className="h-36 mt-4 -mx-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chart} margin={{ top: 5, right: 8, left: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="forecastFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: dark ? "#64748b" : "#94a3b8" }} axisLine={false} tickLine={false} minTickGap={24} />
              <YAxis hide />
              <Tooltip
                formatter={(v) => [formatCurrency(Number(v), displayCurrency), "Expected by then"]}
                contentStyle={{ fontSize: 12, borderRadius: 12, background: dark ? "#0f172a" : "#fff", border: `1px solid ${dark ? "#334155" : "#e2e8f0"}` }}
              />
              <Area type="stepAfter" dataKey="total" stroke="#0ea5e9" strokeWidth={2} fill="url(#forecastFill)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      {soon.length > 0 && (
        <div className="mt-4">
          <p className={`text-xs font-semibold mb-2 ${strong}`}>Likely to arrive soonest</p>
          <div className="space-y-1.5">
            {soon.map((i) => (
              <div key={`${i.kind}-${i.id}-${i.dueDate}`} className="flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className={`truncate font-medium ${dark ? "text-slate-300" : "text-slate-700"}`}>
                    {i.clientName}
                    <span className={`font-normal ${muted}`}> · {i.kind === "recurring" ? "next recurring invoice" : i.invoiceNumber}</span>
                  </p>
                  <p className={muted}>
                    around {shortDate(i.likelyDate!)} · {pct(i.probabilityWithin30)} chance within 30 days
                    {i.daysOverdue > 0 && <span className="text-red-500"> · {i.daysOverdue}d overdue</span>}
                  </p>
                </div>
                <span className={`shrink-0 font-semibold ${strong}`}>{fmt(i.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <button
        onClick={() => setShowAssumptions((s) => !s)}
        className={`mt-4 inline-flex items-center gap-1 text-xs ${muted} hover:underline`}
      >
        How this is calculated
        <ChevronDown className={`h-3 w-3 transition-transform ${showAssumptions ? "rotate-180" : ""}`} />
      </button>
      {showAssumptions && (
        <ul className={`mt-2 space-y-1 text-xs list-disc pl-4 ${dark ? "text-slate-400" : "text-slate-500"}`}>
          {forecast.assumptions.map((a) => <li key={a}>{a}</li>)}
        </ul>
      )}
    </div>
  );
}
