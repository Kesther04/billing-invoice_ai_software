import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/context/AuthContext";
import CashFlowSettingsDialog from "../../revenue-intelligence/components/CashFlowSettingsDialog";
import ErrorBanner from "../../../shared/components/ErrorBanner";
import Loader from "../../../shared/components/Loader";
import CurrencySelect from "../../../shared/currency/currencySelect";
import { useCurrency } from "../../../shared/currency/currencyContext";
import { useTheme } from "../../../shared/themes/ThemeContext";
import ThemeToggle from "../../../shared/themes/ThemeToggle";
import { t } from "../../../shared/utils/themeClasses";
import { accountService, type Account } from "../api";
import InviteCode from "../components/InviteCode";
import NameForm from "../components/NameForm";
import SecuritySection from "../components/SecuritySection";
import { Field, Outcome, SettingsButton, SettingsRow, SettingsSection } from "../components/ui";

const ROLE_LABEL = { OWNER: "Owner", ADMIN: "Admin", MEMBER: "Member" } as const;

export function SettingsPage() {
  const { dark, toggleTheme } = useTheme();
  const { currency, setCurrency } = useCurrency();
  const { accessToken, updateAccount } = useAuth();
  const navigate = useNavigate();

  const [account, setAccount] = useState<Account | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cashFlowOpen, setCashFlowOpen] = useState(false);
  const [cashFlowSaved, setCashFlowSaved] = useState(false);

  /** Also refreshes the name in the top bar and on new invoices. */
  const apply = useCallback((next: Account) => {
    setAccount(next);
    updateAccount(next);
  }, [updateAccount]);

  const load = useCallback(() => {
    accountService.get().then(
      (next) => { setLoadError(null); setAccount(next); },
      (err) => setLoadError(err.message)
    );
  }, []);

  useEffect(() => {
    if (accessToken) load();
  }, [accessToken, load]);

  const isTeam = account?.organization.type === "ORGANIZATION";
  const isAdmin = account?.user.role === "ADMIN";

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className={`!mb-1 !text-left !text-2xl !not-italic ${dark ? "!text-white" : "!text-slate-900"}`}>Settings</h1>
      <p className={`mb-8 text-sm ${t.textMuted(dark)}`}>Your account, your organization and how TraqBill works for you.</p>

      {loadError && <ErrorBanner message={loadError} dark={dark} onRetry={load} className="mb-8" />}
      {!account && !loadError && <Loader />}

      {account && (
        <>
          <SettingsSection dark={dark} title="Profile" description="How you appear in TraqBill.">
            <NameForm
              dark={dark} label="Your name" autoComplete="name" value={account.user.name}
              hint="Filled in as the sender on new invoices. Invoices you've already made don't change."
              onSave={async (name) => apply(await accountService.rename(name))}
            />
            <Field dark={dark} label="Email" readOnly value={account.user.email} hint="You sign in with this address. It can't be changed here." />
          </SettingsSection>

          {isTeam && (
            <SettingsSection dark={dark} title="Organization" description={`Your role: ${ROLE_LABEL[account.user.role]}`}>
              {isAdmin ? (
                <NameForm
                  dark={dark} label="Organization name" autoComplete="organization" value={account.organization.name}
                  hint="Filled in as the company on new invoices."
                  onSave={async (name) => apply(await accountService.renameOrganization(name))}
                />
              ) : (
                <Field dark={dark} label="Organization name" readOnly value={account.organization.name} hint="Only an admin can change this." />
              )}
              {account.inviteCode && <InviteCode dark={dark} code={account.inviteCode} onChange={apply} />}
            </SettingsSection>
          )}

          <SecuritySection dark={dark} email={account.user.email} />
        </>
      )}

      <SettingsSection dark={dark} title="Display" description="Saved in this browser only.">
        <SettingsRow dark={dark} title="Dark mode" description="Easier on the eyes at night.">
          <ThemeToggle dark={dark} onToggle={toggleTheme} />
        </SettingsRow>
        <SettingsRow dark={dark} title="Dashboard currency" description="Dashboard amounts are converted to this at approximate rates. Invoices keep their own currency.">
          <CurrencySelect value={currency} onChange={setCurrency} dark={dark} />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection dark={dark} title="Money" description="Shared with everyone in your organization.">
        <div className="space-y-3">
          <SettingsRow dark={dark} title="Cash flow" description="Bank balance, monthly expenses and the safety buffer behind your forecast.">
            <SettingsButton dark={dark} onClick={() => { setCashFlowSaved(false); setCashFlowOpen(true); }}>Edit cash flow</SettingsButton>
          </SettingsRow>
          <Outcome dark={dark} error={null} done={cashFlowSaved ? "Cash flow settings saved" : null} />
        </div>
        <SettingsRow dark={dark} title="Payment reminders" description="When reminders go out and what they say.">
          <SettingsButton dark={dark} onClick={() => navigate("/revenue")}>Manage reminders</SettingsButton>
        </SettingsRow>
      </SettingsSection>

      <CashFlowSettingsDialog
        dark={dark} open={cashFlowOpen} defaultCurrency={currency}
        onClose={() => setCashFlowOpen(false)} onSaved={() => setCashFlowSaved(true)}
      />
    </div>
  );
}
