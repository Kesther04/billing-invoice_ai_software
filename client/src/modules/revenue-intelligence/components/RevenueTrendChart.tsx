import { useState } from "react";
import { motion } from "framer-motion";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { MonthlyRevenuePoint, QuarterlyRevenuePoint, RevenueDataPoint } from "../types";
import { convertAmount, formatCurrency, DEFAULT_CURRENCY } from "../../../shared/utils/formatCurrency";

interface Props {
  dark: boolean;
  /** Last 30 days, one point per day. */
  daily: RevenueDataPoint[];
  /** Last 12 months. */
  monthly: MonthlyRevenuePoint[];
  /** Last 8 quarters. */
  quarterly: QuarterlyRevenuePoint[];
  /** Currency the figures are recorded in (the reporting currency). */
  sourceCurrency?: string;
  /** Currency to display them in. */
  displayCurrency?: string;
}

type View = "daily" | "monthly" | "quarterly";

const VIEWS: { key: View; label: string; caption: string }[] = [
  { key: "daily",     label: "30 days",   caption: "Daily, last 30 days" },
  { key: "monthly",   label: "Monthly",   caption: "Last 12 months" },
  { key: "quarterly", label: "Quarterly", caption: "Last 8 quarters" },
];

interface TooltipEntry { name?: string; value?: number | string; color?: string }

function ChartTooltip({ active, payload, label, dark, currency }: {
  active?: boolean; payload?: TooltipEntry[]; label?: string; dark: boolean; currency: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className={`rounded-xl p-3 shadow-xl border text-xs ${dark ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"}`}>
      <p className={`font-semibold mb-2 ${dark ? "text-slate-300" : "text-slate-700"}`}>{label}</p>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 mb-1">
          <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
          <span className={dark ? "text-slate-400" : "text-slate-500"}>{p.name}:</span>
          <span className="font-medium" style={{ color: p.color }}>{formatCurrency(Number(p.value ?? 0), currency)}</span>
        </div>
      ))}
    </div>
  );
}

const monthLabel = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, { month: "short", year: "2-digit", timeZone: "UTC" });
const dayLabel = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
const quarterLabel = (q: string) => { const [y, n] = q.split("-"); return `${n} '${y.slice(2)}`; };

export default function RevenueTrendChart({ dark, daily, monthly, quarterly, sourceCurrency = DEFAULT_CURRENCY, displayCurrency }: Props) {
  const [view, setView] = useState<View>("monthly");
  const target = displayCurrency ?? sourceCurrency;
  const cv = (n: number) => convertAmount(n, sourceCurrency, target);
  const axisFmt = (n: number) => formatCurrency(n, target, { notation: "compact", maximumFractionDigits: 1 });

  const rows =
    view === "daily"
      ? daily.map((d) => ({ label: dayLabel(d.date), Invoiced: cv(d.invoiced), Collected: cv(d.collected) }))
      : view === "monthly"
        ? monthly.map((m) => ({ label: monthLabel(m.month), Invoiced: cv(m.invoiced), Collected: cv(m.collected) }))
        : quarterly.map((q) => ({ label: quarterLabel(q.quarter), Invoiced: cv(q.invoiced), Collected: cv(q.collected) }));

  const totals = rows.reduce((acc, r) => ({ inv: acc.inv + r.Invoiced, col: acc.col + r.Collected }), { inv: 0, col: 0 });
  const isEmpty = totals.inv === 0 && totals.col === 0;

  const cardBg = dark ? "bg-[#0f1117] border-slate-800" : "bg-white border-slate-200";
  const gridColor = dark ? "#1e2430" : "#f1f5f9";
  const axisColor = dark ? "#475569" : "#94a3b8";
  const muted = dark ? "text-slate-500" : "text-slate-400";
  const caption = VIEWS.find((v) => v.key === view)!.caption;

  return (
    <div className={`rounded-2xl border p-5 sm:p-6 ${cardBg}`}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div>
          <h3 className={`text-sm font-semibold ${dark ? "text-slate-200" : "text-slate-800"}`}>Revenue Trend</h3>
          <p className={`text-xs mt-0.5 ${muted}`}>
            Invoiced vs. collected · {caption}
            {!isEmpty && <> · {formatCurrency(totals.col, target)} collected of {formatCurrency(totals.inv, target)} invoiced</>}
          </p>
        </div>
        <div className={`flex items-center rounded-lg p-0.5 gap-0.5 self-start ${dark ? "bg-slate-900" : "bg-slate-100"}`}>
          {VIEWS.map((v) => (
            <button
              key={v.key}
              onClick={() => setView(v.key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                view === v.key
                  ? "bg-emerald-500 text-white shadow-sm"
                  : dark ? "text-slate-400 hover:text-slate-200" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {isEmpty ? (
        <div className={`h-[220px] flex flex-col items-center justify-center text-center rounded-xl border border-dashed ${dark ? "border-slate-800" : "border-slate-200"}`}>
          <p className={`text-sm font-medium ${dark ? "text-slate-300" : "text-slate-600"}`}>No revenue in this period yet</p>
          <p className={`text-xs mt-1 ${muted}`}>Sent invoices and payments will be charted here.</p>
        </div>
      ) : (
        <motion.div key={view} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }} style={{ height: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            {view === "daily" ? (
              <AreaChart data={rows} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradInvoiced" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#14b8a6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradCollected" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 10 }} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis tick={{ fill: axisColor, fontSize: 10 }} tickLine={false} axisLine={false} width={56} tickFormatter={axisFmt} />
                <Tooltip content={<ChartTooltip dark={dark} currency={target} />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area type="monotone" dataKey="Invoiced" stroke="#14b8a6" strokeWidth={2} fill="url(#gradInvoiced)" dot={false} />
                <Area type="monotone" dataKey="Collected" stroke="#10b981" strokeWidth={2} fill="url(#gradCollected)" dot={false} />
              </AreaChart>
            ) : (
              <BarChart data={rows} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 10 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fill: axisColor, fontSize: 10 }} tickLine={false} axisLine={false} width={56} tickFormatter={axisFmt} />
                <Tooltip content={<ChartTooltip dark={dark} currency={target} />} cursor={{ fill: dark ? "#1e293b55" : "#f1f5f9" }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Invoiced" fill={dark ? "#475569" : "#cbd5e1"} radius={[4, 4, 0, 0]} />
                <Bar dataKey="Collected" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </motion.div>
      )}
    </div>
  );
}
