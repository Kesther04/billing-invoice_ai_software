// server/src/modules/revenue-intelligence/analytics/analytics.ai.test.ts
import { describe, expect, it, vi } from "vitest";

// Keep the test offline: no env validation, no Redis, no Groq.
vi.mock("../../../config/env", () => ({ env: { GROQ_API_KEY: "", GROQ_MODEL: "test" } }));
vi.mock("../../../config/redisCache", () => ({ cacheGet: vi.fn(async () => null), cacheSet: vi.fn(async () => undefined) }));

import { buildInsightFacts, buildNarrative, extractNumbers, generateInsights, isSafeRewrite } from "./analytics.ai";
import { computeCashFlowAnalytics } from "./analytics.metrics";
import { buildSeedLedger } from "../ledger/ledger.seed";
import { buildOrganizationForecast } from "../forecast/forecast.service";

vi.mock("../../../config/queues", () => ({ forecastQueue: { add: vi.fn() } }));
vi.mock("../ledger/ledger.repository", () => ({}));

const NOW = new Date("2026-12-24T12:00:00.000Z");
const ledger = buildSeedLedger(NOW, {
  settings: { currency: "USD", currentBalance: 5000, balanceAsOf: NOW, monthlyExpenses: 12000, expenseDayOfMonth: 1, minimumBuffer: 2000 },
});
const cashFlow = computeCashFlowAnalytics(ledger);
const forecast = buildOrganizationForecast(ledger);

describe("insight facts from seed data", () => {
  const facts = buildInsightFacts(cashFlow, forecast);
  const byId = (id: string) => facts.find((f) => f.id === id);

  it("leads with the cash shortage", () => {
    expect(facts[0].id).toBe("cash-shortage");
    expect(facts[0].body).toContain("1 Jan 2027");
  });

  it("names the client holding most of the overdue balance", () => {
    // 12,500 / 14,500 = 86%
    expect(byId("overdue-concentration")?.body).toBe(
      "86% of your overdue balance comes from one client, Kelechi Eze ($12,500 of $14,500)."
    );
  });

  it("states the overdue total against what's owed", () => {
    // 14,500 / 18,100 = 80%
    expect(byId("overdue-total")?.body).toBe("$14,500 is past its due date, 80% of the $18,100 you're owed.");
  });

  it("gives the 14-day forecast headline", () => {
    expect(byId("forecast-14")?.body).toBe(
      "$9,466 likely to arrive in the next 14 days. If every client paid on time it would be $18,100."
    );
  });

  it("caps the list at 5, most urgent first", () => {
    expect(facts.map((f) => f.id)).toEqual(["cash-shortage", "overdue-concentration", "overdue-total", "forecast-14", "slow-payer"]);
    expect(byId("slow-payer")?.body).toContain("Kelechi Eze pays 39 days after the due date");
  });
});

describe("AI rewrite fact-check", () => {
  const fact = buildInsightFacts(cashFlow, forecast).find((f) => f.id === "overdue-concentration")!;

  it("normalises numbers", () => {
    expect(extractNumbers("₦850,000 in 14 days, 45%")).toEqual(["850000", "14", "45"]);
  });

  it("accepts a rewording that keeps the numbers and name", () => {
    expect(isSafeRewrite(fact, { title: "Kelechi Eze owes most of it", body: "Kelechi Eze accounts for 86% of overdue money: $12,500 of $14,500." })).toBe(true);
  });

  it("rejects an invented or dropped number, or a lost name", () => {
    expect(isSafeRewrite(fact, { title: "Big risk", body: "Kelechi Eze owes 90% of overdue money ($12,500 of $14,500)." })).toBe(false);
    expect(isSafeRewrite(fact, { title: "Big risk", body: "Kelechi Eze owes 86% of your overdue money." })).toBe(false);
    expect(isSafeRewrite(fact, { title: "Big risk", body: "One client owes 86% ($12,500 of $14,500)." })).toBe(false);
  });

  it("falls back to template wording without an API key", async () => {
    const insights = await generateInsights("seed-org", cashFlow, forecast);
    expect(insights).toHaveLength(5);
    expect(insights.every((i) => i.aiWritten === false)).toBe(true);
  });
});

describe("dashboard narrative", () => {
  it("narrates the seed account in plain language", () => {
    expect(buildNarrative(cashFlow, forecast)).toBe(
      "You're owed $18,100 across 6 open invoices, and $14,500 of it is overdue. " +
      "$9,466 is likely to arrive in the next 14 days. " +
      "You've collected $4,000 so far this month. " +
      "Heads up: Cash is projected to fall below your $2,000 buffer on 1 Jan 2027 (in 8 days)."
    );
  });

  it("welcomes a brand-new account", () => {
    const empty = computeCashFlowAnalytics(buildSeedLedger(NOW, { settings: null }));
    const blank = { ...empty, invoiceCount: 0, activeScheduleCount: 0 };
    expect(buildNarrative(blank, null)).toMatch(/^You haven't sent any invoices yet/);
  });
});
