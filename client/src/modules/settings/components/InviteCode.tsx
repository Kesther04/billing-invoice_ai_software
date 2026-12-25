import { useAction } from "../useAction";
import { accountService, type Account } from "../api";
import { Field, Outcome, SettingsButton } from "./ui";

export default function InviteCode({ dark, code, onChange }: {
  dark: boolean; code: string; onChange: (account: Account) => void;
}) {
  const action = useAction();

  const copy = () => action.run(async () => {
    try { await navigator.clipboard.writeText(code); }
    catch { throw new Error("Couldn't copy it. Select the code and copy it by hand."); }
    return "Copied";
  });

  const replace = () => {
    if (!window.confirm("Replace the invite code? The current one stops working right away. People who already joined aren't affected.")) return;
    action.run(async () => { onChange(await accountService.resetInviteCode()); return "New code ready to share"; });
  };

  return (
    <div className="space-y-3">
      <Field
        dark={dark} label="Invite code" readOnly value={code} style={{ opacity: 1 }} onFocus={(e) => e.target.select()}
        hint="Teammates choose “join an organization” when they sign up and enter this code. Anyone who has it can join and see your invoices."
      />
      <div className="flex flex-wrap items-center gap-3">
        <SettingsButton dark={dark} onClick={copy} disabled={action.busy}>Copy code</SettingsButton>
        <SettingsButton dark={dark} onClick={replace} disabled={action.busy}>Replace code</SettingsButton>
        <Outcome dark={dark} {...action} />
      </div>
    </div>
  );
}
