// src/modules/clients/hooks/useClientRisk.ts

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { isAxiosError } from "axios";
import { clientRiskService } from "../api";
import { useAuth } from "../../auth/context/AuthContext";
import type { ClientRiskScore, OrganizationRiskSnapshot } from "../types";

/* ── Shared store ─────────────────────────────────────────────────────────
   One snapshot for the whole app: a client grid renders a ClientRiskBadge
   per card, and each would otherwise fire its own request. Every hook
   instance reads the same store; only the first mount (or a stale one)
   actually fetches. */

interface RiskStoreState {
  snapshot:  OrganizationRiskSnapshot | null;
  loading:   boolean;
  error:     string | null;
  fetchedAt: number;
}

const STALE_AFTER_MS = 60_000;

let state: RiskStoreState = { snapshot: null, loading: false, error: null, fetchedAt: 0 };
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function setState(patch: Partial<RiskStoreState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getState = () => state;

function load(fetcher: () => Promise<OrganizationRiskSnapshot>): Promise<void> {
  if (inFlight) return inFlight;
  setState({ loading: true, error: null });
  inFlight = fetcher()
    .then((snapshot) => setState({ snapshot, loading: false, fetchedAt: Date.now() }))
    // fetchedAt is stamped on failure too, otherwise the mount effect sees
    // "stale" the moment loading flips back and retries in a tight loop.
    .catch((err: unknown) =>
      setState({
        loading: false,
        fetchedAt: Date.now(),
        error:
          (isAxiosError<{ message?: string }>(err) ? err.response?.data?.message : undefined) ??
          "Failed to load client risk scores",
      })
    )
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/** Call after something that changes risk (e.g. saving an invoice) so the
 *  next reader fetches fresh scores instead of the cached ones. */
export function invalidateClientRisk() {
  setState({ fetchedAt: 0 });
}

/* ── Matching ─────────────────────────────────────────────────────────────
   The invoice editor only knows the free-text "Bill To" party, and
   invoices don't always carry a clientId, so lookups fall back from id
   → email → exact name. */

export interface ClientRiskLookup {
  clientId?: string | null;
  email?:    string | null;
  name?:     string | null;
}

const norm = (s?: string | null) => (s ?? "").trim().toLowerCase();

export function findClientRisk(
  clients: ClientRiskScore[] | undefined,
  lookup: ClientRiskLookup
): ClientRiskScore | null {
  if (!clients?.length) return null;
  if (lookup.clientId) {
    const byId = clients.find((c) => c.clientId === lookup.clientId);
    if (byId) return byId;
  }
  const email = norm(lookup.email);
  if (email) {
    const byEmail = clients.find((c) => norm(c.clientEmail) === email);
    if (byEmail) return byEmail;
  }
  const name = norm(lookup.name);
  if (name) {
    const byName = clients.filter((c) => norm(c.clientName) === name);
    if (byName.length === 1) return byName[0]; // ambiguous name → no match rather than a wrong one
  }
  return null;
}

/* ── Hook ─────────────────────────────────────────────────────────────── */

export function useClientRisk(lookup?: ClientRiskLookup) {
  const { loading: authLoading, accessToken } = useAuth();
  const store = useSyncExternalStore(subscribe, getState, getState);

  useEffect(() => {
    if (authLoading || !accessToken) return;
    const stale = Date.now() - store.fetchedAt > STALE_AFTER_MS;
    if (stale && !store.loading && !inFlight) {
      void load(clientRiskService.snapshot);
    }
  }, [authLoading, accessToken, store.fetchedAt, store.loading]);

  const refresh = useCallback(() => load(clientRiskService.snapshot), []);
  const recompute = useCallback(() => load(clientRiskService.recompute), []);

  const getRiskForClient = useCallback(
    (clientId: string) => store.snapshot?.clients.find((c) => c.clientId === clientId) ?? null,
    [store.snapshot]
  );

  const clientId = lookup?.clientId;
  const email = lookup?.email;
  const name = lookup?.name;
  const match = useMemo(
    () => (clientId || email || name ? findClientRisk(store.snapshot?.clients, { clientId, email, name }) : null),
    [store.snapshot, clientId, email, name]
  );

  return {
    snapshot:   store.snapshot,
    clients:    store.snapshot?.clients ?? [],
    computedAt: store.snapshot?.computedAt ?? null,
    loading:    store.loading && !store.snapshot,
    refreshing: store.loading && !!store.snapshot,
    error:      store.error,
    /** The score matched from `lookup`, if one was given. */
    risk:       match,
    getRiskForClient,
    refresh,
    recompute,
  };
}
