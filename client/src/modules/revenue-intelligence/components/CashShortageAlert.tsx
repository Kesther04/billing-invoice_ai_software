import { motion } from "framer-motion";
import { AlertOctagon, AlertTriangle, CheckCircle2, Settings2, Wallet } from "lucide-react";
import type { CashShortage } from "../types";
import { formatConverted } from "../../../shared/utils/formatCurrency";

interface Props {
  dark: boolean;
  shortage: CashShortage;
  displayCurrency: string;
  onConfigure: () => void;
}

function formatDay(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, {
    weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  });
}

export default function CashShortageAlert({ dark, shortage, displayCurrency, onConfigure }: Props) {
  const fmt = (n: number) => formatConverted(n, shortage.currency, displayCurrency);

  if (shortage.status === "not_configured") {
    return (
      <div className={`rounded-2xl border border-dashed p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 ${dark ? "border-slate-700 bg-[#0f1117]" : "border-slate-300 bg-white"}`}>
        <div className="p-2 rounded-xl bg-sky-500/10 self-start sm:self-auto">
          <Wallet className="h-5 w-5 text-sky-500" />
        </div>
        <div className="flex-1">
          <p className={`text-sm font-semibold ${dark ? "text-slate-200" : "text-slate-800"}`}>Get cash shortage warnings</p>
          <p className={`text-xs mt-0.5 ${dark ? "text-slate-500" : "text-slate-500"}`}>{shortage.message}</p>
        </div>
        <button
          onClick={onConfigure}
          className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-b from-emerald-500 to-teal-600 shadow shadow-emerald-600/25"
        >
          Set up
        </button>
      </div>
    );
  }

  const danger = shortage.status === "shortage" || shortage.status === "already_below";
  const urgent = shortage.status === "already_below" || (shortage.daysUntilShortage ?? 99) <= 14;
  const Icon = !danger ? CheckCircle2 : urgent ? AlertOctagon : AlertTriangle;
  const tone = !danger
    ? { box: dark ? "bg-emerald-500/5 border-emerald-500/20" : "bg-emerald-50 border-emerald-200", icon: "text-emerald-500", title: dark ? "text-emerald-300" : "text-emerald-800" }
    : urgent
      ? { box: dark ? "bg-red-500/10 border-red-500/30" : "bg-red-50 border-red-200", icon: "text-red-500", title: dark ? "text-red-300" : "text-red-800" }
      : { box: dark ? "bg-amber-500/10 border-amber-500/30" : "bg-amber-50 border-amber-200", icon: "text-amber-500", title: dark ? "text-amber-300" : "text-amber-800" };

  const title = shortage.status === "already_below"
    ? "Cash is below your safety buffer"
    : shortage.status === "shortage" && shortage.shortageDate
      ? `Cash shortage expected ${formatDay(shortage.shortageDate)}`
      : `No cash shortage expected in the next ${shortage.horizonDays} days`;

  const stat = (label: string, value: string, highlight = false) => (
    <div>
      <p className={`text-[11px] uppercase tracking-wide ${dark ? "text-slate-500" : "text-slate-400"}`}>{label}</p>
      <p className={`text-sm font-bold ${highlight ? tone.title : dark ? "text-slate-200" : "text-slate-800"}`}>{value}</p>
    </div>
  );

  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className={`rounded-2xl border p-4 sm:p-5 ${tone.box}`} role={danger ? "alert" : "status"}>
      <div className="flex items-start gap-3">
        <Icon className={`h-5 w-5 mt-0.5 shrink-0 ${tone.icon}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <p className={`text-sm font-semibold ${tone.title}`}>
              {title}
              {danger && shortage.daysUntilShortage !== null && shortage.status === "shortage" && (
                <span className="font-normal"> · in {shortage.daysUntilShortage} {shortage.daysUntilShortage === 1 ? "day" : "days"}</span>
              )}
            </p>
            <button
              onClick={onConfigure}
              className={`shrink-0 inline-flex items-center gap-1 text-xs font-medium ${dark ? "text-slate-400 hover:text-slate-200" : "text-slate-500 hover:text-slate-800"}`}
            >
              <Settings2 className="h-3.5 w-3.5" /> Update balance
            </button>
          </div>
          <p className={`text-xs mt-1 leading-relaxed ${dark ? "text-slate-400" : "text-slate-600"}`}>{shortage.message}</p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
            {stat("Cash today", fmt(shortage.openingBalance ?? 0))}
            {stat("Lowest point", shortage.lowestBalance !== null ? fmt(shortage.lowestBalance) : "—", danger)}
            {stat("Lowest on", shortage.lowestBalanceDate ? formatDay(shortage.lowestBalanceDate) : "—")}
            {danger ? stat("Shortfall vs buffer", fmt(shortage.shortfall), true) : stat("Your buffer", fmt(shortage.minimumBuffer))}
          </div>

          {shortage.balanceIsStale && (
            <p className={`text-xs mt-3 ${dark ? "text-amber-400" : "text-amber-700"}`}>
              Your bank balance was entered over 30 days ago. Update it to keep this warning accurate.
            </p>
          )}
        </div>
      </div>
    </motion.div>
  );
}
