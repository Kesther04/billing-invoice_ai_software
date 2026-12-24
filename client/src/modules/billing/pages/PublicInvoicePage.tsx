// client/src/modules/billing/pages/PublicInvoicePage.tsx
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useTheme } from "../../../shared/themes/ThemeContext";
import Loader from "../../../shared/components/Loader";
import { publicInvoiceService } from "../api";
import { useInvoiceTracking } from "../hooks/useInvoiceTracking";
import type { Invoice } from "../types";
import InvoiceLineItems from "../components/InvoiceLineItems";
import InvoiceStatusBadge from "../components/InvoiceStatusBadge";
import { formatCurrency, DEFAULT_CURRENCY } from "../../../shared/utils/formatCurrency";

export default function PublicInvoicePage() {
  const { dark } = useTheme();
  const { token } = useParams<{ token: string }>();

  const [invoice, setInvoice]     = useState<Invoice | null>(null);
  const [isLoading, setLoading]   = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useInvoiceTracking(invoice ? token : undefined);

  useEffect(() => {
    if (!token) return;
    (async () => {
      try {
        setInvoice(await publicInvoiceService.getByToken(token));
      } catch {
        setLoadError("This invoice link is invalid or has expired.");
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const bg    = dark ? "bg-[#080a0f]" : "bg-zinc-50";
  const card  = dark ? "bg-[#0f1117] border-zinc-800" : "bg-white border-zinc-200";
  const muted = dark ? "text-zinc-500" : "text-zinc-400";
  const label = `text-xs font-semibold uppercase tracking-wider mb-1 ${muted}`;
  const value = `text-sm font-medium break-words ${dark ? "text-zinc-200" : "text-zinc-800"}`;

  if (isLoading) {
    return <div className={`min-h-screen ${bg} flex items-center justify-center`}><Loader /></div>;
  }

  if (loadError || !invoice) {
    return (
      <div className={`min-h-screen ${bg} flex flex-col items-center justify-center gap-3 text-center px-4`}>
        <span className={`text-4xl ${muted}`}>◎</span>
        <p className={`text-sm ${muted}`}>{loadError ?? "Invoice not found."}</p>
      </div>
    );
  }

  const brandColor = invoice.brand?.color || "#10b981";
  const logoUrl    = invoice.brand?.logoUrl;
  const payAmount  = invoice.paymentLinkAmount ?? invoice.balanceDue;
  const isDeposit  = invoice.amountPaid === 0 && payAmount < invoice.total;

  return (
    <div className={`min-h-screen ${bg} py-8 sm:py-12 px-3 sm:px-4`}>
      <div className="max-w-2xl mx-auto">
        <div className={`rounded-2xl border overflow-hidden ${card}`}>
          <div className="p-5 sm:p-8">
            <div className="flex items-start justify-between gap-3 mb-6 sm:mb-8">
              <div className="min-w-0 flex items-center gap-3">
                {logoUrl && <img src={logoUrl} alt="Business logo" className="h-10 w-auto object-contain" />}
                <div>
                  <div className={label}>Invoice</div>
                  <h2 className={`text-xl sm:text-2xl font-bold break-words ${dark ? "text-white" : "text-zinc-900"}`}>
                    {invoice.invoiceNumber}
                  </h2>
                </div>
              </div>
              <InvoiceStatusBadge status={invoice.status} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 mb-6 sm:mb-8">
              <div>
                <p className={label}>From</p>
                <p className={value}>{invoice.from.name ?? "—"}</p>
                {invoice.from.company && <p className={`text-sm break-words ${muted}`}>{invoice.from.company}</p>}
                {invoice.from.email && <p className={`text-sm break-words ${muted}`}>{invoice.from.email}</p>}
              </div>
              <div>
                <p className={label}>Bill To</p>
                <p className={value}>{invoice.to.name ?? "—"}</p>
                {invoice.to.company && <p className={`text-sm break-words ${muted}`}>{invoice.to.company}</p>}
                {invoice.to.email && <p className={`text-sm break-words ${muted}`}>{invoice.to.email}</p>}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:gap-6 mb-6 sm:mb-8">
              <div><p className={label}>Issue Date</p><p className={value}>{invoice.issueDate}</p></div>
              <div><p className={label}>Due Date</p><p className={value}>{invoice.dueDate}</p></div>
            </div>

            <div className={`border-t mb-6 ${dark ? "border-zinc-800" : "border-zinc-100"}`} />

            <InvoiceLineItems dark={dark} items={invoice.lineItems} currency={invoice.currency ?? DEFAULT_CURRENCY} editable={false} />

            <div className="mt-6 flex justify-end">
              <div className="w-full sm:w-64">
                <div className="flex justify-between py-1.5 text-sm">
                  <span className={muted}>Subtotal</span>
                  <span className={dark ? "text-zinc-300" : "text-zinc-700"}>{formatCurrency(invoice.subtotal, invoice.currency)}</span>
                </div>
                <div className="flex justify-between py-1.5 text-sm">
                  <span className={muted}>Tax ({invoice.taxRate}%)</span>
                  <span className={dark ? "text-zinc-300" : "text-zinc-700"}>{formatCurrency(invoice.taxAmount, invoice.currency)}</span>
                </div>
                {invoice.discountAmount > 0 && (
                  <div className="flex justify-between py-1.5 text-sm">
                    <span className={muted}>Discount</span>
                    <span className={dark ? "text-zinc-300" : "text-zinc-700"}>-{formatCurrency(invoice.discountAmount, invoice.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-3 mt-1 border-t border-zinc-200 dark:border-zinc-700">
                  <span className={`font-semibold ${dark ? "text-white" : "text-zinc-900"}`}>Total</span>
                  <span className="font-bold text-lg" style={{ color: brandColor }}>
                    {formatCurrency(invoice.total, invoice.currency)}
                  </span>
                </div>
                {invoice.amountPaid > 0 && invoice.balanceDue > 0 && (
                  <>
                    <div className="flex justify-between py-1.5 text-sm">
                      <span className={muted}>Paid so far</span>
                      <span className={dark ? "text-zinc-300" : "text-zinc-700"}>-{formatCurrency(invoice.amountPaid, invoice.currency)}</span>
                    </div>
                    <div className="flex justify-between py-1.5 text-sm font-semibold">
                      <span className={dark ? "text-white" : "text-zinc-900"}>Still to pay</span>
                      <span className={dark ? "text-white" : "text-zinc-900"}>{formatCurrency(invoice.balanceDue, invoice.currency)}</span>
                    </div>
                  </>
                )}
              </div>
            </div>

            {invoice.notes && (
              <div className={`mt-8 pt-6 border-t ${dark ? "border-zinc-800" : "border-zinc-100"}`}>
                <p className={label}>Notes</p>
                <p className={`text-sm mt-1 break-words whitespace-pre-line ${muted}`}>{invoice.notes}</p>
              </div>
            )}

            {invoice.status !== "paid" && invoice.status !== "cancelled" && invoice.paymentLink && (
              <div className="mt-8 flex justify-center">
                <a
                  href={invoice.paymentLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-6 py-3 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25 transition-all"
                >
                  Pay {formatCurrency(payAmount, invoice.currency)}{isDeposit ? " deposit" : " now"}
                </a>
              </div>
            )}

            {invoice.status === "cancelled" && (
              <p className={`mt-8 text-center text-sm font-medium ${muted}`}>This invoice was cancelled. You don't need to pay it.</p>
            )}

            {invoice.status === "paid" && (
              <p className="mt-8 text-center text-sm font-medium text-emerald-500">✓ This invoice has been paid.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}