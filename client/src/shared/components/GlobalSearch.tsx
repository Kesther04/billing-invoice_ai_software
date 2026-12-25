import { useEffect, useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileText, Search, User } from "lucide-react";
import { searchEverything, type SearchResults } from "../api/search";
import { useDebounce } from "../hooks/useDebounce";
import { formatCurrency } from "../utils/formatCurrency";
import { t } from "../utils/themeClasses";
import InvoiceStatusBadge from "../../modules/billing/components/InvoiceStatusBadge";

const MIN_LENGTH = 2;

interface Props {
  dark: boolean;
  /** Results push the content below down instead of floating over it. */
  inline?: boolean;
  /** Called after a result is opened, e.g. to close the menu holding this. */
  onNavigate?: () => void;
}

interface Outcome { q: string; results?: SearchResults; error?: string }

/** Top bar search over invoices and clients. */
export default function GlobalSearch({ dark, inline = false, onNavigate }: Props) {
  const navigate = useNavigate();
  const listId = useId();
  const [input, setInput] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const q = input.trim();
  const debounced = useDebounce(q, 250);

  useEffect(() => {
    if (debounced.length < MIN_LENGTH) return;
    // Aborting stops a slow reply to "ac" from replacing the one for "acme".
    const request = new AbortController();
    searchEverything(debounced, request.signal)
      .then((results) => setOutcome({ q: debounced, results }))
      .catch((err) => {
        if (!request.signal.aborted) setOutcome({ q: debounced, error: err.message });
      });
    return () => request.abort();
  }, [debounced]);

  const current = outcome?.q === q ? outcome : null;
  const invoices = current?.results?.invoices ?? [];
  const clients = current?.results?.clients ?? [];
  const paths = [
    ...invoices.map((i) => `/billing/invoices/${i.id}`),
    ...clients.map((c) => `/clients?client=${c.id}`),
  ];
  const showPanel = open && q.length > 0;

  const go = (path: string) => {
    setInput("");
    setOutcome(null);
    setOpen(false);
    navigate(path);
    onNavigate?.();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "Enter" && showPanel && paths[active]) go(paths[active]);
    else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && paths.length > 0) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + paths.length) % paths.length);
    }
  };

  const optionProps = (index: number) => ({
    id: `${listId}-${index}`,
    role: "option",
    "aria-selected": index === active,
    onMouseEnter: () => setActive(index),
    onClick: () => go(paths[index]),
    className: `flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 ${
      index === active ? (dark ? "bg-white/10" : "bg-slate-100") : ""
    }`,
  });
  const heading = `px-3 pb-1 pt-2 text-[11px] font-semibold ${t.textMuted(dark)}`;
  const icon = `h-4 w-4 shrink-0 ${t.textMuted(dark)}`;

  let message: string | null = null;
  if (q.length < MIN_LENGTH) message = "Type at least 2 characters";
  else if (!current) message = "Searching…";
  else if (current.error) message = current.error;
  else if (paths.length === 0) message = `No invoices or clients match “${q}”`;

  return (
    <div className="relative">
      <Search className={`absolute left-3 top-[19px] -translate-y-1/2 h-3.5 w-3.5 ${t.textMuted(dark)}`} />
      <input
        type="text"
        role="combobox"
        aria-label="Search invoices and clients"
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showPanel && paths[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder="Search invoices, clients…"
        value={input}
        onChange={(e) => { setInput(e.target.value); setActive(0); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className={`w-full rounded-xl border pl-9 pr-4 py-2 text-sm outline-none transition-all focus:ring-2 ${t.input(dark)}`}
      />

      {showPanel && (
        <div
          // Keeps focus in the input, so a click lands before blur closes this.
          onMouseDown={(e) => e.preventDefault()}
          className={`mt-2 max-h-[60vh] w-full overflow-y-auto rounded-xl p-1.5 ring-1 ${t.card(dark)} ${
            inline ? "" : "absolute left-0 top-full shadow-xl"
          }`}
        >
          {message && <p role="status" className={`px-3 py-3 text-sm break-words ${t.textMuted(dark)}`}>{message}</p>}

          <div id={listId} role="listbox" aria-label="Search results">
            {invoices.length > 0 && (
              <div role="group" aria-label="Invoices">
                <div className={heading}>Invoices</div>
                {invoices.map((inv, i) => (
                  <div key={inv.id} {...optionProps(i)}>
                    <FileText className={icon} />
                    <div className="min-w-0 flex-1">
                      <div className={`truncate text-sm font-medium ${t.text(dark)}`}>{inv.clientName || "No client yet"}</div>
                      <div className={`truncate text-xs ${t.textMuted(dark)}`}>
                        {inv.invoiceNumber} · {formatCurrency(inv.total, inv.currency)}
                      </div>
                    </div>
                    <InvoiceStatusBadge status={inv.status} size="sm" />
                  </div>
                ))}
              </div>
            )}
            {clients.length > 0 && (
              <div role="group" aria-label="Clients">
                <div className={heading}>Clients</div>
                {clients.map((c, i) => (
                  <div key={c.id} {...optionProps(invoices.length + i)}>
                    <User className={icon} />
                    <div className="min-w-0 flex-1">
                      <div className={`truncate text-sm font-medium ${t.text(dark)}`}>{c.name}</div>
                      <div className={`truncate text-xs ${t.textMuted(dark)}`}>
                        {[c.company, c.email].filter(Boolean).join(" · ") || "No contact details"}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          {current?.results?.hasMore && (
            <p className={`px-3 py-2 text-xs ${t.textMuted(dark)}`}>More matches exist. Keep typing to narrow them down.</p>
          )}
        </div>
      )}
    </div>
  );
}
