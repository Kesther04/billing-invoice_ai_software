import { useId } from "react";
import { t } from "../../../shared/utils/themeClasses";

export function SettingsSection({ dark, title, description, children }: {
  dark: boolean; title: string; description: string; children: React.ReactNode;
}) {
  return (
    <section className={`grid gap-5 border-t py-8 md:grid-cols-[220px_1fr] md:gap-10 ${t.divider(dark)}`}>
      <div>
        <h2 className={`text-base font-semibold ${t.text(dark)}`}>{title}</h2>
        <p className={`mt-1 text-sm ${t.textMuted(dark)}`}>{description}</p>
      </div>
      <div className="min-w-0 space-y-6">{children}</div>
    </section>
  );
}

/** A setting with its control on the right (below it on a phone). */
export function SettingsRow({ dark, title, description, children }: {
  dark: boolean; title: string; description: string; children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <div className={`text-sm font-medium ${t.text(dark)}`}>{title}</div>
        <p className={`mt-0.5 text-sm ${t.textMuted(dark)}`}>{description}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function Field({ dark, label, hint, ...input }: {
  dark: boolean; label: string; hint?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="max-w-md">
      <label htmlFor={id} className={`mb-1.5 block text-sm font-medium ${t.textSub(dark)}`}>{label}</label>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={`w-full rounded-xl border px-3 py-2 text-sm outline-none transition focus:ring-2 read-only:opacity-60 ${t.input(dark)}`}
        {...input}
      />
      {hint && <p id={`${id}-hint`} className={`mt-1.5 text-xs ${t.textMuted(dark)}`}>{hint}</p>}
    </div>
  );
}

export function SettingsButton({ dark, primary = false, className = "", ...props }: {
  dark: boolean; primary?: boolean;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const look = primary ? "border-transparent bg-emerald-700 text-white hover:bg-emerald-600"
    : dark ? "border-white/10 bg-white/5 text-slate-200 hover:bg-white/10"
    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50";
  return (
    <button
      type="button"
      className={`rounded-xl border px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 ${look} ${className}`}
      {...props}
    />
  );
}

/** What the last save did, announced to screen readers too. */
export function Outcome({ dark, error, done }: { dark: boolean; error: string | null; done: string | null }) {
  if (error) return <p role="alert" className={`text-sm ${t.textDanger(dark)}`}>{error}</p>;
  if (done) return <p role="status" className={`text-sm ${t.badgeText(dark)}`}>{done}</p>;
  return null;
}
