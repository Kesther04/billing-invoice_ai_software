// src/modules/notifications/notification.repository.ts
import prisma from "../../config/prisma";
import type { NotificationType } from "../../generated/client";

const LIMIT = 30;

export interface NewNotification {
  organizationId: string;
  invoiceId:      string;
  type:           NotificationType;
  amount?:        number;
  balanceDue?:    number;
  dedupeKey:      string;
}

/** An event reported twice (a retry, a double page load) is stored once. */
export async function createNotifications(notifications: NewNotification[]): Promise<void> {
  await prisma.notification.createMany({ data: notifications, skipDuplicates: true });
}

/** The latest notifications, and how many of all of them this user hasn't seen. */
export async function listNotifications(userId: string, organizationId: string) {
  const user = await prisma.user.findUniqueOrThrow({
    where:  { id: userId },
    select: { createdAt: true, notificationsSeen: { select: { seenAt: true } } },
  });
  // Someone who just joined shouldn't start with the team's whole history unread.
  const seenAt = user.notificationsSeen?.seenAt ?? user.createdAt;

  const [rows, unread] = await Promise.all([
    prisma.notification.findMany({
      where:   { organizationId },
      include: { invoice: { select: { invoiceNumber: true, currency: true, toParty: true } } },
      orderBy: { createdAt: "desc" },
      take:    LIMIT,
    }),
    prisma.notification.count({ where: { organizationId, createdAt: { gt: seenAt } } }),
  ]);

  return {
    unread,
    items: rows.map(({ invoice, ...n }) => {
      const to = (invoice.toParty ?? {}) as { name?: string; company?: string };
      return {
        id:            n.id,
        type:          n.type,
        invoiceId:     n.invoiceId,
        invoiceNumber: invoice.invoiceNumber,
        clientName:    to.name || to.company || "Your client",
        currency:      invoice.currency,
        amount:        n.amount,
        balanceDue:    n.balanceDue,
        createdAt:     n.createdAt.toISOString(),
        isNew:         n.createdAt > seenAt,
      };
    }),
  };
}

/** Only ever moves forward, so a slow request from another tab can't make
 *  seen notifications new again. */
export async function markSeen(userId: string, seenAt: Date): Promise<void> {
  const { count } = await prisma.notificationsSeen.createMany({ data: [{ userId, seenAt }], skipDuplicates: true });
  if (count === 0) {
    await prisma.notificationsSeen.updateMany({ where: { userId, seenAt: { lt: seenAt } }, data: { seenAt } });
  }
}
