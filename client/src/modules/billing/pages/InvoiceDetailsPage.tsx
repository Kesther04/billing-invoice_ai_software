import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate, useParams } from "react-router-dom";
import { useTheme } from "../../../shared/themes/ThemeContext";
import ErrorBanner from "../../../shared/components/ErrorBanner";
import Loader from "../../../shared/components/Loader";
import type { Invoice, LineItem } from "../types";
import InvoicePreview from "../components/InvoicePreview";
import InvoiceEditor from "../components/InvoiceEditor";
import { useInvoice } from "../hooks/useInvoice";
import InvoiceViewReceipt from "../components/InvoiceViewReceipt";
import { invoiceBillingService } from "../api";



type LocalView = "preview" | "edit";

function recalc(inv: Invoice): Invoice {
  const subtotal  = inv.lineItems.reduce((s, li) => s + li.total, 0);
  const taxAmount = subtotal * (inv.taxRate / 100);
  return { ...inv, subtotal, taxAmount, total: subtotal + taxAmount - inv.discountAmount };
}

export default function InvoiceDetailsPage() {
  const { dark } = useTheme();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const [invoice, setInvoice]     = useState<Invoice | null>(null);
  const [isLoading, setLoading]   = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView]           = useState<LocalView>("preview");
  const [isSaving, setIsSaving]   = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved]         = useState(false);

  const { getInvoice, updateInvoice } = useInvoice();

  const loadInvoice = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    try {
      const result = await getInvoice(id);
      if (result) {
        setInvoice(result);
      } else {
        setLoadError("This invoice doesn't exist or you don't have access to it.");
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Couldn't load this invoice. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [id, getInvoice]);

  useEffect(() => {
    loadInvoice();
  }, [loadInvoice]);

  const patch = (updates: Partial<Invoice>) => {
    setInvoice((inv) => (inv ? recalc({ ...inv, ...updates }) : inv));
  };

  const patchLineItem = (lineId: string, updates: Partial<LineItem>) => {
    setInvoice((inv) => {
      if (!inv) return inv;
      const lineItems = inv.lineItems.map((li) =>
        li.id === lineId
          ? { ...li, ...updates, total: (updates.quantity ?? li.quantity) * (updates.unitPrice ?? li.unitPrice) }
          : li
      );
      return recalc({ ...inv, lineItems });
    });
  };

  const addLineItem = () => {
    setInvoice((inv) =>
      inv
        ? { ...inv, lineItems: [...inv.lineItems, { id: crypto.randomUUID(), description: "", quantity: 1, unitPrice: 0, total: 0 }] }
        : inv
    );
  };

  const removeLineItem = (lineId: string) => {
    setInvoice((inv) => (inv ? recalc({ ...inv, lineItems: inv.lineItems.filter((li) => li.id !== lineId) }) : inv));
  };

  const handleSave = async () => {
    if (!invoice) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      const result = await updateInvoice(invoice.id, invoice);
      if (!result) {
        throw new Error("Couldn't save your changes — please try again.");
      }
      setInvoice(result);
      setView("preview");
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Couldn't save your changes. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

    
  // inside the component, near handleSave:
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const handleSend = async () => {
    if (!invoice) return;
    setIsSending(true);
    setSendError(null);
    try {
      setInvoice(await invoiceBillingService.send(invoice.id));
    } catch (error) {
      setSendError(error instanceof Error ? error.message : "Couldn't send this invoice.");
    } finally {
      setIsSending(false);
    }
  };

  const bg = dark ? "bg-[#080a0f]" : "bg-zinc-50";
  const muted = dark ? "text-zinc-500" : "text-zinc-400";

  if (isLoading) {
    return (
      <div className={`min-h-screen ${bg} flex items-center justify-center`}>
        <Loader />
      </div>
    );
  }

  if (loadError || !invoice) {
    return (
      <div className={`min-h-screen ${bg} flex flex-col items-center justify-center gap-4 text-center px-4`}>
        <span className={`text-4xl ${muted}`}>◎</span>
        <p className={`text-sm ${muted}`}>{loadError ?? "This invoice doesn't exist or you don't have access to it."}</p>
        <div className="flex items-center gap-4">
          <button
            onClick={loadInvoice}
            className={`text-xs font-medium ${dark ? "text-zinc-300 hover:text-white" : "text-zinc-600 hover:text-zinc-900"}`}
          >
            Try again
          </button>
          <button
            onClick={() => navigate("/billing/invoices")}
            className={`text-xs font-medium ${dark ? "text-emerald-400 hover:text-emerald-300" : "text-emerald-600 hover:text-emerald-500"}`}
          >
            ← Back to invoices
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${bg} transition-colors`}>
      <div className="max-w-3xl mx-auto px-3 sm:px-4 py-6 sm:py-10">

        <AnimatePresence>
          {saved && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-50 bg-emerald-500 text-white text-xs sm:text-sm font-medium px-4 sm:px-5 py-2 sm:py-2.5 rounded-full shadow-xl text-center max-w-[90vw]"
            >
              ✓ Invoice saved successfully
            </motion.div>
          )}
        </AnimatePresence>

        {saveError && (
          <div className="mb-5">
            <ErrorBanner message={saveError} dark={dark} />
          </div>
        )}

        <AnimatePresence mode="wait">
          {view === "preview" ? (
            <motion.div
              key="preview"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
            
              <InvoiceViewReceipt invoice={invoice} dark={dark} />
              {invoice.status === "draft" && (
                <button onClick={handleSend} disabled={isSending} className="/* same style as the Save button */">
                  {isSending ? "Sending…" : "Send Invoice"}
                </button>
              )}

              <InvoicePreview
                dark={dark}
                invoice={invoice}
                onEdit={() => setView("edit")}
                onSave={handleSave}
                onReset={() => navigate("/billing/invoices")}
                isSaving={isSaving}
              />
            </motion.div>
          ) : (
            <motion.div
              key="edit"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              <InvoiceEditor
                dark={dark}
                invoice={invoice}
                onUpdate={patch}
                onUpdateLineItem={patchLineItem}
                onAddLineItem={addLineItem}
                onRemoveLineItem={removeLineItem}
                onPreview={() => setView("preview")}
                onSave={handleSave}
                isSaving={isSaving}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}