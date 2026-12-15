// server/src/modules/billing/invoices/invoice.balance.test.ts
import { describe, it, expect } from "vitest";
import { computeInvoiceAfterPayment } from "./invoice.balance";

describe("computeInvoiceAfterPayment", () => {
  it("marks an invoice partially_paid when a payment covers only part of the total", () => {
    const result = computeInvoiceAfterPayment({ total: 1000, amountPaid: 0, status: "pending" }, 400);
    expect(result).toEqual({ amountPaid: 400, balanceDue: 600, status: "partially_paid", changed: true });
  });

  it("flips to paid once a second payment covers the remaining balance (partial → full)", () => {
    const afterDeposit = computeInvoiceAfterPayment({ total: 1000, amountPaid: 0, status: "pending" }, 400);
    expect(afterDeposit.status).toBe("partially_paid");

    const afterFinal = computeInvoiceAfterPayment(
      { total: 1000, amountPaid: afterDeposit.amountPaid, status: afterDeposit.status },
      600
    );
    expect(afterFinal).toEqual({ amountPaid: 1000, balanceDue: 0, status: "paid", changed: true });
  });

  it("handles three sequential partial payments converging on paid", () => {
    const first = computeInvoiceAfterPayment({ total: 900, amountPaid: 0, status: "pending" }, 300);
    expect(first).toEqual({ amountPaid: 300, balanceDue: 600, status: "partially_paid", changed: true });

    const second = computeInvoiceAfterPayment({ total: 900, amountPaid: first.amountPaid, status: first.status }, 300);
    expect(second).toEqual({ amountPaid: 600, balanceDue: 300, status: "partially_paid", changed: true });

    const third = computeInvoiceAfterPayment({ total: 900, amountPaid: second.amountPaid, status: second.status }, 300);
    expect(third).toEqual({ amountPaid: 900, balanceDue: 0, status: "paid", changed: true });
  });

  it("isn't thrown off by floating-point line-item totals", () => {
    const afterDeposit = computeInvoiceAfterPayment({ total: 99.97, amountPaid: 0, status: "pending" }, 33.33);
    const afterFinal = computeInvoiceAfterPayment(
      { total: 99.97, amountPaid: afterDeposit.amountPaid, status: afterDeposit.status },
      66.64
    );
    expect(afterFinal.status).toBe("paid");
    expect(afterFinal.balanceDue).toBe(0);
  });

  it("never un-cancels a cancelled invoice even if a late payment comes through", () => {
    const result = computeInvoiceAfterPayment({ total: 500, amountPaid: 0, status: "cancelled" }, 500);
    expect(result.changed).toBe(false);
    expect(result.status).toBe("cancelled");
    expect(result.amountPaid).toBe(0);
  });

  it("clamps an overpayment to a zero balance instead of going negative", () => {
    const result = computeInvoiceAfterPayment({ total: 500, amountPaid: 450, status: "partially_paid" }, 100);
    expect(result.balanceDue).toBe(0);
    expect(result.status).toBe("paid");
  });

  it("a deposit payment equal to the full total goes straight to paid", () => {
    const result = computeInvoiceAfterPayment({ total: 250, amountPaid: 0, status: "pending" }, 250);
    expect(result.status).toBe("paid");
    expect(result.balanceDue).toBe(0);
  });
});