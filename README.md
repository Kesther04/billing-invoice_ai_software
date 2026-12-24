# TraqBill — AI Revenue Assistant

TraqBill is an AI revenue assistant built for freelancers and agencies who invoice 
clients and need to get paid — reliably, on time, and without manual work.

It owns one problem completely: the gap between sending an invoice and receiving 
payment. TraqBill closes that gap automatically.

## What It Does

- **Smart Invoicing** — Generate invoices through simple prompts or manually, 
  with all client and payment details structured and stored cleanly
- **Automated Follow-ups** — Rule-based payment reminder sequences that go out 
  automatically without manual effort
- **Late-Payment Risk Detection** — Flags clients likely to pay late before they do, 
  based on payment behavior patterns
- **Cash Flow Visibility** — Forward-looking dashboard showing total revenue, 
  collected this month, pending, and overdue at a glance
- **AI Prompt History** — Tracks all AI-generated invoice interactions for 
  reference and audit

## Tech Stack

### Client
- React + TypeScript
- Tailwind CSS
- Vite

### Server
- Express.js + TypeScript
- PostgreSQL
- Prisma ORM
- Groq API (AI invoice generation)

## Setup

Copy `client/.env.example` and `server/.env.example` to `.env` in the same folder
and fill them in. `.env` files are ignored by git, so keep every key there.

```bash
cd server && npm install && npx prisma migrate deploy
cd ../client && npm install
```

## Tests

```bash
cd server
npm test            # unit tests, nothing else needed
npm run test:e2e    # create, send, view, remind, pay, forecast, plus security
```

The end-to-end tests need a throwaway local Postgres and Redis. Set
`TEST_DATABASE_URL` and `TEST_REDIS_URL` to point at them. They refuse to run
against any host that isn't local. Email, Groq and Flutterwave are faked.

## Running in Production

- **Health:** `GET /health` reports whether the database and Redis are reachable.
- **Logs:** one JSON line per event, each request with its own `requestId`.
  `LOG_LEVEL` sets the detail.
- **Error alerts:** set `ERROR_ALERT_WEBHOOK_URL` to a Slack or Discord style
  webhook to be told about server errors. Browser errors are logged too.
- **Job status:** `/admin/jobs` needs `ADMIN_API_TOKEN` in the `x-admin-token` header.
- **Proxies:** set `TRUST_PROXY` if the server isn't behind exactly one proxy.
  Rate limits rely on it to see each visitor's real address.

## Live Site

[traqbill.vercel.app](https://traqbill.vercel.app)

## Built By

Kesther Ogbu — Full-Stack Developer & B2B SaaS Builder  
[kesther.vercel.app](https://kesther.vercel.app)