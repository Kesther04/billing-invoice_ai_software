// client/src/modules/billing/components/RecurringInvoiceForm.tsx
import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Plus, X } from "lucide-react";
import CurrencySelect from "../../../shared/currency/currencySelect";
import { DEFAULT_CURRENCY, formatCurrency } from "../../../shared/utils/formatCurrency";
import ErrorBanner from "../../../shared/components/ErrorBanner";
import { ClientPicker } from "../../clients/components/ClientPicker";
import { partyFromClient, EMPTY_PARTY, type PickerParty } from "../../clients/utils/party";
import { useAuth } from "../../auth/context/AuthContext";
import type {
  CreateRecurringInvoiceInput,
  RecurrenceFrequency,
  RecurringInvoice,
  RecurringInvoiceLineItem,
} from "../types";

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
  /** Saved client this schedule bills; null = a new client, recorded on save. */
  clientId: string | null;
  to: PickerParty;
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

function toFormState(value?: RecurringInvoice, sender?: { name?: string; email?: string }): FormState {
  if (!value) {
    return {
      clientId: null,
      to: { ...EMPTY_PARTY },
      from: { name: sender?.name ?? "", email: sender?.email ?? "" },
      currency: DEFAULT_CURRENCY,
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
    clientId: value.clientId ?? null,
    to: { name: t.to?.name ?? "", email: t.to?.email ?? "", company: t.to?.company, address: t.to?.address },
    from: { name: t.from?.name ?? "", email: t.from?.email ?? "" },
    currency: t.currency ?? DEFAULT_CURRENCY,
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

/* ── Shared field primitives, mirroring InvoiceEditor's Field/Input so this
   form reads as part of the same system rather than its own thing. ── */
function Field({ label, dark, children }: { label: string; dark: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${dark ? "text-zinc-500" : "text-zinc-400"}`}>
        {label}
      </label>
      {children}
    </div>
  );
}

function Input({
  value, onChange, dark, type = "text", placeholder = "", min, max, step,
}: {
  value: string | number;
  onChange: (v: string) => void;
  dark: boolean;
  type?: string;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: string | number;
}) {
  const base = "w-full rounded-lg px-3 py-2 text-sm outline-none border transition-colors focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30";
  const theme = dark
    ? "bg-zinc-900 border-zinc-700 text-zinc-200 placeholder:text-zinc-600"
    : "bg-zinc-50 border-zinc-200 text-zinc-800 placeholder:text-zinc-400";
  return (
    <input
      type={type}
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`${base} ${theme}`}
    />
  );
}

const sectionCls = (dark: boolean) =>
  `rounded-2xl border p-4 sm:p-6 mb-4 ${dark ? "bg-[#0f1117] border-zinc-800" : "bg-white border-zinc-200"}`;

const headingCls = (dark: boolean) => `text-sm font-semibold mb-4 ${dark ? "text-zinc-300" : "text-zinc-700"}`;

const chipBtnCls = (dark: boolean) =>
  `text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${
    dark ? "bg-zinc-800 text-zinc-200 hover:bg-zinc-700" : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
  }`;

export default function RecurringInvoiceForm({ dark, initialValue, onCancel, onSubmit }: RecurringInvoiceFormProps) {
  const { user, organization } = useAuth();
  const [form, setForm] = useState<FormState>(() =>
    toFormState(initialValue, {
      name: organization?.type === "ORGANIZATION" ? organization.name : user?.name,
      email: user?.email,
    })
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateFrom = (patch: Partial<FormState["from"]>) => setForm((f) => ({ ...f, from: { ...f.from, ...patch } }));

  const updateLineItem = (idx: number, patch: Partial<FormLineItem>) =>
    setForm((f) => ({ ...f, lineItems: f.lineItems.map((li, i) => (i === idx ? { ...li, ...patch } : li)) }));

  const addLineItem = () =>
    setForm((f) => ({ ...f, lineItems: [...f.lineItems, { description: "", quantity: 1, unitPrice: 0 }] }));

  const removeLineItem = (idx: number) =>
    setForm((f) => ({ ...f, lineItems: f.lineItems.filter((_, i) => i !== idx) }));

  const computedTotal = useMemo(() => {
    const subtotal = form.lineItems.reduce((sum, li) => sum + li.quantity * li.unitPrice, 0);
    const taxAmount = subtotal * (form.taxRate / 100);
    return round2(Math.max(0, subtotal + taxAmount - form.discountAmount));
  }, [form.lineItems, form.taxRate, form.discountAmount]);

  function validate(): string | null {
    if (!form.clientId && !form.to.name?.trim()) return "Choose a saved client or enter a new client's name.";
    if (!form.startDate) return "Start date is required.";
    if (form.lineItems.some((li) => !li.description.trim())) return "Every line item needs a description.";
    if (form.lineItems.some((li) => li.quantity <= 0)) return "Quantities must be greater than zero.";
    if (form.endDate && form.endDate < form.startDate) return "End date can't be before the start date.";
    if (form.depositAmount !== undefined) {
      if (form.depositAmount <= 0) return "Deposit must be greater than zero.";
      if (form.depositAmount > computedTotal) return "Deposit can't exceed the invoice total.";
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
        // A saved client wins on the server; otherwise "to" becomes a new client.
        clientId: form.clientId,
        template: {
          to: {
            name: form.to.name?.trim() || undefined,
            email: form.to.email?.trim() || undefined,
            company: form.to.company?.trim() || undefined,
            address: form.to.address?.trim() || undefined,
          },
          from: { name: form.from.name.trim() || undefined, email: form.from.email.trim() || undefined },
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
    <motion.form onSubmit={handleSubmit} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <h2 className={`text-lg font-semibold mb-4 ${dark ? "text-zinc-100" : "text-zinc-900"}`}>
        {initialValue ? "Edit recurring schedule" : "New recurring schedule"}
      </h2>

      {/* Client + sender */}
      <div className={sectionCls(dark)}>
        <h3 className={headingCls(dark)}>Client</h3>
        <div className="mb-4">
          <ClientPicker
            dark={dark}
            clientId={form.clientId}
            party={form.to}
            onSelect={(client) => setForm((f) => ({ ...f, clientId: client.id, to: partyFromClient(client) }))}
            onNewPartyChange={(to) => setForm((f) => ({ ...f, to }))}
            onClear={() => setForm((f) => ({ ...f, clientId: null, to: { ...EMPTY_PARTY } }))}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="From (business name)" dark={dark}>
            <Input value={form.from.name} onChange={(v) => updateFrom({ name: v })} dark={dark} placeholder="Your business name" />
          </Field>
          <Field label="From email" dark={dark}>
            <Input value={form.from.email} onChange={(v) => updateFrom({ email: v })} dark={dark} type="email" placeholder="you@yourbusiness.com" />
          </Field>
        </div>
      </div>

      {/* Schedule */}
      <div className={sectionCls(dark)}>
        <h3 className={headingCls(dark)}>Schedule</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
          <Field label="Frequency" dark={dark}>
            <select
              value={form.frequency}
              onChange={(e) => setForm((f) => ({ ...f, frequency: e.target.value as RecurrenceFrequency }))}
              className={`w-full rounded-lg px-3 py-2 text-sm outline-none border transition-colors focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 ${
                dark ? "bg-zinc-900 border-zinc-700 text-zinc-200" : "bg-zinc-50 border-zinc-200 text-zinc-800"
              }`}
            >
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
            </select>
          </Field>
          <Field label="Every" dark={dark}>
            <Input type="number" min={1} value={form.interval} onChange={(v) => setForm((f) => ({ ...f, interval: Math.max(1, Number(v) || 1) }))} dark={dark} />
            <p className={`text-xs mt-1 ${dark ? "text-zinc-600" : "text-zinc-400"}`}>e.g. 2 + monthly = every 2 months</p>
          </Field>
          {form.frequency !== "weekly" && (
            <Field label="Day of month" dark={dark}>
              <Input
                type="number"
                min={1}
                max={31}
                value={form.dayOfMonth ?? ""}
                onChange={(v) => setForm((f) => ({ ...f, dayOfMonth: v ? Number(v) : undefined }))}
                dark={dark}
                placeholder="from start date"
              />
              <p className={`text-xs mt-1 ${dark ? "text-zinc-600" : "text-zinc-400"}`}>31st clamps to the last day of short months</p>
            </Field>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Start date" dark={dark}>
            <Input type="date" value={form.startDate} onChange={(v) => setForm((f) => ({ ...f, startDate: v }))} dark={dark} />
          </Field>
          <Field label="End date (optional)" dark={dark}>
            <Input type="date" value={form.endDate ?? ""} onChange={(v) => setForm((f) => ({ ...f, endDate: v || undefined }))} dark={dark} />
          </Field>
          <Field label="Max occurrences (optional)" dark={dark}>
            <Input
              type="number"
              min={1}
              value={form.maxOccurrences ?? ""}
              onChange={(v) => setForm((f) => ({ ...f, maxOccurrences: v ? Number(v) : undefined }))}
              dark={dark}
              placeholder="unlimited"
            />
          </Field>
        </div>
      </div>

      {/* Line items */}
      <div className={sectionCls(dark)}>
        <div className="flex items-center justify-between mb-4">
          <h3 className={`${headingCls(dark)} mb-0`}>Line items</h3>
          <button type="button" onClick={addLineItem} className={chipBtnCls(dark)}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              Add item
            </span>
          </button>
        </div>

        <div className="space-y-2">
          {form.lineItems.map((item, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-12 sm:col-span-6">
                <Input value={item.description} onChange={(v) => updateLineItem(idx, { description: v })} dark={dark} placeholder="Description" />
              </div>
              <div className="col-span-4 sm:col-span-2">
                <Input type="number" min={0} value={item.quantity} onChange={(v) => updateLineItem(idx, { quantity: Number(v) || 0 })} dark={dark} placeholder="Qty" />
              </div>
              <div className="col-span-6 sm:col-span-3">
                <Input type="number" min={0} step="0.01" value={item.unitPrice} onChange={(v) => updateLineItem(idx, { unitPrice: Number(v) || 0 })} dark={dark} placeholder="Unit price" />
              </div>
              <button
                type="button"
                onClick={() => removeLineItem(idx)}
                disabled={form.lineItems.length === 1}
                className={`col-span-2 sm:col-span-1 flex justify-center transition-opacity ${
                  dark ? "text-zinc-500 hover:text-zinc-300" : "text-zinc-400 hover:text-zinc-600"
                } disabled:opacity-30`}
                aria-label="Remove line item"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Pricing */}
      <div className={sectionCls(dark)}>
        <h3 className={headingCls(dark)}>Pricing</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <Field label="Currency" dark={dark}>
            <CurrencySelect value={form.currency} onChange={(c) => setForm((f) => ({ ...f, currency: c }))} dark={dark} />
          </Field>
          <Field label="Due in (days after each invoice is issued)" dark={dark}>
            <Input type="number" min={0} value={form.dueInDays} onChange={(v) => setForm((f) => ({ ...f, dueInDays: Number(v) || 0 }))} dark={dark} />
          </Field>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
          <Field label="Tax rate (%)" dark={dark}>
            <Input type="number" min={0} step="0.01" value={form.taxRate} onChange={(v) => setForm((f) => ({ ...f, taxRate: Number(v) || 0 }))} dark={dark} />
          </Field>
          <Field label={`Discount (${form.currency})`} dark={dark}>
            <Input type="number" min={0} step="0.01" value={form.discountAmount} onChange={(v) => setForm((f) => ({ ...f, discountAmount: Number(v) || 0 }))} dark={dark} />
          </Field>
          <Field label="Deposit required (optional)" dark={dark}>
            <Input
              type="number"
              min={0}
              step="0.01"
              value={form.depositAmount ?? ""}
              onChange={(v) => setForm((f) => ({ ...f, depositAmount: v ? Number(v) : undefined }))}
              dark={dark}
              placeholder="full amount"
            />
          </Field>
        </div>

        <div className={`rounded-xl p-4 flex items-center justify-between ${dark ? "bg-zinc-900/60" : "bg-zinc-50"}`}>
          <span className={`text-sm ${dark ? "text-zinc-400" : "text-zinc-500"}`}>Estimated total per invoice</span>
          <span className={`text-lg font-bold ${dark ? "text-zinc-100" : "text-zinc-900"}`}>
            {formatCurrency(computedTotal, form.currency)}
          </span>
        </div>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} dark={dark} />
        </div>
      )}

      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
            dark ? "bg-zinc-800 text-zinc-200 hover:bg-zinc-700" : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
          }`}
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25 transition-all disabled:opacity-60"
        >
          {isSubmitting ? "Saving…" : initialValue ? "Save schedule" : "Create schedule"}
        </button>
      </div>
    </motion.form>
  );
}