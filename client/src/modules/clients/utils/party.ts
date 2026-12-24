// src/modules/clients/utils/party.ts
import type { Client } from "../types";

/** An invoice "to" block. */
export interface PickerParty {
  name?: string;
  email?: string;
  company?: string;
  address?: string;
}

/** The invoice "to" block for a saved client: invoices always copy these. */
export function partyFromClient(client: Client): PickerParty {
  return {
    name: client.name,
    email: client.email ?? undefined,
    company: client.company ?? undefined,
    address: client.address ?? undefined,
  };
}

export const EMPTY_PARTY: PickerParty = { name: "", email: "", company: "", address: "" };
