import { motion } from "framer-motion";
import type { TopClient } from "../types";
import { formatConverted, DEFAULT_CURRENCY } from "../../../shared/utils/formatCurrency";

interface Props {
  dark: boolean;
  clients: TopClient[];
  /** Currency to display amounts in — each client's totalBilled is converted from its own currency. */
  displayCurrency?: string;
}

function Avatar({ name, dark }: { name: string; dark: boolean }) {
  const initials = name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const hue = (name.charCodeAt(0) * 37) % 360;
  return (
    <div
      className="h-8 w-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 shadow"
      style={{ background: `hsl(${hue}, 55%, ${dark ? "35%" : "45%"})` }}
    >
      {initials}
    </div>
  );
}

export default function TopClientsCard({ dark, clients, displayCurrency }: Props) {
  const cardBg = dark ? "bg-[#0f1117] border-slate-800" : "bg-white border-slate-200";
  const rowBorder = dark ? "border-slate-800" : "border-slate-100";
  const track = dark ? "bg-slate-800" : "bg-slate-100";

  const fmt = (n: number, currency: string = DEFAULT_CURRENCY) =>
    formatConverted(n, currency, displayCurrency ?? currency);

  return (
    <div className={`rounded-2xl border p-6 ${cardBg}`}>
      <h3 className={`text-sm font-semibold ${dark ? "text-slate-200" : "text-slate-800"}`}>Top Clients</h3>
      <p className={`text-xs mt-0.5 mb-4 ${dark ? "text-slate-500" : "text-slate-400"}`}>By amount billed · bar shows share collected</p>

      {clients.length === 0 && (
        <div className={`text-center py-8 rounded-xl border border-dashed ${dark ? "border-slate-800" : "border-slate-200"}`}>
          <p className={`text-sm font-medium ${dark ? "text-slate-300" : "text-slate-600"}`}>No clients billed yet</p>
          <p className={`text-xs mt-1 ${dark ? "text-slate-500" : "text-slate-400"}`}>Your biggest clients by amount billed will rank here.</p>
        </div>
      )}

      <div className="space-y-0">
        {clients.map((c, i) => (
          <motion.div
            key={c.clientId}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.07 }}
            className={`flex items-center gap-3 py-3 border-b last:border-b-0 ${rowBorder}`}
          >
            <div className="flex items-center gap-2 shrink-0">
              <span className={`text-xs w-4 text-right ${dark ? "text-slate-600" : "text-slate-300"}`}>{i + 1}</span>
              <Avatar name={c.clientName} dark={dark} />
            </div>
            <div className="flex-1 min-w-0">
              <p className={`text-xs font-semibold truncate ${dark ? "text-slate-300" : "text-slate-700"}`}>{c.clientName}</p>
              <div className="flex items-center gap-2 mt-1">
                <div className={`flex-1 h-1.5 rounded-full overflow-hidden ${track}`}>
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${c.paymentRate * 100}%` }}
                    transition={{ delay: i * 0.07 + 0.3, duration: 0.6, ease: "easeOut" }}
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
                  />
                </div>
                <span className={`text-xs shrink-0 ${dark ? "text-slate-500" : "text-slate-400"}`}>
                  {Math.round(c.paymentRate * 100)}%
                </span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className={`text-sm font-bold ${dark ? "text-slate-200" : "text-slate-800"}`}>{fmt(c.totalBilled, c.currency)}</p>
              <p className={`text-xs ${dark ? "text-slate-600" : "text-slate-400"}`}>{c.invoiceCount} {c.invoiceCount === 1 ? "invoice" : "invoices"}</p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}