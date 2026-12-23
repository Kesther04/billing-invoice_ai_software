// src/modules/clients/components/ClientRiskCard.tsx

import { ClientRiskBadge } from "./ClientRiskBadge";
import { riskTone } from "../utils/riskTone";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import type { ClientRiskScore } from "../types";

interface ClientRiskCardProps {
  risk: ClientRiskScore | null | undefined;
  dark?: boolean;
  loading?: boolean;
  /** Show the client's name in the header (off when the card sits under a client panel that already shows it). */
  showName?: boolean;
}

function InputMeter({ label, detail, score, dark }: { label: string; detail: string; score: number; dark: boolean }) {
  const pct = Math.round(Math.min(1, Math.max(0, score)) * 100);
  const bar = score >= 0.6 ? "bg-red-500" : score >= 0.3 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className={`text-xs font-medium ${dark ? "text-slate-300" : "text-slate-700"}`}>{label}</span>
        <span className={`text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>{detail}</span>
      </div>
      <div
        className={`mt-1.5 h-1.5 w-full overflow-hidden rounded-full ${dark ? "bg-white/10" : "bg-slate-100"}`}
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div className={`h-full rounded-full ${bar}`} style={{ width: `${Math.max(pct, 2)}%` }} />
      </div>
    </div>
  );
}

const CONFIDENCE_TEXT = {
  low:    "Rough estimate, limited history",
  medium: "Moderate confidence",
  high:   "Based on solid payment history",
} as const;

export function ClientRiskCard({ risk, dark = false, loading = false, showName = false }: ClientRiskCardProps) {
  const shell = `rounded-2xl p-5 shadow-sm ring-1 ${dark ? "bg-slate-900 ring-slate-700" : "bg-white ring-slate-200"}`;
  const muted = dark ? "text-slate-400" : "text-slate-500";
  const strong = dark ? "text-white" : "text-slate-900";

  if (loading) {
    return (
      <div className={shell} aria-busy="true">
        <div className={`h-4 w-24 animate-pulse rounded ${dark ? "bg-white/10" : "bg-slate-100"}`} />
        <div className={`mt-4 h-8 w-40 animate-pulse rounded ${dark ? "bg-white/10" : "bg-slate-100"}`} />
        <div className={`mt-4 h-20 w-full animate-pulse rounded ${dark ? "bg-white/5" : "bg-slate-50"}`} />
      </div>
    );
  }

  if (!risk) {
    return (
      <div className={shell}>
        <p className={`text-xs font-medium uppercase tracking-wide ${muted}`}>Payment risk</p>
        <p className={`mt-2 text-sm ${muted}`}>
          No invoices linked to this client yet. A risk score appears once they've been invoiced.
        </p>
      </div>
    );
  }

  const tone = riskTone(risk.riskLevel, dark);
  const { paymentSpeed, reminderFrequency, outstandingBalance, reliability } = risk.inputs;

  return (
    <div className={shell}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-xs font-medium uppercase tracking-wide ${muted}`}>
            Payment risk{showName ? ` · ${risk.clientName}` : ""}
          </p>
          <p className={`mt-2 text-3xl font-semibold tabular-nums ${tone.text}`}>
            {risk.riskScore}%
          </p>
          <p className={`text-sm ${muted}`}>chance of late payment</p>
        </div>
        <ClientRiskBadge risk={risk} dark={dark} size="md" />
      </div>

      <p className={`mt-2 text-xs ${muted}`}>{CONFIDENCE_TEXT[risk.confidence]}</p>

      <div className="mt-5 space-y-3.5">
        <InputMeter
          dark={dark}
          label="Payment speed"
          score={paymentSpeed.score}
          detail={paymentSpeed.avgDaysLate < 1 ? "On time" : `${Math.round(paymentSpeed.avgDaysLate)} days late avg`}
        />
        <InputMeter
          dark={dark}
          label="Reminder frequency"
          score={reminderFrequency.score}
          detail={`${reminderFrequency.remindersPerInvoice.toFixed(1)} per invoice`}
        />
        <InputMeter
          dark={dark}
          label="Outstanding balance"
          score={outstandingBalance.score}
          detail={
            risk.outstandingAmount > 0
              ? `${formatCurrency(risk.outstandingAmount, risk.currency, { maximumFractionDigits: 0 })} open`
              : "Nothing owed"
          }
        />
        <InputMeter
          dark={dark}
          label="Reliability history"
          score={reliability.score}
          detail={reliability.dueCount > 0 ? `${reliability.lateCount} of ${reliability.dueCount} late` : "No history yet"}
        />
      </div>

      {risk.factors.length > 0 && (
        <ul className={`mt-5 space-y-1.5 border-t pt-4 text-sm ${dark ? "border-white/10" : "border-slate-100"}`}>
          {risk.factors.map((factor) => (
            <li key={factor} className={`flex gap-2 ${dark ? "text-slate-300" : "text-slate-700"}`}>
              <span className={`mt-2 h-1 w-1 shrink-0 rounded-full ${tone.dot}`} aria-hidden />
              {factor}
            </li>
          ))}
        </ul>
      )}

      {risk.overdueAmount > 0 && (
        <p className={`mt-4 text-sm ${strong}`}>
          <span className={muted}>Overdue now: </span>
          <span className={`font-semibold ${tone.text}`}>
            {formatCurrency(risk.overdueAmount, risk.currency, { maximumFractionDigits: 2 })}
          </span>
        </p>
      )}
    </div>
  );
}
