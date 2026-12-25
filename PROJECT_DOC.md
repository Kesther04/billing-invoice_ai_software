Product Name: TraqBill


LOGICAL STRUCTURE (the simple picture)

TraqBill does three things in a loop: **create** an invoice, **collect** the money, **understand** the cash flow.

```
        User  (belongs to an Organization, bills Clients)
          │
          ▼
   1. CREATE  ─────────►  2. COLLECT  ─────────►  3. UNDERSTAND
   billing                revenue-automation      revenue-intelligence

   typed form,            payment links           dashboard + AI summary
   AI prompt, or          payment webhook         client risk scores
   recurring schedule     AI reminders            cash flow forecast
          ▲                                              │
          └──────── who to bill, who to chase ───────────┘
```

How the code is layered:

```
   React client  ──►  Express API  ──►  PostgreSQL   (the saved data)
                          │
                          ├──►  Redis     (background jobs + cache)
                          └──►  Outside   (AI model, Flutterwave, email)

   Inside the API:  routes → controller → service → repository → database
```

What happens when an invoice changes:

```
   Invoice sent      →  schedule reminders,  refresh forecast
   Invoice overdue   →  rescore client risk, refresh forecast
   Part payment      →  rescore client risk, refresh forecast
   Fully paid        →  cancel reminders, rescore client risk, refresh forecast

   The bell is told when:  a client opens an invoice, a payment arrives, an invoice
   goes overdue, a reminder fails for good, or a recurring draft is ready to send
```


FRONTEND STRUCTURE
```
client/
├── eslint.config.js, index.html, package-lock.json, package.json, postcss.config.js,
│   tailwind.config.js, tsconfig.app.json, tsconfig.json, tsconfig.node.json, vercel.json,
│   vite.config.ts
├── public/
│   └── logo.svg, og.png
└── src/
    ├── app/
    │   └── App.tsx, contact.ts, ErrorPage.tsx, Home.tsx, layout.tsx, LegalPages.tsx,
    │       main.tsx, router.tsx
    ├── assets/
    │   ├── images/
    │   │   └── hero.png, hero4.png
    │   └── styles/
    │       └── index.css
    ├── modules/
    │   ├── auth/
    │   │   ├── api.ts, index.ts, types.ts
    │   │   ├── context/
    │   │   │   └── AuthContext.tsx
    │   │   ├── hooks/
    │   │   │   └── useLogin.ts, useLogout.ts, useProfile.ts, useRegister.ts, useReset.ts, useReturnTo.ts
    │   │   └── pages/
    │   │       └── ForgotPassword.tsx, Login.tsx, ResetPassword.tsx, SignUp.tsx
    │   ├── billing/   # smart invoicing
    │   │   ├── api.ts, index.ts, types.ts
    │   │   ├── components/
    │   │   │   └── HighRiskInvoiceAlert.tsx, InvoiceEditor.tsx, InvoiceLineItems.tsx,
    │   │   │       InvoicePreview.tsx, InvoicePromptInput.tsx, InvoiceStatusBadge.tsx,
    │   │   │       InvoiceViewReceipt.tsx, PromptHistoryList.tsx, RecurringInvoiceForm.tsx
    │   │   ├── hooks/
    │   │   │   └── useAI.ts, useBrandSettings.ts, useInvoice.ts, useInvoiceTracking.ts,
    │   │   │       useRecurringInvoices.ts
    │   │   └── pages/
    │   │       └── AiInvoicePage.tsx, InvoiceDetailsPage.tsx, InvoiceListPage.tsx,
    │   │           PublicInvoicePage.tsx, RecurringInvoicesPage.tsx
    │   ├── clients/
    │   │   ├── api.ts, index.ts, types.ts
    │   │   ├── components/
    │   │   │   └── ClientDetailsCard.tsx, ClientForm.tsx, ClientList.tsx, ClientPicker.tsx,
    │   │   │       ClientRiskBadge.tsx, ClientRiskCard.tsx
    │   │   ├── hooks/
    │   │   │   └── useClient.ts, useClientRisk.ts
    │   │   ├── pages/
    │   │   │   └── ClientRiskPage.tsx, ClientsPage.tsx
    │   │   └── utils/
    │   │       └── party.ts, riskTone.ts
    │   ├── revenue-automation/   # payment links + reminders
    │   │   ├── api.ts, index.ts, types.ts
    │   │   ├── components/
    │   │   │   └── PaymentLinkGenerator.tsx, PaymentStatusTracker.tsx, ReminderLog.tsx,
    │   │   │       ReminderScheduler.tsx, ReminderTemplateEditor.tsx
    │   │   ├── hooks/
    │   │   │   └── useRevenueAutomation.ts
    │   │   └── pages/
    │   │       └── AutomationSettingsPage.tsx
    │   ├── revenue-intelligence/   # dashboard + cash flow
    │   │   ├── api.ts, index.ts, types.ts
    │   │   ├── components/
    │   │   │   └── AIInsightsSummary.tsx, CashFlowForecastCard.tsx, CashFlowSettingsDialog.tsx,
    │   │   │       CashShortageAlert.tsx, CollectionMetricsCard.tsx, CollectionRateChart.tsx,
    │   │   │       PendingPaymentsCard.tsx, RevenueOverviewCard.tsx, RevenueTrendChart.tsx,
    │   │   │       TopClientsCard.tsx, WelcomeEmptyState.tsx
    │   │   ├── hooks/
    │   │   │   └── useRevenueAnalytics.ts
    │   │   └── pages/
    │   │       └── DashboardPage.tsx
    │   └── settings/   # profile, organization, password, preferences
    │       ├── api.ts, index.ts, useAction.ts
    │       ├── components/
    │       │   └── InviteCode.tsx, NameForm.tsx, SecuritySection.tsx, ui.tsx
    │       └── pages/
    │           └── SettingsPage.tsx
    └── shared/
        ├── api/
        │   └── client.ts, notifications.ts, search.ts
        ├── components/
        │   └── Button.tsx, ErrorBanner.tsx, GlobalSearch.tsx, Input.tsx, Loader.tsx, Logo.tsx, Modal.tsx,
        │       Navbar.tsx, NotificationBell.tsx, NotificationList.tsx, Table.tsx, TypeWriter.tsx
        ├── constants/
        │   └── http.ts, tokenStore.ts
        ├── currency/
        │   └── currencyContext.tsx, currencySelect.tsx
        ├── hooks/
        │   └── useDebounce.ts, useNotifications.ts
        ├── themes/
        │   └── ThemeContext.tsx, ThemeToggle.tsx
        └── utils/
            └── formatCurrency.ts, formatDate.ts, generatePdf.ts, reportError.ts, themeClasses.ts
```


BACKEND STRUCTURE
```
server/
├── nodemon.json, package-lock.json, package.json, prisma.config.ts, tsconfig.json, vitest.config.ts,
│   vitest.e2e.config.ts, .env.example
├── prisma/
│   ├── schema.prisma
│   └── migrations/   # one folder per database migration
├── test/
│   └── e2e/   # full-flow, reminder, security and rate-limit tests (see README)
└── src/
    ├── app.ts, server.ts
    ├── config/
    │   └── auth.ts, env.ts, payment.ts, prisma.ts, queues.ts, redis.ts,
    │       redisCache.ts, scheduler.ts
    ├── generated/   # Prisma client, auto-generated, don't edit
    ├── jobs/   # background jobs (BullMQ + Redis)
    │   ├── index.ts
    │   └── workers/
    │       └── forecast.worker.ts, recurringInvoice.worker.ts, reminder.worker.ts,
    │           riskScoring.worker.ts
    ├── modules/
    │   ├── billing/   # 1. create invoices
    │   │   ├── index.ts
    │   │   ├── ai/
    │   │   │   └── ai.controller.ts, ai.parser.ts, ai.prompt.ts, ai.repository.ts, ai.routes.ts,
    │   │   │       ai.service.ts, ai.types.ts
    │   │   ├── invoices/
    │   │   │   └── invoice.balance.test.ts, invoice.balance.ts, invoice.calculations.ts,
    │   │   │       invoice.controller.ts, invoice.events.ts, invoice.mailer.ts, invoice.repository.ts,
    │   │   │       invoice.routes.ts, invoice.service.ts, invoice.status.ts, invoice.tracker.ts,
    │   │   │       invoice.types.ts
    │   │   └── recurring/
    │   │       └── recurring.controller.ts, recurring.cron.ts, recurring.dates.test.ts,
    │   │           recurring.dates.ts, recurring.generator.ts, recurring.repository.ts,
    │   │           recurring.routes.ts, recurring.service.ts, recurring.types.ts,
    │   │           recurring.validator.ts
    │   ├── clients/
    │   │   └── client.controller.ts, client.linking.test.ts, client.repository.ts, client.routes.ts,
    │   │       client.service.ts, client.types.ts, index.ts
    │   ├── revenue-automation/   # 2. collect payments
    │   │   ├── index.ts
    │   │   ├── payments/
    │   │   │   └── payment.controller.ts, payment.events.ts, payment.repository.ts, payment.routes.ts,
    │   │   │       payment.service.ts, payment.types.ts
    │   │   └── reminders/
    │   │       └── reminder.ai.test.ts, reminder.ai.ts, reminder.controller.ts, reminder.events.ts,
    │   │           reminder.listeners.ts, reminder.mailer.ts, reminder.repository.ts,
    │   │           reminder.routes.ts, reminder.service.ts, reminder.types.ts
    │   ├── revenue-intelligence/   # 3. understand cash flow
    │   │   ├── index.ts
    │   │   ├── analytics/
    │   │   │   └── analytics.ai.test.ts, analytics.ai.ts, analytics.controller.ts,
    │   │   │       analytics.metrics.ts, analytics.routes.ts, analytics.service.ts, analytics.types.ts
    │   │   ├── forecast/
    │   │   │   └── cashShortage.ts, cashflow.test.ts, forecast.controller.ts, forecast.engine.ts,
    │   │   │       forecast.listeners.ts, forecast.routes.ts, forecast.service.ts, forecast.types.ts,
    │   │   │       forecast.validator.ts
    │   │   ├── ledger/
    │   │   │   └── ledger.build.ts, ledger.dates.ts, ledger.repository.ts, ledger.seed.ts,
    │   │   │       ledger.types.ts
    │   │   └── risk/
    │   │       └── risk.controller.ts, risk.listeners.ts, risk.repository.ts, risk.routes.ts,
    │   │           risk.scoring.test.ts, risk.scoring.ts, risk.seed.ts, risk.service.ts, risk.types.ts
    │   ├── notifications/   # the bell: listens for events, saves them, serves the list
    │   │   └── notification.listeners.ts, notification.repository.ts, notification.routes.ts
    │   ├── search/   # top bar search
    │   │   └── search.repository.ts, search.routes.ts
    │   ├── system/
    │   │   └── clientErrors.routes.ts, health.routes.ts, jobs.controller.ts, jobs.routes.ts
    │   └── users/
    │       └── account.controller.ts, account.routes.ts, account.service.ts, auth.controller.ts, auth.routes.ts, auth.service.ts, hash.ts, index.ts, jwt.strategy.ts,
    │           user.repository.ts, user.types.ts
    ├── scripts/
    │   └── seed-risk.ts
    └── shared/
        ├── constants/
        │   └── paymentStatus.ts, reminderIntervals.ts
        ├── database/
        │   └── index.ts
        ├── middlewares/
        │   └── adminToken.middleware.ts, auth.middleware.ts, error.middleware.ts,
        │       rate-limit.middleware.ts, requestLogger.middleware.ts,
        │       validate.middleware.ts
        ├── utils/
        │   └── calculateTotals.ts, currency.ts, httpError.ts, invoiceNumber.ts, logger.ts,
        │       mailer.ts, monitoring.ts, query.ts, safeEqual.ts
        └── validators/
            └── ai.validator.ts, client.validator.ts, common.validator.ts, invoice.validator.ts, payment.validator.ts, reminder.validator.ts,
                user.validator.ts
```


```
PostgreSQl commands
- \l, \dt \c -dbname, \d -tablenameWithQuotes,  SELECT tablename FROM pg_tables WHERE schemaname = 'public';, CREATE DATABASE ai_billing_invoice_db OWNER main;,  DROP DATABASE IF EXISTS ai_billing_invoice_db;
```


```
/**
 * TraqBill — Route Registration
 * Add these routes inside your MainLayout <Route> wrapper.
 *
 * Install one extra peer dep if not already present:
 *   npm i nanoid recharts
 */

import { DashboardPage } from "./features/revenue-intelligence";
import { AutomationSettingsPage } from "./features/revenue-automation";
import { ClientsPage } from "./features/clients";
import { CreateInvoicePage, InvoiceDetailsPage } from "./features/billing";

/*
  Example router structure (React Router v6):

  <Routes>
    <Route element={<MainLayout />}>
      <Route index element={<Navigate to="/dashboard" replace />} />
      <Route path="dashboard"          element={<DashboardPage />} />
      <Route path="billing/create"     element={<CreateInvoicePage />} />
      <Route path="billing/:id"        element={<InvoiceDetailsPage />} />
      <Route path="automation"         element={<AutomationSettingsPage />} />
      <Route path="clients"            element={<ClientsPage />} />
    </Route>
    <Route path="auth/login"    element={<LoginPage />} />
    <Route path="auth/signup"   element={<SignupPage />} />
  </Routes>

  Landing page lives outside MainLayout (no sidebar/topbar):
  <Route path="/" element={<RevPilotLandingPage />} />
*/
```

Manual form:
POST /billing/invoices
  → invoice.controller → invoice.service → invoice.repository (saves)

AI prompt:
POST /billing/ai/generate
  → ai.controller → ai.service → ai.prompt → ai.parser (text → structured draft)
  → returns draft to client (NOT saved yet)
[user reviews/edits, hits confirm — same as if they'd filled the form]
POST /billing/invoices
  → invoice.controller → invoice.service → invoice.repository (saves)

  React App
│
├── AuthContext
│      ├── accessToken (memory only)
│      ├── user
│      └── setAccessToken()
│
├── Axios Interceptor
│      └── Reads accessToken from memory
│
└── Backend
       ├── Access Token (Authorization header)
       └── Refresh Token (HttpOnly cookie)

NOTE: remember to run this when supabase technical issues are resolved
npx prisma migrate resolve --applied "add_prompt_run_model"
npx prisma generate
npx prisma migrate dev ( maybe )

to start redis through docker: 
- docker run -d --name traqbill-redis -p 6379:6379 redis:7-alpine
- docker start traqbill-redis (if the above has been ran before)
- docker ps 