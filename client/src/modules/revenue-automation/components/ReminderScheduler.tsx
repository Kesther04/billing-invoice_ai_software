import { motion, AnimatePresence } from "framer-motion";
import type { ReminderRule, ReminderTemplate } from "../types";

interface Props {
  dark: boolean;
  rules: ReminderRule[];
  templates: ReminderTemplate[];
  onToggle: (id: string) => void;
  onUpdate: (id: string, updates: Partial<ReminderRule>) => void;
}

const CHANNELS = [
  { value: "email", label: "Email" },
  { value: "sms", label: "SMS (coming soon)" },
  { value: "whatsapp", label: "WhatsApp (coming soon)" },
] as const;

const STAGE_LABEL: Record<ReminderRule["stage"], { label: string; cls: string }> = {
  gentle: { label: "Gentle nudge", cls: "text-sky-400 bg-sky-400/10" },
  firm: { label: "Firm reminder", cls: "text-amber-500 bg-amber-500/10" },
  formal: { label: "Formal notice", cls: "text-red-400 bg-red-400/10" },
};

function describeTiming(rule: ReminderRule): string {
  if (rule.trigger === "on_due") return "On the due date";
  if (rule.trigger === "before_due") return `${Math.abs(rule.daysOffset)} days before due`;
  return `${rule.daysOffset} days after due`;
}

function Toggle({ enabled, onChange, dark }: { enabled: boolean; onChange: () => void; dark: boolean }) {
  return (
    <button
      onClick={onChange}
      className={`relative flex h-5 w-9 items-center rounded-full transition-colors duration-200 ${enabled ? "bg-emerald-500" : dark ? "bg-slate-700" : "bg-slate-200"}`}
    >
      <motion.div
        layout
        transition={{ type: "spring", stiffness: 500, damping: 35 }}
        className={`h-3.5 w-3.5 rounded-full bg-white shadow-sm ${enabled ? "ml-auto mr-0.5" : "ml-0.5"}`}
      />
    </button>
  );
}

export default function ReminderScheduler({ dark, rules, templates, onToggle, onUpdate }: Props) {
  const cardBg = dark ? "bg-[#0f1117] border-slate-800" : "bg-white border-slate-200";
  const rowBg = dark ? "border-slate-800 hover:bg-slate-900/60" : "border-slate-100 hover:bg-slate-50";
  const selectCls = `text-xs rounded-lg px-2 py-1.5 outline-none border transition-colors focus:border-emerald-500 ${dark ? "bg-slate-800 border-slate-700 text-slate-200" : "bg-slate-50 border-slate-200 text-slate-700"}`;

  return (
    <div className={`rounded-2xl border p-6 ${cardBg}`}>
      <div className="mb-5">
        <h3 className={`text-sm font-semibold ${dark ? "text-slate-200" : "text-slate-800"}`}>Escalation Schedule</h3>
        <p className={`text-xs mt-0.5 ${dark ? "text-slate-500" : "text-slate-400"}`}>
          A gentle nudge before the due date, then a firm follow-up, then a formal notice. AI writes each one; if it can't, your backup template is sent.
        </p>
      </div>

      <div className="space-y-2">
        <AnimatePresence initial={false}>
          {rules.map((rule) => {
            const stage = STAGE_LABEL[rule.stage];
            return (
              <motion.div
                key={rule.id}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className={`overflow-hidden rounded-xl border transition-colors ${rowBg} ${rule.enabled ? "" : "opacity-50"}`}
              >
                <div className="flex flex-wrap items-center gap-3 p-3">
                  <Toggle enabled={rule.enabled} onChange={() => onToggle(rule.id)} dark={dark} />

                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${stage.cls}`}>{stage.label}</span>

                  <span className={`text-xs shrink-0 ${dark ? "text-slate-400" : "text-slate-600"}`}>{describeTiming(rule)}</span>

                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0 justify-end">
                    <select
                      value={rule.channel}
                      onChange={(e) => onUpdate(rule.id, { channel: e.target.value as ReminderRule["channel"] })}
                      className={selectCls}
                    >
                      {CHANNELS.map((c) => (
                        <option key={c.value} value={c.value} disabled={c.value !== "email"}>{c.label}</option>
                      ))}
                    </select>

                    <select
                      value={rule.templateId ?? ""}
                      onChange={(e) => onUpdate(rule.id, { templateId: e.target.value || null })}
                      className={selectCls}
                    >
                      <option value="">Backup: standard message</option>
                      {templates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>Backup: {tpl.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}