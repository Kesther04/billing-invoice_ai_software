import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, Repeat } from "lucide-react";
import { useTheme } from "../../../shared/themes/ThemeContext";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import ErrorBanner from "../../../shared/components/ErrorBanner";
import { useRecurringInvoices } from "../hooks/useRecurringInvoices";
import RecurringInvoiceForm from "../components/RecurringInvoiceForm";
import type { CreateRecurringInvoiceInput, RecurringInvoice, RecurringInvoiceStatus } from "../types";

const STATUS_CONFIG: Record<RecurringInvoiceStatus, { label: string; dot: string; dark: string; light: string }> = {
  active:    { label: "Active",    dot: "bg-emerald-500", dark: "bg-emerald-900/30 text-emerald-400", light: "bg-emerald-50 text-emerald-700" },
  paused:    { label: "Paused",    dot: "bg-amber-500",   dark: "bg-amber-900/30 text-amber-400",     light: "bg-amber-50 text-amber-700" },
  cancelled: { label: "Cancelled", dot: "bg-zinc-400",    dark: "bg-zinc-800 text-zinc-500",           light: "bg-zinc-100 text-zinc-500" },
  completed: { label: "Completed", dot: "bg-blue-500",    dark: "bg-blue-900/30 text-blue-400",        light: "bg-blue-50 text-blue-700" },
};

const FREQUENCY_UNIT: Record<string, string> = {
  weekly: "week",
  monthly: "month",
  quarterly: "quarter",
  yearly: "year",
};

function templateTotal(template: RecurringInvoice["template"]) {
  const subtotal = template.lineItems.reduce((sum, li) => sum + li.quantity * li.unitPrice, 0);
  const taxAmount = subtotal * (template.taxRate / 100);
  return Math.max(0, subtotal + taxAmount - (template.discountAmount || 0));
}

export default function RecurringInvoicesPage() {
  const { dark } = useTheme();
  const navigate = useNavigate();
  const {
    schedules,
    loading,
    error,
    createSchedule,
    updateSchedule,
    pauseSchedule,
    resumeSchedule,
    cancelSchedule,
    deleteSchedule,
  } = useRecurringInvoices();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringInvoice | undefined>(undefined);
  const [actionError, setActionError] = useState<string | null>(null);

  const sorted = useMemo(
    () =>
      [...schedules].sort(
        (a, b) => new Date(a.nextRunDate).getTime() - new Date(b.nextRunDate).getTime()
      ),
    [schedules]
  );

  const bg     = dark ? "bg-[#080a0f]" : "bg-zinc-50";
  const card   = dark ? "bg-[#0f1117] border-zinc-800" : "bg-white border-zinc-200";
  const muted  = dark ? "text-zinc-500" : "text-zinc-400";
  const strong = dark ? "text-zinc-100" : "text-zinc-900";
  const chipBtn = dark
    ? "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
    : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200";

  function openCreate() {
    setEditing(undefined);
    setActionError(null);
    setIsFormOpen(true);
  }

  function openEdit(schedule: RecurringInvoice) {
    setEditing(schedule);
    setActionError(null);
    setIsFormOpen(true);
  }

  async function handleFormSubmit(input: CreateRecurringInvoiceInput) {
    if (editing) {
      await updateSchedule(editing.id, input);
    } else {
      await createSchedule(input);
    }
    setIsFormOpen(false);
    setEditing(undefined);
  }

  async function runAction(fn: () => Promise<unknown>) {
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "That action couldn't be completed. Please try again.");
    }
  }

  return (
    <div className={`min-h-screen ${bg} transition-colors`}>
      <div className="max-w-4xl mx-auto px-3 sm:px-4 py-6 sm:py-10">

        {/* ── Back to invoices ── */}
        <button
          onClick={() => navigate("/billing/invoices")}
          className={`inline-flex items-center gap-1.5 text-xs font-medium mb-6 transition-colors ${
            dark ? "text-zinc-500 hover:text-zinc-300" : "text-zinc-400 hover:text-zinc-600"
          }`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All invoices
        </button>

        {/* ── Header ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <Repeat className={`w-4 h-4 ${dark ? "text-emerald-400" : "text-emerald-600"}`} />
              <span className={`text-xs font-semibold tracking-[0.2em] uppercase ${dark ? "text-emerald-400" : "text-emerald-600"}`}>
                Billing
              </span>
            </div>
            <h1 className={`text-2xl sm:text-3xl font-bold tracking-tight mb-1 ${strong}`}>
              Recurring invoices
            </h1>
            <p className={`text-sm ${muted}`}>
              Billed automatically on a schedule for retainers, subscriptions, and repeat work.
            </p>
          </div>

          {!isFormOpen && (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={openCreate}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25 transition-all shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[2.2]" />
              New schedule
            </motion.button>
          )}
        </div>

        {(error || actionError) && (
          <div className="mb-6">
            <ErrorBanner message={actionError ?? error ?? ""} dark={dark} />
          </div>
        )}

        <AnimatePresence mode="wait">
          {isFormOpen ? (
            <motion.div key="form" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <RecurringInvoiceForm
                dark={dark}
                initialValue={editing}
                onCancel={() => {
                  setIsFormOpen(false);
                  setEditing(undefined);
                }}
                onSubmit={handleFormSubmit}
              />
            </motion.div>
          ) : (
            <motion.div key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              {loading ? (
                <div className={`rounded-2xl border flex flex-col items-center py-20 gap-3 text-center ${card}`}>
                  <div className="w-6 h-6 border-2 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin" />
                  <p className={`text-sm ${muted}`}>Loading schedules…</p>
                </div>
              ) : sorted.length === 0 ? (
                <div
                  className={`rounded-2xl border border-dashed p-10 sm:p-16 text-center ${
                    dark ? "border-zinc-800 bg-[#0f1117]" : "border-zinc-200 bg-white"
                  }`}
                >
                  <Repeat className={`w-8 h-8 mx-auto mb-3 ${muted}`} />
                  <p className={`text-sm mb-4 ${muted}`}>
                    No recurring schedules yet. Create one to automatically bill a retainer or subscription client.
                  </p>
                  <button
                    onClick={openCreate}
                    className={`text-xs font-medium transition-colors ${dark ? "text-emerald-400 hover:text-emerald-300" : "text-emerald-600 hover:text-emerald-500"}`}
                  >
                    + New schedule →
                  </button>
                </div>
              ) : (
                <div className={`rounded-2xl border overflow-hidden ${card}`}>
                  {sorted.map((schedule) => {
                    const status = STATUS_CONFIG[schedule.status];
                    const amount = templateTotal(schedule.template);
                    return (
                      <div
                        key={schedule.id}
                        className={`flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 px-4 sm:px-5 py-4 border-b last:border-b-0 ${
                          dark ? "border-zinc-800/70" : "border-zinc-100"
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-1">
                            <h3 className={`text-sm font-semibold truncate ${strong}`}>
                              {schedule.template.to?.name || "Untitled client"}
                            </h3>
                            <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full ${dark ? status.dark : status.light}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                              {status.label}
                            </span>
                          </div>
                          <p className={`text-xs ${muted}`}>
                            Every {schedule.interval > 1 ? `${schedule.interval} ${FREQUENCY_UNIT[schedule.frequency]}s` : FREQUENCY_UNIT[schedule.frequency]}
                            {" · "}next run {new Date(schedule.nextRunDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                            {" · "}{schedule.occurrencesCount} issued
                          </p>
                        </div>

                        <div className="text-left sm:text-right shrink-0">
                          <p className={`text-sm font-bold ${strong}`}>
                            {formatCurrency(amount, schedule.template.currency)}
                          </p>
                          <p className={`text-xs ${muted}`}>per invoice</p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          <button onClick={() => openEdit(schedule)} className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${chipBtn}`}>
                            Edit
                          </button>
                          {schedule.status === "active" && (
                            <button onClick={() => runAction(() => pauseSchedule(schedule.id))} className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${chipBtn}`}>
                              Pause
                            </button>
                          )}
                          {schedule.status === "paused" && (
                            <button onClick={() => runAction(() => resumeSchedule(schedule.id))} className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${chipBtn}`}>
                              Resume
                            </button>
                          )}
                          {schedule.status !== "cancelled" && schedule.status !== "completed" && (
                            <button
                              onClick={() => runAction(() => cancelSchedule(schedule.id))}
                              className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${
                                dark ? "bg-red-950/40 text-red-400 hover:bg-red-950/70" : "bg-red-50 text-red-600 hover:bg-red-100"
                              }`}
                            >
                              Cancel
                            </button>
                          )}
                          <button
                            onClick={() => runAction(() => deleteSchedule(schedule.id))}
                            className={`text-xs font-medium px-3 py-1.5 rounded-lg opacity-60 hover:opacity-100 transition-opacity ${strong}`}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}