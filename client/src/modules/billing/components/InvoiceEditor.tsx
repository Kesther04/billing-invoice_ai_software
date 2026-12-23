import React, { useState } from "react";
import { motion } from "framer-motion";
import type { Invoice, InvoiceTemplateVariant, LineItem } from "../types";
import InvoiceLineItems from "./InvoiceLineItems";
import CurrencySelect from "../../../shared/currency/currencySelect";
import { DEFAULT_CURRENCY, formatCurrency } from "../../../shared/utils/formatCurrency";
import { HighRiskInvoiceAlert } from "./HighRiskInvoiceAlert";


interface Props {
  dark: boolean;
  invoice: Partial<Invoice>;
  onUpdate: (updates: Partial<Invoice>) => void;
  onUpdateLineItem: (id: string, updates: Partial<LineItem>) => void;
  onAddLineItem: () => void;
  onRemoveLineItem: (id: string) => void;
  onPreview: () => void;
  onSave: () => void;
  isSaving?: boolean;
}

function Field({
  label,
  dark,
  children,
}: {
  label: string;
  dark: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label
        className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
          dark ? "text-zinc-500" : "text-zinc-400"
        }`}
      >
        {label}
      </label>
      {children}
    </div>
  );
}

function Input({
  value,
  onChange,
  dark,
  type = "text",
  placeholder = "",
}: {
  value: string | number;
  onChange: (v: string) => void;
  dark: boolean;
  type?: string;
  placeholder?: string;
}) {
  const base = `w-full rounded-lg px-3 py-2 text-sm outline-none border transition-colors focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30`;
  const theme = dark
    ? "bg-zinc-900 border-zinc-700 text-zinc-200 placeholder:text-zinc-600"
    : "bg-zinc-50 border-zinc-200 text-zinc-800 placeholder:text-zinc-400";
  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`${base} ${theme}`}
    />
  );
}

function Textarea({
  value,
  onChange,
  dark,
  rows = 3,
  placeholder = "",
}: {
  value: string;
  onChange: (v: string) => void;
  dark: boolean;
  rows?: number;
  placeholder?: string;
}) {
  const base = `w-full rounded-lg px-3 py-2 text-sm outline-none border transition-colors resize-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30`;
  const theme = dark
    ? "bg-zinc-900 border-zinc-700 text-zinc-200 placeholder:text-zinc-600"
    : "bg-zinc-50 border-zinc-200 text-zinc-800 placeholder:text-zinc-400";
  return (
    <textarea
      rows={rows}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`${base} ${theme}`}
    />
  );
}

const STATUSES = ["draft", "pending", "partially_paid", "paid", "overdue", "cancelled"] as const;

const STATUS_LABELS: Record<(typeof STATUSES)[number], string> = {
  draft: "Draft", pending: "Pending", partially_paid: "Partially Paid",
  paid: "Paid", overdue: "Overdue", cancelled: "Cancelled",
};

const BRAND_PRESETS = ["#10b981", "#6366f1", "#2563eb", "#e11d48", "#d97706", "#7c3aed", "#475569"];

const TEMPLATE_VARIANTS: { value: InvoiceTemplateVariant; label: string; blurb: string }[] = [
  { value: "classic", label: "Classic", blurb: "Logo beside the invoice number, colored rule under the header" },
  { value: "modern", label: "Modern", blurb: "Full-width colored header band, logo centered" },
  { value: "minimal", label: "Minimal", blurb: "No color band — quiet lines, lots of whitespace" },
];

const MAX_LOGO_BYTES = 600 * 1024; // 600KB — keeps PDFs and payload size sane

export default function InvoiceEditor({
  dark,
  invoice,
  onUpdate,
  onUpdateLineItem,
  onAddLineItem,
  onRemoveLineItem,
  onPreview,
  onSave,
  isSaving,
}: Props) {
  const [logoError, setLogoError] = useState<string | null>(null);

  const section = `rounded-2xl border p-4 sm:p-6 mb-4 ${
    dark ? "bg-[#0f1117] border-zinc-800" : "bg-white border-zinc-200"
  }`;
  const heading = `text-sm font-semibold mb-4 ${dark ? "text-zinc-300" : "text-zinc-700"}`;
  const divider = `border-t my-6 ${dark ? "border-zinc-800" : "border-zinc-100"}`;

  const brand = invoice.brand ?? {};

  const setBrand = (updates: Partial<NonNullable<Invoice["brand"]>>) => {
    onUpdate({ brand: { ...brand, ...updates } });
  };

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file later
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setLogoError("Please choose an image file (PNG, JPG or SVG).");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError("That logo is too large — please use an image under 600KB.");
      return;
    }

    setLogoError(null);
    const reader = new FileReader();
    reader.onload = () => setBrand({ logoUrl: reader.result as string });
    reader.onerror = () => setLogoError("Couldn't read that file — try a different image.");
    reader.readAsDataURL(file);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="w-full max-w-3xl mx-auto"
    >
      {/* Actions */}
      <div className="flex items-center justify-between gap-3 mb-5">
        <button
          onClick={onPreview}
          className={`text-sm flex items-center gap-1.5 shrink-0 ${
            dark ? "text-zinc-500 hover:text-zinc-300" : "text-zinc-400 hover:text-zinc-700"
          } transition-colors`}
        >
          ← Preview
        </button>
        <motion.button
          whileTap={{ scale: 0.97 }}
          onClick={onSave}
          disabled={isSaving}
          className="px-4 sm:px-5 py-2 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25 transition-all disabled:opacity-60 shrink-0"
        >
          {isSaving ? "Saving…" : "Save Invoice"}
        </motion.button>
      </div>

      {/* Client risk warning — only renders for a HIGH-risk client */}
      <HighRiskInvoiceAlert
        dark={dark}
        clientId={invoice.clientId}
        email={invoice.to?.email}
        name={invoice.to?.name}
        total={invoice.total ?? 0}
        currency={invoice.currency ?? DEFAULT_CURRENCY}
        depositAmount={invoice.depositAmount}
        onRequestDeposit={(amount) => onUpdate({ depositAmount: amount })}
      />

      {/* Meta */}
      <div className={section}>
        <p className={heading}>Invoice Details</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Invoice Number" dark={dark}>
            <Input
              value={invoice.invoiceNumber ?? ""}
              onChange={(v) => onUpdate({ invoiceNumber: v })}
              dark={dark}
              placeholder="INV-001"
            />
          </Field>
          <Field label="Status" dark={dark}>
            <select
              value={invoice.status ?? "draft"}
              onChange={(e) => onUpdate({ status: e.target.value as Invoice["status"] })}
              className={`w-full rounded-lg px-3 py-2 text-sm outline-none border transition-colors focus:border-emerald-500 ${
                dark
                  ? "bg-zinc-900 border-zinc-700 text-zinc-200"
                  : "bg-zinc-50 border-zinc-200 text-zinc-800"
              }`}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Issue Date" dark={dark}>
            <Input
              type="date"
              value={invoice.issueDate ?? ""}
              onChange={(v) => onUpdate({ issueDate: v })}
              dark={dark}
            />
          </Field>
          <Field label="Due Date" dark={dark}>
            <Input
              type="date"
              value={invoice.dueDate ?? ""}
              onChange={(v) => onUpdate({ dueDate: v })}
              dark={dark}
            />
          </Field>
          <Field label="Currency" dark={dark}>
            <CurrencySelect
              value={invoice.currency ?? DEFAULT_CURRENCY}
              onChange={(currency:any) => onUpdate({ currency })}
              dark={dark}
            />
          </Field>

          <Field label="Tax Rate (%)" dark={dark}>
            <Input
              type="number"
              value={invoice.taxRate ?? 0}
              onChange={(v) => onUpdate({ taxRate: parseFloat(v) || 0 })}
              dark={dark}
            />
          </Field>

          <Field label="Deposit Required (optional)" dark={dark}>
            <Input
              type="number"
              value={invoice.depositAmount ?? ""}
              onChange={(v) => {
                const n = parseFloat(v);
                onUpdate({ depositAmount: v === "" || Number.isNaN(n) ? undefined : n });
              }}
              dark={dark}
              placeholder={`e.g. ${((invoice.total ?? 0) / 2 || 0).toFixed(2)} (half up front)`}
            />
          </Field>
        </div>

        {invoice.depositAmount != null && invoice.depositAmount > 0 && (
          <p className={`mt-3 text-xs ${dark ? "text-zinc-500" : "text-zinc-400"}`}>
            Sending this invoice will request{" "}
            <strong className={dark ? "text-zinc-300" : "text-zinc-600"}>
              {formatCurrency(invoice.depositAmount, invoice.currency ?? DEFAULT_CURRENCY, { maximumFractionDigits: 2 })}
            </strong>{" "}
            up front as a deposit — the remaining{" "}
            {formatCurrency(Math.max(0, (invoice.total ?? 0) - invoice.depositAmount), invoice.currency ?? DEFAULT_CURRENCY, { maximumFractionDigits: 2 })}{" "}
            becomes due as a separate balance payment.
            {invoice.depositAmount > (invoice.total ?? 0) && (
              <span className="block mt-1 text-red-500">Deposit can&apos;t exceed the invoice total.</span>
            )}
          </p>
        )}
      </div>

      {/* Branding & Template */}
      <div className={section}>
        <p className={heading}>Branding &amp; Template</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8">
          {/* Logo */}
          <div>
            <Field label="Logo" dark={dark}>
              <div className="flex items-center gap-3">
                <div
                  className={`w-14 h-14 rounded-xl border flex items-center justify-center overflow-hidden shrink-0 ${
                    dark ? "bg-zinc-900 border-zinc-700" : "bg-zinc-50 border-zinc-200"
                  }`}
                >
                  {brand.logoUrl ? (
                    <img src={brand.logoUrl} alt="Logo preview" className="w-full h-full object-contain" />
                  ) : (
                    <span className={`text-xs ${dark ? "text-zinc-600" : "text-zinc-400"}`}>No logo</span>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    className={`text-xs font-medium cursor-pointer px-3 py-1.5 rounded-lg border transition-colors ${
                      dark
                        ? "border-zinc-700 text-zinc-300 hover:border-emerald-500/50"
                        : "border-zinc-200 text-zinc-600 hover:border-emerald-300"
                    }`}
                  >
                    Upload logo
                    <input type="file" accept="image/*" className="hidden" onChange={handleLogoFile} />
                  </label>
                  {brand.logoUrl && (
                    <button
                      onClick={() => setBrand({ logoUrl: undefined })}
                      className={`text-xs ${dark ? "text-zinc-500 hover:text-red-400" : "text-zinc-400 hover:text-red-500"}`}
                    >
                      Remove logo
                    </button>
                  )}
                </div>
              </div>
            </Field>
            {logoError && <p className="text-xs text-red-500 mt-2">{logoError}</p>}
          </div>

          {/* Brand color */}
          <div>
            <Field label="Brand Color" dark={dark}>
              <div className="flex flex-wrap items-center gap-2">
                {BRAND_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => setBrand({ color: hex })}
                    aria-label={`Use ${hex} as brand color`}
                    className={`w-7 h-7 rounded-full transition-transform ${
                      (brand.color ?? "#10b981").toLowerCase() === hex
                        ? "ring-2 ring-offset-2 scale-105 " + (dark ? "ring-white ring-offset-[#0f1117]" : "ring-zinc-900 ring-offset-white")
                        : ""
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <input
                  type="text"
                  value={brand.color ?? "#10b981"}
                  onChange={(e) => setBrand({ color: e.target.value })}
                  className={`w-24 rounded-lg px-2 py-1.5 text-xs font-mono outline-none border ${
                    dark ? "bg-zinc-900 border-zinc-700 text-zinc-200" : "bg-zinc-50 border-zinc-200 text-zinc-800"
                  }`}
                  placeholder="#10b981"
                />
              </div>
            </Field>
          </div>
        </div>

        <div className="mt-5">
          <Field label="Template" dark={dark}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {TEMPLATE_VARIANTS.map((tpl) => {
                const active = (brand.template ?? "classic") === tpl.value;
                return (
                  <button
                    key={tpl.value}
                    onClick={() => setBrand({ template: tpl.value })}
                    className={`text-left rounded-xl border p-3 transition-all ${
                      active
                        ? dark
                          ? "border-emerald-500 bg-emerald-950/20"
                          : "border-emerald-400 bg-emerald-50/60"
                        : dark
                        ? "border-zinc-700 hover:border-zinc-500"
                        : "border-zinc-200 hover:border-zinc-300"
                    }`}
                  >
                    <p className={`text-sm font-semibold mb-0.5 ${dark ? "text-zinc-100" : "text-zinc-800"}`}>
                      {tpl.label}
                    </p>
                    <p className={`text-xs ${dark ? "text-zinc-500" : "text-zinc-400"}`}>{tpl.blurb}</p>
                  </button>
                );
              })}
            </div>
          </Field>
        </div>
      </div>

      {/* Parties */}
      <div className={section}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8">
          {/* From */}
          <div>
            <p className={heading}>From</p>
            <div className="space-y-3">
              <Field label="Name" dark={dark}>
                <Input value={invoice.from?.name ?? ""} onChange={(v) => onUpdate({ from: { ...invoice.from, name: v } })} dark={dark} placeholder="Your Name" />
              </Field>
              <Field label="Company" dark={dark}>
                <Input value={invoice.from?.company ?? ""} onChange={(v) => onUpdate({ from: { ...invoice.from, company: v } })} dark={dark} placeholder="Your Company" />
              </Field>
              <Field label="Email" dark={dark}>
                <Input type="email" value={invoice.from?.email ?? ""} onChange={(v) => onUpdate({ from: { ...invoice.from, email: v } })} dark={dark} placeholder="you@company.com" />
              </Field>
              <Field label="Address" dark={dark}>
                <Textarea value={invoice.from?.address ?? ""} onChange={(v) => onUpdate({ from: { ...invoice.from, address: v } })} dark={dark} rows={2} placeholder="Street, City, State ZIP" />
              </Field>
            </div>
          </div>

          {/* To */}
          <div>
            <p className={heading}>Bill To</p>
            <div className="space-y-3">
              <Field label="Name" dark={dark}>
                <Input value={invoice.to?.name ?? ""} onChange={(v) => onUpdate({ to: { ...invoice.to, name: v } })} dark={dark} placeholder="Client Name" />
              </Field>
              <Field label="Company" dark={dark}>
                <Input value={invoice.to?.company ?? ""} onChange={(v) => onUpdate({ to: { ...invoice.to, company: v } })} dark={dark} placeholder="Client Company" />
              </Field>
              <Field label="Email" dark={dark}>
                <Input type="email" value={invoice.to?.email ?? ""} onChange={(v) => onUpdate({ to: { ...invoice.to, email: v } })} dark={dark} placeholder="client@email.com" />
              </Field>
              <Field label="Address" dark={dark}>
                <Textarea value={invoice.to?.address ?? ""} onChange={(v) => onUpdate({ to: { ...invoice.to, address: v } })} dark={dark} rows={2} placeholder="Street, City, State ZIP" />
              </Field>
            </div>
          </div>
        </div>
      </div>

      {/* Line Items */}
      <div className={section}>
        <p className={heading}>Line Items</p>
        <InvoiceLineItems
          dark={dark}
          items={invoice.lineItems ?? []}
          currency={invoice.currency ?? DEFAULT_CURRENCY}
          editable
          onUpdate={onUpdateLineItem}
          onAdd={onAddLineItem}
          onRemove={onRemoveLineItem}
        />

        <div className={divider} />

        {/* Totals */}
        <div className="flex justify-end">
          <div className="w-full sm:w-60 space-y-2">
            <div className="flex justify-between text-sm">
              <span className={dark ? "text-zinc-400" : "text-zinc-500"}>Subtotal</span>
              <span className={dark ? "text-zinc-300" : "text-zinc-700"}>{formatCurrency(invoice.subtotal ?? 0, invoice.currency, { maximumFractionDigits: 2 })}</span>
            </div>
            <div className="flex justify-between text-sm items-center">
              <span className={dark ? "text-zinc-400" : "text-zinc-500"}>Tax ({invoice.taxRate ?? 0}%)</span>
              <span className={dark ? "text-zinc-300" : "text-zinc-700"}>{formatCurrency(invoice.taxAmount ?? 0, invoice.currency, { maximumFractionDigits: 2 })}</span>
            </div>
            <div className={`flex justify-between text-sm font-bold pt-2 border-t ${dark ? "border-zinc-700 text-white" : "border-zinc-200 text-zinc-900"}`}>
              <span>Total</span>
              <span>{formatCurrency(invoice.total ?? 0, invoice.currency, { maximumFractionDigits: 2 })}</span>
            </div>
            {(invoice.amountPaid ?? 0) > 0 && (
              <>
                <div className="flex justify-between text-sm">
                  <span className="text-emerald-500">Paid so far</span>
                  <span className="text-emerald-500">{formatCurrency(invoice.amountPaid ?? 0, invoice.currency, { maximumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between text-sm font-semibold">
                  <span className={dark ? "text-zinc-200" : "text-zinc-800"}>Balance due</span>
                  <span className={dark ? "text-zinc-200" : "text-zinc-800"}>{formatCurrency(invoice.balanceDue ?? 0, invoice.currency, { maximumFractionDigits: 2 })}</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Notes */}
      <div className={section}>
        <p className={heading}>Notes</p>
        <Textarea
          value={invoice.notes ?? ""}
          onChange={(v) => onUpdate({ notes: v })}
          dark={dark}
          rows={3}
          placeholder="Payment terms, thank you message, or any additional information…"
        />
      </div>
    </motion.div>
  );
}