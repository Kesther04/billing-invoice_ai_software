import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useTheme } from "../../../shared/themes/ThemeContext";
import { useRecurringInvoices } from "../hooks/useRecurringInvoices";
import RecurringInvoiceForm from "../components/RecurringInvoiceForm";
import type { CreateRecurringInvoiceInput, RecurringInvoice } from "../types";

const STATUS_LABELS: Record<string, string> = {
  active: "Active",
  paused: "Paused",
  cancelled: "Cancelled",
  completed: "Completed",
};

const STATUS_COLORS: Record<string, string> = {
  active: "#16a34a",
  paused: "#d97706",
  cancelled: "#6b7280",
  completed: "#2563eb",
};

export default function RecurringInvoicesPage() {
  const { dark } = useTheme();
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

  const sorted = useMemo(
    () =>
      [...schedules].sort(
        (a, b) => new Date(a.nextRunDate).getTime() - new Date(b.nextRunDate).getTime()
      ),
    [schedules]
  );

  const cardBg = dark ? "#0b0b0f" : "#ffffff";
  const borderColor = dark ? "#1f1f27" : "#e5e7eb";
  const subtleText = dark ? "text-gray-400" : "text-gray-500";

  function openCreate() {
    setEditing(undefined);
    setIsFormOpen(true);
  }

  function openEdit(schedule: RecurringInvoice) {
    setEditing(schedule);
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

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold">Recurring invoices</h1>
          <p className={`text-sm mt-1 ${subtleText}`}>
            Invoices generated automatically on a schedule — retainers, subscriptions, and repeat billing.
          </p>
        </div>
        {!isFormOpen && (
          <button
            onClick={openCreate}
            className="px-4 py-2 rounded-md text-sm font-medium text-white"
            style={{ background: "#6366f1" }}
          >
            + New schedule
          </button>
        )}
      </div>

      <AnimatePresence mode="wait">
        {isFormOpen ? (
          <motion.div key="form" exit={{ opacity: 0 }}>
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
            {error && (
              <p className="text-sm text-red-500 mb-4" role="alert">
                {error}
              </p>
            )}

            {loading ? (
              <p className={`text-sm ${subtleText}`}>Loading schedules...</p>
            ) : sorted.length === 0 ? (
              <div
                className="rounded-xl p-10 text-center"
                style={{ background: cardBg, border: `1px dashed ${borderColor}` }}
              >
                <p className={`text-sm ${subtleText}`}>
                  No recurring schedules yet. Create one to automatically bill a retainer or subscription client.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {sorted.map((schedule) => (
                  <div
                    key={schedule.id}
                    className="rounded-xl p-5 flex items-center justify-between gap-4"
                    style={{ background: cardBg, border: `1px solid ${borderColor}` }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-medium truncate">
                          {schedule.template.to?.name || "Untitled client"}
                        </h3>
                        <span
                          className="text-xs font-medium px-2 py-0.5 rounded-full"
                          style={{
                            color: STATUS_COLORS[schedule.status],
                            background: `${STATUS_COLORS[schedule.status]}1a`,
                          }}
                        >
                          {STATUS_LABELS[schedule.status]}
                        </span>
                      </div>
                      <p className={`text-xs ${subtleText}`}>
                        {schedule.frequency}
                        {schedule.interval > 1 ? ` (every ${schedule.interval})` : ""} ·{" "}
                        next run {new Date(schedule.nextRunDate).toLocaleDateString()} ·{" "}
                        {schedule.occurrencesCount} issued
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => openEdit(schedule)}
                        className="text-xs font-medium px-3 py-1.5 rounded-md"
                        style={{ background: dark ? "#1f1f27" : "#f3f4f6" }}
                      >
                        Edit
                      </button>
                      {schedule.status === "active" && (
                        <button
                          onClick={() => pauseSchedule(schedule.id)}
                          className="text-xs font-medium px-3 py-1.5 rounded-md"
                          style={{ background: dark ? "#1f1f27" : "#f3f4f6" }}
                        >
                          Pause
                        </button>
                      )}
                      {schedule.status === "paused" && (
                        <button
                          onClick={() => resumeSchedule(schedule.id)}
                          className="text-xs font-medium px-3 py-1.5 rounded-md"
                          style={{ background: dark ? "#1f1f27" : "#f3f4f6" }}
                        >
                          Resume
                        </button>
                      )}
                      {schedule.status !== "cancelled" && schedule.status !== "completed" && (
                        <button
                          onClick={() => cancelSchedule(schedule.id)}
                          className="text-xs font-medium px-3 py-1.5 rounded-md text-red-500"
                          style={{ background: dark ? "#1f1f27" : "#fef2f2" }}
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        onClick={() => deleteSchedule(schedule.id)}
                        className="text-xs font-medium px-3 py-1.5 rounded-md opacity-60 hover:opacity-100"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}