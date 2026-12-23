// server/src/scripts/seed-risk.ts
//
// Seeds the six risk-scoring payer profiles (risk.seed.ts) into an existing
// organization, then scores them, so the risk page / badges / high-risk
// alert can be checked end to end against known data.
//
//   npm run seed:risk -- you@yourcompany.com
//
// The email is any user in the target organization. Re-running is safe: it
// first deletes only the clients it created before (matched by their
// *.example seed emails), along with their invoices, payments and logs.
// Do NOT point this at a production organization.

import "dotenv/config";
import prisma from "../config/prisma";
import { redisConnection } from "../config/redis";
import { allQueues, queueEvents } from "../config/queues";
import { SEED_CLIENT_PROFILES, resolveSeedInvoice } from "../modules/revenue-intelligence/risk/risk.seed";
import { computeRiskForOrganization } from "../modules/revenue-intelligence/risk/risk.service";

async function main(): Promise<void> {
  const userEmail = process.argv[2];
  if (!userEmail) {
    console.error("Usage: npm run seed:risk -- <email of a user in the target organization>");
    process.exit(1);
  }

  const user = await prisma.user.findUnique({
    where: { email: userEmail },
    include: { organization: true },
  });
  if (!user) {
    console.error(`No user with email ${userEmail}`);
    process.exit(1);
  }
  const organizationId = user.organizationId;
  const seedEmails = SEED_CLIENT_PROFILES.map((p) => p.email);

  // ── Clean up a previous run ────────────────────────────────────────────
  const previous = await prisma.client.findMany({
    where: { organizationId, email: { in: seedEmails } },
    select: { id: true },
  });
  if (previous.length > 0) {
    const clientIds = previous.map((c) => c.id);
    const invoiceIds = (await prisma.invoice.findMany({ where: { clientId: { in: clientIds } }, select: { id: true } }))
      .map((i) => i.id);
    const paymentIds = (await prisma.payment.findMany({ where: { invoiceId: { in: invoiceIds } }, select: { id: true } }))
      .map((p) => p.id);
    await prisma.$transaction([
      prisma.paymentWebhookEvent.deleteMany({ where: { paymentId: { in: paymentIds } } }),
      prisma.payment.deleteMany({ where: { id: { in: paymentIds } } }),
      prisma.invoice.deleteMany({ where: { id: { in: invoiceIds } } }), // line items + reminder logs cascade
      prisma.client.deleteMany({ where: { id: { in: clientIds } } }),
    ]);
    console.log(`Removed ${previous.length} previously seeded clients.`);
  }

  // ── Insert ─────────────────────────────────────────────────────────────
  const now = new Date();
  const runTag = now.getTime().toString(36).toUpperCase();
  const from = { name: user.organization.name, email: user.organization.email };
  let invoiceCounter = 0;

  for (const profile of SEED_CLIENT_PROFILES) {
    const client = await prisma.client.create({
      data: { organizationId, name: profile.name, email: profile.email, company: profile.company },
    });

    for (const seedInvoice of profile.invoices) {
      const inv = resolveSeedInvoice(seedInvoice, now);
      invoiceCounter += 1;

      const invoice = await prisma.invoice.create({
        data: {
          organizationId,
          clientId: client.id,
          createdById: user.id,
          invoiceNumber: `SEED-${runTag}-${String(invoiceCounter).padStart(3, "0")}`,
          status: inv.status as any,
          fromParty: from,
          toParty: { name: profile.name, email: profile.email, company: profile.company },
          issueDate: inv.issueDate,
          dueDate: inv.dueDate,
          subtotal: inv.total,
          total: inv.total,
          amountPaid: inv.amountPaid,
          balanceDue: inv.balanceDue,
          currency: "USD",
          sentAt: inv.issueDate,
          lineItems: {
            create: [{ description: "Services rendered", quantity: 1, unitPrice: inv.total, total: inv.total }],
          },
        },
      });

      if (inv.amountPaid > 0) {
        await prisma.payment.create({
          data: {
            invoiceId: invoice.id,
            organizationId,
            txRef: `seed-${invoice.id}`,
            amount: inv.amountPaid,
            currency: "USD",
            kind: inv.paidAt ? "full" : "partial",
            status: "paid",
            checkoutUrl: "https://example.invalid/seed",
            paidAt: inv.paidAt ?? new Date(inv.dueDate.getTime() - 2 * 24 * 60 * 60 * 1000),
          },
        });
      }

      for (let r = 0; r < seedInvoice.remindersSent; r += 1) {
        await prisma.reminderLog.create({
          data: {
            invoiceId: invoice.id,
            organizationId,
            ruleId: `after-${(r + 1) * 3}`,
            stage: r === 0 ? "gentle" : r === 1 ? "firm" : "formal",
            status: "sent",
            subject: `Reminder ${r + 1} for ${invoice.invoiceNumber}`,
            sentAt: new Date(inv.dueDate.getTime() + (r + 1) * 3 * 24 * 60 * 60 * 1000),
          },
        });
      }
    }
    console.log(`Seeded ${profile.key.padEnd(10)} ${profile.name} (${profile.invoices.length} invoices)`);
  }

  // ── Score and report ───────────────────────────────────────────────────
  const snapshot = await computeRiskForOrganization(organizationId);
  const seeded = snapshot.clients.filter((c) => c.clientEmail && seedEmails.includes(c.clientEmail));
  console.table(seeded.map((c) => ({
    client: c.clientName,
    score: c.riskScore,
    level: c.riskLevel,
    label: c.probabilityLabel,
    confidence: c.confidence,
  })));
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    // risk.service pulls in config/queues, whose Queue/QueueEvents hold
    // Redis connections open; close them or the script never exits.
    await Promise.all(queueEvents.map((e) => e.close()));
    await Promise.all(allQueues.map((q) => q.close()));
    await prisma.$disconnect();
    redisConnection.disconnect();
  });
