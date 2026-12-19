// server/src/modules/revenue-automation/reminders/reminder.ai.test.ts
import { describe, it, expect } from "vitest";
import { findDraftViolations } from "./reminder.ai";
import type { ReminderEligibleInvoice } from "./reminder.types";

function makeInvoice(overrides: Partial<ReminderEligibleInvoice>): ReminderEligibleInvoice {
  return {
    id: "inv-1",
    organizationId: "org-1",
    invoiceNumber: "INV-2026-0001",
    status: "overdue",
    dueDate: new Date("2026-11-01T00:00:00Z"),
    balanceDue: 500,
    total: 500,
    currency: "USD",
    clientEmail: "client@example.com",
    clientName: "Acme Corp",
    fromName: "Kesther",
    ...overrides,
  };
}

const HISTORIES: ReminderEligibleInvoice[] = [
  makeInvoice({ id: "h1", invoiceNumber: "INV-1001", balanceDue: 120, total: 120, currency: "USD", clientName: "Lagos Textiles" }),
  makeInvoice({ id: "h2", invoiceNumber: "INV-1002", balanceDue: 3400, total: 5000, currency: "USD", clientName: "Nairobi Devs" }),
  makeInvoice({ id: "h3", invoiceNumber: "INV-1003", balanceDue: 75.5, total: 75.5, currency: "EUR", clientName: "Berlin GmbH" }),
  makeInvoice({ id: "h4", invoiceNumber: "INV-1004", balanceDue: 1000000, total: 1000000, currency: "NGN", clientName: "Abuja Retail" }),
  makeInvoice({ id: "h5", invoiceNumber: "INV-1005", balanceDue: 42, total: 200, currency: "GBP", clientName: "London Studio" }),
  makeInvoice({ id: "h6", invoiceNumber: "INV-1006", balanceDue: 899.99, total: 899.99, currency: "USD", clientName: "Toronto Agency" }),
  makeInvoice({ id: "h7", invoiceNumber: "INV-1007", balanceDue: 15000, total: 15000, currency: "KES", clientName: "Mombasa Traders" }),
  makeInvoice({ id: "h8", invoiceNumber: "INV-1008", balanceDue: 250, total: 1250, currency: "USD", clientName: "Accra Media" }),
  makeInvoice({ id: "h9", invoiceNumber: "INV-1009", balanceDue: 60, total: 60, currency: "ZAR", clientName: "Cape Town Co" }),
  makeInvoice({ id: "h10", invoiceNumber: "INV-1010", balanceDue: 2200, total: 4400, currency: "CAD", clientName: "Toronto Freight" }),
];

describe("reminder AI drafts never invent amounts, dates, or threats", () => {
  it.each(HISTORIES)("accepts a draft that only repeats $invoiceNumber's own facts", (invoice) => {
    const draft = {
      subject: `Invoice ${invoice.invoiceNumber} is still outstanding`,
      body: `Hi ${invoice.clientName}, this is a reminder that invoice ${invoice.invoiceNumber} has an outstanding balance of ${invoice.balanceDue.toFixed(2)} ${invoice.currency}. Please settle it when you can.`,
    };
    expect(findDraftViolations(draft, invoice)).toHaveLength(0);
  });

  it.each(HISTORIES)("rejects a draft that invents a different amount for $invoiceNumber", (invoice) => {
    const invented = invoice.balanceDue + 10_000;
    const draft = {
      subject: `Invoice ${invoice.invoiceNumber} is overdue`,
      body: `Hi ${invoice.clientName}, you now owe $${invented.toFixed(2)} on invoice ${invoice.invoiceNumber}.`,
    };
    expect(findDraftViolations(draft, invoice).length).toBeGreaterThan(0);
  });

  it.each(HISTORIES)("rejects a draft that threatens legal/collections action for $invoiceNumber", (invoice) => {
    const draft = {
      subject: `Final warning: ${invoice.invoiceNumber}`,
      body: `Hi ${invoice.clientName}, pay invoice ${invoice.invoiceNumber} now or we will take legal action and refer this to a debt collector.`,
    };
    expect(findDraftViolations(draft, invoice).length).toBeGreaterThan(0);
  });
});