import { useRef, useState } from "react";
import { motion } from "framer-motion";
import type { Invoice } from "../types";
import InvoiceLineItems from "./InvoiceLineItems";
import InvoiceStatusBadge from "./InvoiceStatusBadge";
import { formatCurrency, DEFAULT_CURRENCY } from "../../../shared/utils/formatCurrency";
import { generateInvoicePdf } from "../../../shared/utils/generatePdf";
import { invoiceBillingService } from "../api";

interface Props {
  dark: boolean;
  invoice: Partial<Invoice>;
  onEdit: () => void;
  onSave: () => void;
  onReset: () => void;
  onSend?: () => void;
  isSaving?: boolean;
  isSending?: boolean;
  sendError?: string | null;
}

const fmt = (n = 0, currency: string = DEFAULT_CURRENCY) => formatCurrency(n, currency);

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num) || full.length !== 6) return `rgba(16, 185, 129, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function SummaryRow({
  label,
  value,
  bold,
  dark,
  accent,
}: {
  label: string;
  value: string;
  bold?: boolean;
  dark: boolean;
  accent?: string;
}) {
  return (
    <div className={`flex justify-between items-center py-1.5 ${bold ? "pt-3 mt-1 border-t " + (dark ? "border-zinc-700" : "border-zinc-200") : ""}`}>
      <span
        className={`text-sm ${bold ? "font-semibold " + (dark ? "text-white" : "text-zinc-900") : dark ? "text-zinc-400" : "text-zinc-500"}`}
      >
        {label}
      </span>
      <span
        className={`text-sm ${bold ? "font-bold text-base sm:text-lg" : dark ? "text-zinc-300" : "text-zinc-700"} ${bold && !accent ? (dark ? "text-white" : "text-zinc-900") : ""}`}
        style={bold && accent ? { color: accent } : undefined}
      >
        {value}
      </span>
    </div>
  );
}

export default function InvoicePreview({
  dark, invoice, onEdit, onSave, onReset, onSend, isSaving, isSending, sendError,
}: Props) {

  const docRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"invoice" | "payment" | "balance" | null>(null);
  const [isRequestingBalanceLink, setIsRequestingBalanceLink] = useState(false);
  const [balanceLinkError, setBalanceLinkError] = useState<string | null>(null);

  const brandColor = invoice.brand?.color || "#10b981";
  const template = invoice.brand?.template ?? "classic";
  const logoUrl = invoice.brand?.logoUrl;
  const isDraft = (invoice.status ?? "draft") === "draft";

  const card = dark ? "bg-[#0f1117] border-zinc-800" : "bg-white border-zinc-200";
  const muted = dark ? "text-zinc-500" : "text-zinc-400";
  const label = `text-xs font-semibold uppercase tracking-wider mb-1 ${muted}`;
  const value = `text-sm font-medium break-words ${dark ? "text-zinc-200" : "text-zinc-800"}`;

  const handleDownloadPdf = async () => {
    setExportError(null);
    setIsExporting(true);
    try {
      await generateInvoicePdf(docRef.current, invoice.invoiceNumber || "invoice");
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Couldn't generate the PDF — please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  const copyLink = async (kind: "invoice" | "payment" | "balance", url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // clipboard can fail silently (permissions, insecure context) — not worth surfacing an error for
    }
  };

  const publicInvoiceUrl = invoice.publicToken
    ? `${window.location.origin}/invoice/${invoice.publicToken}`
    : null;

  // Phase 10 — once a deposit (or any partial payment) has been paid, the
  // original paymentLink (captured at send-time) is stale: it was for that
  // first amount. This requests a fresh link for whatever's left.
  const hasRemainingBalance = (invoice.balanceDue ?? 0) > 0 && !isDraft;

  const handleRequestBalanceLink = async () => {
    if (!invoice.id) return;
    setBalanceLinkError(null);
    setIsRequestingBalanceLink(true);
    try {
      const { url } = await invoiceBillingService.requestPaymentLink(invoice.id);
      await copyLink("balance", url);
    } catch (err) {
      setBalanceLinkError(err instanceof Error ? err.message : "Couldn't generate a payment link for the remaining balance.");
    } finally {
      setIsRequestingBalanceLink(false);
    }
  };

  const Logo = logoUrl ? (
    <img src={logoUrl} alt="Business logo" className="h-10 w-auto object-contain" />
  ) : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="w-full max-w-3xl mx-auto"
    >
      {/* Actions bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <button
          onClick={onReset}
          className={`text-sm flex items-center gap-1.5 ${dark ? "text-zinc-500 hover:text-zinc-300" : "text-zinc-400 hover:text-zinc-700"} transition-colors`}
        >
          ← Back
        </button>
        <div className="flex items-center gap-2.5 sm:gap-3 ml-auto">
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={handleDownloadPdf}
            disabled={isExporting}
            className={`px-3.5 sm:px-4 py-2 rounded-xl text-sm font-medium border transition-all disabled:opacity-60 ${
              dark
                ? "border-zinc-700 text-zinc-300 hover:border-zinc-500"
                : "border-zinc-200 text-zinc-600 hover:border-zinc-400"
            }`}
          >
            {isExporting ? "Generating…" : "Download PDF"}
          </motion.button>

          {isDraft ? (
            <>
              <motion.button
                whileTap={{ scale: 0.97 }}
                onClick={onEdit}
                className={`px-3.5 sm:px-4 py-2 rounded-xl text-sm font-medium border transition-all ${
                  dark
                    ? "border-zinc-700 text-zinc-300 hover:border-zinc-500"
                    : "border-zinc-200 text-zinc-600 hover:border-zinc-400"
                }`}
              >
                Edit
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.97 }}
                onClick={onSave}
                disabled={isSaving}
                className="px-4 sm:px-5 py-2 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25 transition-all disabled:opacity-60"
              >
                {isSaving ? "Saving…" : "Save Invoice"}
              </motion.button>
              {onSend && (
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={onSend}
                  disabled={isSending}
                  className="px-4 sm:px-5 py-2 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/25 transition-all disabled:opacity-60"
                >
                  {isSending ? "Sending…" : "Send Invoice"}
                </motion.button>
              )}
            </>
          ) : (
            <>
              {publicInvoiceUrl && (
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={() => copyLink("invoice", publicInvoiceUrl)}
                  className={`px-3.5 sm:px-4 py-2 rounded-xl text-sm font-medium border transition-all ${
                    dark
                      ? "border-zinc-700 text-zinc-300 hover:border-zinc-500"
                      : "border-zinc-200 text-zinc-600 hover:border-zinc-400"
                  }`}
                >
                  {copied === "invoice" ? "Copied ✓" : "Copy Invoice Link"}
                </motion.button>
              )}
              {invoice.paymentLink && (
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={() => copyLink("payment", invoice.paymentLink!)}
                  className="px-4 sm:px-5 py-2 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25 transition-all"
                >
                  {copied === "payment" ? "Copied ✓" : "Copy Payment Link"}
                </motion.button>
              )}
              {hasRemainingBalance && (
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={handleRequestBalanceLink}
                  disabled={isRequestingBalanceLink}
                  title={`Request ${fmt(invoice.balanceDue, invoice.currency)} — the remaining balance`}
                  className={`px-3.5 sm:px-4 py-2 rounded-xl text-sm font-medium border transition-all disabled:opacity-60 ${
                    dark ? "border-teal-700 text-teal-300 hover:border-teal-500" : "border-teal-200 text-teal-700 hover:border-teal-400"
                  }`}
                >
                  {isRequestingBalanceLink
                    ? "Requesting…"
                    : copied === "balance"
                    ? "Link copied ✓"
                    : `Request Balance (${fmt(invoice.balanceDue, invoice.currency)})`}
                </motion.button>
              )}
            </>
          )}
        </div>
      </div>

      {sendError && (
        <p className="text-xs text-red-500 mb-3 text-right">{sendError}</p>
      )}

      {balanceLinkError && (
        <p className="text-xs text-red-500 mb-3 text-right">{balanceLinkError}</p>
      )}

      {exportError && (
        <p className="text-xs text-red-500 mb-3 text-right">{exportError}</p>
      )}

      {/* Invoice card — this is exactly what gets exported to PDF */}
      <div ref={docRef} className={`rounded-2xl border overflow-hidden ${card}`}>
        {/* ── Modern: full-width colored band ── */}
        {template === "modern" && (
          <div className="px-4 sm:px-8 py-5 sm:py-6 flex flex-col items-center text-center gap-2" style={{ backgroundColor: brandColor }}>
            {Logo}
            <h2 className="text-xl sm:text-2xl font-bold text-white break-words">{invoice.invoiceNumber ?? "—"}</h2>
            <InvoiceStatusBadge status={invoice.status ?? "draft"} />
          </div>
        )}

        <div className="p-4 sm:p-8">
          {/* ── Classic / Minimal: inline header row ── */}
          {template !== "modern" && (
            <div
              className={`flex items-start justify-between gap-3 mb-6 sm:mb-8 ${
                template === "classic" ? "pb-6 border-b-2" : ""
              }`}
              style={template === "classic" ? { borderColor: hexToRgba(brandColor, 0.4) } : undefined}
            >
              <div className="min-w-0 flex items-center gap-3">
                {template === "classic" && Logo}
                <div>
                  <div className={`text-xs font-semibold uppercase tracking-widest mb-1 ${muted}`}>Invoice</div>
                  <h2 className={`text-xl sm:text-2xl font-bold break-words ${dark ? "text-white" : "text-zinc-900"}`}>
                    {invoice.invoiceNumber ?? "—"}
                  </h2>
                </div>
              </div>
              <div className="shrink-0 flex flex-col items-end gap-2">
                {template === "minimal" && Logo}
                <InvoiceStatusBadge status={invoice.status ?? "draft"} />
              </div>
            </div>
          )}

          {/* From / To */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 mb-6 sm:mb-8">
            <div>
              <p className={label}>From</p>
              <p className={value}>{invoice.from?.name ?? "—"}</p>
              {invoice.from?.company && <p className={`text-sm break-words ${muted}`}>{invoice.from.company}</p>}
              {invoice.from?.email && <p className={`text-sm break-words ${muted}`}>{invoice.from.email}</p>}
              {invoice.from?.address && <p className={`text-sm break-words ${muted}`}>{invoice.from.address}</p>}
            </div>
            <div>
              <p className={label}>Bill To</p>
              <p className={value}>{invoice.to?.name ?? "—"}</p>
              {invoice.to?.company && <p className={`text-sm break-words ${muted}`}>{invoice.to.company}</p>}
              {invoice.to?.email && <p className={`text-sm break-words ${muted}`}>{invoice.to.email}</p>}
              {invoice.to?.address && <p className={`text-sm break-words ${muted}`}>{invoice.to.address}</p>}
            </div>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 sm:gap-6 mb-6 sm:mb-8">
            <div>
              <p className={label}>Issue Date</p>
              <p className={value}>{invoice.issueDate ?? "—"}</p>
            </div>
            <div>
              <p className={label}>Due Date</p>
              <p className={value}>{invoice.dueDate ?? "—"}</p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <p className={label}>Currency</p>
              <p className={value}>{invoice.currency ?? "USD"}</p>
            </div>
            {invoice.depositAmount != null && invoice.depositAmount > 0 && (invoice.amountPaid ?? 0) === 0 && (
              <div className="col-span-2 sm:col-span-1">
                <p className={label}>Deposit Required</p>
                <p className={value}>{fmt(invoice.depositAmount, invoice.currency)}</p>
              </div>
            )}
          </div>

          {/* Divider */}
          <div className={`border-t mb-6 ${dark ? "border-zinc-800" : "border-zinc-100"}`} />

          {/* Line items */}
          <InvoiceLineItems
            dark={dark}
            items={invoice.lineItems ?? []}
            currency={invoice.currency ?? DEFAULT_CURRENCY}
            editable={false}
          />

          {/* Totals */}
          <div className="mt-6 flex justify-end">
            <div className="w-full sm:w-64">
              <SummaryRow label="Subtotal" value={fmt(invoice.subtotal, invoice.currency)} dark={dark} />
              <SummaryRow label={`Tax (${invoice.taxRate ?? 0}%)`} value={fmt(invoice.taxAmount, invoice.currency)} dark={dark} />
              {(invoice.discountAmount ?? 0) > 0 && (
                <SummaryRow label="Discount" value={`-${fmt(invoice.discountAmount, invoice.currency)}`} dark={dark} />
              )}
              <SummaryRow label="Total" value={fmt(invoice.total, invoice.currency)} bold dark={dark} accent={template !== "minimal" ? brandColor : undefined} />
              {(invoice.amountPaid ?? 0) > 0 && (
                <>
                  <SummaryRow label="Paid so far" value={`-${fmt(invoice.amountPaid, invoice.currency)}`} dark={dark} />
                  <SummaryRow label="Balance due" value={fmt(invoice.balanceDue, invoice.currency)} bold dark={dark} />
                </>
              )}
            </div>
          </div>

          {/* Notes */}
          {invoice.notes && (
            <div className={`mt-8 pt-6 border-t ${dark ? "border-zinc-800" : "border-zinc-100"}`}>
              <p className={label}>Notes</p>
              <p className={`text-sm mt-1 break-words ${dark ? "text-zinc-400" : "text-zinc-500"}`}>{invoice.notes}</p>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}