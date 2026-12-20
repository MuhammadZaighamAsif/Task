# SheetPilot

Turn the Excel sheets your business already runs on into a simple app, with an AI assistant that asks before it changes anything.

**Live demo:** https://sheetpilot-three.vercel.app

Small businesses keep customers, orders and stock in spreadsheets. Spreadsheets are easy to break, hard to search, and risky to hand to an AI that might silently rewrite them. SheetPilot imports an Excel or CSV file, presents it as a clean table, and lets the owner ask questions or request changes in plain English. Every answer is calculated from the data, every change is previewed before it is applied, and every change can be undone.

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Deployment](#deployment)
- [Project structure](#project-structure)
- [Security](#security)
- [Performance](#performance)
- [Testing](#testing)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)

## Features

| Area | Description |
|---|---|
| **Import** | Upload an `.xlsx` or `.csv` file (up to 5 MB), choose sheets from a multi-sheet workbook, or paste a Google Sheets link (shared as "anyone with the link can view"). Title rows above the column names are skipped. Column names, types (text, number, currency, date, yes/no, email, phone, link) and currencies (PKR, USD, EUR and others) are detected automatically. Messy input is handled: blank rows, formulas, text such as `"Rs 12,500"`, mixed date formats and stray spaces. Built-in samples are available as a starting point. |
| **Manage** | A searchable, sortable, filterable table with inline editing, row add and delete, column rename and retype, pagination, and export to Excel or CSV. A workbook with several sheets opens as tabs that can be added, renamed or deleted by hand or through the assistant. |
| **Ask** | A floating assistant (`Ctrl/⌘ J`) that knows the spreadsheet on screen. Questions such as *"What is the total of all Unpaid invoices?"* are translated into a structured query and **computed by code**; the model never does the arithmetic. One message can hold up to three questions and one change, grouped answers can be shown as charts, and a question can compare the sheet with up to two other sheets. Conversations are saved per spreadsheet and can be renamed or deleted. |
| **Act safely** | A request such as *"Standardise the Status column"* produces a **before and after preview** of exactly which rows change. Nothing is applied until the user confirms. |
| **Undo** | Every change, whether made by the user or the assistant, is recorded in a history log with one-click undo that restores the exact previous values. |
| **Health check** | Detects exact and likely duplicates, missing values, malformed emails, inconsistent spelling (`lahore` vs `Lahore`), stray spaces and outliers. Findings are written in plain language, with one-click fixes that go through the same preview and confirm step. |
| **Free tools** | `/health-check` scores any `.xlsx` or `.csv` without an account. The file is processed in memory and discarded. |
| **Accounts and billing** | Email and password authentication, account settings (profile, password, sign out everywhere, delete account), Free and Pro plans, Stripe Checkout with a 7-day Pro trial that needs no card, a billing page (plan, card, invoices), the Stripe customer portal, and an optional weekly health-report email for Pro users. |

### Plans

| | Free | Pro ($8/month or $64/year) |
|---|---|---|
| Spreadsheets | 1 | 100 |
| Rows per spreadsheet | 500 | 20,000 |
| AI messages per day | 15 | 500 |
| Health checks per day | 3 | 50 |
| File imports per day | 5 | 100 |
| Change history shown | last 10 | last 200 |

Pro also unlocks **Fix all** in the health check (one confirmation, every fix undoable). The paywall appears at the moment a limit is reached, explains which limit was hit, and offers monthly or yearly checkout. All limits are enforced on the server; the client never decides who is on Pro.

## Architecture

```
Browser ── Next.js App Router (React 19) ──┬─ Supabase Postgres  (data, RLS-protected)
   │                                       ├─ Supabase Auth      (sessions, cookies)
   │  floating assistant                   ├─ Google Gemini      (interprets the request)
   └──────────────┬────────────────────────┴─ Stripe            (Checkout, portal, webhook)
                  │
   "Mark unpaid invoices over 30 days as Overdue"
                  │
        Gemini → structured plan (JSON)    ← the model only describes WHAT to do
                  │
        Validated against the real columns ← rejects unknown columns and bad values
                  │
        Engine computes the result or preview in code  ← numbers never come from the model
                  │
        User confirms → applied and recorded in the change log (undoable)
```

The central design decision: **the AI never touches the data and never does arithmetic.** It translates language into a small, validated plan (a filter, an aggregate, or an insert, update or delete). A deterministic engine (`src/lib/data/engine.ts`) executes the plan, so totals are exact and an applied change is exactly what the preview showed.

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · shadcn/ui (Base UI) · Supabase (Postgres, Auth, Row Level Security) · Google Gemini (`@google/genai`, with automatic model fallback) · Stripe · Resend · ExcelJS and PapaParse · Zod · Vitest.

## Getting started

**Requirements:** Node.js 20 or later, and accounts for [Supabase](https://supabase.com), [Google AI Studio](https://aistudio.google.com/apikey) and [Stripe](https://dashboard.stripe.com/test) (test mode).

```bash
npm install
cp .env.example .env          # server-only secrets
# put the two public Supabase values in .env.local (see .env.example)
npm run dev                   # http://localhost:3000
```

### 1. Supabase

1. Create a project. Copy the project URL and the **publishable** key into `.env.local`, and the **secret** key into `.env` as `SUPABASE_SERVICE_ROLE_KEY`.
2. Apply the migrations in `supabase/migrations/` in order, using the SQL editor or `npx supabase link` followed by `npx supabase db push`:

   | Migration | Purpose |
   |---|---|
   | `20261217120000_init_schema.sql` | Profiles, usage counters, Stripe event log |
   | `20261218090000_datasets.sql` | `datasets`, `dataset_rows`, `dataset_changes` and the paged search function |
   | `20261218120000_drop_legacy_worlds.sql` | Removes tables from an earlier prototype (harmless if they do not exist) |
   | `20261218140000_dataset_slugs.sql` | Readable spreadsheet URLs. Required by the current code. |
   | `20261219100000_chat_threads.sql` | Saved assistant conversations. Without it the assistant works and History shows "unavailable". |
   | `20261219110000_trial_and_reports.sql` | Trial tracking and the weekly-report opt-in. Without it the trial is not offered and the report stays off. |
   | `20261219120000_harden_usage_and_limits.sql` | Makes usage refunds server-only and enforces plan limits in the database as a backstop |
   | `20261219130000_workbook_tabs.sql` | Links the sheets of one imported workbook as tabs. Without it, importing several sheets at once fails. |

3. Under Authentication → URL Configuration, set the Site URL (`http://localhost:3000` locally) and add `<your-url>/auth/callback` to the redirect URLs.

### 2. Gemini

Create a key in Google AI Studio and set `GEMINI_API_KEY`. `GEMINI_MODEL` is the primary model and `GEMINI_FALLBACK_MODELS` is a comma-separated list tried in order when the primary is overloaded, rate limited or slow. Model availability changes often, so check the list for your key.

### 3. Stripe (test mode)

1. Create a product named "SheetPilot Pro" with two recurring prices, **$8/month** and **$64/year**, and set their ids in `STRIPE_PRICE_PRO_MONTHLY` and `STRIPE_PRICE_PRO_YEARLY`.
2. Set the test secret key (`sk_test_…`) in `STRIPE_SECRET_KEY`.
3. Under Settings → Billing → Customer portal, save a configuration (cancellation, payment method updates, invoice history). Without one, the "Manage billing" button fails.
4. Add a webhook endpoint at `<your-url>/api/stripe/webhook` for `checkout.session.completed` and `customer.subscription.created`, `.updated` and `.deleted`, and set its signing secret (`whsec_…`) in `STRIPE_WEBHOOK_SECRET`. Locally, use `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
5. Pay with the test card `4242 4242 4242 4242`, any future expiry and any CVC. The return page upgrades the plan immediately, before the webhook arrives.

### Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` / `npm start` | Create a production build / serve it |
| `npm run typecheck` | Type check with `tsc` |
| `npm run lint` | Lint with ESLint |
| `npm test` | Run the unit tests |
| `npm run check` | Type check, lint and test |
| `npm run eval:ai` | Run the assistant evaluation against the real model (see [Testing](#testing)) |

## Deployment

SheetPilot is designed for [Vercel](https://vercel.com).

1. Import the repository and set every variable from `.env.example` for Production. Set `NEXT_PUBLIC_APP_URL` to the public URL without a trailing slash. Redeploy after changing variables; they apply only to new deployments.
2. In Supabase, apply all migrations, confirm Row Level Security is enabled on every table, and set the Site URL and `<your-url>/auth/callback` redirect URL.
3. In Stripe, create the webhook endpoint for your domain and set `STRIPE_WEBHOOK_SECRET`. Use keys, prices and webhook from the same Stripe mode; mixing test and live values fails at checkout.
4. Use a Vercel plan that permits commercial use before charging customers. Hobby is for non-commercial use.

### Email

The app sends email in two ways, and both can use the same [Resend](https://resend.com) account.

| Email | Sent by | Requires |
|---|---|---|
| Sign-up confirmation and password reset | Supabase Auth | Custom SMTP configured in Supabase |
| Weekly health report (Pro, opt-in) | The app, through the Resend API | `RESEND_API_KEY`, `EMAIL_FROM`, `CRON_SECRET` |

Supabase's built-in sender allows only a few messages an hour and is intended for testing, so configure custom SMTP before real users sign up.

1. In Resend, add and verify a domain you own (SPF, DKIM and return-path DNS records), then create an API key with sending access.
2. In Supabase under Authentication → Emails → SMTP Settings, enable custom SMTP with host `smtp.resend.com`, port `465`, username `resend`, your Resend API key as the password, and a sender address on the verified domain. Raise the email rate limit under Authentication → Rate Limits to suit your expected sign-up volume.
3. In Vercel, set `RESEND_API_KEY`, `EMAIL_FROM` (for example `SheetPilot <reports@yourdomain.com>`) and `CRON_SECRET` (a long random string).

`vercel.json` schedules `/api/cron/weekly-report` for Mondays at 08:00 UTC. Vercel Cron sends `CRON_SECRET` as a bearer token, and the route rejects every request if it is unset. The route requests up to 300 seconds of function time, so confirm your plan allows it.

To test the report without waiting for Monday, turn on the weekly report in Settings for a Pro or trial user who has a spreadsheet, then call the route:

```bash
curl -i -H "Authorization: Bearer YOUR_CRON_SECRET" https://your-domain/api/cron/weekly-report
```

| Response | Meaning |
|---|---|
| `401 unauthorized` | `CRON_SECRET` is missing on Vercel or does not match (redeploy after setting it) |
| `email_not_configured` | `RESEND_API_KEY` or `EMAIL_FROM` is missing |
| `service_role_missing` | `SUPABASE_SERVICE_ROLE_KEY` is missing |
| `ok: true` with `sent` above 0 | Sent; check the inbox and Resend's delivery log |

### Before going live

- **Content-Security-Policy:** open every page with the browser console open and look for violations, then set `CSP_ENFORCE=true`.
- **Gemini:** switch to a paid key and review Google's data terms (see [Known limitations](#known-limitations)).
- **Stripe live mode:** live mode is a separate account state with its own products, prices, keys, webhook and customer portal. Recreate them, replace `STRIPE_SECRET_KEY`, both price ids and `STRIPE_WEBHOOK_SECRET`, redeploy, and confirm with one small real payment that you then refund.
- **Legal pages:** make sure `/privacy` and `/terms` name a real contact address (`NEXT_PUBLIC_SUPPORT_EMAIL`) and match how data is actually handled.
- **Operations:** know what backups your Supabase plan keeps, and decide where errors are monitored (Vercel logs at minimum) and by whom.

## Project structure

```
src/
  app/                    Routes (App Router)
    (auth)/               login, signup, forgot and reset password
    dashboard/            overview, data/ (list and manage screen), billing, settings
    api/                  datasets/**, assistant, billing/**, stripe/webhook, cron, account/delete
    pricing, checkout, billing/return, health-check, help, privacy, terms
  components/
    data/                 upload, dataset list, table, filters, history, health, preview dialog
    copilot/              floating assistant (panel, results, change previews)
    assistant/            shared chat building blocks (composer, message text, avatar)
    dashboard/ billing/ paywall/ settings/ auth/ layout/ marketing/ help/ ui/
  lib/
    data/                 core: types, detect (column and currency inference), parse (xlsx and csv),
                          engine (queries and actions), changes (undo), health, export, store, samples
    ai/                   Gemini wrapper with model fallback, assistant and data-copilot prompts, evals
    billing/              Stripe client, plan sync, webhook processing
    email/                weekly health report (digest, sending, cron auth)
    public-health/        the free, no-account health check
    supabase/             browser, server and admin clients, session proxy
    entitlements.ts       plan lookup and daily usage metering (atomic, in Postgres)
    plans.ts              plan limits
  config/site.ts          product name, copy, navigation, plans and help content
supabase/migrations/      database schema (RLS on every table)
```

## Security

- **Row Level Security on every table.** Users can read and write only their own rows, and the `anon` role can read nothing.
- **Server-side authorization** on every API route through a single helper; plan limits and usage are enforced on the server, with the database as a backstop for spreadsheet and row limits.
- **The AI is untrusted input.** Its output is parsed and validated against the real column list before anything runs, and every write is validated again when it is applied.
- **Secrets stay on the server.** Only the publishable Supabase key is public. The service-role key is used only for account deletion, usage refunds, the Stripe webhook and the weekly report.
- **Stripe webhook** verifies the signature and is idempotent (processed event ids are stored).
- **Uploads:** type and size are checked, and files are parsed in memory and never written to disk.
- **HTTP headers:** `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, and a Content-Security-Policy (report-only until `CSP_ENFORCE=true`).
- **Destructive actions** such as account deletion require typing the account email, check the request origin, and are blocked while a paid subscription is active.
- **Session checks.** Pages and data routes verify the signed session token locally, without a network round trip. Account deletion and billing ask the Supabase Auth server directly, so a signed-out or revoked session cannot use them.

## Performance

- **One lookup per request.** The signed-in user, plan and profile are read once per request and shared by the layout, the page and the header.
- **Rows on first paint.** The spreadsheet page reads its first page of rows on the server, in parallel with the dataset, so the table renders filled.
- **Minimal edits.** Changing or deleting one row reads only that row. Inserts read a count and the last position, and the row count is recalculated only when rows were added or removed.
- **Lazy reads for the assistant.** The model receives a 15-row sample, and the full table is loaded only when an answer needs it (a calculation or a change preview). When a full read is needed, pages are fetched in parallel.
- **No refetch after a cell edit.** The table already holds the saved row, so only the change history is marked stale.
- **Shared requests.** The table and the assistant share one in-flight request for the dataset summary, and the history list is not refetched when nothing has changed.

## Testing

`npm run check` runs the type checker, ESLint and the Vitest suite (800+ tests covering column and currency detection, the query and action engine, undo logic, the health check, parsing, billing and webhook mapping, formatting, and the assistant's prompt and reply logic). The end-to-end flow (sign up, upload, ask, preview, confirm, undo, health check, upgrade, billing) was also exercised manually against real Supabase, Gemini and Stripe (test mode) accounts.

### Evaluating the assistant

`src/lib/ai/eval/` contains about 30 synthetic conversations (questions, changes, several requests in one message, other sheets, vague or unsafe requests). They run through the real prompt, validation and engine, and the results are checked against the expected numbers and the change that would be previewed.

- **Always on (`npm test`).** A scripted model returns the expected reply for each scenario, so this verifies everything around the model: what the app accepts, refuses, retries and computes.
- **Against the real model (`npm run eval:ai`).** Calls Gemini using the key in `.env.local` (about 30 requests, synthetic data only) and writes a pass/fail table to `test-results/ai-eval-latest.md`. Run it before and after changing the prompt or the model. `AI_EVAL_RUNS=3` tries each scenario three times, `AI_EVAL_MIN=0.9` sets the pass mark (default 0.85), and `AI_EVAL_ONLY=rename` runs only matching scenarios.

## Known limitations

- **Per message:** up to three questions and one change. Anything beyond that is left for the next message, and the assistant says so.
- **Imports:** formulas are not preserved (values are imported). Files are limited to 5 MB and 20,000 rows, and a Google Sheets link imports one tab.
- **Gemini free tier:** Google may use free-tier prompts to improve its products. Use a paid key and review Google's data terms before handling real customer data. Only column names, row counts and up to 15 sample rows are sent (plus the one matching row when a question is about a single record, so it can be described in words), never the full dataset.
- **Email:** email confirmation is required and anonymous sign-ins are disabled. Configure custom SMTP before real users sign up (see [Email](#email)).
- **Content-Security-Policy** is report-only by default. The policy deliberately has no per-request nonce, because a nonce would force every page to render on each visit and stop public pages from being served from the CDN cache. It therefore allows inline scripts (`'unsafe-inline'`), and enforcing it gives less script protection than a nonce-based policy.
- **`npm audit`** reports advisories in ExcelJS's sub-dependencies (zip handling). They sit in code paths this app does not use, because uploads are read in memory and never extracted to disk. Re-check when ExcelJS publishes an update.
- **Usage counters** keep historical database names (`npc_message`, `generation`, `regeneration`), which `src/lib/plans.ts` maps to AI messages, health checks and file imports.

## Roadmap

Two-way sync with Google Sheets · alerts when a sheet's health drops · team sharing and roles · saved views · audit export · localisation (right-to-left languages and Urdu).
