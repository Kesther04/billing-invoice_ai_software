import { useState } from "react";
import type { CashFlowAnalytics } from "../types";
import { formatConverted } from "../../../shared/utils/formatCurrency";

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


export default function CollectionMetricsCard({ dark, cashFlow, displayCurrency }: Props) {
  const [showAll, setShowAll] = useState(false);
  const fmt = (n: number) => formatConverted(n, cashFlow.currency, displayCurrency);
  const o = cashFlow.overall;

  const cardBg = dark ? "bg-[#0f1117] border-slate-800" : "bg-white border-slate-200";
  const muted = dark ? "text-slate-500" : "text-slate-400";
  const strong = dark ? "text-slate-200" : "text-slate-800";
  const rowBorder = dark ? "border-slate-800" : "border-slate-100";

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
