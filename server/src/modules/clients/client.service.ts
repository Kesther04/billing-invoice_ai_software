// src/modules/clients/client.service.ts
// Business logic. Controller calls this; this calls the repository.

import {
  createClient,
  findClientById,
  findClientByEmailInsensitive,
  findClientsByNameInsensitive,
  syncClientPartyToDrafts,
  isDuplicateEmailError,
  listClients,
  updateClient,
  deleteClient,
  countClientInvoices,
  toSafeClient,
} from "./client.repository";

import {
  CreateClientDto,
  UpdateClientDto,
  ListClientsQuery,
  SafeClient,
  PaginatedClients,
} from "./client.types";

// ─── Create ─────────────────────────────────────────────────────────────────

export async function create(dto: CreateClientDto): Promise<SafeClient> {
  if (dto.email) {
    const existing = await findClientByEmailInsensitive(dto.email, dto.organizationId);
    if (existing) throw new Error("CLIENT_EMAIL_TAKEN");
  }

  try {
    return toSafeClient(await createClient(dto));
  } catch (err) {
    // Lost a race with a concurrent create (e.g. an invoice auto-recording
    // the same client): the unique index caught it.
    if (isDuplicateEmailError(err)) throw new Error("CLIENT_EMAIL_TAKEN");
    throw err;
  }
}

// ─── Get by id ──────────────────────────────────────────────────────────────

export async function getById(id: string, organizationId: string): Promise<SafeClient> {
  const client = await findClientById(id, organizationId);
  if (!client) throw new Error("CLIENT_NOT_FOUND");
  return toSafeClient(client);
}

// ─── List ───────────────────────────────────────────────────────────────────

export async function list(query: ListClientsQuery): Promise<PaginatedClients> {
  const { data, total, page, limit } = await listClients(query);

  return {
    data: data.map(toSafeClient),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

// ─── Update ─────────────────────────────────────────────────────────────────

export async function update(
  id: string,
  organizationId: string,
  dto: UpdateClientDto
): Promise<SafeClient> {
  const existing = await findClientById(id, organizationId);
  if (!existing) throw new Error("CLIENT_NOT_FOUND");

  if (dto.email && dto.email.toLowerCase() !== existing.email?.toLowerCase()) {
    const emailOwner = await findClientByEmailInsensitive(dto.email, organizationId);
    if (emailOwner && emailOwner.id !== id) throw new Error("CLIENT_EMAIL_TAKEN");
  }

  let updated;
  try {
    updated = await updateClient(id, organizationId, dto);
  } catch (err) {
    if (isDuplicateEmailError(err)) throw new Error("CLIENT_EMAIL_TAKEN");
    throw err;
  }
  if (!updated) throw new Error("CLIENT_NOT_FOUND");

  // The Clients module is the only place client details change, so push
  // the new details onto this client's drafts / live recurring schedules.
  await syncClientPartyToDrafts(id, organizationId, partyFromClient(updated));

  return toSafeClient(updated);
}

// ─── Delete ─────────────────────────────────────────────────────────────────

export async function remove(id: string, organizationId: string): Promise<void> {
  const existing = await findClientById(id, organizationId);
  if (!existing) throw new Error("CLIENT_NOT_FOUND");

  const invoiceCount = await countClientInvoices(id);
  if (invoiceCount > 0) throw new Error("CLIENT_HAS_INVOICES");

  const deleted = await deleteClient(id, organizationId);
  if (!deleted) throw new Error("CLIENT_NOT_FOUND");
}

// ─── Invoice ↔ client linking ───────────────────────────────────────────────
// Used by billing (manual + AI invoices, recurring schedules): every invoice
// recipient becomes a saved Client, and the invoice's "to" block is always
// a copy of that Client, never free text.

export interface InvoiceParty {
  name?:    string;
  email?:   string;
  company?: string;
  address?: string;
}

type ClientRecord = {
  id: string;
  name: string;
  email: string | null;
  company: string | null;
  address: string | null;
};

const clean = (v?: string | null) => {
  const t = v?.trim();
  return t ? t : undefined;
};

/** The canonical invoice "to" block for a client. */
export function partyFromClient(client: ClientRecord): InvoiceParty & { name: string } {
  return {
    name:    client.name,
    email:   client.email ?? undefined,
    company: client.company ?? undefined,
    address: client.address ?? undefined,
  };
}

/**
 * Finds the existing client a party refers to, without creating anything:
 * email match first (case-insensitive), then an exact name match, but only
 * when the party has no email and exactly one client has that name, so an
 * ambiguous name never links to the wrong person.
 */
export async function findClientForParty(organizationId: string, party?: InvoiceParty | null): Promise<ClientRecord | null> {
  const email = clean(party?.email);
  const name = clean(party?.name);

  if (email) {
    return findClientByEmailInsensitive(email, organizationId);
  }
  if (name) {
    const matches = await findClientsByNameInsensitive(name, organizationId);
    return matches.length === 1 ? matches[0] : null;
  }
  return null;
}

/**
 * Finds or creates the client for an invoice recipient. Returns null only
 * when the party is completely empty (nothing to record).
 */
export async function resolveClientForParty(organizationId: string, party?: InvoiceParty | null): Promise<ClientRecord | null> {
  const existing = await findClientForParty(organizationId, party);
  if (existing) return existing;

  const email = clean(party?.email);
  const company = clean(party?.company);
  const name = clean(party?.name) ?? company ?? email?.split("@")[0];
  if (!name) return null;

  try {
    return await createClient({
      organizationId,
      name,
      email,
      company,
      address: clean(party?.address),
    });
  } catch (err) {
    // Two invoices for the same new client saved at the same moment: the
    // unique index lets only one create win, so use the winner's row.
    if (email && isDuplicateEmailError(err)) {
      const winner = await findClientByEmailInsensitive(email, organizationId);
      if (winner) return winner;
    }
    throw err;
  }
}

/** Loads a client by id, scoped to the organization; throws CLIENT_NOT_FOUND. */
export async function getClientRecord(id: string, organizationId: string): Promise<ClientRecord> {
  const client = await findClientById(id, organizationId);
  if (!client) throw new Error("CLIENT_NOT_FOUND");
  return client;
}
