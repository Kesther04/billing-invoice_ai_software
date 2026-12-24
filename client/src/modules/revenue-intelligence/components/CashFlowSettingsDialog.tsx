import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { isAxiosError } from "axios";
import { dashboardServices } from "../api";
import type { OrganizationForecast } from "../types";
import { CURRENCIES } from "../../../shared/utils/formatCurrency";

interface Props {
  dark: boolean;
  open: boolean;
  /** Pre-selects this currency for first-time setup. */
  defaultCurrency: string;
  onClose: () => void;
  onSaved: (forecast: OrganizationForecast) => void;
}

interface FormState {
  currency: string;
  currentBalance: string;
  monthlyExpenses: string;
  expenseDayOfMonth: string;   // "" = spread evenly
  minimumBuffer: string;
}

const toNumber = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(/,/g, "")));

export default function CashFlowSettingsDialog({ dark, open, defaultCurrency, onClose, onSaved }: Props) {
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    dashboardServices
      .fetchCashFlowSettings()
      .then((s) => {
        if (cancelled) return;
        setForm({
          currency: s?.currency ?? defaultCurrency,
          currentBalance: s ? String(s.currentBalance) : "",
          monthlyExpenses: s ? String(s.monthlyExpenses) : "",
          expenseDayOfMonth: s?.expenseDayOfMonth ? String(s.expenseDayOfMonth) : "",
          minimumBuffer: s ? String(s.minimumBuffer) : "0",
        });
      })
      .catch(() => {
        if (!cancelled) setError("Couldn't load your current settings.");
      });
    return () => { cancelled = true; };
  }, [open, defaultCurrency]);

  if (!open) return null;

  const set = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => (f ? { ...f, [key]: e.target.value } : f));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const currentBalance = toNumber(form.currentBalance);
    const monthlyExpenses = toNumber(form.monthlyExpenses);
    const minimumBuffer = form.minimumBuffer.trim() === "" ? 0 : toNumber(form.minimumBuffer);
    if (!Number.isFinite(currentBalance)) return setError("Enter your current bank balance.");
    if (!Number.isFinite(monthlyExpenses) || monthlyExpenses < 0) return setError("Enter your monthly expenses (0 or more).");
    if (!Number.isFinite(minimumBuffer) || minimumBuffer < 0) return setError("The safety buffer must be 0 or more.");

    setSaving(true);
    setError(null);
    try {
      const result = await dashboardServices.saveCashFlowSettings({
        currency: form.currency,
        currentBalance,
        monthlyExpenses,
        expenseDayOfMonth: form.expenseDayOfMonth ? Number(form.expenseDayOfMonth) : null,
        minimumBuffer,
        // The balance the user types is "today's" balance.
        balanceAsOf: new Date().toISOString(),
      });
      onSaved(result.forecast);
      onClose();
    } catch (err) {
      setError(isAxiosError(err) ? err.response?.data?.message ?? "Couldn't save settings." : "Couldn't save settings.");
    } finally {
      setSaving(false);
    }
  };

  const input = `w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500/40 ${
    dark ? "bg-slate-900 border-slate-700 text-slate-100" : "bg-white border-slate-200 text-slate-800"
  }`;
  const label = `block text-xs font-medium mb-1 ${dark ? "text-slate-300" : "text-slate-600"}`;
  const hint = `text-[11px] mt-1 ${dark ? "text-slate-500" : "text-slate-400"}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cashflow-settings-title"
        className={`w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border p-5 sm:p-6 ${dark ? "bg-[#0f1117] border-slate-800" : "bg-white border-slate-200"}`}
      >
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 id="cashflow-settings-title" className={`text-base font-semibold ${dark ? "text-slate-100" : "text-slate-900"}`}>Cash flow settings</h2>
            <p className={`text-xs mt-0.5 ${dark ? "text-slate-500" : "text-slate-400"}`}>Used to warn you before cash runs short.</p>
          </div>
          <button onClick={onClose} aria-label="Close" className={dark ? "text-slate-500 hover:text-slate-300" : "text-slate-400 hover:text-slate-700"}>
            <X className="h-5 w-5" />
          </button>
        </div>

        {!form ? (
          <p className={`text-sm py-8 text-center ${dark ? "text-slate-500" : "text-slate-400"}`}>{error ?? "Loading…"}</p>
        ) : (
          <form onSubmit={submit} className="space-y-3.5">
            <div>
              <label className={label} htmlFor="cf-currency">Currency</label>
              <select id="cf-currency" className={input} value={form.currency} onChange={set("currency")}>
                {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.label}</option>)}
              </select>
              <p className={hint}>Your dashboard totals are reported in this currency.</p>
            </div>
            <div>
              <label className={label} htmlFor="cf-balance">Bank balance today</label>
              <input id="cf-balance" className={input} inputMode="decimal" value={form.currentBalance} onChange={set("currentBalance")} placeholder="e.g. 1500000" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={label} htmlFor="cf-expenses">Monthly expenses</label>
                <input id="cf-expenses" className={input} inputMode="decimal" value={form.monthlyExpenses} onChange={set("monthlyExpenses")} placeholder="Rent, salaries, tools…" />
              </div>
              <div>
                <label className={label} htmlFor="cf-day">Paid on</label>
                <select id="cf-day" className={input} value={form.expenseDayOfMonth} onChange={set("expenseDayOfMonth")}>
                  <option value="">Spread across the month</option>
                  {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>Day {d} of each month</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className={label} htmlFor="cf-buffer">Safety buffer</label>
              <input id="cf-buffer" className={input} inputMode="decimal" value={form.minimumBuffer} onChange={set("minimumBuffer")} />
              <p className={hint}>You'll be warned before your balance drops below this.</p>
            </div>

            {error && <p className="text-xs text-red-500">{error}</p>}

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={onClose} className={`px-3.5 py-2 rounded-xl text-xs font-medium border ${dark ? "border-slate-700 text-slate-300" : "border-slate-200 text-slate-600"}`}>
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-b from-emerald-500 to-teal-600 disabled:opacity-60">
                {saving ? "Saving…" : "Save and recalculate"}
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
