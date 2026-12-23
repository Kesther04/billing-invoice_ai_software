// server/src/modules/revenue-intelligence/risk/risk.scoring.test.ts
import { describe, it, expect } from "vitest";
import { scoreClientInvoices, levelFor, probabilityLabel } from "./risk.scoring";
import { SEED_CLIENT_PROFILES, resolveSeedInvoice, type SeedClientProfile } from "./risk.seed";
import type { RiskInvoiceInput } from "./risk.types";

const NOW = new Date("2026-12-24T12:00:00Z");
const DAY_MS = 24 * 60 * 60 * 1000;

function scoreProfile(key: SeedClientProfile["key"]) {
  const profile = SEED_CLIENT_PROFILES.find((p) => p.key === key)!;
  return scoreClientInvoices(profile.invoices.map((i) => resolveSeedInvoice(i, NOW)), NOW);
}

const scores = {
  reliable:   scoreProfile("reliable"),
  occasional: scoreProfile("occasional"),
  patchy:     scoreProfile("patchy"),
  slow:      scoreProfile("slow"),
  chronic:    scoreProfile("chronic"),
  new:        scoreProfile("new"),
};

describe("risk scoring against seed data", () => {
  it("prints the seed scores for inspection", () => {
    const table = Object.entries(scores).map(([key, s]) => ({
      profile: key,
      score: s.riskScore,
      level: s.riskLevel,
      label: s.probabilityLabel,
      confidence: s.confidence,
      avgDaysLate: s.inputs.paymentSpeed.avgDaysLate,
      remindersPerInvoice: s.inputs.reminderFrequency.remindersPerInvoice,
      outstanding: s.inputs.outstandingBalance.score,
      smoothedLateRate: s.inputs.reliability.smoothedLateRate,
    }));
    console.table(table);
    expect(table).toHaveLength(6);
  });

  it("ranks slower payers strictly higher: reliable < occasional < patchy < slow < chronic", () => {
    expect(scores.reliable.riskScore).toBeLessThan(scores.occasional.riskScore);
    expect(scores.occasional.riskScore).toBeLessThan(scores.patchy.riskScore);
    expect(scores.patchy.riskScore).toBeLessThan(scores.slow.riskScore);
    expect(scores.slow.riskScore).toBeLessThan(scores.chronic.riskScore);
  });

  it("labels each profile sensibly, using all three bands", () => {
    expect(scores.reliable.riskLevel).toBe("low");
    expect(scores.occasional.riskLevel).toBe("low");
    expect(scores.patchy.riskLevel).toBe("medium");
    expect(scores.slow.riskLevel).toBe("high");
    expect(scores.chronic.riskLevel).toBe("high");
  });

  it("does not flag a brand-new client as risky, but marks the estimate low-confidence", () => {
    expect(scores.new.riskLevel).toBe("low");
    expect(scores.new.confidence).toBe("low");
    expect(scores.new.factors.some((f) => f.includes("Limited payment history"))).toBe(true);
  });

  it("each of the four inputs is worse for the slow payer than the reliable one", () => {
    const r = scores.reliable.inputs;
    const s = scores.slow.inputs;
    expect(s.paymentSpeed.score).toBeGreaterThan(r.paymentSpeed.score);
    expect(s.reminderFrequency.score).toBeGreaterThan(r.reminderFrequency.score);
    expect(s.outstandingBalance.score).toBeGreaterThan(r.outstandingBalance.score);
    expect(s.reliability.score).toBeGreaterThan(r.reliability.score);
  });

  it("riskScore, level and probability label always agree", () => {
    for (const s of Object.values(scores)) {
      expect(s.riskScore).toBe(Math.round(s.lateProbability * 100));
      expect(s.riskLevel).toBe(levelFor(s.lateProbability));
      expect(s.probabilityLabel).toBe(`${s.riskScore}% chance of late payment`);
    }
  });
});

describe("risk scoring edge cases", () => {
  const base = (overrides: Partial<RiskInvoiceInput>): RiskInvoiceInput => ({
    status: "paid", total: 1000, balanceDue: 0,
    dueDate: new Date(NOW.getTime() - 30 * DAY_MS),
    settledAt: new Date(NOW.getTime() - 30 * DAY_MS),
    remindersSent: 0,
    ...overrides,
  });

  it("ignores drafts and cancelled invoices entirely", () => {
    const withNoise = scoreClientInvoices([
      base({}),
      base({ status: "draft", balanceDue: 1000, settledAt: null, dueDate: new Date(NOW.getTime() - 90 * DAY_MS) }),
      base({ status: "cancelled", balanceDue: 1000, settledAt: null, dueDate: new Date(NOW.getTime() - 90 * DAY_MS) }),
    ], NOW);
    const clean = scoreClientInvoices([base({})], NOW);
    expect(withNoise.riskScore).toBe(clean.riskScore);
    expect(withNoise.invoiceCount).toBe(1);
  });

  it("treats payment within the 1-day grace window as on time", () => {
    const s = scoreClientInvoices([base({ settledAt: new Date(NOW.getTime() - 29.5 * DAY_MS) })], NOW);
    expect(s.inputs.reliability.lateCount).toBe(0);
  });

  it("counts an open, past-due invoice as late and overdue", () => {
    const s = scoreClientInvoices([base({ status: "overdue", balanceDue: 1000, settledAt: null })], NOW);
    expect(s.overdueInvoiceCount).toBe(1);
    expect(s.inputs.reliability.lateCount).toBe(1);
    expect(s.inputs.paymentSpeed.avgDaysLate).toBeCloseTo(30, 0);
  });

  it("handles a client with no scorable invoices", () => {
    const s = scoreClientInvoices([base({ status: "draft" })], NOW);
    expect(s.invoiceCount).toBe(0);
    expect(s.riskLevel).toBe("low");
    expect(Number.isFinite(s.lateProbability)).toBe(true);
  });

  it("formats the probability label", () => {
    expect(probabilityLabel(0.674)).toBe("67% chance of late payment");
  });
});
