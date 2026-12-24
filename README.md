# TraqBill: AI Revenue Assistant

**Get paid faster without chasing clients.**

TraqBill is an AI revenue assistant for freelancers and small agencies. It sends the
invoice, follows up until it's paid, and shows which clients tend to pay late
and how much cash to expect.

**Live app:** [traqbill.vercel.app](https://traqbill.vercel.app)

## The Problem

Sending an invoice is easy. Getting it paid is the hard part. Freelancers and
small agencies rarely have anyone whose job is collecting money, so following up
means writing awkward emails, remembering who owes what, and guessing whether
next month's bills are covered.

Basic reminder tools send every client the same message on the same dates.
TraqBill changes the wording as an invoice gets later, and follows up earlier and
more firmly with clients who have a record of paying late.

## What It Does

- **Create:** describe the job in a sentence and AI drafts the invoice, or fill
  in the form. Recurring schedules and deposits are supported.
- **Collect:** each invoice gets a page the client can pay from. Reminders go
  out on a schedule and stop once the invoice is paid.
- **Understand:** a dashboard shows what's owed, which clients are risky, what's
  likely to arrive over the next 90 days, and when cash could run short.

## How the AI Collection Engine Works

Code decides **when** to follow up and **how firm** to be. AI only writes the
words, and its draft is checked before a client sees it.

```
Invoice sent
   │
   ▼
Reminders scheduled ──► Still unpaid? ──no──► Stop
                             │ yes
                             ▼
                     AI writes the email
                             │
                             ▼
                      Passes the checks? ──no──► Use the backup template
                             │ yes                         │
                             └────────► Send and log ◄─────┘
```

**1. Schedule.** Sending an invoice queues up to five reminders:

| When | Tone |
|---|---|
| 3 days before the due date | Gentle |
| On the due date | Gentle |
| 3 days after | Firm |
| 7 days after | Firm |
| 14 days after | Formal |

**2. Adjust for risk.** If the client is rated high risk when the invoice is
sent, they also get a reminder 7 days before the due date, and every reminder is
one step firmer.

**3. Check it's still needed.** Just before sending, TraqBill checks again that
money is owed, that this reminder hasn't already gone out, and that reminders are
switched on.

**4. Write.** The model gets a short list of facts, such as the client's name,
the amount due and the due date, and is told to use nothing else.

**5. Check the draft.** It's rejected if it mentions an amount that isn't the
invoice's total or balance, or uses a banned phrase such as "legal action" or
"debt collector". If the draft is rejected or the AI is unavailable, the
account's own template is sent instead, so a reminder never depends on the AI.

If the server was down when a reminder was due, only the latest missed one is
sent, and only within three days.

Code: [`reminder.service.ts`](server/src/modules/revenue-automation/reminders/reminder.service.ts),
[`reminder.ai.ts`](server/src/modules/revenue-automation/reminders/reminder.ai.ts)

## How Risk Scoring Works

Each client gets a score from 2 to 97: the estimated chance that their next
invoice is paid late. It's a formula, not an AI model, so every score comes with
its reasons.

The score starts from **reliability**, the share of the client's due invoices
that were paid late or are still overdue. With little history, it's pulled toward
an assumed 30%, so one late payment doesn't brand a new client as risky. Three
other signals then move it up or down:

| Signal | What it measures |
|---|---|
| Payment speed | Average days paid after the due date |
| Reminders | How many reminders each invoice needed |
| Outstanding balance | Share still unpaid, with overdue money counting more |

Below 30 is **low** risk, 30 to 59 is **medium**, and 60 or more is **high**.
Every score also has a confidence level: low until 3 invoices have come due, high
from 6. Scores update after payments and when invoices become overdue, and again
every night.

These are the scores for the sample clients in the test data:

| Sample client | Score | Risk |
|---|---|---|
| Always pays on time | 3 | Low |
| Occasionally a few days late | 15 | Low |
| Late about half the time | 31 | Medium |
| Usually weeks late | 91 | High |
| Several invoices long overdue | 97 | High |

Code: [`risk.scoring.ts`](server/src/modules/revenue-intelligence/risk/risk.scoring.ts)

## Tech Stack

| Part | Built with |
|---|---|
| Client | React 19, TypeScript, Vite, Tailwind CSS, Recharts |
| API | Node.js, Express 5, TypeScript, Zod |
| Data | PostgreSQL, Prisma 7 |
| Background jobs and cache | Redis, BullMQ |
| AI | Groq (`openai/gpt-oss-20b` by default) |
| Payments | Flutterwave |
| Email | Any SMTP provider, through Nodemailer |
| Tests | Vitest |

A few choices worth knowing about:

- **Money is worked out on the server.** Totals from the browser or the AI are
  recalculated before they're saved.
- **Payments are confirmed twice.** A webhook must carry the right secret, and
  the payment is then checked with Flutterwave, including amount and currency.
- **Each account's data is kept separate**, and tests try to cross that line.

[PROJECT_DOC.md](PROJECT_DOC.md) covers the code structure in more detail.

## Limitations

- **Risk scores are estimates.** The weights were set by hand and haven't been
  tuned on real payment history.
- **The reminder dates are fixed.** You can switch each one off and edit its
  backup template, but not change the days.
- **The draft check has limits.** It catches wrong amounts and banned phrases,
  not every possible mistake, such as a wrong date.
- **Reminders are email only.** SMS and WhatsApp aren't available yet.
- **Exchange rates are fixed.** Dashboard totals that combine currencies are
  approximate. The invoices themselves aren't affected.
- **Payments go to one account.** Every payment link uses the Flutterwave account
  set on the server. Paying each user their share isn't built yet.
- **One payment provider.** Which currencies clients can pay in depends on your
  Flutterwave account.
- **Rate limits are counted per server**, so running several API servers would
  need a shared store.

## Run It Locally

You need Node.js 22, PostgreSQL, Redis, and test accounts for Groq, Flutterwave
and an SMTP provider.

**1. Get the code and install it**

```bash
git clone https://github.com/Kesther04/billing-invoice_ai_software.git
cd billing-invoice_ai_software
(cd server && npm install)
(cd client && npm install)
```

**2. Add your settings**

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Fill in `server/.env`. The comments in it explain each value. For a local
database, `DATABASE_URL` and `DIRECT_URL` can be the same. `.env` files are
ignored by git, so keep every key there.

**3. Start Redis and set up the database**

```bash
docker run -d --name traqbill-redis -p 6379:6379 redis:7-alpine
cd server
npx prisma generate
npx prisma migrate deploy
```

**4. Start both apps, each in its own terminal**

```bash
cd server && npm run dev    # http://localhost:5000
cd client && npm run dev    # http://localhost:5173
```

For payments to be recorded locally, Flutterwave has to reach your machine. Use a
tunnel and set the webhook URL to `https://YOUR-TUNNEL/payments/webhook`.

To add the sample clients to a local account you've signed up with, run this from
`server/`. Don't use it on a live account.

```bash
npm run seed:risk -- you@example.com
```

## Tests

```bash
cd server
npm test            # unit tests, nothing else needed
npm run test:e2e    # create, send, view, remind, pay, forecast, plus security
```

The end-to-end tests need a throwaway local Postgres and Redis, because they
create and delete data. Point `TEST_DATABASE_URL` and `TEST_REDIS_URL` at them.
They refuse to run against any host that isn't local. Email, Groq and Flutterwave
are faked.

## Running in Production

- **Migrations:** run `npx prisma migrate deploy` in `server/` with each release.
  The build doesn't do it for you.
- **Webhook:** point Flutterwave at `https://YOUR-API/payments/webhook`, use the
  same secret hash as `FLUTTERWAVE_WEBHOOK_HASH`, and turn on retries.
- **Health:** `GET /health` reports whether the database and Redis are reachable.
- **Logs:** one JSON line per event, and each request has its own `requestId`.
  `LOG_LEVEL` sets the detail.
- **Error alerts:** set `ERROR_ALERT_WEBHOOK_URL` to a Slack or Discord webhook
  to be told about server errors.
- **Job status:** `/admin/jobs` needs `ADMIN_API_TOKEN` in the `x-admin-token`
  header.
- **Proxies:** set `TRUST_PROXY` if the API isn't behind exactly one proxy. Rate
  limits rely on it to see each visitor's real address.

## Built By

Kesther Ogbu, full-stack developer and B2B SaaS builder:
[kesther.vercel.app](https://kesther.vercel.app)
