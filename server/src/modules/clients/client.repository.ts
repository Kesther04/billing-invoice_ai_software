// src/modules/clients/client.repository.ts
// Only module allowed to talk to Prisma for clients.

import prisma from "../../config/prisma";
import { CreateClientDto, UpdateClientDto, ListClientsQuery, SafeClient } from "./client.types";

export function toSafeClient(client: any): SafeClient {
  return {
    id:             client.id,
    organizationId: client.organizationId,
    name:           client.name,
    email:          client.email,
    phone:          client.phone,
    company:        client.company,
    address:        client.address,
    createdAt:      client.createdAt,
    updatedAt:      client.updatedAt,
  };
}

/**
 * Every email is stored trimmed + lowercased, and blank becomes NULL. The
 * @@unique([organizationId, email]) index is case-sensitive, so this
 * normalisation is what makes "Ada@Acme.com" and "ada@acme.com" collide.
 * undefined is passed through so a partial update leaves email alone.
 */
export function normalizeEmail(email: string | null | undefined): string | null | undefined {
  if (email === undefined) return undefined;
  const trimmed = email?.trim().toLowerCase();
  return trimmed ? trimmed : null;
}

/** True when a write hit the organization+email unique index. */
export function isDuplicateEmailError(err: unknown): boolean {
  return (
    typeof err === "object" && err !== null &&
    (err as { code?: string }).code === "P2002"
  );
}

export async function createClient(dto: CreateClientDto) {
  return prisma.client.create({
    data: {
      organizationId: dto.organizationId,
      name:    dto.name,
      email:   normalizeEmail(dto.email),
      phone:   dto.phone,
      company: dto.company,
      address: dto.address,
    },
  });
}

export async function findClientById(id: string, organizationId: string) {
  return prisma.client.findFirst({
    where: { id, organizationId },
  });
}

export async function findClientByEmail(email: string, organizationId: string) {
  return prisma.client.findFirst({
    where: { email: normalizeEmail(email), organizationId },
  });
}

/** Case-insensitive email match: "Ada@Acme.com" and "ada@acme.com" are the same client. */
export async function findClientByEmailInsensitive(email: string, organizationId: string) {
  return prisma.client.findFirst({
    where: { organizationId, email: { equals: email, mode: "insensitive" } },
  });
}

/** Case-insensitive exact-name matches (all of them, so the caller can
 *  refuse to guess when a name is ambiguous). */
export async function findClientsByNameInsensitive(name: string, organizationId: string) {
  return prisma.client.findMany({
    where: { organizationId, name: { equals: name, mode: "insensitive" } },
    take: 2,
  });
}

/** Rewrites the recipient snapshot on this client's still-editable
 *  documents (draft invoices + live recurring schedules) after the client
 *  is edited. Sent invoices keep the details they were sent with. */
export async function syncClientPartyToDrafts(
  clientId: string,
  organizationId: string,
  party: { name: string; email?: string; company?: string; address?: string }
) {
  const drafts = await prisma.invoice.updateMany({
    where: { clientId, organizationId, status: "draft" },
    data:  { toParty: party },
  });

  const schedules = await prisma.recurringInvoice.findMany({
    where:  { clientId, organizationId, status: { in: ["active", "paused"] } },
    select: { id: true, template: true },
  });
  for (const s of schedules) {
    const template = (s.template ?? {}) as Record<string, unknown>;
    await prisma.recurringInvoice.update({
      where: { id: s.id },
      data:  { template: { ...template, to: party } as object },
    });
  }

  return { invoices: drafts.count, schedules: schedules.length };
}

export async function listClients(query: ListClientsQuery) {
  const page  = query.page  ?? 1;
  const limit = query.limit ?? 20;
  const skip  = (page - 1) * limit;

  const where: any = { organizationId: query.organizationId };

  if (query.search) {
    where.OR = [
      { name:    { contains: query.search, mode: "insensitive" } },
      { email:   { contains: query.search, mode: "insensitive" } },
      { company: { contains: query.search, mode: "insensitive" } },
    ];
  }

  const [data, total] = await Promise.all([
    prisma.client.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
    }),
    prisma.client.count({ where }),
  ]);

  return { data, total, page, limit };
}

export async function updateClient(id: string, organizationId: string, dto: UpdateClientDto) {
  const result = await prisma.client.updateMany({
    where: { id, organizationId },
    data:  { ...dto, email: normalizeEmail(dto.email) },
  });

  if (result.count === 0) return null;

  return findClientById(id, organizationId);
}

export async function deleteClient(id: string, organizationId: string) {
  const result = await prisma.client.deleteMany({
    where: { id, organizationId },
  });

  return result.count > 0;
}

export async function countClientInvoices(clientId: string) {
  return prisma.invoice.count({
    where: { clientId },
  });
}