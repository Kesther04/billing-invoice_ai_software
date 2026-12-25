import { useState } from "react";
import { useAction } from "../useAction";
import { accountService } from "../api";
import { Field, Outcome, SettingsButton, SettingsRow, SettingsSection } from "./ui";

const EMPTY = { current: "", next: "", confirm: "" };

export default function SecuritySection({ dark, email }: { dark: boolean; email: string }) {
  const [form, setForm] = useState(EMPTY);
  const password = useAction();
  const devices = useAction();

  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    password.clear();
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.next.length < 8) return password.fail("Password must be at least 8 characters");
    if (form.next !== form.confirm) return password.fail("The new passwords don't match");
    password.run(async () => {
      await accountService.changePassword(form.current, form.next);
      setForm(EMPTY);
      return "Password changed. Your other devices have been signed out.";
    });
  };

  const signOutOthers = () => devices.run(async () => {
    const { signedOut } = await accountService.signOutOthers();
    if (signedOut === 0) return "You weren't signed in anywhere else.";
    return `Signed out ${signedOut} other ${signedOut === 1 ? "session" : "sessions"}. Open tabs there may keep working for a few minutes.`;
  });

  return (
    <SettingsSection dark={dark} title="Security" description="Your password and where you're signed in.">
      <form onSubmit={submit} className="space-y-4">
        {/* Tells password managers which account this is. */}
        <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
        <Field dark={dark} label="Current password" type="password" autoComplete="current-password" value={form.current} onChange={set("current")} />
        <Field dark={dark} label="New password" type="password" autoComplete="new-password" hint="At least 8 characters" value={form.next} onChange={set("next")} />
        <Field dark={dark} label="Repeat new password" type="password" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} />
        <div className="flex flex-wrap items-center gap-3">
          <SettingsButton dark={dark} primary type="submit" disabled={password.busy || !form.current || !form.next || !form.confirm}>
            {password.busy ? "Changing…" : "Change password"}
          </SettingsButton>
          <Outcome dark={dark} {...password} />
        </div>
      </form>

      <div className="space-y-3">
        <SettingsRow dark={dark} title="Other devices" description="Sign out everywhere except this browser.">
          <SettingsButton dark={dark} onClick={signOutOthers} disabled={devices.busy}>Sign out other devices</SettingsButton>
        </SettingsRow>
        <Outcome dark={dark} {...devices} />
      </div>
    </SettingsSection>
  );
}
