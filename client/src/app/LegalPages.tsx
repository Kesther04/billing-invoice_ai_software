import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTheme } from "../shared/themes/ThemeContext";
import { t } from "../shared/utils/themeClasses";
import Logo from "../shared/components/Logo";
import { CONTACT_URL } from "./contact";

const UPDATED = "24 December 2026";

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  const { dark } = useTheme();
  return (
    <div className={`min-h-screen ${t.bg(dark)}`}>
      <div className="mx-auto max-w-2xl px-6 py-10">
        <Link to="/" className="inline-block"><Logo collapsed={false} /></Link>
        <h1 className={`mt-10 mb-1 text-left text-3xl font-bold not-italic ${t.text(dark)}`}>{title}</h1>
        <p className={`text-sm ${t.textMuted(dark)}`}>Last updated {UPDATED}</p>
        <div className={`mt-8 flex flex-col gap-7 text-sm leading-relaxed ${t.textSub(dark)}`}>{children}</div>
      </div>
    </div>
  );
}

function Section({ heading, children }: { heading: string; children: ReactNode }) {
  const { dark } = useTheme();
  return (
    <section className="flex flex-col gap-2">
      <h2 className={`text-base font-semibold ${t.text(dark)}`}>{heading}</h2>
      {children}
    </section>
  );
}

function ContactLink() {
  return <a href={CONTACT_URL} className="font-medium text-emerald-600 hover:underline">contact us</a>;
}

export function PrivacyPage() {
  return (
    <LegalPage title="Privacy">
      <Section heading="What we store">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Your account: name, email address, and a scrambled (hashed) version of your password.</li>
          <li>Your clients: the names, email addresses, companies and addresses you enter.</li>
          <li>Your invoices, their payment status, and a record of the reminders sent.</li>
          <li>The job descriptions you give the AI, so you can see your past prompts.</li>
          <li>Your bank balance and monthly expenses, only if you enter them for cash flow warnings.</li>
        </ul>
        <p>We never see or store card details. Your clients enter those with Flutterwave.</p>
      </Section>
      <Section heading="Who else handles it">
        <ul className="list-disc space-y-1.5 pl-5">
          <li><strong>Groq</strong> runs the AI. It receives your job descriptions with your name and email address, the facts needed to write a reminder (such as the client's name, amount and due date), and the dashboard insights it rewords.</li>
          <li><strong>Flutterwave</strong> takes payments. It receives your client's name, email address and the amount.</li>
          <li>Our hosting, database and email providers store or deliver the data for us.</li>
          <li><strong>Google Fonts</strong> supplies the typeface, so your browser contacts Google when a page loads.</li>
        </ul>
      </Section>
      <Section heading="Cookies and browser storage">
        <p>One cookie keeps you signed in. Your browser also remembers your theme, display currency and invoice branding. There are no advertising or analytics cookies.</p>
      </Section>
      <Section heading="If you received an invoice">
        <p>The business that sent it entered your details and decides how they're used. Contact them first. We record when the invoice page is opened so the sender knows it arrived.</p>
      </Section>
      <Section heading="Your data">
        <p>To get a copy of your data, correct it or have it deleted, <ContactLink />.</p>
      </Section>
    </LegalPage>
  );
}

export function TermsPage() {
  return (
    <LegalPage title="Terms">
      <Section heading="Using TraqBill">
        <p>TraqBill helps you create invoices, remind clients and track payments. Keep your password private, and only add client details you're allowed to use. Don't use TraqBill for fraud, spam or invoices for work that wasn't agreed.</p>
      </Section>
      <Section heading="Your invoices">
        <p>You're responsible for what your invoices say, including amounts and tax. AI drafts can be wrong, so check each one before you send it.</p>
      </Section>
      <Section heading="Automatic reminders">
        <p>When you send an invoice, reminders go to your client by email in your name until it's paid or cancelled. AI writes them and they aren't shown to you first. You can turn them off at any time on the Revenue page.</p>
      </Section>
      <Section heading="Payments">
        <p>Flutterwave processes payments, and its terms and fees apply. Payments made through TraqBill links are received in TraqBill's Flutterwave account, not directly in yours. Please <ContactLink /> before you rely on them.</p>
      </Section>
      <Section heading="Scores and forecasts">
        <p>Risk scores, forecasts and cash warnings are estimates based on past payments. They aren't financial advice, and we can't promise that a client will pay or when.</p>
      </Section>
      <Section heading="Availability">
        <p>TraqBill is a new product, provided as it is. We work to keep it running but can't promise it will always be available or free of errors.</p>
      </Section>
      <Section heading="Questions">
        <p>If anything here is unclear, <ContactLink />.</p>
      </Section>
    </LegalPage>
  );
}
