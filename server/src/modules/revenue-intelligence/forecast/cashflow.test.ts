// server/src/modules/revenue-intelligence/forecast/cashflow.test.ts
//
// Cash-flow intelligence checked against the risk seed data. Every expected
// number below was worked out by hand first; the arithmetic is in the
// comments so it can be re-checked without running anything.
//
// Fixed clock: 2026-12-24 12:00 UTC. All seed dates sit at 12:00 UTC too, so
// every "days between" is a whole number. Seed (USD), due offset → paid delay:
//   reliable   1200@-170→-3  1200@-140→-1  1500@-110→0  1500@-80→-2  1800@-50→0  1800@-20→-4  2000@+10 open
//   occasional  900@-170→0    900@-140→+4  1100@-110→-1 1100@-80→+6  1300@-50→0  1300@-20→+1
//   patchy     1500@-170→+9  1500@-140→0   1500@-110→+7 1700@-80→-1  1700@-50→+12 1700@-20→0
//   slow       2500@-170→+18 2500@-140→+25 2500@-110→+3 3000@-80→+21 3000@-50→+14 3000@-12 open (1000 paid on due date)
//   chronic    4000@-170→+45 4000@-140→+38 4000@-110 open  4500@-80 open (500 paid on due date)  4500@-40 open
//   new        1600@+14 open

import { describe, expect, it } from "vitest";
import { buildSeedLedger } from "../ledger/ledger.seed";
import { buildLedger, type RawScheduleRow } from "../ledger/ledger.build";
import { computeCashFlowAnalytics, computePending } from "../analytics/analytics.metrics";
import { computeCollectionForecast, collectibility, arrivalDistribution, DEFAULT_DELAY_PRIOR } from "./forecast.engine";
import { detectCashShortage } from "./cashShortage";
import type { CashFlowSettingsInput } from "../ledger/ledger.types";

const NOW = new Date("2026-12-24T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;
const at = (offsetDays: number) => new Date(NOW.getTime() + offsetDays * DAY);
const window = (f: ReturnType<typeof computeCollectionForecast>, days: number) => f.windows.find((w) => w.days === days)!;

describe("analytics on seed data", () => {
  const ledger = buildSeedLedger(NOW);
  const a = computeCashFlowAnalytics(ledger);
  const o = a.overall;
  const client = (name: string) => a.clients.find((c) => c.clientName === name)!;

  it("outstanding and overdue", () => {
    // outstanding = reliable 2000 + slow 2000 + chronic (4000 + 4000 + 4500) + new 1600 = 18,100
    expect(o.outstanding).toBe(18100);
    // overdue = due before today: slow 2000 + chronic 12,500 = 14,500 (reliable/new not due yet)
    expect(o.overdue).toBe(14500);
    expect(o.openInvoiceCount).toBe(6);
    expect(o.overdueInvoiceCount).toBe(4);
  });

  it("billed, collected and collection rate", () => {
    // billed: 11,000 + 6,600 + 9,600 + 16,500 + 21,000 + 1,600 = 66,300
    expect(o.totalBilled).toBe(66300);
    // collected = billed − outstanding = 66,300 − 18,100 = 48,200
    expect(o.totalCollected).toBe(48200);
    // come due = 66,300 − not-yet-due (2,000 + 1,600) = 62,700 → 48,200 / 62,700 = 0.76874
    expect(o.collectionRate).toBe(0.7687);
  });

  it("on-time rate (paid by due date + 1 day grace)", () => {
    // on time: reliable 9,000 + occasional (900+1100+1300+1300) 4,600 + patchy (1500+1700+1700) 4,900
    //          + slow partial 1,000 + chronic partial 500 = 20,000 → 20,000 / 62,700 = 0.31898
    expect(o.onTimeRate).toBe(0.319);
  });

  it("average payment delay, overall and per client", () => {
    // Σ delay×amount: reliable −15,000; occasional 10,400; patchy 42,700; slow 220,000; chronic 332,000
    // = 590,100 / 48,200 = 12.24 days
    expect(o.avgPaymentDelayDays).toBe(12.2);
    expect(client("Adaeze Okafor").avgPaymentDelayDays).toBe(-1.7);  // −15,000 / 9,000
    expect(client("Tomiwa Bello").avgPaymentDelayDays).toBe(1.6);    //  10,400 / 6,600
    expect(client("Ngozi Umeh").avgPaymentDelayDays).toBe(4.4);      //  42,700 / 9,600
    expect(client("Chidi Nwosu").avgPaymentDelayDays).toBe(15.2);    // 220,000 / 14,500
    expect(client("Kelechi Eze").avgPaymentDelayDays).toBe(39.1);    // 332,000 / 8,500
    expect(client("Funmi Adeyemi").avgPaymentDelayDays).toBeNull();
  });

  it("per-client overdue share, most overdue first", () => {
    expect(a.clients[0].clientName).toBe("Kelechi Eze");
    expect(a.clients[0].overdueShare).toBe(0.8621);   // 12,500 / 14,500
    expect(a.clients[1].clientName).toBe("Chidi Nwosu");
    expect(a.clients[1].overdueShare).toBe(0.1379);   //  2,000 / 14,500
    expect(client("Chidi Nwosu").collectionRate).toBe(0.8788); // 14,500 / 16,500
  });

  it("collections this month and the last two 30-day windows", () => {
    // December 1–24: occasional 1,300 (Dec 5) + patchy 1,700 (Dec 4) + slow partial 1,000 (Dec 12) = 4,000
    expect(a.collectedThisMonth).toBe(4000);
    // Nov 25 – Dec 24: those three + reliable 1,800 (Nov 30) = 5,800
    expect(a.collectedLast30Days).toBe(5800);
    // Oct 26 – Nov 24: reliable 1,800 + occasional 1,300 + patchy 1,700 + slow 3,000 + slow 3,000 = 10,800
    expect(a.collectedPrevious30Days).toBe(10800);
    expect(a.monthly).toHaveLength(12);
    expect(a.monthly[11]).toMatchObject({ month: "2026-12", collected: 4000 });
  });

  it("collection rate by due month", () => {
    const byMonth = (m: string) => a.collectionByMonth.find((p) => p.month === m)!;
    // Due in December (Dec 4, Dec 12): reliable 1,800 + occasional 1,300 + patchy 1,700 + slow 3,000 = 7,800 due;
    //   collected 1,800 + 1,300 + 1,700 + slow partial 1,000 = 5,800, all on time → 5,800 / 7,800 = 0.7436
    expect(byMonth("2026-12")).toMatchObject({ dueAmount: 7800, collected: 5800, collectedOnTime: 5800, collectionRate: 0.7436, onTimeRate: 0.7436 });
    // Due in November (Nov 4, Nov 14): 1,800 + 1,300 + 1,700 + 3,000 + chronic 4,500 = 12,300 due;
    //   collected 7,800 (chronic unpaid); on time: reliable 1,800 + occasional 1,300 = 3,100 → 0.6341 / 0.252
    expect(byMonth("2026-11")).toMatchObject({ dueAmount: 12300, collected: 7800, collectedOnTime: 3100, collectionRate: 0.6341, onTimeRate: 0.252 });
    // Due in July (Jul 7): 1,200 + 900 + 1,500 + 2,500 + 4,000 = 10,100, all paid; on time 1,200 + 900 = 2,100 → 0.2079
    expect(byMonth("2026-07")).toMatchObject({ dueAmount: 10100, collectionRate: 1, onTimeRate: 0.2079 });
    // Nothing fell due in March
    expect(byMonth("2026-03")).toMatchObject({ dueAmount: 0, collectionRate: null, onTimeRate: null });
    expect(a.collectionByMonth).toHaveLength(12);
  });

  it("quarterly revenue", () => {
    const q4 = a.quarterly.find((q) => q.quarter === "2026-Q4")!;
    // Issued Oct 1 – Dec 24 (issue = due − 30): 7,800 (Oct 5) + 4,500 (Oct 15) + 4,800 (Nov 4) + 3,000 (Nov 12) + 2,000 (Dec 4) + 1,600 (Dec 8) = 23,700
    expect(q4.invoiced).toBe(23700);
    // Paid Oct 1 – Dec 24: reliable 5,100 + occasional 3,700 + patchy 5,100 + slow 7,000 + chronic 500 = 21,400
    expect(q4.collected).toBe(21400);
    expect(a.quarterly).toHaveLength(8);
    expect(a.quarterly[0].quarter).toBe("2025-Q1");
  });

  it("pending list: open invoices only, earliest due first", () => {
    const pending = computePending(ledger);
    expect(pending).toHaveLength(6);
    expect(pending[0]).toMatchObject({ invoiceNumber: "INV-CHRONIC-3", amount: 4000, daysOverdue: 110, status: "overdue" });
    expect(pending[pending.length - 1]).toMatchObject({ invoiceNumber: "INV-NEW-1", amount: 1600, daysOverdue: -14, status: "upcoming" });
  });

  it("excludes drafts and cancelled invoices", () => {
    const withDraft = buildSeedLedger(NOW, {
      extraInvoices: [
        { id: "d", invoiceNumber: "D", clientId: null, clientName: null, toParty: { name: "X" }, status: "draft", currency: "USD", total: 999, amountPaid: 0, balanceDue: 999, issueDate: NOW, dueDate: at(-5), updatedAt: NOW, payments: [] },
        { id: "c", invoiceNumber: "C", clientId: null, clientName: null, toParty: { name: "X" }, status: "cancelled", currency: "USD", total: 999, amountPaid: 0, balanceDue: 999, issueDate: NOW, dueDate: at(-5), updatedAt: NOW, payments: [] },
      ],
    });
    expect(computeCashFlowAnalytics(withDraft).overall.outstanding).toBe(18100);
  });

  it("converts other currencies into the reporting currency", () => {
    const naira = buildSeedLedger(NOW, {
      extraInvoices: [
        // ₦1,600,000 at 1,600 NGN/USD = $1,000, unpaid, 5 days overdue
        { id: "n", invoiceNumber: "N", clientId: null, clientName: null, toParty: { name: "Lagos Client" }, status: "overdue", currency: "NGN", total: 1_600_000, amountPaid: 0, balanceDue: 1_600_000, issueDate: at(-35), dueDate: at(-5), updatedAt: at(-35), payments: [] },
      ],
    });
    const m = computeCashFlowAnalytics(naira);
    expect(m.currency).toBe("USD");
    expect(m.overall.overdue).toBe(15500);
    expect(m.currencies.sort()).toEqual(["NGN", "USD"]);
  });

  it("a paid invoice with a stale balance still counts as fully paid", () => {
    const l = buildLedger({
      organizationId: "o",
      asOf: NOW,
      settings: null,
      schedules: [],
      invoices: [{ id: "p", invoiceNumber: "P", clientId: "c", clientName: "C", toParty: {}, status: "paid", currency: "USD", total: 500, amountPaid: 0, balanceDue: 500, issueDate: at(-40), dueDate: at(-10), updatedAt: at(-8), payments: [] }],
    });
    const m = computeCashFlowAnalytics(l).overall;
    expect(m.outstanding).toBe(0);
    expect(m.totalCollected).toBe(500);
    expect(m.avgPaymentDelayDays).toBe(2); // estimated payment date = updatedAt, 2 days after due
  });
});

describe("forecast on seed data", () => {
  const ledger = buildSeedLedger(NOW);
  const f = computeCollectionForecast(ledger);

  it("collectibility by age", () => {
    expect([collectibility(-5), collectibility(0), collectibility(12), collectibility(40), collectibility(80), collectibility(110)])
      .toEqual([1, 1, 0.95, 0.85, 0.7, 0.5]);
  });

  it("14-day expected collections", () => {
    // reliable 2,000 due in 10 days, own history (delays −4…0) → arrives days 6–10: all 2,000
    // new 1,600 due in 14 days, no history → org history; arrives by day 14 only if delay ≤ 0:
    //    18,700 of 48,200 paid on/before due → 1,600 × 18,700/48,200 = 620.75
    // slow 2,000, 12 days overdue (×0.95 = 1,900), own delays ≥12: 14,18,21,25 → days 2,6,9,13: all 1,900
    // chronic 4,000, 110 overdue (×0.5 = 2,000), no precedent → spread over 60 days: 2,000 × 14/60 = 466.67
    // chronic 4,000, 80 overdue (×0.7 = 2,800), no precedent: 2,800 × 14/60 = 653.33
    // chronic 4,500, 40 overdue (×0.85 = 3,825), org delays ≥40: only 45 → day 5: all 3,825
    // total = 2,000 + 620.75 + 1,900 + 466.67 + 653.33 + 3,825 = 9,465.75
    const w = window(f, 14);
    expect(w.expected).toBe(9465.75);
    expect(w.fromRecurring).toBe(0);
    expect(w.headline).toBe("$9,466 likely to arrive in the next 14 days");
    // if everyone paid on time: 2,000 + 1,600 + all overdue today 14,500 = 18,100
    expect(w.ifAllOnTime).toBe(18100);
  });

  it("7- and 30-day expected collections", () => {
    // 7 days: reliable days 6–7 = (1,800+1,200)/9,000 × 2,000 = 666.67; new 0; slow days 2,6 = 5,500/11,000 × 1,900 = 950;
    //         chronic 2,000×7/60 = 233.33, 2,800×7/60 = 326.67, 3,825 → 6,001.67
    expect(window(f, 7).expected).toBe(6001.67);
    // 30 days: 2,000 + new (delay ≤16: 32,200/48,200 × 1,600 = 1,068.88) + 1,900 + 1,000 + 1,400 + 3,825 = 11,193.88
    expect(window(f, 30).expected).toBe(11193.88);
  });

  it("money at risk and per-invoice detail", () => {
    // 2,000×0.05 + 4,000×0.5 + 4,000×0.3 + 4,500×0.15 = 100 + 2,000 + 1,200 + 675 = 3,975
    expect(f.atRisk).toBe(3975);
    const slow = f.items.find((i) => i.id === "slow-6")!;
    expect(slow).toMatchObject({ delaySource: "client", collectibility: 0.95, probabilityWithin14: 0.95 });
    const newClient = f.items.find((i) => i.id === "new-1")!;
    expect(newClient.delaySource).toBe("organization");
    expect(f.daily).toHaveLength(91);
  });

  it("an overdue invoice can't be paid in the past", () => {
    // 10 days overdue: only the 14-, 30- and 60-day delays remain (days 4, 20, 50),
    // renormalised over .15 + .12 + .08 = .35 → day 4 = .15/.35 = 0.4286
    const dist = arrivalDistribution(DEFAULT_DELAY_PRIOR, -10);
    expect(Array.from(dist.keys()).sort((x, y) => x - y)).toEqual([4, 20, 50]);
    expect(dist.get(4)!).toBeCloseTo(0.4286, 4);
  });
});

describe("recurring schedules in the forecast", () => {
  const schedule = (over: Partial<RawScheduleRow> = {}): RawScheduleRow => ({
    id: "rec-1", clientId: null, clientName: "Retainer Co", nextRunDate: new Date("2027-01-01T12:00:00Z"),
    frequency: "monthly", interval: 1, dayOfMonth: 1, endDate: null, maxOccurrences: null, occurrencesCount: 0,
    template: { lineItems: [{ quantity: 1, unitPrice: 1000 }], taxRate: 0, discountAmount: 0, currency: "USD", dueInDays: 14 },
    ...over,
  });
  const ledgerWith = (s: RawScheduleRow) => buildLedger({ organizationId: "o", invoices: [], schedules: [s], settings: null, asOf: NOW });

  it("projects each run inside the horizon with the default timing", () => {
    // Runs Jan 1, Feb 1, Mar 1 → due Jan 15 (day 22), Feb 15 (day 53), Mar 15 (day 81).
    // Default timing: due +0 (40%), +7 (25%), +14 (15%), +30 (12%), +60 (8%).
    const f = computeCollectionForecast(ledgerWith(schedule()));
    expect(window(f, 14).expected).toBe(0);
    expect(window(f, 30).expected).toBe(650);    // Jan: days 22, 29 → 65%
    expect(window(f, 30).ifAllOnTime).toBe(1000);
    expect(window(f, 60).expected).toBe(1570);   // Jan 92% (920) + Feb days 53, 60 (650)
    expect(window(f, 90).expected).toBe(2570);   // Jan 100% + Feb 92% + Mar days 81, 88 (650)
    expect(window(f, 90).fromRecurring).toBe(2570);
    expect(f.beyondHorizon).toBe(430);           // Feb 8% (80) + Mar 35% (350)
  });

  it("stops at maxOccurrences and endDate", () => {
    expect(computeCollectionForecast(ledgerWith(schedule({ maxOccurrences: 2, occurrencesCount: 1 }))).items).toHaveLength(1);
    expect(computeCollectionForecast(ledgerWith(schedule({ endDate: new Date("2027-02-10T00:00:00Z") }))).items).toHaveLength(2);
  });
});

describe("cash shortage detection", () => {
  const settings = (over: Partial<CashFlowSettingsInput> = {}): CashFlowSettingsInput => ({
    currency: "USD", currentBalance: 5000, balanceAsOf: NOW, monthlyExpenses: 12000, expenseDayOfMonth: 1, minimumBuffer: 2000, ...over,
  });
  const run = (s: CashFlowSettingsInput | null) => {
    const ledger = buildSeedLedger(NOW, { settings: s });
    return detectCashShortage(ledger, computeCollectionForecast(ledger));
  };

  it("warns with the date the balance first drops below the buffer", () => {
    // Opening 5,000. Expected in by end of Jan 1 (day 8):
    //   reliable days 6–8 = 4,500/9,000 × 2,000 = 1,000; slow days 2,6 = 950;
    //   chronic 2,000×8/60 = 266.67 + 2,800×8/60 = 373.33 + 3,825 → 6,415
    // End of Jan 1: 5,000 + 6,415 − 12,000 rent = −585 < 2,000 buffer
    // (end of Dec 31: 5,000 + 6,001.67 = 11,001.67, still fine)
    const r = run(settings());
    expect(r.status).toBe("shortage");
    expect(r.shortageDate).toBe("2027-01-01");
    expect(r.daysUntilShortage).toBe(8);
    expect(r.series[8].balance).toBe(-585);
    // Lowest after the Mar 1 rent: 5,000 + all inflows by day 67 (2,000 + 1,600 + 1,900 + 2,000 + 2,800 + 3,825 = 14,125) − 36,000
    expect(r.lowestBalance).toBe(-16875);
    expect(r.lowestBalanceDate).toBe("2027-03-01");
    expect(r.shortfall).toBe(18875);
    expect(r.message).toBe("Cash is projected to fall below your $2,000 buffer on 1 Jan 2027 (in 8 days). Lowest point: -$16,875 on 1 Mar 2027.");
  });

  it("no warning when the cushion is big enough", () => {
    const r = run(settings({ currentBalance: 50000 }));
    expect(r.status).toBe("ok");
    expect(r.shortageDate).toBeNull();
    expect(r.lowestBalance).toBe(28125); // 50,000 + 14,125 − 36,000
  });

  it("brings an older balance up to date: payments in, daily expenses out", () => {
    // Balance entered Dec 3 (21 days ago). Received since: occasional 1,300 (Dec 5) + patchy 1,700 (Dec 4) + slow 1,000 (Dec 12) = 4,000.
    // Expenses spread daily: 3,043.75 / 30.4375 = 100/day, for Dec 4–23 (20 days) = 2,000.
    // Opening = 10,000 + 4,000 − 2,000 = 12,000
    const r = run(settings({ currentBalance: 10000, balanceAsOf: at(-21), monthlyExpenses: 3043.75, expenseDayOfMonth: null, minimumBuffer: 0 }));
    expect(r.openingBalance).toBe(12000);
    expect(r.series[0].outflow).toBe(100);
    expect(r.balanceIsStale).toBe(false);
  });

  it("already below the buffer", () => {
    const r = run(settings({ currentBalance: 1000 }));
    expect(r.status).toBe("already_below");
    expect(r.shortageDate).toBe("2026-12-24");
    expect(r.daysUntilShortage).toBe(0);
  });

  it("not configured", () => {
    const r = run(null);
    expect(r.status).toBe("not_configured");
    expect(r.series).toEqual([]);
  });
});
