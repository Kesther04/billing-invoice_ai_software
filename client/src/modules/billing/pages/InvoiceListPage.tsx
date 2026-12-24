import React, { useState, useEffect, useMemo, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { nanoid } from "nanoid";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../../../shared/themes/ThemeContext";
import { formatCurrency, DEFAULT_CURRENCY } from "../../../shared/utils/formatCurrency";
import ErrorBanner from "../../../shared/components/ErrorBanner";
import type { Invoice, InvoiceBrand, InvoiceStatus, LineItem } from "../types";
import InvoiceEditor from "../components/InvoiceEditor";
import InvoicePreview from "../components/InvoicePreview";
import InvoiceStatusBadge from "../components/InvoiceStatusBadge";
import { useInvoice } from "../hooks/useInvoice";
import { useBrandSettings } from "../hooks/useBrandSettings";
import { useAuth } from "../../auth/context/AuthContext";
import { Plus, Repeat, Sparkles } from "lucide-react";

/* ─────────────────────────────────────────────────────────────────
   TYPES
───────────────────────────────────────────────────────────────── */
type ViewName = "list" | "preview" | "edit" | "create";

interface ListViewState  { name: "list" }
interface PreviewState   { name: "preview";  invoice: Invoice }
interface EditState      { name: "edit";     invoice: Invoice }
interface CreateState    { name: "create";   invoice: Invoice }
type ViewState = ListViewState | PreviewState | EditState | CreateState;

/* ─────────────────────────────────────────────────────────────────
   HELPERS
───────────────────────────────────────────────────────────────── */
const fmt = (n = 0, c: string = DEFAULT_CURRENCY) => formatCurrency(n, c);

function relDate(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (d === 0) return "Today";
  if (d === 1) return "Yesterday";
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** The logged-in user as the default sender on a new invoice (still editable). */
type Sender = { name?: string; email?: string; company?: string };

function makeFreshInvoice(brand?: InvoiceBrand, sender?: Sender): Invoice {
  const today = new Date();
  const due   = new Date(today);
  due.setDate(due.getDate() + 30);
 
  return {
    id: nanoid(),
    invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
    status: "draft",
    from: { name: sender?.name ?? "", email: sender?.email ?? "", company: sender?.company, address: "" },
    to: { name: "", email: "", company: "", address: "" },
    clientId: null,
    issueDate: today.toISOString().split("T")[0],
    dueDate: due.toISOString().split("T")[0],
    lineItems: [{ id: nanoid(), description: "", quantity: 1, unitPrice: 0, total: 0 }],
    subtotal: 0,taxRate: 10,taxAmount: 0,discountAmount: 0,amountPaid: 0,balanceDue: 0,total: 0,
    currency: DEFAULT_CURRENCY,
    notes: "",
    brand: brand ?? { color: "#10b981", template: "classic" },
    createdAt: today.toISOString(), updatedAt: today.toISOString(),
  };

}

function recalc(inv: Invoice): Invoice {
  const subtotal  = inv.lineItems.reduce((s, li) => s + li.total, 0);
  const taxAmount = subtotal * (inv.taxRate / 100);
  return { ...inv, subtotal, taxAmount, total: subtotal + taxAmount - inv.discountAmount };
}

const FILTER_TABS: { value: InvoiceStatus | "all"; label: string }[] = [
  { value: "all",       label: "All" },
  { value: "draft",     label: "Draft" },
  { value: "pending",   label: "Sent" },
  { value: "viewed",    label: "Viewed" },
  { value: "partially_paid", label: "Part paid" },
  { value: "paid",      label: "Paid" },
  { value: "overdue",   label: "Overdue" },
  { value: "cancelled", label: "Cancelled" },
];

/* ─────────────────────────────────────────────────────────────────
   MAIN PAGE
───────────────────────────────────────────────────────────────── */
export default function InvoiceListPage() {
  const { dark } = useTheme();
  const navigate = useNavigate();

  /* ── state ─────────────────────────────────────────────────── */
  const [invoices, setInvoices]         = useState<Invoice[]>([]);
  const [isLoading, setIsLoading]       = useState(true);
  const [listError, setListError]       = useState<string | null>(null);
  const [view, setView]                 = useState<ViewState>({ name: "list" });
  const [query, setQuery]               = useState("");
  const [activeFilter, setActiveFilter] = useState<InvoiceStatus | "all">("all");
  const [isSaving, setIsSaving]         = useState(false);
  const [saveError, setSaveError]       = useState<string | null>(null);
  const [saved, setSaved]               = useState(false);
  const [sendError, setSendError]       = useState<string | null>(null); // ← new

  const { listInvoices, createInvoice, updateInvoice, sendInvoice, sending } = useInvoice(); // ← sendInvoice, sending added
  const { lastBrand, rememberBrand } = useBrandSettings();
  const { user, organization } = useAuth();
  const sender = useMemo<Sender>(() => ({
    name: user?.name,
    email: user?.email,
    company: organization?.type === "ORGANIZATION" ? organization.name : undefined,
  }), [user, organization]);

  /* ── load from API ─────────────────────────────────────────── */
  const loadInvoices = useCallback(async () => {
    setIsLoading(true);
    setListError(null);
    try {
      const result = await listInvoices();
      if (result) setInvoices(result);
    } catch (error) {
      setListError(
        error instanceof Error ? error.message : "Couldn't load your invoices. Check your connection and try again."
      );
    } finally {
      setIsLoading(false);
    }
  }, [listInvoices]);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  /* ── derived ────────────────────────────────────────────────── */
  const filtered = useMemo(() =>
    invoices.filter((inv) => {
      const q = query.toLowerCase();
      const matchQ = !q
        || inv.invoiceNumber.toLowerCase().includes(q)
        || (inv.to.name ?? "").toLowerCase().includes(q)
        || (inv.to.company ?? "").toLowerCase().includes(q);
      return matchQ && (activeFilter === "all" || inv.status === activeFilter);
    }),
  [invoices, query, activeFilter]);

  /* ── active invoice helper ──────────────────────────────────── */
  const activeInvoice: Invoice | null =
    view.name === "preview" || view.name === "edit" || view.name === "create"
      ? (view as PreviewState | EditState | CreateState).invoice
      : null;

  /* ── invoice mutation ───────────────────────────────────────── */
  const patchActive = useCallback((updates: Partial<Invoice>) => {
    setView((v) => {
      if (v.name !== "edit" && v.name !== "create") return v;
      return { ...v, invoice: recalc({ ...v.invoice, ...updates }) };
    });
  }, []);

  const patchLineItem = useCallback((id: string, updates: Partial<LineItem>) => {
    setView((v) => {
      if (v.name !== "edit" && v.name !== "create") return v;
      const lineItems = v.invoice.lineItems.map((li) =>
        li.id === id
          ? { ...li, ...updates, total: (updates.quantity ?? li.quantity) * (updates.unitPrice ?? li.unitPrice) }
          : li
      );
      return { ...v, invoice: recalc({ ...v.invoice, lineItems }) };
    });
  }, []);

  const addLineItem = useCallback(() => {
    setView((v) => {
      if (v.name !== "edit" && v.name !== "create") return v;
      return {
        ...v,
        invoice: {
          ...v.invoice,
          lineItems: [
            ...v.invoice.lineItems,
            { id: nanoid(), description: "", quantity: 1, unitPrice: 0, total: 0 },
          ],
        },
      };
    });
  }, []);

  const removeLineItem = useCallback((id: string) => {
    setView((v) => {
      if (v.name !== "edit" && v.name !== "create") return v;
      return { ...v, invoice: recalc({ ...v.invoice, lineItems: v.invoice.lineItems.filter((li) => li.id !== id) }) };
    });
  }, []);

  /* ── save — same invoiceService used by AiInvoicePage ─────────
     A manually created invoice and an AI-drafted invoice both end up
     here: same endpoint, same shape, no distinction once persisted. */
  const handleSave = useCallback(async () => {
    if (!activeInvoice) return;

    setIsSaving(true);
    setSaveError(null);

    try {
      let result: Invoice;

      if (view.name === "create") {
        const inv = await createInvoice(activeInvoice);

        if (!inv) {
          throw new Error("Invoice creation failed — please try again.");
        }
        result = inv;

        setInvoices((prev) => [result, ...prev]);
      } else {
        const inv = await updateInvoice(activeInvoice.id, activeInvoice);

        if (!inv) {
          throw new Error("Invoice update failed — please try again.");
        }
        result = inv;

        setInvoices((prev) =>
          prev.map((invoice) =>
            invoice.id === result.id ? result : invoice
          )
        );
      }

      if (result.brand) rememberBrand(result.brand);

      setView({
        name: "preview",
        invoice: result,
      });

      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Couldn't save this invoice. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }, [
    activeInvoice,
    view.name,
    createInvoice,
    updateInvoice,
    rememberBrand,
  ]);

  /* ── send — flips draft → pending, generates the payment link, emails the client ── */
  const handleSend = useCallback(async () => {
    if (!activeInvoice) return;

    setSendError(null);

    try {
      const result = await sendInvoice(activeInvoice.id);
      if (!result) return;
      setInvoices((prev) => prev.map((inv) => (inv.id === result.id ? result : inv)));
      setView({ name: "preview", invoice: result });
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Couldn't send this invoice. Please try again.");
    }
  }, [activeInvoice, sendInvoice]);

  /* ── step indicator logic ──────────────────────────────────── */
  const steps: { name: ViewName; label: string }[] = view.name === "list"
    ? [{ name: "list", label: "All Invoices" }]
    : view.name === "create"
    ? [
        { name: "list",   label: "All Invoices" },
        { name: "create", label: "New Invoice"   },
      ]
    : [
        { name: "list",    label: "All Invoices" },
        { name: "preview", label: "Preview"      },
        ...(view.name === "edit" ? [{ name: "edit" as ViewName, label: "Edit" }] : []),
      ];

  /* ── theme shortcuts ────────────────────────────────────────── */
  const bg     = dark ? "bg-[#080a0f]" : "bg-zinc-50";
  const card   = dark ? "bg-[#0f1117] border-zinc-800" : "bg-white border-zinc-200";
  const muted  = dark ? "text-zinc-500" : "text-zinc-400";
  const strong = dark ? "text-zinc-100" : "text-zinc-900";

  const stepActive   = "text-emerald-500 font-semibold";
  const stepDone     = dark ? "text-zinc-400" : "text-zinc-500";
  const stepInactive = dark ? "text-zinc-700" : "text-zinc-300";

  /* ─────────────────────────────────────────────────────────────
     RENDER
  ───────────────────────────────────────────────────────────── */
  return (
    <div className={`min-h-screen ${bg} transition-colors`}>
      <div className="max-w-3xl mx-auto px-3 sm:px-4 py-6 sm:py-10">

        {/* ── Step indicator ── */}
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 mb-8 sm:mb-10 text-center">
          {steps.map((s, i) => {
            const isCurrent = s.name === view.name;
            const isPast    = i < steps.findIndex((x) => x.name === view.name);
            return (
              <React.Fragment key={s.name}>
                <button
                  onClick={() => {
                    if (s.name === "list") setView({ name: "list" });
                    else if (s.name === "preview" && activeInvoice) setView({ name: "preview", invoice: activeInvoice });
                  }}
                  className={`text-xs font-medium transition-colors ${
                    isCurrent ? stepActive : isPast ? stepDone : stepInactive
                  } ${(s.name === "list" || (s.name === "preview" && activeInvoice)) ? "cursor-pointer hover:text-emerald-400" : "cursor-default"}`}
                >
                  {isPast ? "✓ " : `${i + 1}. `}{s.label}
                </button>
                {i < steps.length - 1 && (
                  <span className={`text-xs ${dark ? "text-zinc-800" : "text-zinc-300"}`}>/</span>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* ── Saved toast ── */}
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

        {/* ── Save error ── */}
        {saveError && (view.name === "edit" || view.name === "create") && (
          <div className="mb-5">
            <ErrorBanner message={saveError} dark={dark} />
          </div>
        )}

        {/* ── Step content ── */}
        <AnimatePresence mode="wait">

          {/* ════════════ VIEW: LIST ════════════ */}
          {view.name === "list" && (
            <motion.div
              key="list"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              {/* Header */}
              <div className="mb-6 sm:mb-8 text-center">
                <div className="inline-flex items-center gap-2 mb-4">
                  <span className={`text-2xl ${dark ? "text-emerald-400" : "text-emerald-600"}`}>✦</span>
                  <span className={`text-xs font-semibold tracking-[0.2em] uppercase ${dark ? "text-emerald-400" : "text-emerald-600"}`}>
                    Billing
                  </span>
                </div>
                <h1 className={`text-2xl sm:text-3xl font-bold tracking-tight mb-2 ${dark ? "text-white" : "text-zinc-900"}`}>
                  Your Invoices
                </h1>
                <p className={`text-sm italic ${muted}`}>
                  {isLoading ? "Loading…" : `${invoices.length} total · click any invoice to view or edit`}
                </p>
              </div>

              {listError && (
                <div className="mb-6">
                  <ErrorBanner message={listError} dark={dark} onRetry={loadInvoices} />
                </div>
              )}

              {/* ── Create new invoice button ── */}
              <div className="flex flex-col md:flex-row items-stretch xs:items-center justify-center gap-3 mb-8">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setView({ name: "create", invoice: makeFreshInvoice(lastBrand, sender) })}
                  className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25 transition-all"
                >
                  <Plus className="w-4 h-4 stroke-[2.2]" />
                  Create New Invoice
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => navigate("/billing/ai")}
                  className={`flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
                    dark
                      ? "border-zinc-700 text-zinc-300 hover:border-emerald-500/50"
                      : "border-zinc-200 text-zinc-600 hover:border-emerald-300"
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  Describe it instead
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => navigate("/billing/recurring")}
                  className={`flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
                    dark
                      ? "border-zinc-700 text-zinc-300 hover:border-emerald-500/50"
                      : "border-zinc-200 text-zinc-600 hover:border-emerald-300"
                  }`}
                >
                  <Repeat className="w-4 h-4" />
                  Recurring invoices
                </motion.button>
              </div>

              {/* ── Search + filter ── */}
              <div className={`rounded-2xl border mb-4 overflow-hidden ${card}`}>
                <div className={`flex items-center gap-3 px-3 sm:px-4 py-3 border-b ${dark ? "border-zinc-800" : "border-zinc-100"}`}>
                  <span className={`text-sm ${muted}`}>⌕</span>
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search by client, company, or invoice number…"
                    className={`flex-1 min-w-0 bg-transparent text-sm outline-none ${dark ? "text-zinc-200 placeholder:text-zinc-600" : "text-zinc-800 placeholder:text-zinc-400"}`}
                  />
                  {query && (
                    <button
                      onClick={() => setQuery("")}
                      className={`text-xs ${muted} hover:text-zinc-300 transition-colors shrink-0`}
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className={`flex items-center gap-1 px-3 py-2 overflow-x-auto ${dark ? "bg-zinc-900/30" : "bg-zinc-50"}`}>
                  {FILTER_TABS.map((tab) => (
                    <button
                      key={tab.value}
                      onClick={() => setActiveFilter(tab.value)}
                      className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                        activeFilter === tab.value
                          ? "bg-emerald-500 text-white shadow-sm shadow-emerald-500/30"
                          : dark
                          ? "text-zinc-400 hover:text-zinc-200 hover:bg-white/5"
                          : "text-zinc-500 hover:text-zinc-700 hover:bg-zinc-100"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                  <span className={`ml-auto pl-2 shrink-0 text-xs ${muted}`}>
                    {filtered.length} invoice{filtered.length !== 1 ? "s" : ""}
                  </span>
                </div>
              </div>

              {/* ── Invoice list ── */}
              <div className={`rounded-2xl border overflow-hidden ${card}`}>
                <AnimatePresence initial={false}>
                  {isLoading ? (
                    <motion.div
                      key="loading"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex flex-col items-center py-20 gap-3 text-center"
                    >
                      <div className="w-6 h-6 border-2 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin" />
                      <p className={`text-sm ${muted}`}>Loading your invoices…</p>
                    </motion.div>
                  ) : filtered.length === 0 ? (
                    <motion.div
                      key="empty"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex flex-col items-center py-20 gap-4 text-center px-4"
                    >
                      <span className={`text-4xl ${muted}`}>◎</span>
                      <p className={`text-sm ${muted}`}>
                        {listError
                          ? "Couldn't load invoices right now"
                          : query || activeFilter !== "all"
                          ? "No invoices match your search or filter"
                          : "No invoices yet — create your first one"}
                      </p>
                      {!query && activeFilter === "all" && !listError && (
                        <button
                          onClick={() => setView({ name: "create", invoice: makeFreshInvoice(lastBrand, sender) })}
                          className={`text-xs font-medium transition-colors ${dark ? "text-emerald-400 hover:text-emerald-300" : "text-emerald-600 hover:text-emerald-500"}`}
                        >
                          + Create invoice →
                        </button>
                      )}
                    </motion.div>
                  ) : (
                    filtered.map((inv, i) => (
                      <motion.button
                        key={inv.id}
                        layout
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ delay: i * 0.04, duration: 0.22 }}
                        onClick={() => setView({ name: "preview", invoice: inv })}
                        className={`group w-full text-left flex items-center gap-3 sm:gap-4 px-3 sm:px-5 py-4 border-b last:border-b-0 transition-all ${
                          dark
                            ? "border-zinc-800/70 hover:bg-emerald-950/20"
                            : "border-zinc-100 hover:bg-emerald-50/50"
                        }`}
                      >
                        <div className={`hidden sm:block w-0.5 self-stretch rounded-full transition-all ${
                          dark ? "bg-zinc-800 group-hover:bg-emerald-500" : "bg-zinc-100 group-hover:bg-emerald-400"
                        }`} />

                        <div className={`shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-colors ${
                          dark
                            ? "bg-zinc-800 group-hover:bg-emerald-500/15"
                            : "bg-zinc-100 group-hover:bg-emerald-100"
                        }`}>
                          <span className={`text-sm font-bold transition-colors ${
                            dark
                              ? "text-zinc-500 group-hover:text-emerald-400"
                              : "text-zinc-400 group-hover:text-emerald-600"
                          }`}>
                            ₿
                          </span>
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-0.5">
                            <span className={`text-sm font-bold font-mono tracking-tight ${strong}`}>
                              {inv.invoiceNumber}
                            </span>
                            <InvoiceStatusBadge status={inv.status} size="sm" />
                          </div>
                          <p className={`text-xs truncate ${muted}`}>
                            {inv.to.name}
                            {inv.to.company ? ` · ${inv.to.company}` : ""}
                            {" · "}
                            {relDate(inv.issueDate)}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <p className={`text-xs sm:text-sm font-bold ${strong}`}>
                            {fmt(inv.total, inv.currency)}
                          </p>
                          <p className={`hidden xs:block text-xs ${muted}`}>
                            Due {new Date(inv.dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          </p>
                        </div>

                        <span className={`hidden sm:inline text-sm transition-all ${muted} opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5`}>
                          →
                        </span>
                      </motion.button>
                    ))
                  )}
                </AnimatePresence>

                {!isLoading && filtered.length > 0 && (
                  <div className={`flex flex-col xs:flex-row justify-between xs:items-center gap-1 px-3 sm:px-5 py-3 border-t text-xs ${dark ? "border-zinc-800 text-zinc-600" : "border-zinc-100 text-zinc-400"}`}>
                    <span>{filtered.length} of {invoices.length} invoices</span>
                    <span className={`font-semibold ${dark ? "text-zinc-300" : "text-zinc-700"}`}>
                      {fmt(filtered.reduce((s, i) => s + i.total, 0))} total
                    </span>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* ════════════ VIEW: PREVIEW ════════════ */}
          {view.name === "preview" && activeInvoice && (
            <motion.div
              key="preview"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              <InvoicePreview
                dark={dark}
                invoice={activeInvoice}
                onEdit={() => setView({ name: "edit", invoice: activeInvoice })}
                onSave={handleSave}
                onReset={() => setView({ name: "list" })}
                onSend={handleSend}
                isSaving={isSaving}
                isSending={sending}
                sendError={sendError}
              />
            </motion.div>
          )}

          {/* ════════════ VIEW: EDIT ════════════ */}
          {view.name === "edit" && activeInvoice && (
            <motion.div
              key="edit"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              <InvoiceEditor
                dark={dark}
                invoice={activeInvoice}
                onUpdate={patchActive}
                onUpdateLineItem={patchLineItem}
                onAddLineItem={addLineItem}
                onRemoveLineItem={removeLineItem}
                onPreview={() => setView({ name: "preview", invoice: activeInvoice })}
                onSave={handleSave}
                isSaving={isSaving}
              />
            </motion.div>
          )}

          {/* ════════════ VIEW: CREATE (manual new invoice) ════════════ */}
          {view.name === "create" && activeInvoice && (
            <motion.div
              key="create"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              <div className="mb-6 sm:mb-8 text-center">
                <div className="inline-flex items-center gap-2 mb-4">
                  <span className={`text-2xl ${dark ? "text-emerald-400" : "text-emerald-600"}`}>✦</span>
                  <span className={`text-xs font-semibold tracking-[0.2em] uppercase ${dark ? "text-emerald-400" : "text-emerald-600"}`}>
                    New Invoice
                  </span>
                </div>
                <h1 className={`text-2xl sm:text-3xl font-bold tracking-tight mb-2 ${dark ? "text-white" : "text-zinc-900"}`}>
                  Create an invoice
                </h1>
                <p className={`text-sm italic ${dark ? "text-zinc-400" : "text-zinc-500"}`}>
                  Fill in the details below and save when ready
                </p>
              </div>

              <InvoiceEditor
                dark={dark}
                invoice={activeInvoice}
                onUpdate={patchActive}
                onUpdateLineItem={patchLineItem}
                onAddLineItem={addLineItem}
                onRemoveLineItem={removeLineItem}
                onPreview={() => setView({ name: "preview", invoice: activeInvoice })}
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