import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  RefreshCw,
  ShieldAlert,
  Mail,
  FilePenLine,
  CalendarClock,
  Coins,
  CreditCard,
  Palette,
  Globe,
  BarChart2,
  Check,
  X,
  ArrowUpRight,
  Sun,
  Moon,
  Menu,
  type LucideIcon,
} from "lucide-react";
import { useTheme } from "../shared/themes/ThemeContext";
import { SoftButton } from "../shared/components/Button";
import { t } from "../shared/utils/themeClasses";
import { Link } from "react-router-dom";
import Logo from "../shared/components/Logo";
import { CONTACT_URL } from "./contact";
import hero from "../assets/images/hero4.png";

/* ─────────────────────────────────────────────
   Types
───────────────────────────────────────────── */
interface FeatureCardData {
  icon: LucideIcon;
  title: string;
  description: string;
  gradient: string;
  gradientDark: string;
  textColor: string;
  accent: string;
  badge: string;
  badgeLabel: string;
  isLight?: boolean;
}

interface FeatureCardProps {
  card: FeatureCardData;
  index: number;
  dark: boolean;
}

interface ThemeToggleProps {
  dark: boolean;
  onToggle: () => void;
}

interface SampleReminder {
  stage: string;
  when: string;
  subject: string;
  body: string;
}

interface CompareRowProps {
  label: string;
  oldVal: string;
  newVal: string;
  delay: number;
  dark: boolean;
}

interface CompareRowData {
  label: string;
  oldVal: string;
  newVal: string;
}

interface StepData {
  num: string;
  title: string;
  desc: string;
  tag: string;
}

/* ─────────────────────────────────────────────
   Static data
───────────────────────────────────────────── */
const featureCards: FeatureCardData[] = [
  {
    icon: RefreshCw,
    title: "Reminders That Get Firmer",
    description:
      "Up to five emails, from three days before the due date to two weeks after. AI writes each one, starting friendly and ending formal. They stop once the invoice is paid.",
    gradient: "from-emerald-900 to-emerald-800",
    gradientDark: "from-emerald-950 to-emerald-900",
    textColor: "text-emerald-50",
    accent: "bg-emerald-700/60",
    badge: "bg-emerald-600/30 text-emerald-200",
    badgeLabel: "Automatic Follow-Ups",
  },
  {
    icon: ShieldAlert,
    title: "Know Who Pays Late",
    description:
      "Every client gets a risk score based on how they've paid you before, with the reasons shown. High-risk clients are reminded earlier and more firmly.",
    gradient: "from-teal-600 to-emerald-700",
    gradientDark: "from-teal-800 to-emerald-800",
    textColor: "text-white",
    accent: "bg-white/20",
    badge: "bg-white/20 text-white",
    badgeLabel: "Client Risk Scores",
  },
  {
    icon: BarChart2,
    title: "See What's Coming In",
    description:
      "A 90-day forecast based on when your clients really pay, not just their due dates. Add your balance and expenses to be warned before cash runs short.",
    gradient: "from-slate-100 to-white",
    gradientDark: "from-[#1E2130] to-[#1A1D27]",
    textColor: "text-slate-800",
    accent: "bg-slate-200",
    badge: "bg-emerald-100 text-emerald-700",
    badgeLabel: "Cash Flow Forecast",
    isLight: true,
  },
];

/* Written to the same rules the real reminders follow: only the invoice's own
   facts, and no threats. */
const sampleReminders: SampleReminder[] = [
  {
    stage: "Gentle",
    when: "3 days before",
    subject: "Invoice 2041 is due on 14 March",
    body: "Hi Dana,\n\nA quick heads-up that invoice 2041 for $3,200.00 is due on 14 March. You can view and pay it using the link below.\n\nThank you!",
  },
  {
    stage: "Firm",
    when: "3 days after",
    subject: "Invoice 2041 is now overdue",
    body: "Hi Dana,\n\nInvoice 2041 for $3,200.00 was due on 14 March and is now 3 days overdue. Please pay it today, or reply with the date we can expect payment.",
  },
  {
    stage: "Formal",
    when: "14 days after",
    subject: "Formal notice: invoice 2041 is unpaid",
    body: "Dear Dana,\n\nInvoice 2041 for $3,200.00 was due on 14 March and remains unpaid after 14 days. Please settle the full balance now. Continued non-payment will be escalated.",
  },
];

const included: { icon: LucideIcon; title: string; desc: string; cta: string; to: string }[] = [
  { icon: FilePenLine,   title: "AI Invoice Drafts",  desc: "Describe the job in a sentence, check the draft, then send it.",        cta: "Draft an invoice", to: "/billing/ai" },
  { icon: CalendarClock, title: "Recurring Invoices", desc: "Bill retainers on a schedule without starting over each time.",         cta: "Set up a schedule", to: "/billing/recurring" },
  { icon: Coins,         title: "Deposits and Part Payments", desc: "Ask for some up front. The balance keeps itself up to date.",   cta: "Request a deposit", to: "/billing/invoices" },
  { icon: CreditCard,    title: "Online Payment",     desc: "Clients open the invoice and pay from the same page.",                  cta: "Create a payment link", to: "/revenue" },
  { icon: Palette,       title: "Your Branding",      desc: "Add your logo and color, and choose from three layouts.",               cta: "Brand your invoices", to: "/billing/invoices" },
  { icon: Globe,         title: "Several Currencies", desc: "Bill each client in their own currency.",                               cta: "Choose a currency", to: "/billing/invoices" },
];

const benefits: string[] = [
  "No awkward emails to write",
  "No dates to remember",
  "Emails go out in your name",
  "Replies come to you",
  "Turn any reminder on or off",
  "Built for freelancers and small agencies",
];

const compareRows: CompareRowData[] = [
  { label: "Following up", oldVal: "When you remember",      newVal: "On schedule"            },
  { label: "Wording",      oldVal: "Written from scratch",   newVal: "Written for you"        },
  { label: "Late payers",  oldVal: "A surprise every time",  newVal: "Flagged by past payments" },
  { label: "Once paid",    oldVal: "You check, then stop",   newVal: "Reminders stop"         },
  { label: "Cash flow",    oldVal: "A guess",                newVal: "A 90-day forecast"      },
];

const steps: StepData[] = [
  {
    num: "01",
    title: "Send the Invoice",
    desc: "Describe the job in a sentence and AI drafts the invoice, or fill in the form yourself. Check it, then send.",
    tag: "Ready in a few steps",
  },
  {
    num: "02",
    title: "TraqBill Follows Up",
    desc: "Reminders go out before, on and after the due date. You can see when the invoice was viewed and which emails were sent.",
    tag: "No chasing",
  },
  {
    num: "03",
    title: "Slow Payers Get More Attention",
    desc: "Clients with a record of paying late get an extra early reminder and a firmer tone from the start.",
    tag: "Based on payment history",
  },
  {
    num: "04",
    title: "The Invoice Is Paid",
    desc: "Your client pays online, the invoice is marked as paid and the reminders stop. Your forecast updates too.",
    tag: "Tracked for you",
  },
];

/* ─────────────────────────────────────────────
   Sub-components
───────────────────────────────────────────── */
function ThemeToggle({ dark, onToggle }: ThemeToggleProps): React.ReactElement {
  return (
    <button
      onClick={onToggle}
      aria-label="Toggle dark mode"
      className={`relative flex h-8 w-16 items-center rounded-full p-1 transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 ${
        dark
          ? "bg-slate-700 focus:ring-offset-[#0F1117]"
          : "bg-slate-200 focus:ring-offset-[#F3F5F7]"
      }`}
    >
      <Sun
        className={`absolute left-1.5 h-4 w-4 transition-opacity duration-200 ${
          dark ? "opacity-30 text-slate-400" : "opacity-100 text-amber-500"
        }`}
      />
      <Moon
        className={`absolute right-1.5 h-4 w-4 transition-opacity duration-200 ${
          dark ? "opacity-100 text-slate-200" : "opacity-30 text-slate-400"
        }`}
      />
      <motion.div
        layout
        transition={{ type: "spring", stiffness: 500, damping: 35 }}
        className={`h-6 w-6 rounded-full shadow-md ${dark ? "bg-slate-200 ml-auto" : "bg-white ml-0"}`}
      />
    </button>
  );
}

/** The proof behind the headline: what a client actually receives. */
function ReminderWidget(): React.ReactElement {
  const [active, setActive] = useState<number>(0);
  const email = sampleReminders[active];

  return (
    <div className="rounded-2xl bg-white/10 ring-1 ring-white/20 shadow-lg overflow-hidden backdrop-blur-2xl">
      <div className="flex items-center gap-2 border-b border-white/10 bg-white/5 px-4 py-3">
        <Mail className="h-4 w-4 text-emerald-400 shrink-0" />
        <span className="text-xs font-semibold text-white/70">Example reminders for one unpaid invoice</span>
      </div>

      <div className="grid grid-cols-3 gap-2 p-3">
        {sampleReminders.map((r, i) => (
          <button
            key={r.stage}
            onClick={() => setActive(i)}
            aria-pressed={active === i}
            className={`rounded-xl px-2 py-2.5 text-center transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-400 ${
              active === i ? "bg-emerald-500/25 text-white" : "text-white/70 hover:bg-white/10"
            }`}
          >
            <span className="block text-sm font-semibold">{r.stage}</span>
            <span className="block text-xs opacity-80">{r.when}</span>
          </button>
        ))}
      </div>

      <div className="px-3 pb-3">
        <motion.div
          key={active}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="min-h-[15.5rem] rounded-xl bg-white p-5 text-left text-slate-700 shadow"
        >
          <div className="text-sm font-semibold text-slate-900">{email.subject}</div>
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{email.body}</p>
          <div className="mt-4 flex gap-2 text-xs font-semibold text-white" aria-hidden="true">
            <span className="rounded-lg bg-emerald-600 px-3 py-2">View Invoice</span>
            <span className="rounded-lg bg-slate-900 px-3 py-2">Pay Now</span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function FeatureCard({ card, index, dark }: FeatureCardProps): React.ReactElement {
  const Icon      = card.icon;
  const textColor = card.isLight && dark ? "text-slate-200"          : card.textColor;
  const accentBg  = card.isLight && dark ? "bg-white/10"             : card.accent;
  const badgeCls  = card.isLight && dark ? "bg-emerald-900/60 text-emerald-400" : card.badge;
  const gradient  = dark ? card.gradientDark : card.gradient;

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: index * 0.12, duration: 0.5 }}
      className={`relative overflow-hidden rounded-2xl bg-gradient-to-b ${gradient} p-6 shadow-lg`}
    >
      <svg className="absolute inset-0 h-full w-full opacity-10 pointer-events-none" viewBox="0 0 300 300">
        {[60, 100, 140, 180].map((r, i) => (
          <circle key={i} cx="240" cy="60" r={r} fill="none" stroke="currentColor" strokeOpacity="0.4" />
        ))}
      </svg>
      <div className="relative flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div className={`rounded-xl ${accentBg} p-2.5 ring-1 ring-white/10`}>
            <Icon className={`h-5 w-5 ${textColor}`} />
          </div>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badgeCls}`}>
            {card.badgeLabel}
          </span>
        </div>
        <h3 className={`text-lg font-semibold leading-snug ${textColor}`}>{card.title}</h3>
        <p className={`text-sm leading-relaxed ${textColor} opacity-80`}>{card.description}</p>
      </div>
    </motion.div>
  );
}

function CompareRow({ label, oldVal, newVal, delay, dark }: CompareRowProps): React.ReactElement {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay }}
      className={`grid grid-cols-3 gap-2 items-center text-sm py-3 border-b last:border-none ${t.compareRowBorder(dark)}`}
    >
      <span className={`font-medium ${t.textMuted(dark)}`}>{label}</span>
      <div className={`flex items-center gap-2 ${dark ? "text-slate-500" : "text-slate-400"}`}>
        <X className="h-3.5 w-3.5 text-red-400 shrink-0" />
        {oldVal}
      </div>
      <div className="flex items-center gap-2 text-emerald-500 font-medium">
        <Check className="h-3.5 w-3.5 shrink-0" />
        {newVal}
      </div>
    </motion.div>
  );
}

function SectionBadge({ label, dark }: { label: string; dark: boolean }): React.ReactElement {
  return (
    <div className={`mb-3 inline-flex items-center gap-2 rounded-full px-3 py-1.5 ring-1 ${t.badgeBg(dark)}`}>
      <span className={`text-xs font-medium ${t.badgeText(dark)}`}>{label}</span>
    </div>
  );
}

/* ─────────────────────────────────────────────
   Main page
───────────────────────────────────────────── */
export default function HomeLandingPage(): React.ReactElement {
  const { dark, toggleTheme } = useTheme();
  const [currentSection, setCurrentSection] = useState<string>("hero");
  const [activeStep, setActiveStep]         = useState<number>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  /* Close mobile menu when resizing to desktop */
  useEffect(() => {
    const onResize = () => { if (window.innerWidth >= 768) setMobileMenuOpen(false); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  /* Active nav section */
  useEffect(() => {
    const ids = ["hero", "features", "howitworks", "included", "why"];
    const handleScroll = () => {
      const scrollMid = window.scrollY + window.innerHeight / 2;
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= scrollMid) setCurrentSection(id);
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  /* Pin/pause flag for the step list: clicking a step sets this true so
     the auto-cycle stops touching activeStep until the mouse leaves that
     step. A ref (not state) so toggling it on hover doesn't re-render. */
  const stepsPausedRef = useRef<boolean>(false);

  /* Auto-cycle steps */
  useEffect(() => {
    const timer = setInterval(() => {
      if (stepsPausedRef.current) return;
      setActiveStep((s) => (s + 1) % steps.length);
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  const scrollTo = (id: string) => {
    setMobileMenuOpen(false);
    setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
    }, 200);
  };

  const navItems = [
    { label: "Home",          id: "hero"       },
    { label: "Features",      id: "features"   },
    { label: "How It Works",  id: "howitworks" },
    { label: "What You Get",  id: "included"   },
    { label: "Why Different", id: "why"        },
  ];

  return (
    <motion.div
      className={`min-h-screen w-full transition-colors duration-300 ${t.bg(dark)}`}
      animate={{ backgroundColor: dark ? "#0F1117" : "#F3F5F7" }}
      transition={{ duration: 0.3 }}
    >

      {/* ── NAV ── */}
      <nav className={`fixed inset-x-0 top-0 z-50 backdrop-blur-xl transition-colors duration-300 border-b ${t.borderBottom(dark)} ${dark ? "bg-[#0F1117]/80" : "bg-[#F3F5F7]/80"}`}>

        {/* ── Main bar ── */}
        <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between px-6 py-4 md:px-8">
          <Logo collapsed={false} />

          {/* Desktop links */}
          <div className="hidden items-center gap-8 md:flex">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => scrollTo(item.id)}
                className={`text-sm transition-colors bg-transparent border-none cursor-pointer ${
                  currentSection === item.id
                    ? `font-semibold ${t.text(dark)}`
                    : `${t.textMuted(dark)} ${t.navHover(dark)}`
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle dark={dark} onToggle={toggleTheme} />

            {/* Desktop auth buttons */}
            <div className="hidden gap-2 md:flex">
              <Link to="/auth/login">
                <button className={`rounded-full px-4 py-2 text-sm transition-colors ${t.textSub(dark)} hover:bg-white/10`}>
                  Login
                </button>
              </Link>
              <Link to="/auth/signup">
                <SoftButton dark={dark}>Start Free</SoftButton>
              </Link>
            </div>

            {/* Hamburger — mobile only */}
            <button
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle menu"
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors md:hidden ${
                dark
                  ? "border-white/15 text-white/70 hover:bg-white/8"
                  : "border-black/10 text-black/60 hover:bg-black/5"
              }`}
            >
              {mobileMenuOpen
                ? <X className="h-5 w-5" />
                : <Menu className="h-5 w-5" />
              }
            </button>
          </div>
        </div>

        {/* ── Mobile dropdown ── */}
        <motion.div
          initial={false}
          animate={mobileMenuOpen ? { height: "auto", opacity: 1 } : { height: 0, opacity: 0 }}
          transition={{ duration: 0.22, ease: "easeInOut" }}
          className="overflow-hidden md:hidden"
        >
          <div className={`flex flex-col gap-1 border-t px-4 pb-5 pt-2 ${t.borderBottom(dark)}`}>

            {/* Nav links */}
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => scrollTo(item.id)}  // scrollTo handles both close + scroll
                className={`w-full rounded-xl px-4 py-3 text-left text-sm font-medium transition-colors border-none cursor-pointer ${
                  currentSection === item.id
                    ? dark
                      ? "bg-white/8 text-white"
                      : "bg-emerald-50 text-emerald-700"
                    : dark
                      ? `${t.textMuted(dark)} hover:bg-white/5`
                      : `${t.textMuted(dark)} hover:bg-black/4`
                }`}
              >
                {item.label}
              </button>
            ))}

            {/* Divider */}
            <div className={`my-2 h-px ${dark ? "bg-white/8" : "bg-black/8"}`} />

            {/* Auth buttons */}
            <Link to="/auth/login" onClick={() => setMobileMenuOpen(false)}>
              <button className={`w-full rounded-xl px-4 py-3 text-left text-sm font-medium transition-colors border-none cursor-pointer ${
                dark ? "text-white/60 hover:bg-white/5" : "text-slate-500 hover:bg-black/4"
              }`}>
                Login
              </button>
            </Link>
            <Link to="/auth/signup" onClick={() => setMobileMenuOpen(false)} className="w-full">
              <button className="mt-1 w-full rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90 border-none cursor-pointer">
                Start Free →
              </button>
            </Link>
          </div>
        </motion.div>
      </nav>

      {/* ══ HERO ══ */}
      <section
        id="hero"
        style={{
          backgroundImage: `url(${hero})`,
          backgroundAttachment: "fixed",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
          backgroundSize: "cover",
        }}
        className="relative overflow-hidden min-h-screen flex items-center pt-20"
      >
        {/* Base dark overlay */}
        <div className={`absolute inset-0 bg-black/85  pointer-events-none`} />

        {/* Bottom vignette — kills the client data bleed specifically */}
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/80 via-black/30 to-transparent pointer-events-none" />

        {/* Left vignette — protects headline from background content */}
        <div className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-black/50 to-transparent pointer-events-none" />

        {/* Subtle grid lines on top of overlay */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.03) 1px,transparent 1px)," +
              "linear-gradient(90deg,rgba(255,255,255,.03) 1px,transparent 1px)",
            backgroundSize: "60px 60px",
          }}
        />

        {/* Glow orbs */}
        <div className="absolute -top-24 -right-16 w-[500px] h-[500px] rounded-full bg-emerald-500/10 blur-[100px] pointer-events-none" />
        <div className="absolute -bottom-12 -left-12 w-[360px] h-[360px] rounded-full bg-teal-500/8 blur-[80px] pointer-events-none" />

        <div className="relative z-10 mx-auto w-full max-w-[1600px] px-6 py-16 md:px-8">
          <div className="grid grid-cols-1 gap-12 md:grid-cols-2 md:gap-16 items-center">

            {/* Left */}
            <div className="flex flex-col gap-7">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
              >
                <div className="mb-5 inline-flex items-center gap-2 rounded-full px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/25">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-xs font-medium text-emerald-300">AI revenue assistant for freelancers and agencies</span>
                </div>

                <h1 className="text-5xl text-left font-bold leading-[1.04] tracking-tight text-white md:text-6xl ">
                  Stop Chasing
                  <br />
                  <span className="bg-gradient-to-r from-emerald-400 to-teal-400 bg-clip-text text-transparent">
                    Payments.
                  </span>
                  <br />
                  Start Getting
                  <br />
                  Paid.
                </h1>

                <p className="mt-5 max-w-md text-base leading-relaxed text-white/75">
                  Get paid faster without chasing clients. TraqBill sends your invoice, then follows up
                  until it's paid, starting friendly and getting firmer the later it gets.
                </p>
              </motion.div>

              {/* CTA row */}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="flex flex-wrap items-center gap-3"
              >
                <Link to="/auth/signup">
                  <SoftButton variant="accent">
                    Start Free <ArrowUpRight className="ml-1 inline h-4 w-4" />
                  </SoftButton>
                </Link>
                <SoftButton variant="ghost" onClick={() => scrollTo("howitworks")}>
                  See How It Works
                </SoftButton>
              </motion.div>

              {/* Stats */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.35 }}
                className="grid grid-cols-3 gap-2 max-w-md"
              >
                {[
                  { value: "Up to 5", label: "Reminders per invoice, sent for you" },
                  { value: "0",       label: "Awkward emails to write"            },
                  { value: "90 days", label: "Of expected payments, forecast"     },
                ].map((s) => (
                  <div key={s.label} className="min-w-20">
                    <div className="text-2xl font-bold text-white">{s.value}</div>
                    <div className="mt-1 text-xs text-white/65">{s.label}</div>
                  </div>
                ))}
              </motion.div>

            </div>

            {/* Right — widgets */}
            <div className="flex flex-col gap-4">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
              >
                <ReminderWidget />
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="grid grid-cols-2 gap-4"
              >
                <div className="rounded-2xl p-4 bg-emerald-500/12 backdrop-blur-xl border border-emerald-500/20 text-center md:text-left">
                  <div className="text-xs text-emerald-400 mb-1">Late payer warnings</div>
                  <div className="text-sm md:text-2xl font-bold text-white">Know before you send</div>
                  <div className="mt-1 text-xs text-emerald-400/80">Risk scores from past payments</div>
                </div>
                <div className="rounded-2xl p-4 bg-white/7 backdrop-blur-xl border border-white/10">
                  <div className="text-xs text-white/70 mb-1">Always know</div>
                  <div className="text-sm md:text-2xl font-bold text-white">Who owes what</div>
                  <div className="mt-1 text-xs text-emerald-400">Across every client</div>
                </div>
              </motion.div>
            </div>
          </div>
        </div>

        {/* Scroll hint */}
        <div className="absolute bottom-6 inset-x-0 hidden [@media(min-width:768px)_and_(min-height:900px)]:flex flex-col items-center gap-2 opacity-40">
          <span className="text-xs text-white tracking-widest uppercase">Scroll to explore</span>
          <motion.span
            className="text-white text-lg"
            animate={{ y: [0, 6, 0] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          >
            ↓
          </motion.span>
        </div>
      </section>

      {/* ══ FEATURES ══ */}
      <section id="features" className={`border-t ${t.border(dark)}`}>
        <div className="mx-auto w-full max-w-[1600px] px-6 py-20 md:px-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mb-10"
          >
            <SectionBadge label="Why It Works" dark={dark} />
            <h2 className={`text-4xl font-bold tracking-tight leading-[1.07] mt-1 ${t.text(dark)}`}>
              The Follow-Up You
              <br />
              <span className="bg-gradient-to-r from-emerald-500 to-teal-400 bg-clip-text text-transparent">
                Never Get Around To.
              </span>
            </h2>
            <p className={`mt-3 max-w-md text-sm leading-relaxed ${t.textMuted(dark)}`}>
              Late invoices usually need a nudge. TraqBill sends it, so you can get on with the work.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3">
            {featureCards.map((card, i) => (
              <FeatureCard key={i} card={card} index={i} dark={dark} />
            ))}
          </div>
        </div>
      </section>

      {/* ══ HOW IT WORKS ══ */}
      <section id="howitworks" className={`border-t ${t.border(dark)}`}>
        <div className="mx-auto w-full max-w-[1600px] px-6 py-20 md:px-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mb-12"
          >
            <SectionBadge label="How It Works" dark={dark} />
            <h2 className={`text-4xl font-bold tracking-tight leading-[1.07] mt-1 ${t.text(dark)}`}>
              From Sent to Paid,
              <br />
              <span className="bg-gradient-to-r from-emerald-500 to-teal-400 bg-clip-text text-transparent">
                Without the Chasing.
              </span>
            </h2>
            <p className={`mt-3 max-w-md text-sm leading-relaxed ${t.textMuted(dark)}`}>
              You send the invoice. TraqBill handles the follow-up.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 gap-10 md:grid-cols-2 md:gap-16 items-start">
            {/* Steps list */}
            <div className="flex flex-col divide-y divide-emerald-500/10">
              {steps.map((step, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                  onClick={() => {
                    stepsPausedRef.current = true;
                    setActiveStep(i);
                  }}
                  onMouseLeave={() => {
                    stepsPausedRef.current = false;
                  }}
                  className={`flex gap-5 py-6 cursor-pointer transition-opacity ${
                    activeStep === i ? "opacity-100" : "opacity-50 hover:opacity-75"
                  }`}
                >
                  <div className={`text-3xl font-bold w-10 shrink-0 leading-none transition-colors ${
                    activeStep === i ? "text-emerald-500" : t.textMuted(dark)
                  }`}>
                    {step.num}
                  </div>
                  <div>
                    <div className={`text-base font-semibold mb-1.5 ${t.text(dark)}`}>{step.title}</div>
                    <div className={`text-sm leading-relaxed ${t.textMuted(dark)}`}>{step.desc}</div>
                    <span className={`mt-2.5 inline-block rounded-full px-2.5 py-1 text-xs font-medium ${
                      dark ? "bg-emerald-900/40 text-emerald-400" : "bg-emerald-50 text-emerald-700"
                    }`}>
                      {step.tag}
                    </span>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Preview panel */}
            <div className={`rounded-2xl p-6 shadow-lg sticky top-24 ${t.card(dark)}`}>
              <div className={`flex items-center gap-3 pb-4 border-b mb-4 ${t.border(dark)}`}>
                <div className="flex gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-red-500" />
                  <div className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                </div>
                <span className={`text-xs ${t.textMuted(dark)}`}>
                  Step {activeStep + 1} — {steps[activeStep].title}
                </span>
              </div>

              <p className={`mb-3 text-xs ${t.textMuted(dark)}`}>Example data</p>

              {activeStep === 0 && (
                <motion.div key="panel-0" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-3">
                  <div className={`border rounded-xl p-4 ${t.border(dark)} ${dark ? "bg-slate-800/50" : "bg-slate-50"}`}>
                    <div className={`text-xs font-semibold mb-1.5 ${t.badgeText(dark)}`}>You type</div>
                    <div className={`text-sm ${t.text(dark)}`}>Invoice Acme Corp $3,200 for UI design work, due in 14 days</div>
                  </div>
                  <div className={`rounded-xl overflow-hidden border ${t.border(dark)}`}>
                    <div className="bg-gradient-to-r from-emerald-900 to-teal-700 p-4 text-white flex justify-between items-start">
                      <div>
                        <div className="font-bold text-sm">Acme Corp</div>
                        <div className="text-xs opacity-80 mt-0.5">Invoice 2041 · Due in 14 days</div>
                      </div>
                      <div className="text-xl font-bold">$3,200</div>
                    </div>
                    <div className="flex justify-between px-4 py-3 text-xs">
                      <span className={t.textSub(dark)}>UI design work</span>
                      <span className={`font-medium ${t.text(dark)}`}>$3,200</span>
                    </div>
                  </div>
                </motion.div>
              )}

              {activeStep === 1 && (
                <motion.div key="panel-1" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-3">
                  <div className={`text-sm font-semibold ${t.text(dark)}`}>Invoice 2041 · due on day 14</div>
                  <div className="flex flex-col gap-2.5">
                    {[
                      { done: true,  day: "Day 0",  label: "Invoice sent"     },
                      { done: true,  day: "Day 2",  label: "Viewed by client" },
                      { done: true,  day: "Day 11", label: "Gentle reminder"  },
                      { done: true,  day: "Day 14", label: "Due today reminder" },
                      { done: false, day: "Day 17", label: "Firm reminder"    },
                      { done: false, day: "Day 21", label: "Second firm reminder" },
                      { done: false, day: "Day 28", label: "Formal notice"    },
                    ].map((row) => (
                      <div key={row.day} className="flex items-center gap-3 text-sm">
                        <span className={`w-14 shrink-0 text-xs ${t.textMuted(dark)}`}>{row.day}</span>
                        {row.done
                          ? <Check className="h-4 w-4 shrink-0 text-emerald-500" aria-label="Done" />
                          : <span className={`mx-1 h-2 w-2 shrink-0 rounded-full border ${dark ? "border-slate-500" : "border-slate-400"}`} />}
                        <span className={row.done ? `font-medium ${t.text(dark)}` : t.textMuted(dark)}>{row.label}</span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {activeStep === 2 && (
                <motion.div key="panel-2" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-3">
                  <div className={`rounded-xl border p-4 ${t.border(dark)} ${dark ? "bg-slate-800/50" : "bg-slate-50"}`}>
                    <div className="flex items-center justify-between gap-3">
                      <span className={`text-sm font-semibold ${t.text(dark)}`}>Northside Retail</span>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${dark ? "bg-red-500/15 text-red-300" : "bg-red-50 text-red-700"}`}>High risk</span>
                    </div>
                    <div className={`mt-2 text-2xl font-bold ${t.text(dark)}`}>91% chance of late payment</div>
                    <ul className={`mt-3 list-disc space-y-1 pl-4 text-sm ${t.textSub(dark)}`}>
                      <li>1 invoice currently overdue</li>
                      <li>Pays 16 days after the due date on average</li>
                      <li>Needs 2.0 reminders per invoice</li>
                    </ul>
                  </div>
                  <p className={`text-sm ${t.textMuted(dark)}`}>The next invoice gets an extra reminder a week before it's due.</p>
                </motion.div>
              )}

              {activeStep === 3 && (
                <motion.div key="panel-3" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-3">
                  <div className={`flex items-center gap-3 rounded-xl border p-4 ${t.border(dark)} ${dark ? "bg-slate-800/50" : "bg-slate-50"}`}>
                    <Check className="h-5 w-5 shrink-0 text-emerald-500" />
                    <div>
                      <div className={`text-sm font-semibold ${t.text(dark)}`}>Invoice 2041 is paid</div>
                      <div className={`text-xs mt-0.5 ${t.textMuted(dark)}`}>Remaining reminders cancelled</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { label: "Collected this month",  value: "$3,200" },
                      { label: "Still owed",            value: "$6,450" },
                    ].map((card) => (
                      <div key={card.label} className={`rounded-xl p-3 border ${t.border(dark)} ${dark ? "bg-slate-800/50" : "bg-slate-50"}`}>
                        <div className={`text-xs ${t.textMuted(dark)} mb-1`}>{card.label}</div>
                        <div className={`text-lg font-bold ${t.text(dark)}`}>{card.value}</div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </div>
          </div>
        </div>
      </section>


      {/* ══ ALSO INCLUDED ══ */}
      <section id="included" className={`border-t ${t.border(dark)}`}>
        <div className="mx-auto w-full max-w-[1600px] px-6 py-20 md:px-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mb-12"
          >
            <SectionBadge label="What You Get" dark={dark} />
            <h2 className={`text-4xl font-bold tracking-tight leading-[1.07] mt-1 ${t.text(dark)}`}>
              One Place to Bill
              <br />
              <span className="bg-gradient-to-r from-emerald-500 to-teal-400 bg-clip-text text-transparent">
                and Get Paid.
              </span>
            </h2>
            <p className={`mt-3 max-w-md text-sm leading-relaxed ${t.textMuted(dark)}`}>
              Follow-ups only work if the invoice is right to begin with. TraqBill covers that part too,
              from the first draft to the final payment.
            </p>
          </motion.div>

          <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {included.map(({ icon: Icon, title, desc, cta, to }) => (
              <li
                key={title}
                className={`flex flex-col rounded-3xl border p-6 transition-shadow ${
                  dark
                    ? "border-white/10 bg-[#1A1D27]"
                    : "border-emerald-100 bg-white shadow-[0_8px_30px_rgba(6,95,70,0.06)] hover:shadow-[0_8px_30px_rgba(6,95,70,0.12)]"
                }`}
              >
                <div className={`grid h-11 w-11 place-items-center rounded-2xl ${dark ? "bg-emerald-500/15 text-emerald-400" : "bg-emerald-100 text-emerald-700"}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className={`mt-6 text-xl font-semibold leading-snug ${t.text(dark)}`}>{title}</h3>
                <p className={`mt-2 mb-8 text-[15px] leading-relaxed ${t.textSub(dark)}`}>{desc}</p>
                <Link
                  to={to}
                  className={`mt-auto inline-flex items-center gap-2 self-start rounded text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${t.text(dark)} ${dark ? "hover:text-emerald-400" : "hover:text-emerald-700"}`}
                >
                  {cta} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ══ WHY DIFFERENT ══ */}
      <section id="why" className={`border-t ${t.border(dark)}`}>
        <div className="mx-auto w-full max-w-[1600px] px-6 py-20 md:px-8">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-2 md:gap-14 items-center">

            <motion.div
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="flex flex-col gap-6"
            >
              <div>
                <SectionBadge label="Why TraqBill" dark={dark} />
                <h2 className={`text-4xl font-bold tracking-tight leading-[1.07] mt-1 ${t.text(dark)}`}>
                  You Did the Work.
                  <br />
                  <span className="bg-gradient-to-r from-emerald-500 to-teal-400 bg-clip-text text-transparent">
                    Don't Chase the Money.
                  </span>
                </h2>
                <p className={`mt-3 max-w-sm text-sm leading-relaxed ${t.textMuted(dark)}`}>
                  Most invoicing tools help you send the bill. TraqBill is built for what comes after.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {benefits.map((item, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 8 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.07 }}
                    className={`flex items-start gap-2 text-sm ${t.textSub(dark)}`}
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    {item}
                  </motion.div>
                ))}
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className={`rounded-2xl ring-1 overflow-hidden shadow-lg ${t.card(dark)}`}
            >
              <div className={`grid grid-cols-3 gap-2 border-b px-6 py-3 text-xs font-bold uppercase tracking-wider ${t.compareHeader(dark)} ${t.compareHeaderTxt(dark)}`}>
                <span></span>
                <span>On your own</span>
                <span className="text-emerald-500">TraqBill</span>
              </div>
              <div className="px-6 py-2">
                {compareRows.map((row, i) => (
                  <CompareRow
                    key={i}
                    label={row.label}
                    oldVal={row.oldVal}
                    newVal={row.newVal}
                    delay={i * 0.07}
                    dark={dark}
                  />
                ))}
              </div>
              <div className={`border-t p-6 flex items-center justify-between ${t.ctaStrip(dark)}`}>
                <div>
                  <div className={`text-sm font-semibold ${t.text(dark)}`}>Send your first invoice</div>
                  <div className={`text-xs mt-0.5 ${t.textMuted(dark)}`}>No credit card required.</div>
                </div>
                <Link to="/auth/signup">
                  <SoftButton variant="accent">
                    Start Free <ArrowUpRight className="ml-1 inline h-4 w-4" />
                  </SoftButton>
                </Link>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className={`border-t ${t.border(dark)}`}>
        <div className="mx-auto w-full max-w-[1600px] px-6 py-8 md:px-8 flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className={`flex items-center gap-2 font-bold text-base ${t.text(dark)}`}>
            <span className="text-emerald-500">✦</span> TraqBill
          </div>
          <span className={`text-xs ${t.footerText(dark)}`}>
            © {new Date().getFullYear()} TraqBill
          </span>
          <div className="flex gap-5">
            {[
              { label: "Privacy", to: "/privacy" },
              { label: "Terms",   to: "/terms"   },
              { label: "Contact", to: CONTACT_URL },
            ].map((l) => (
              <Link key={l.label} to={l.to} className={`text-xs transition-colors ${t.textMuted(dark)} hover:text-emerald-500`}>
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      </footer>
    </motion.div>
  );
}