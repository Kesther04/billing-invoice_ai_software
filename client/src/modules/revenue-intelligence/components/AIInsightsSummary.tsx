import { motion } from "framer-motion";
import { AlertTriangle, Sparkles, TrendingUp, Info, Wand2 } from "lucide-react";
import type { AIInsight } from "../types";

interface Props {
  dark: boolean;
  /** Plain-language narration of the whole dashboard (server-written, numbers from the data). */
  summary: string;
  insights: AIInsight[];
}

const typeConfig = {
  warning:     { icon: AlertTriangle, color: "text-amber-400",   bg: "bg-amber-400/10",   border: "border-amber-400/20" },
  celebration: { icon: Sparkles,      color: "text-emerald-400", bg: "bg-emerald-400/10", border: "border-emerald-400/20" },
  opportunity: { icon: TrendingUp,    color: "text-sky-400",     bg: "bg-sky-400/10",     border: "border-sky-400/20" },
  info:        { icon: Info,          color: "text-slate-400",   bg: "bg-slate-400/10",   border: "border-slate-400/20" },
};

export default function AIInsightsSummary({ dark, summary, insights }: Props) {
  const cardBg = dark ? "bg-[#0f1117] border-slate-800" : "bg-white border-slate-200";
  const muted = dark ? "text-slate-500" : "text-slate-400";
  const anyAi = insights.some((i) => i.aiWritten);

  return (
    <div className={`rounded-2xl border p-5 sm:p-6 ${cardBg}`}>
      <div className="flex items-center gap-2.5 mb-4">
        <div className="p-2 rounded-lg bg-gradient-to-b from-emerald-500/20 to-teal-500/10">
          <Sparkles className="h-4 w-4 text-emerald-400" />
        </div>
        <div>
          <h3 className={`text-sm font-semibold ${dark ? "text-slate-200" : "text-slate-800"}`}>Your revenue, in plain words</h3>
          <p className={`text-xs ${muted}`}>What your numbers are saying right now</p>
        </div>
      </div>

      {summary && (
        <p className={`text-sm leading-relaxed mb-4 ${dark ? "text-slate-300" : "text-slate-700"}`}>{summary}</p>
      )}

      {insights.length === 0 ? (
        <p className={`text-xs ${muted}`}>
          Nothing needs your attention. Insights like overdue concentrations, slow payers and cash warnings will show up here as your invoices build up.
        </p>
      ) : (
        <div className="space-y-3">
          {insights.map((ins, i) => {
            const cfg = typeConfig[ins.type] ?? typeConfig.info;
            const Icon = cfg.icon;
            return (
              <motion.div
                key={ins.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
                className={`rounded-xl p-4 border ${cfg.bg} ${cfg.border}`}
              >
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 shrink-0 p-1.5 rounded-lg ${cfg.bg}`}>
                    <Icon className={`h-3.5 w-3.5 ${cfg.color}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className={`text-xs font-semibold ${dark ? "text-slate-200" : "text-slate-800"}`}>{ins.title}</p>
                      {ins.metric && <span className={`text-xs font-bold shrink-0 ${cfg.color}`}>{ins.metric}</span>}
                    </div>
                    <p className={`text-xs leading-relaxed ${dark ? "text-slate-400" : "text-slate-500"}`}>{ins.body}</p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {anyAi && (
        <p className={`mt-3 text-[11px] inline-flex items-center gap-1 ${muted}`}>
          <Wand2 className="h-3 w-3" /> Worded by AI. Every figure is checked against your actual data.
        </p>
      )}
    </div>
  );
}
