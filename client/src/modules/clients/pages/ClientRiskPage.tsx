// src/modules/clients/pages/ClientRiskPage.tsx

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTheme } from "../../../shared/themes/ThemeContext";
import { SoftButton } from "../../../shared/components/Button";
import { Input } from "../../../shared/components/Input";
import Loader from "../../../shared/components/Loader";
import ErrorBanner from "../../../shared/components/ErrorBanner";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { useClientRisk } from "../hooks/useClientRisk";
import { ClientRiskBadge } from "../components/ClientRiskBadge";
import { riskTone } from "../utils/riskTone";
import { ClientRiskCard } from "../components/ClientRiskCard";
import type { RiskLevel } from "../types";

type Filter = "all" | RiskLevel;

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

function timeAgo(iso: string | null): string {
  if (!iso) return "never";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

export function ClientRiskPage() {
  const { dark } = useTheme();
  const { clients, computedAt, loading, refreshing, error, refresh, recompute } = useClientRisk();

  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c = { high: 0, medium: 0, low: 0 };
    clients.forEach((client) => (c[client.riskLevel] += 1));
    return c;
  }, [clients]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter(
      (c) =>
        (filter === "all" || c.riskLevel === filter) &&
        (!q || c.clientName.toLowerCase().includes(q) || (c.clientEmail ?? "").toLowerCase().includes(q))
    );
  }, [clients, filter, search]);

  const selected = clients.find((c) => c.clientId === selectedId) ?? null;

  const heading = dark ? "text-white" : "text-slate-900";
  const subtext = dark ? "text-slate-400" : "text-slate-500";
  const panel = `rounded-2xl ring-1 shadow-sm ${dark ? "bg-slate-900 ring-slate-700" : "bg-white ring-slate-200"}`;

  return (
    <div className={`min-h-screen px-6 py-8 lg:px-10 ${dark ? "bg-slate-950" : "bg-slate-50"}`}>
      <div className="mx-auto max-w-7xl">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link to="/clients" className={`text-xs ${subtext} hover:underline`}>
              ← Clients
            </Link>
            <h1 className={`mt-1 text-2xl font-semibold ${heading}`}>Client risk</h1>
            <p className={`mt-1 text-sm ${subtext}`}>
              How likely each client is to pay late, from payment speed, reminders needed, outstanding balance and
              history. Updated {timeAgo(computedAt)}.
            </p>
          </div>
          <SoftButton variant="ghost" dark={dark} onClick={() => void recompute()} disabled={refreshing || loading}>
            {refreshing ? "Recalculating…" : "Recalculate now"}
          </SoftButton>
        </div>

        {error && <ErrorBanner className="mt-6" message={error} dark={dark} onRetry={() => void refresh()} />}

        {/* Summary */}
        <div className="mt-6 grid grid-cols-3 gap-3 sm:gap-4">
          {(["high", "medium", "low"] as const).map((level) => {
            const tone = riskTone(level, dark);
            return (
              <button
                key={level}
                type="button"
                onClick={() => setFilter(filter === level ? "all" : level)}
                className={`${panel} p-4 text-left transition ${filter === level ? "ring-2 ring-emerald-500" : ""}`}
              >
                <p className={`text-xs font-medium uppercase tracking-wide ${subtext}`}>{level} risk</p>
                <p className={`mt-1 text-2xl font-semibold tabular-nums ${tone.text}`}>{counts[level]}</p>
              </button>
            );
          })}
        </div>

        {/* Controls */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full max-w-sm">
            <Input
              label="Search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Client name or email"
              dark={dark}
            />
          </div>
          <div className="flex gap-1.5" role="tablist" aria-label="Filter by risk level">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                role="tab"
                aria-selected={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  filter === f.value
                    ? "bg-emerald-600 text-white"
                    : dark
                      ? "bg-white/5 text-slate-300 hover:bg-white/10"
                      : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className={`mt-6 grid gap-6 ${selected ? "lg:grid-cols-[1fr_360px]" : ""}`}>
          <div className={`${panel} overflow-hidden`}>
            {loading ? (
              <Loader />
            ) : visible.length === 0 ? (
              <p className={`p-6 text-sm ${subtext}`}>
                {clients.length === 0
                  ? "No scored clients yet. Scores appear once invoices are linked to clients."
                  : "No clients match this filter."}
              </p>
            ) : (
              <ul className={`divide-y ${dark ? "divide-white/5" : "divide-slate-100"}`}>
                {visible.map((c) => (
                  <li key={c.clientId}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(c.clientId === selectedId ? null : c.clientId)}
                      className={`grid w-full grid-cols-[1fr_auto] items-center gap-3 px-5 py-4 text-left transition sm:grid-cols-[1fr_140px_130px_auto] ${
                        c.clientId === selectedId
                          ? dark ? "bg-white/5" : "bg-emerald-50/50"
                          : dark ? "hover:bg-white/[0.03]" : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className={`truncate text-sm font-medium ${heading}`}>{c.clientName}</p>
                        <p className={`truncate text-xs ${subtext}`}>{c.probabilityLabel}</p>
                      </div>
                      <div className="hidden sm:block">
                        <p className={`text-xs ${subtext}`}>Outstanding</p>
                        <p className={`text-sm tabular-nums ${heading}`}>
                          {formatCurrency(c.outstandingAmount, c.currency, { maximumFractionDigits: 0 })}
                        </p>
                      </div>
                      <div className="hidden sm:block">
                        <p className={`text-xs ${subtext}`}>Overdue</p>
                        <p className={`text-sm tabular-nums ${c.overdueAmount > 0 ? riskTone("high", dark).text : heading}`}>
                          {formatCurrency(c.overdueAmount, c.currency, { maximumFractionDigits: 0 })}
                        </p>
                      </div>
                      <ClientRiskBadge risk={c} dark={dark} showProbability />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {selected && (
            <div className="lg:sticky lg:top-8 lg:self-start">
              <ClientRiskCard risk={selected} dark={dark} showName />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
