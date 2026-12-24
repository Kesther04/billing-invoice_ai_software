// src/modules/clients/components/ClientPicker.tsx
//
// "Bill To" for invoices and recurring schedules. A linked client is shown
// read-only, since client details can only be changed in the Clients
// module. With no client linked, the user searches their saved clients or
// enters a new one, which the server records as a client on save.

import { useState } from "react";
import { Link } from "react-router-dom";
import { useClients } from "../hooks/useClient";
import { useDebounce } from "../../../shared/hooks/useDebounce";
import type { Client } from "../types";
import type { PickerParty } from "../utils/party";

interface ClientPickerProps {
  dark: boolean;
  clientId?: string | null;
  party: PickerParty;
  /** An existing client was chosen. */
  onSelect: (client: Client) => void;
  /** The new-client fields changed (no client linked). */
  onNewPartyChange: (party: PickerParty) => void;
  /** Un-link the current client to choose a different one. */
  onClear: () => void;
  /** Show company + address fields for a new client (default true). */
  detailed?: boolean;
}

const hasDetails = (p: PickerParty) => !!(p.name?.trim() || p.email?.trim() || p.company?.trim());

export function ClientPicker({
  dark,
  clientId,
  party,
  onSelect,
  onNewPartyChange,
  onClear,
  detailed = true,
}: ClientPickerProps) {
  // Start in "new" when there's already an unmatched recipient (e.g. an AI
  // draft naming someone not yet in Clients), otherwise in search.
  const [mode, setMode] = useState<"search" | "new">(() => (hasDetails(party) ? "new" : "search"));
  const [query, setQuery] = useState("");
  const debounced = useDebounce(query, 250);

  const label = `block text-xs font-semibold uppercase tracking-wider mb-1.5 ${dark ? "text-zinc-500" : "text-zinc-400"}`;
  const input = `w-full rounded-lg px-3 py-2 text-sm outline-none border transition-colors focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 ${
    dark ? "bg-zinc-900 border-zinc-700 text-zinc-200 placeholder:text-zinc-600" : "bg-zinc-50 border-zinc-200 text-zinc-800 placeholder:text-zinc-400"
  }`;
  const muted = dark ? "text-zinc-500" : "text-zinc-400";
  const linkBtn = `text-xs font-medium ${dark ? "text-emerald-400 hover:text-emerald-300" : "text-emerald-600 hover:text-emerald-700"}`;

  /* ── Linked: read-only ─────────────────────────────────────────────── */
  if (clientId) {
    const rows: [string, string | undefined][] = [
      ["Company", party.company],
      ["Email", party.email],
      ["Address", party.address],
    ];
    return (
      <div className={`rounded-xl border p-4 ${dark ? "border-zinc-700 bg-zinc-900/60" : "border-zinc-200 bg-zinc-50"}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={`truncate text-sm font-semibold ${dark ? "text-zinc-100" : "text-zinc-800"}`}>{party.name || "Unnamed client"}</p>
            <p className={`mt-0.5 text-xs ${muted}`}>Saved client · details are managed in Clients</p>
          </div>
          <span aria-hidden className={`shrink-0 text-xs ${muted}`} title="Locked">🔒</span>
        </div>
        <dl className="mt-3 space-y-1.5 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex gap-3">
              <dt className={`w-16 shrink-0 text-xs ${muted}`}>{k}</dt>
              <dd className={`min-w-0 break-words ${dark ? "text-zinc-300" : "text-zinc-700"}`}>{v || "—"}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex flex-wrap gap-4">
          <button type="button" onClick={() => { setMode("search"); setQuery(""); onClear(); }} className={linkBtn}>
            Change client
          </button>
          <Link to="/clients" target="_blank" rel="noreferrer" className={linkBtn}>
            Edit details in Clients ↗
          </Link>
        </div>
      </div>
    );
  }

  /* ── New client: editable, recorded on save ────────────────────────── */
  if (mode === "new") {
    const set = (patch: PickerParty) => onNewPartyChange({ ...party, ...patch });
    return (
      <div className="space-y-3">
        <div className={`rounded-lg px-3 py-2 text-xs ${dark ? "bg-emerald-950/30 text-emerald-300" : "bg-emerald-50 text-emerald-700"}`}>
          New client. They'll be added to your Clients list when you save. If the email matches a saved client, that client's details are used instead.
        </div>
        <div>
          <label className={label}>Name</label>
          <input className={input} value={party.name ?? ""} onChange={(e) => set({ name: e.target.value })} placeholder="Client name" />
        </div>
        {detailed && (
          <div>
            <label className={label}>Company</label>
            <input className={input} value={party.company ?? ""} onChange={(e) => set({ company: e.target.value })} placeholder="Client company" />
          </div>
        )}
        <div>
          <label className={label}>Email</label>
          <input className={input} type="email" value={party.email ?? ""} onChange={(e) => set({ email: e.target.value })} placeholder="client@email.com" />
        </div>
        {detailed && (
          <div>
            <label className={label}>Address</label>
            <textarea
              rows={2}
              className={`${input} resize-none`}
              value={party.address ?? ""}
              onChange={(e) => set({ address: e.target.value })}
              placeholder="Street, City, State ZIP"
            />
          </div>
        )}
        <button
          type="button"
          onClick={() => { onNewPartyChange({ name: "", email: "", company: "", address: "" }); setMode("search"); }}
          className={linkBtn}
        >
          ← Choose a saved client instead
        </button>
      </div>
    );
  }

  /* ── Search saved clients ──────────────────────────────────────────── */
  return (
    <ClientSearch
      dark={dark}
      query={query}
      debouncedQuery={debounced}
      onQuery={setQuery}
      inputCls={input}
      labelCls={label}
      mutedCls={muted}
      onSelect={onSelect}
      onNew={() => { onNewPartyChange({ name: query.trim(), email: "", company: "", address: "" }); setMode("new"); }}
    />
  );
}

function ClientSearch({
  dark, query, debouncedQuery, onQuery, inputCls, labelCls, mutedCls, onSelect, onNew,
}: {
  dark: boolean;
  query: string;
  debouncedQuery: string;
  onQuery: (q: string) => void;
  inputCls: string;
  labelCls: string;
  mutedCls: string;
  onSelect: (client: Client) => void;
  onNew: () => void;
}) {
  const { clients, loading, error } = useClients({ search: debouncedQuery || undefined, page: 1, limit: 6 });

  return (
    <div>
      <label className={labelCls}>Client</label>
      <input
        className={inputCls}
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        placeholder="Search your clients by name, email or company"
        autoComplete="off"
      />
      <div className={`mt-2 overflow-hidden rounded-lg border ${dark ? "border-zinc-800" : "border-zinc-200"}`}>
        {loading ? (
          <p className={`px-3 py-2.5 text-xs ${mutedCls}`}>Loading clients…</p>
        ) : error ? (
          <p className="px-3 py-2.5 text-xs text-red-500">{error}</p>
        ) : clients.length === 0 ? (
          <p className={`px-3 py-2.5 text-xs ${mutedCls}`}>
            {debouncedQuery ? `No saved client matches "${debouncedQuery}".` : "You have no saved clients yet."}
          </p>
        ) : (
          <ul className={`max-h-56 overflow-y-auto divide-y ${dark ? "divide-zinc-800" : "divide-zinc-100"}`}>
            {clients.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onSelect(c)}
                  className={`w-full px-3 py-2 text-left transition-colors ${dark ? "hover:bg-zinc-800/70" : "hover:bg-zinc-50"}`}
                >
                  <p className={`truncate text-sm font-medium ${dark ? "text-zinc-200" : "text-zinc-800"}`}>{c.name}</p>
                  <p className={`truncate text-xs ${mutedCls}`}>{[c.company, c.email].filter(Boolean).join(" · ") || "No email on file"}</p>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={onNew}
          className={`w-full border-t px-3 py-2 text-left text-xs font-semibold transition-colors ${
            dark ? "border-zinc-800 text-emerald-400 hover:bg-zinc-800/70" : "border-zinc-200 text-emerald-600 hover:bg-emerald-50/60"
          }`}
        >
          + New client{query.trim() ? `: "${query.trim()}"` : ""}
        </button>
      </div>
    </div>
  );
}

