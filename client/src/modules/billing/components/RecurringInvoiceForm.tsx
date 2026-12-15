// client/src/modules/billing/components/RecurringInvoiceForm.tsx
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import type {
  CreateRecurringInvoiceInput,
  RecurrenceFrequency,
  RecurringInvoice,
  RecurringInvoiceLineItem,
} from "../types";

const CURRENCIES = ["NGN", "USD", "GBP", "EUR", "GHS", "KES", "ZAR"];

interface RecurringInvoiceFormProps {
  dark: boolean;
  initialValue?: RecurringInvoice;
  onCancel: () => void;
  onSubmit: (input: CreateRecurringInvoiceInput) => Promise<void>;
}

interface FormLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

interface FormState {
  to: { name: string; email: string };
  from: { name: string; email: string };
  currency: string;
  frequency: RecurrenceFrequency;
  interval: number;
  dayOfMonth?: number;
  startDate: string;
  endDate?: string;
  maxOccurrences?: number;
  lineItems: FormLineItem[];
  taxRate: number;
  discountAmount: number;
  depositAmount?: number;
  dueInDays: number;
}

function toFormState(value?: RecurringInvoice): FormState {
  if (!value) {
    return {
      to: { name: "", email: "" },
      from: { name: "", email: "" },
      currency: "NGN",
      frequency: "monthly",
      interval: 1,
      dayOfMonth: undefined,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: undefined,
      maxOccurrences: undefined,
      lineItems: [{ description: "", quantity: 1, unitPrice: 0 }],
      taxRate: 0,
      discountAmount: 0,
      depositAmount: undefined,
      dueInDays: 14,
    };
  }
  const t = value.template;
  return {
    to: { name: t.to?.name ?? "", email: t.to?.email ?? "" },
    from: { name: t.from?.name ?? "", email: t.from?.email ?? "" },
    currency: t.currency ?? "NGN",
    frequency: value.frequency,
    interval: value.interval,
    dayOfMonth: value.dayOfMonth ?? undefined,
    startDate: value.startDate.slice(0, 10),
    endDate: value.endDate ? value.endDate.slice(0, 10) : undefined,
    maxOccurrences: value.maxOccurrences ?? undefined,
    lineItems: t.lineItems.length
      ? t.lineItems.map((li) => ({
          description: li.description,
          quantity: li.quantity,
          unitPrice: li.unitPrice,
        }))
      : [{ description: "", quantity: 1, unitPrice: 0 }],
    taxRate: t.taxRate ?? 0,
    discountAmount: t.discountAmount ?? 0,
    depositAmount: t.depositAmount ?? undefined,
    dueInDays: t.dueInDays ?? 14,
  };
}

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export default function RecurringInvoiceForm({
  dark,
  initialValue,
  onCancel,
  onSubmit,
}: RecurringInvoiceFormProps) {
  const [form, setForm] = useState<FormState>(() => toFormState(initialValue));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputCls =
    "w-full rounded-md border px-3 py-2 text-sm outline-none transition-colors " +
    (dark
      ? "bg-[#111116] border-[#2a2a33] text-gray-100 focus:border-indigo-400"
      : "bg-white border-gray-300 text-gray-900 focus:border-indigo-500");
  const labelCls =
    "block text-xs font-medium mb-1 " +
    (dark ? "text-gray-400" : "text-gray-600");

  const updateTo = (patch: Partial<FormState["to"]>) =>
    setForm((f) => ({ ...f, to: { ...f.to, ...patch } }));

  const updateFrom = (patch: Partial<FormState["from"]>) =>
    setForm((f) => ({ ...f, from: { ...f.from, ...patch } }));

  const updateLineItem = (idx: number, patch: Partial<FormLineItem>) =>
    setForm((f) => ({
      ...f,
      lineItems: f.lineItems.map((li, i) =>
        i === idx ? { ...li, ...patch } : li
      ),
    }));

  const addLineItem = () =>
    setForm((f) => ({
      ...f,
      lineItems: [...f.lineItems, { description: "", quantity: 1, unitPrice: 0 }],
    }));

  const removeLineItem = (idx: number) =>
    setForm((f) => ({
      ...f,
      lineItems: f.lineItems.filter((_, i) => i !== idx),
    }));

  const computedTotal = useMemo(() => {
    const subtotal = form.lineItems.reduce(
      (sum, li) => sum + li.quantity * li.unitPrice,
      0
    );
    const taxAmount = subtotal * (form.taxRate / 100);
    return round2(Math.max(0, subtotal + taxAmount - form.discountAmount));
  }, [form.lineItems, form.taxRate, form.discountAmount]);

  function validate(): string | null {
    if (!form.to.name.trim()) return "Client name is required.";
    if (!form.startDate) return "Start date is required.";
    if (form.lineItems.some((li) => !li.description.trim()))
      return "Every line item needs a description.";
    if (form.lineItems.some((li) => li.quantity <= 0))
      return "Quantities must be greater than zero.";
    if (form.endDate && form.endDate < form.startDate)
      return "End date can't be before the start date.";
    if (form.depositAmount !== undefined) {
      if (form.depositAmount <= 0) return "Deposit must be greater than zero.";
      if (form.depositAmount > computedTotal)
        return "Deposit can't exceed the invoice total.";
    }
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      const payload: CreateRecurringInvoiceInput = {
        frequency: form.frequency,
        interval: form.interval,
        dayOfMonth: form.dayOfMonth,
        startDate: form.startDate,
        endDate: form.endDate,
        maxOccurrences: form.maxOccurrences,
        template: {
          to: { name: form.to.name.trim(), email: form.to.email.trim() || undefined },
          from: {
            name: form.from.name.trim() || undefined,
            email: form.from.email.trim() || undefined,
          },
          currency: form.currency,
          lineItems: form.lineItems.map((li) => ({
            description: li.description.trim(),
            quantity: li.quantity,
            unitPrice: li.unitPrice,
          })) as RecurringInvoiceLineItem[],
          taxRate: form.taxRate,
          discountAmount: form.discountAmount,
          depositAmount: form.depositAmount,
          dueInDays: form.dueInDays,
        },
      };
      await onSubmit(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the schedule.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl p-6"
      style={{
        background: dark ? "#0b0b0f" : "#ffffff",
        border: `1px solid ${dark ? "#1f1f27" : "#e5e7eb"}`,
      }}
    >
      <h2 className="text-lg font-semibold mb-4">
        {initialValue ? "Edit recurring schedule" : "New recurring schedule"}
      </h2>
      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <div>
            <label className={labelCls}>Client Name</label>
            <input
              type="text"
              value={form.to.name}
              onChange={(e) => updateTo({ name: e.target.value })}
              className={inputCls}
              placeholder="Acme Studios"
            />
          </div>
          <div>
            <label className={labelCls}>Client Email</label>
            <input
              type="email"
              value={form.to.email}
              onChange={(e) => updateTo({ email: e.target.value })}
              className={inputCls}
              placeholder="billing@acme.com"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <div>
            <label className={labelCls}>From (business name)</label>
            <input
              type="text"
              value={form.from.name}
              onChange={(e) => updateFrom({ name: e.target.value })}
              className={inputCls}
              placeholder="Your business name"
            />
          </div>
          <div>
            <label className={labelCls}>From email</label>
            <input
              type="email"
              value={form.from.email}
              onChange={(e) => updateFrom({ email: e.target.value })}
              className={inputCls}
              placeholder="you@yourbusiness.com"
            />
          </div>
        </div>

        <div className="mb-4">
          <label className={labelCls}>Currency</label>
          <select
            value={form.currency}
            onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}
            className={`${inputCls} sm:w-48`}
          >
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div
          className="rounded-lg border p-4 mb-4"
          style={{ borderColor: dark ? "#2a2a33" : "#e5e7eb" }}
        >
          <h3 className="text-sm font-semibold mb-3">Schedule</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>Frequency</label>
              <select
                value={form.frequency}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    frequency: e.target.value as RecurrenceFrequency,
                  }))
                }
                className={inputCls}
              >
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Every</label>
              <input
                type="number"
                min={1}
                value={form.interval}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    interval: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
                className={inputCls}
              />
              <p className="text-xs mt-1 opacity-60">
                e.g. 2 + monthly = every 2 months
              </p>
            </div>
            {form.frequency !== "weekly" && (
              <div>
                <label className={labelCls}>Day of month</label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={form.dayOfMonth ?? ""}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      dayOfMonth: e.target.value ? Number(e.target.value) : undefined,
                    }))
                  }
                  className={inputCls}
                  placeholder="from start date"
                />
                <p className="text-xs mt-1 opacity-60">
                  31st clamps to the last day of short months
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
            <div>
              <label className={labelCls}>Start date</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>End date (optional)</label>
              <input
                type="date"
                value={form.endDate ?? ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, endDate: e.target.value || undefined }))
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Max occurrences (optional)</label>
              <input
                type="number"
                min={1}
                value={form.maxOccurrences ?? ""}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    maxOccurrences: e.target.value ? Number(e.target.value) : undefined,
                  }))
                }
                className={inputCls}
                placeholder="unlimited"
              />
            </div>
          </div>
        </div>

        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold">Line items</h3>
            <button
              type="button"
              onClick={addLineItem}
              className="text-sm font-medium px-3 py-1.5 rounded-md"
              style={{
                background: dark ? "#1f1f27" : "#f3f4f6",
                color: dark ? "#e5e5e5" : "#111827",
              }}
            >
              + Add item
            </button>
          </div>

          <div className="space-y-2">
            {form.lineItems.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-start">
                <input
                  type="text"
                  value={item.description}
                  onChange={(e) => updateLineItem(idx, { description: e.target.value })}
                  placeholder="Description"
                  className={`${inputCls} col-span-6`}
                />
                <input
                  type="number"
                  min={0}
                  value={item.quantity}
                  onChange={(e) =>
                    updateLineItem(idx, { quantity: Number(e.target.value) || 0 })
                  }
                  placeholder="Qty"
                  className={`${inputCls} col-span-2`}
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={item.unitPrice}
                  onChange={(e) =>
                    updateLineItem(idx, { unitPrice: Number(e.target.value) || 0 })
                  }
                  placeholder="Unit price"
                  className={`${inputCls} col-span-3`}
                />
                <button
                  type="button"
                  onClick={() => removeLineItem(idx)}
                  disabled={form.lineItems.length === 1}
                  className="col-span-1 text-sm opacity-60 hover:opacity-100 disabled:opacity-30"
                  aria-label="Remove line item"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
          <div>
            <label className={labelCls}>Tax rate (%)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.taxRate}
              onChange={(e) =>
                setForm((f) => ({ ...f, taxRate: Number(e.target.value) || 0 }))
              }
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Discount ({form.currency})</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.discountAmount}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  discountAmount: Number(e.target.value) || 0,
                }))
              }
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Deposit required (optional)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.depositAmount ?? ""}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  depositAmount: e.target.value ? Number(e.target.value) : undefined,
                }))
              }
              className={inputCls}
              placeholder="full amount"
            />
          </div>
        </div>

        <div className="mb-4">
          <label className={labelCls}>Due in (days after each invoice is issued)</label>
          <input
            type="number"
            min={0}
            value={form.dueInDays}
            onChange={(e) =>
              setForm((f) => ({ ...f, dueInDays: Number(e.target.value) || 0 }))
            }
            className={`${inputCls} sm:w-40`}
          />
        </div>

        <div
          className="rounded-lg p-4 mb-4 flex items-center justify-between"
          style={{ background: dark ? "#15151b" : "#f9fafb" }}
        >
          <span className="text-sm opacity-70">Estimated total per invoice</span>
          <span className="text-lg font-semibold">
            {formatMoney(computedTotal, form.currency)}
          </span>
        </div>

        {error && (
          <p className="text-sm text-red-500 mb-4" role="alert">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-md text-sm font-medium"
            style={{
              background: dark ? "#1f1f27" : "#f3f4f6",
              color: dark ? "#e5e5e5" : "#111827",
            }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4 py-2 rounded-md text-sm font-medium text-white disabled:opacity-60"
            style={{ background: "#6366f1" }}
          >
            {isSubmitting
              ? "Saving..."
              : initialValue
              ? "Save schedule"
              : "Create schedule"}
          </button>
        </div>
      </form>
    </motion.div>
  );
}