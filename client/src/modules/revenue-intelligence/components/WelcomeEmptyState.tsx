import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { FileText, Sparkles, Users, Wallet, ArrowRight } from "lucide-react";

interface Props {
  dark: boolean;
  firstName: string;
  onSetUpCashFlow: () => void;
}

/** Shown instead of empty charts when an account has no sent invoices or recurring schedules yet. */
export default function WelcomeEmptyState({ dark, firstName, onSetUpCashFlow }: Props) {
  const cardBg = dark ? "bg-[#0f1117] border-slate-800" : "bg-white border-slate-200";
  const muted = dark ? "text-slate-500" : "text-slate-500";
  const strong = dark ? "text-slate-100" : "text-slate-900";

  const steps = [
    { to: "/billing/ai", icon: Sparkles, title: "Bill with AI", body: "Describe the job in one sentence. AI writes the invoice and records the client.", accent: "text-emerald-500 bg-emerald-500/10" },
    { to: "/billing/invoices", icon: FileText, title: "Create an invoice", body: "Fill in an invoice yourself and send it with a payment link.", accent: "text-sky-500 bg-sky-500/10" },
    { to: "/clients", icon: Users, title: "Add your clients", body: "Save client details once and pick them on every invoice.", accent: "text-violet-500 bg-violet-500/10" },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-4 sm:space-y-5">
      <div className={`rounded-2xl border p-6 sm:p-8 ${cardBg}`}>
        <h2 className={`text-lg sm:text-xl font-bold tracking-tight ${strong}`}>Welcome to TraqBill, {firstName} 👋</h2>
        <p className={`text-sm mt-2 max-w-2xl leading-relaxed ${muted}`}>
          You haven't sent any invoices yet. Once you do, this dashboard will show what you're owed, when it's likely to
          arrive, which clients pay late, and will warn you before cash runs short. Drafts don't count until they're sent.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-6">
          {steps.map((s, i) => {
            const Icon = s.icon;
            return (
              <motion.div key={s.to} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.08 }}>
                <Link
                  to={s.to}
                  className={`group block h-full rounded-xl border p-4 transition-all ${dark ? "border-slate-800 hover:border-slate-600 bg-slate-900/40" : "border-slate-200 hover:border-slate-300 bg-slate-50/60"}`}
                >
                  <div className={`inline-flex p-2 rounded-lg mb-3 ${s.accent}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <p className={`text-sm font-semibold flex items-center gap-1 ${strong}`}>
                    {s.title}
                    <ArrowRight className="h-3.5 w-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                  </p>
                  <p className={`text-xs mt-1 leading-relaxed ${muted}`}>{s.body}</p>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </div>

      <div className={`rounded-2xl border border-dashed p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 ${dark ? "border-slate-700" : "border-slate-300"}`}>
        <div className="p-2 rounded-xl bg-amber-500/10 self-start sm:self-auto">
          <Wallet className="h-5 w-5 text-amber-500" />
        </div>
        <div className="flex-1">
          <p className={`text-sm font-semibold ${strong}`}>Optional: set up cash flow warnings now</p>
          <p className={`text-xs mt-0.5 ${muted}`}>Add your bank balance and monthly expenses, and we'll tell you the date cash would drop below your safety buffer.</p>
        </div>
        <button onClick={onSetUpCashFlow} className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${dark ? "border-slate-700 text-slate-200" : "border-slate-300 text-slate-700"}`}>
          Set up
        </button>
      </div>
    </motion.div>
  );
}
