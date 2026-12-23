// src/modules/billing/components/HighRiskInvoiceAlert.tsx

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "react-router-dom";
import { useClientRisk } from "../../clients/hooks/useClientRisk";
import { formatCurrency } from "../../../shared/utils/formatCurrency";

interface Props {
  dark: boolean;
  /** Any of these identify the client; matched id → email → exact name. */
  clientId?: string | null;
  email?: string | null;
  name?: string | null;
  /** Current invoice total + deposit, used to offer a one-click deposit. */
  total?: number;
  currency?: string;
  depositAmount?: number;
  onRequestDeposit?: (amount: number) => void;
}

/**
 * Shown inside the invoice editor when the client being billed scores
 * HIGH risk: warns before the invoice goes out and offers the most useful
 * mitigation (ask for a deposit up front).
 */
export function HighRiskInvoiceAlert({
  dark,
  clientId,
  email,
  name,
  total = 0,
  currency,
  depositAmount,
  onRequestDeposit,
}: Props) {
  const { risk } = useClientRisk({ clientId, email, name });
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);

  const show = !!risk && risk.riskLevel === "high" && dismissedFor !== risk.clientId;
  const hasDeposit = (depositAmount ?? 0) > 0;
  const suggestedDeposit = Math.round((total / 2) * 100) / 100;

  return (
    <AnimatePresence>
      {show && risk && (
        <motion.div
          key={risk.clientId}
          role="alert"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
          className={`mb-4 rounded-2xl border p-4 sm:p-5 ${
            dark ? "border-red-900/60 bg-red-950/30" : "border-red-200 bg-red-50"
          }`}
        >
          <div className="flex items-start gap-3">
            <span
              aria-hidden
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                dark ? "bg-red-500/20 text-red-300" : "bg-red-100 text-red-600"
              }`}
            >
              !
            </span>

            <div className="min-w-0 flex-1">
              <p className={`text-sm font-semibold ${dark ? "text-red-200" : "text-red-800"}`}>
                {risk.clientName} is a high-risk client: {risk.probabilityLabel}
              </p>

              {risk.factors.length > 0 && (
                <ul className={`mt-1.5 list-disc space-y-0.5 pl-4 text-xs ${dark ? "text-red-300/90" : "text-red-700"}`}>
                  {risk.factors.slice(0, 3).map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              )}

              {risk.overdueAmount > 0 && (
                <p className={`mt-2 text-xs ${dark ? "text-red-300/90" : "text-red-700"}`}>
                  They already owe{" "}
                  <strong>{formatCurrency(risk.overdueAmount, risk.currency, { maximumFractionDigits: 2 })}</strong>{" "}
                  in overdue invoices.
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {onRequestDeposit && !hasDeposit && total > 0 && (
                  <button
                    type="button"
                    onClick={() => onRequestDeposit(suggestedDeposit)}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                  >
                    Require 50% deposit ({formatCurrency(suggestedDeposit, currency, { maximumFractionDigits: 2 })})
                  </button>
                )}
                {hasDeposit && (
                  <span className={`text-xs font-medium ${dark ? "text-emerald-300" : "text-emerald-700"}`}>
                    ✓ Deposit of {formatCurrency(depositAmount ?? 0, currency, { maximumFractionDigits: 2 })} requested
                  </span>
                )}
                <Link
                  to="/clients/risk"
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    dark ? "text-red-200 hover:bg-red-500/10" : "text-red-700 hover:bg-red-100"
                  }`}
                >
                  View risk details
                </Link>
                <button
                  type="button"
                  onClick={() => setDismissedFor(risk.clientId)}
                  className={`ml-auto rounded-lg px-3 py-1.5 text-xs ${
                    dark ? "text-slate-400 hover:text-slate-200" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
