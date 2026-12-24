import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CashFlowAnalytics } from "../types";
import { convertAmount, formatConverted, formatCurrency } from "../../../shared/utils/formatCurrency";

interface Props {
  dark: boolean;
  cashFlow: CashFlowAnalytics;
  displayCurrency: string;
}

const pct = (n: number | null) => (n === null ? "—" : `${Math.round(n * 100)}%`);

function delayText(days: number | null): string {
  if (days === null) return "—";
  const d = Math.abs(days);
  if (d < 0.5) return "On the day";
  return `${d.toFixed(d < 10 ? 1 : 0)}d ${days < 0 ? "early" : "late"}`;
}

const monthLabel = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, { month: "short", timeZone: "UTC" });

export default function CollectionMetricsCard({ dark, cashFlow, displayCurrency }: Props) {
  const [showAll, setShowAll] = useState(false);
  const fmt = (n: number) => formatConverted(n, cashFlow.currency, displayCurrency);
  const o = cashFlow.overall;

  const cardBg = dark ? "bg-[#0f1117] border-slate-800" : "bg-white border-slate-200";
  const muted = dark ? "text-slate-500" : "text-slate-400";
  const strong = dark ? "text-slate-200" : "text-slate-800";
  const rowBorder = dark ? "border-slate-800" : "border-slate-100";

  const monthly = cashFlow.monthly.map((m) => ({
    month: monthLabel(m.month),
    Invoiced: convertAmount(m.invoiced, cashFlow.currency, displayCurrency),
    Collected: convertAmount(m.collected, cashFlow.currency, displayCurrency),
  }));
  const clients = showAll ? cashFlow.clients : cashFlow.clients.slice(0, 6);

  const tile = (label: string, value: string, sub: string, tone = strong) => (
    <div className={`rounded-xl p-3 ${dark ? "bg-slate-900/60" : "bg-slate-50"}`}>
      <p className={`text-[11px] uppercase tracking-wide ${muted}`}>{label}</p>
      <p className={`text-lg font-bold ${tone}`}>{value}</p>
      <p className={`text-[11px] ${muted}`}>{sub}</p>
    </div>
  );

  return (
    <div className={`rounded-2xl border p-5 sm:p-6 ${cardBg}`}>
      <h3 className={`text-sm font-semibold ${strong}`}>Collections</h3>
      <p className={`text-xs mb-4 ${muted}`}>How quickly and reliably you get paid</p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tile("Collection rate", pct(o.collectionRate), "of money that has come due")}
        {tile("Paid on time", pct(o.onTimeRate), "by the due date (1 day grace)")}
        {tile("Avg payment delay", delayText(o.avgPaymentDelayDays), "vs. due date, by amount",
          (o.avgPaymentDelayDays ?? 0) > 7 ? "text-amber-500" : strong)}
        {tile("Overdue", fmt(o.overdue), `${o.overdueInvoiceCount} of ${o.openInvoiceCount} open invoices`,
          o.overdue > 0 ? "text-red-500" : strong)}
      </div>

      <p className={`text-xs font-semibold mt-6 mb-2 ${strong}`}>Monthly revenue</p>
      <div className="h-52 -mx-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={monthly} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={dark ? "#1e293b" : "#f1f5f9"} />
            <XAxis dataKey="month" tick={{ fontSize: 10, fill: dark ? "#64748b" : "#94a3b8" }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fontSize: 10, fill: dark ? "#64748b" : "#94a3b8" }}
              axisLine={false}
              tickLine={false}
              width={56}
              tickFormatter={(v) => formatCurrency(Number(v), displayCurrency, { notation: "compact", maximumFractionDigits: 1 })}
            />
            <Tooltip
              formatter={(v, name) => [formatCurrency(Number(v), displayCurrency), name]}
              contentStyle={{ fontSize: 12, borderRadius: 12, background: dark ? "#0f172a" : "#fff", border: `1px solid ${dark ? "#334155" : "#e2e8f0"}` }}
              cursor={{ fill: dark ? "#1e293b55" : "#f1f5f9" }}
            />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="Invoiced" fill={dark ? "#475569" : "#cbd5e1"} radius={[4, 4, 0, 0]} />
            <Bar dataKey="Collected" fill="#10b981" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {cashFlow.clients.length > 0 && (
        <>
          <p className={`text-xs font-semibold mt-6 mb-2 ${strong}`}>By client</p>
          <div className="overflow-x-auto -mx-1">
            <table className="w-full text-xs min-w-[560px]">
              <thead>
                <tr className={`text-left ${muted}`}>
                  <th className="font-medium py-2 px-1">Client</th>
                  <th className="font-medium py-2 px-1 text-right">Outstanding</th>
                  <th className="font-medium py-2 px-1 text-right">Overdue</th>
                  <th className="font-medium py-2 px-1 text-right">Share of overdue</th>
                  <th className="font-medium py-2 px-1 text-right">Collection rate</th>
                  <th className="font-medium py-2 px-1 text-right">Avg delay</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => (
                  <tr key={c.clientId ?? c.clientName} className={`border-t ${rowBorder}`}>
                    <td className={`py-2 px-1 font-medium ${strong}`}>
                      {c.clientName}
                      <span className={`block font-normal ${muted}`}>{c.invoiceCount} {c.invoiceCount === 1 ? "invoice" : "invoices"}</span>
                    </td>
                    <td className={`py-2 px-1 text-right ${strong}`}>{fmt(c.outstanding)}</td>
                    <td className={`py-2 px-1 text-right ${c.overdue > 0 ? "text-red-500 font-semibold" : muted}`}>{fmt(c.overdue)}</td>
                    <td className={`py-2 px-1 text-right ${c.overdueShare >= 0.3 ? "text-amber-500 font-semibold" : muted}`}>{c.overdue > 0 ? pct(c.overdueShare) : "—"}</td>
                    <td className={`py-2 px-1 text-right ${strong}`}>{pct(c.collectionRate)}</td>
                    <td className={`py-2 px-1 text-right ${(c.avgPaymentDelayDays ?? 0) > 7 ? "text-amber-500" : strong}`}>{delayText(c.avgPaymentDelayDays)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {cashFlow.clients.length > 6 && (
            <button onClick={() => setShowAll((s) => !s)} className={`mt-2 text-xs ${muted} hover:underline`}>
              {showAll ? "Show fewer" : `Show all ${cashFlow.clients.length} clients`}
            </button>
          )}
        </>
      )}

      {cashFlow.currencies.length > 1 && (
        <p className={`text-[11px] mt-4 ${muted}`}>
          You bill in {cashFlow.currencies.join(", ")}. Totals are converted to {cashFlow.currency} at fixed rates.
        </p>
      )}
    </div>
  );
}
