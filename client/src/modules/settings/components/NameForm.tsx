import { useState } from "react";
import { useAction } from "../useAction";
import { Field, Outcome, SettingsButton } from "./ui";

/** One editable name with its own Save button: yours, or the organization's. */
export default function NameForm({ dark, label, hint, value, autoComplete, onSave }: {
  dark: boolean; label: string; hint: string; value: string; autoComplete: string;
  onSave: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(value);
  const save = useAction();
  const trimmed = name.trim();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.run(async () => { await onSave(trimmed); return "Saved"; });
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field
        dark={dark} label={label} hint={hint} value={name} maxLength={100} autoComplete={autoComplete}
        onChange={(e) => { setName(e.target.value); save.clear(); }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <SettingsButton dark={dark} primary type="submit" disabled={save.busy || !trimmed || trimmed === value}>
          {save.busy ? "Saving…" : "Save"}
        </SettingsButton>
        <Outcome dark={dark} {...save} />
      </div>
    </form>
  );
}
