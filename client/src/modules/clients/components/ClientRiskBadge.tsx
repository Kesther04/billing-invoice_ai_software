// src/modules/clients/components/ClientRiskBadge.tsx

import { riskTone } from "../utils/riskTone";
import type { ClientRiskScore, RiskLevel } from "../types";

const LABELS: Record<RiskLevel, string> = { low: "Low risk", medium: "Medium risk", high: "High risk" };

interface ClientRiskBadgeProps {
  risk: ClientRiskScore | null | undefined;
  dark?: boolean;
  /** Append the late-payment probability, e.g. "High risk · 67%". */
  showProbability?: boolean;
  size?: "sm" | "md";
  /** Render nothing (instead of a muted "No history" chip) when there's no score. */
  hideWhenUnknown?: boolean;
}

export function ClientRiskBadge({
  risk,
  dark = false,
  showProbability = false,
  size = "sm",
  hideWhenUnknown = false,
}: ClientRiskBadgeProps) {
  const sizing = size === "md" ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-xs";

  if (!risk) {
    if (hideWhenUnknown) return null;
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full font-medium ring-1 ${sizing} ${
          dark ? "bg-white/5 text-slate-400 ring-white/10" : "bg-slate-50 text-slate-500 ring-slate-200"
        }`}
        title="No invoices for this client yet"
      >
        No history
      </span>
    );
  }

  const tone = riskTone(risk.riskLevel, dark);
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-medium ring-1 ${sizing} ${tone.chip}`}
      title={risk.probabilityLabel}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden />
      {LABELS[risk.riskLevel]}
      {showProbability && <span className="opacity-80">· {risk.riskScore}%</span>}
    </span>
  );
}
