// server/src/modules/clients/client.linking.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";

const repo = vi.hoisted(() => ({
  findClientByEmailInsensitive: vi.fn(),
  findClientsByNameInsensitive: vi.fn(),
  createClient: vi.fn(),
  findClientById: vi.fn(),
  findClientByEmail: vi.fn(),
  listClients: vi.fn(),
  updateClient: vi.fn(),
  deleteClient: vi.fn(),
  countClientInvoices: vi.fn(),
  syncClientPartyToDrafts: vi.fn(),
  toSafeClient: (c: unknown) => c,
  isDuplicateEmailError: (err: unknown) => (err as { code?: string })?.code === "P2002",
}));
vi.mock("./client.repository", () => repo);

import { findClientForParty, resolveClientForParty, partyFromClient } from "./client.service";

const ORG = "org-1";
const ada = { id: "c-ada", name: "Ada Obi", email: "ada@acme.com", company: "Acme", address: null };

beforeEach(() => {
  vi.clearAllMocks();
  repo.findClientByEmailInsensitive.mockResolvedValue(null);
  repo.findClientsByNameInsensitive.mockResolvedValue([]);
  repo.createClient.mockImplementation(async (dto: Record<string, unknown>) => ({ id: "c-new", email: null, company: null, address: null, ...dto }));
});

describe("findClientForParty", () => {
  it("matches by email first", async () => {
    repo.findClientByEmailInsensitive.mockResolvedValue(ada);
    expect(await findClientForParty(ORG, { name: "Someone Else", email: " ADA@acme.com " })).toBe(ada);
    expect(repo.findClientByEmailInsensitive).toHaveBeenCalledWith("ADA@acme.com", ORG);
    expect(repo.findClientsByNameInsensitive).not.toHaveBeenCalled();
  });

  it("does not fall back to name when an email was given but didn't match", async () => {
    repo.findClientsByNameInsensitive.mockResolvedValue([ada]);
    expect(await findClientForParty(ORG, { name: "Ada Obi", email: "new@other.com" })).toBeNull();
  });

  it("matches a unique name when there is no email", async () => {
    repo.findClientsByNameInsensitive.mockResolvedValue([ada]);
    expect(await findClientForParty(ORG, { name: "ada obi" })).toBe(ada);
  });

  it("refuses to guess between two clients with the same name", async () => {
    repo.findClientsByNameInsensitive.mockResolvedValue([ada, { ...ada, id: "c-ada-2" }]);
    expect(await findClientForParty(ORG, { name: "Ada Obi" })).toBeNull();
  });

  it("returns null for an empty party", async () => {
    expect(await findClientForParty(ORG, { name: "  ", email: "" })).toBeNull();
    expect(await findClientForParty(ORG, undefined)).toBeNull();
  });
});

describe("resolveClientForParty", () => {
  it("reuses an existing client instead of creating a duplicate", async () => {
    repo.findClientByEmailInsensitive.mockResolvedValue(ada);
    expect(await resolveClientForParty(ORG, { email: "ada@acme.com" })).toBe(ada);
    expect(repo.createClient).not.toHaveBeenCalled();
  });

  it("records a new client from the invoice recipient", async () => {
    const created = await resolveClientForParty(ORG, { name: " Bola ", email: "bola@x.com", company: "X Ltd", address: "" });
    expect(repo.createClient).toHaveBeenCalledWith({
      organizationId: ORG, name: "Bola", email: "bola@x.com", company: "X Ltd", address: undefined,
    });
    expect(created?.id).toBe("c-new");
  });

  it("names a client from company or email when the name is missing", async () => {
    await resolveClientForParty(ORG, { company: "Globex" });
    expect(repo.createClient).toHaveBeenLastCalledWith(expect.objectContaining({ name: "Globex" }));
    await resolveClientForParty(ORG, { email: "jane@site.io" });
    expect(repo.createClient).toHaveBeenLastCalledWith(expect.objectContaining({ name: "jane" }));
  });

  it("uses the winning row when a concurrent save created the same client first", async () => {
    repo.createClient.mockRejectedValueOnce(Object.assign(new Error("Unique constraint failed"), { code: "P2002" }));
    repo.findClientByEmailInsensitive.mockResolvedValueOnce(null).mockResolvedValueOnce(ada);
    expect(await resolveClientForParty(ORG, { name: "Ada Obi", email: "ada@acme.com" })).toBe(ada);
  });

  it("does not swallow unrelated database errors", async () => {
    repo.createClient.mockRejectedValueOnce(new Error("connection lost"));
    await expect(resolveClientForParty(ORG, { name: "Bola", email: "bola@x.com" })).rejects.toThrow("connection lost");
  });

  it("creates nothing for an empty recipient", async () => {
    expect(await resolveClientForParty(ORG, {})).toBeNull();
    expect(repo.createClient).not.toHaveBeenCalled();
  });
});

describe("partyFromClient", () => {
  it("copies the saved client details, dropping empty fields", () => {
    expect(partyFromClient(ada)).toEqual({ name: "Ada Obi", email: "ada@acme.com", company: "Acme", address: undefined });
  });
});
