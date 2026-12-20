# SheetPilot

**Turn the Excel sheets your business already runs on into a simple app, with an AI assistant that asks before it changes anything.**

Small businesses keep their customers, orders and stock in spreadsheets. Spreadsheets are easy to break, hard to search, and risky to hand to an AI that might silently rewrite them. SheetPilot imports an Excel or CSV file, shows it as a clean table, and lets the owner ask questions or request changes in plain English. Every answer is calculated from the data, every change is previewed before it happens, and every change can be undone.

> **Status:** working product, tested end to end against real Supabase, Gemini and Stripe (test mode) accounts, and deployed at https://sheetpilot-three.vercel.app. Before taking real customers, work through [LAUNCH.md](LAUNCH.md): custom email sending, Stripe live mode, Vercel plan and the other account settings the code cannot do for you.

---

## What it does

| | |
|---|---|
| **Import** | Drag in an `.xlsx` or `.csv` (up to 5 MB), pick sheets from a multi-sheet workbook, or paste a Google Sheets link (shared as "anyone with the link can view"). Title rows above the column names are skipped. Column names, types (text, number, currency, date, yes/no, email, phone, link) and the currency (PKR, USD, EUR…) are detected automatically. Messy files are handled: blank rows, formulas, `"Rs 12,500"` text, mixed date formats, stray spaces. Or start from a built-in sample. |
| **Manage** | A searchable, sortable, filterable table with inline editing, add and delete row, column rename and retype, pagination, and export back to Excel or CSV. A workbook with several sheets opens as tabs: add, rename or delete a tab by hand or by asking the assistant, and My data lists the tabs of one workbook under one heading. |
| **Ask** | A floating assistant (button in the corner of every page, `Ctrl/⌘ J`) that knows the spreadsheet on screen. Questions like *"What is the total of all Unpaid invoices?"* are turned into a structured query and **computed by code**: the model never does the arithmetic. One message can hold up to 3 questions and one change, grouped answers can be shown as charts, and a question can compare the sheet with up to 2 other sheets ("which customers have no invoice?"). Conversations are saved per spreadsheet (History), with rename and delete. |
| **Act, safely** | Requests like *"Standardise the Status column"* produce a **before → after preview** of exactly which rows change. Nothing is applied until the user clicks Confirm. |
| **Undo** | Every change (by the user or the assistant) is recorded in a history log with one-click undo that restores the exact previous values. |
| **Health check** | Finds exact and likely duplicates, missing values, malformed emails, inconsistent spelling ("lahore" vs "Lahore"), stray spaces and outliers, in plain language, with one-click fixes that go through the same preview and confirm step. |
| **Free tools** | `/health-check` scores any `.xlsx`/`.csv` with no sign-up; the file is processed in memory and discarded. |
| **Accounts and billing** | Email/password auth, account settings (profile, password, sign out everywhere, delete account), a Free and a Pro plan, Stripe Checkout with a 7-day Pro trial that needs no card, receipt page, billing page (plan, card, invoices), the Stripe customer portal, and an optional weekly health-report email for Pro. |

### Plans

| | Free | Pro ($8/month or $64/year) |
|---|---|---|
| Spreadsheets | 1 | 100 |
| Rows per spreadsheet | 500 | 20,000 |
| AI messages / day | 15 | 500 |
| Health checks / day | 3 | 50 |
| File imports / day | 5 | 100 |
| Change history shown | last 10 | last 200 |

Pro also unlocks **Fix all** in the health check (one confirmation, every fix undoable). The paywall appears at the moment a limit is hit (second spreadsheet, file over the row limit, out of AI messages or health checks), explains exactly what was hit, and offers monthly or yearly checkout. All limits are enforced **on the server**; the client never decides who is Pro.

---

## How it works

```
Browser ── Next.js App Router (React 19) ──┬─ Supabase Postgres  (data, RLS-protected)
   │                                       ├─ Supabase Auth      (sessions, cookies)
   │  floating assistant                   ├─ Google Gemini      (understands the request)
   └──────────────┬────────────────────────┴─ Stripe            (Checkout, portal, webhook)
                  │
   "Mark unpaid invoices over 30 days as Overdue"
                  │
        Gemini → structured plan (JSON)    ← the model only describes WHAT to do
                  │
        Validated against the real columns ← rejects unknown columns / bad values
                  │
        Engine computes the result / preview in code  ← numbers never come from the model
                  │
        User confirms → applied + recorded in the change log (undoable)
```

The key design decision: **the AI never touches the data and never does arithmetic.** It translates language into a small, validated plan (a filter, an aggregate, or an insert/update/delete). A deterministic engine (`src/lib/data/engine.ts`) runs the plan, so totals are exact and changes are exactly what the preview showed.

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · shadcn/ui (Base UI) · Supabase (Postgres, Auth, Row Level Security) · Google Gemini (`@google/genai`, with automatic model fallback) · Stripe · ExcelJS + PapaParse · Zod · Vitest.

---

## Getting started

**Requirements:** Node.js 20+ and accounts for [Supabase](https://supabase.com), [Google AI Studio](https://aistudio.google.com/apikey) and [Stripe](https://dashboard.stripe.com/test) (test mode).

```bash
npm install
cp .env.example .env          # secrets (server only)
# put the two public Supabase values in .env.local (see .env.example)
npm run dev                   # http://localhost:3000
```

### 1. Supabase

1. Create a project. Copy the project URL and the **publishable** key into `.env.local`, and the **secret** key into `.env` as `SUPABASE_SERVICE_ROLE_KEY`.
2. Apply the migrations in order, in the SQL editor (or with `npx supabase link` then `npx supabase db push`):
   - `20261217120000_init_schema.sql`: profiles, usage counters, Stripe event log
   - `20261218090000_datasets.sql`: `datasets`, `dataset_rows`, `dataset_changes` + the paged search function
   - `20261218120000_drop_legacy_worlds.sql`: removes tables from an earlier prototype (only needed if your project has them; harmless otherwise)
   - `20261218140000_dataset_slugs.sql`: readable spreadsheet URLs (`/dashboard/data/customers-and-invoices`); fills a `slug` for existing datasets. Required by the current code.
   - `20261219100000_chat_threads.sql`: saved assistant conversations (History). Without it the assistant still works and History shows "unavailable".
   - `20261219110000_trial_and_reports.sql`: trial tracking and the weekly-report opt-in on `profiles`. Without it the trial is not offered and the weekly report stays off.
   - `20261219130000_workbook_tabs.sql`: `workbook_id`, `tab_name` and `tab_position` on `datasets`, so the sheets of one imported workbook show as tabs and the assistant can see the other tabs. Without it everything still works, but importing several sheets at once from one workbook fails.
3. Auth → URL Configuration: set the Site URL (`http://localhost:3000`) and add `<your-url>/auth/callback` to the redirect URLs.

### 2. Gemini

Create a key at Google AI Studio and set `GEMINI_API_KEY`. `GEMINI_MODEL` is the primary model and `GEMINI_FALLBACK_MODELS` a comma-separated list tried in order when the primary is overloaded, rate limited or slow. Model availability changes often; check the list for your key.

### 3. Stripe (test mode)

1. Create a product "SheetPilot Pro" with two recurring prices: **$8/month** and **$64/year**. Put their ids in `STRIPE_PRICE_PRO_MONTHLY` and `STRIPE_PRICE_PRO_YEARLY`.
2. Put the test secret key (`sk_test_…`) in `STRIPE_SECRET_KEY`.
3. Settings → Billing → Customer portal: save a configuration (cancellation, payment method updates, invoice history).
4. Webhook (keeps the plan in sync on renewals and cancellations): add an endpoint `<your-url>/api/stripe/webhook` for `checkout.session.completed` and `customer.subscription.created|updated|deleted`, and put its signing secret (`whsec_…`) in `STRIPE_WEBHOOK_SECRET`. Locally: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
5. Pay with the test card `4242 4242 4242 4242`, any future expiry, any CVC. The return page upgrades the plan immediately even before the webhook arrives.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` / `npm start` | Production build / serve it |
| `npm run check` | Type check + lint + all tests |
| `npm test` | Unit tests only |

---

## Project structure

```
src/
  app/                    Routes (App Router)
    (auth)/               login, signup, forgot/reset password
    dashboard/            overview, data/ (list + manage screen), billing, settings
    api/                  datasets/**, assistant, billing/**, stripe/webhook, account/delete
    pricing, checkout, billing/return, help, privacy, terms
  components/
    data/                 upload, dataset list, table, filters, history, health, preview dialog
    copilot/              floating assistant (panel, results, change previews)
    dashboard/ billing/ paywall/ settings/ auth/ layout/ marketing/ help/ ui/
  lib/
    data/                 THE CORE: types, detect (column/currency inference), parse (xlsx/csv),
                          engine (queries + actions), changes (undo), health, export, store, samples
    ai/                   gemini wrapper with model fallback, assistant + data-copilot prompts
    billing/              Stripe client, plan sync, webhook processing
    supabase/             browser, server and admin clients, session proxy
    entitlements.ts       who is on which plan, daily usage metering (atomic, in Postgres)
    plans.ts              plan limits
  config/site.ts          product name, copy, nav, plans, help content (single source of truth)
supabase/migrations/      database schema (RLS on every table)
```

## Security model

- **Row Level Security on every table.** A user can only read or write their own rows; the `anon` role can read nothing. Verified against the live project.
- **Server-side authorization** on every API route through one helper (`authorize` / `authorizeDataset`); plan limits and usage are enforced on the server only.
- **The AI is untrusted input.** Its output is parsed and validated against the real column list before anything runs, and a write is always re-validated at apply time.
- **Secrets never reach the browser.** Only the publishable Supabase key is public; the service-role key is used only for account deletion and the Stripe webhook.
- **Stripe webhook** verifies the signature and is idempotent (processed event ids are stored).
- **Uploads:** type and size are checked, files are parsed in memory and never written to disk.
- **HTTP headers:** `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`.
- **Destructive actions** (delete account) require typing the email, check the request origin, and are blocked while a paid subscription is active.
- **Session checks.** Pages and data routes verify the signed session token locally (no round trip); account deletion and billing ask the Supabase Auth server directly, so a signed-out or revoked session cannot use them. Data access is also guarded by row-level security on every query.

## Performance

- **One lookup per request.** The signed-in user, their plan and their profile are read once per request and shared by the layout, the page and the header (previously three auth calls and three profile queries per page load).
- **Rows on first paint.** The spreadsheet page reads its first page of rows on the server, in parallel with the dataset, so the table is filled immediately instead of after a second request.
- **Edits touch only what they need.** Changing or deleting one row reads that one row, not the whole sheet; inserts read a count and the last position; the row count is only recounted when rows were added or removed.
- **The assistant reads lazily.** It sends the model a 15-row sample, and loads the full table only if the answer needs it (a calculation or a change preview). Plain answers never read it. When a full read is needed, pages are fetched in parallel.
- **No refetching after a cell edit.** The table already holds the saved row, so only the change history is marked stale.
- **Shared requests.** The table and the assistant share one in-flight request for the dataset summary after a change, and the history list is not refetched when nothing changed since it was last opened.

## Testing

`npm run check` runs the type checker, ESLint and the Vitest suite (400+ tests: column and currency detection, the query/action engine, undo logic, the health check, parsing, billing and webhook mapping, formatting, and the assistant's prompt and reply logic). The end-to-end flow (sign up, upload, ask, preview, confirm, undo, health check, upgrade, billing) was also exercised by hand against real services.

### Testing the assistant

`src/lib/ai/eval/` holds about 30 made-up conversations (questions, changes, several things at once, other sheets, vague or unsafe requests) that run through the real prompt, the validation and the engine, then check the numbers and the change that would be previewed.

- **Always on (`npm test`).** A scripted model gives each scenario its expected reply, so this checks everything around the model: what the app accepts, refuses, retries and computes.
- **Against the real model (`npm run eval:ai`).** Calls Gemini with the key in `.env.local` (about 30 requests, synthetic data only) and writes a pass/fail table to `test-results/ai-eval-latest.md`. Run it before and after changing the prompt or the model. `AI_EVAL_RUNS=3` tries each scenario three times, `AI_EVAL_MIN=0.9` sets the pass mark (default 0.85), and `AI_EVAL_ONLY=rename` runs only matching scenarios.

## Deploying to Vercel

The full step-by-step list (Vercel variables, Supabase redirect URLs and SMTP, Stripe live mode, Resend, a way to test the weekly email) is in [LAUNCH.md](LAUNCH.md). The short version:

1. Import the repo into Vercel and set every variable from `.env.example` (use `NEXT_PUBLIC_APP_URL=https://your-domain`).
2. In Supabase: set the Site URL and add `https://your-domain/auth/callback` to the redirect URLs.
3. In Stripe: add the webhook endpoint for your domain and set `STRIPE_WEBHOOK_SECRET`.
4. Vercel Hobby is for non-commercial use; use a paid Vercel plan before charging real customers.

## Known limitations

Honest list of what this version does not do, and what to do before a real launch:

- **Up to 3 questions and one change per message.** Anything beyond that is left for the next message, and the assistant says so.
- **No formulas are kept** (values are imported); imports are limited to 5 MB and 20,000 rows. Google Sheets import reads one tab per link.
- **Gemini free tier:** Google may use free-tier prompts to improve its products. For real customer data use a paid key and review Google's data terms. Only column names, row counts and up to 15 sample rows are sent (plus the one matching row when a question is about a single record, so it can be described in words), never the full dataset.
- **Email confirmation is on** and anonymous sign-ins are off. Supabase's built-in email sender is heavily rate-limited (a few messages an hour), so configure custom SMTP (Resend, Postmark, SES) before real users sign up. [LAUNCH.md](LAUNCH.md) has the Resend settings. The weekly health report is sent by the app through the Resend API and needs `RESEND_API_KEY`, `EMAIL_FROM` and `CRON_SECRET`.
- **Content-Security-Policy is report-only** by default (`CSP_ENFORCE=true` turns it on). Check the browser console for violations on every page before enforcing; the other security headers are always set. The policy has no per-request nonce on purpose: a nonce would force every page to be rendered on every visit and stop the public pages (home, pricing, help, legal, free health check) being served from the CDN cache. It allows inline scripts (`'unsafe-inline'`), so enforcing it gives less script protection than a nonce policy would.
- **`npm audit`** reports advisories in ExcelJS's sub-dependencies (zip handling). They sit in code paths this app does not use (uploads are read in memory, never extracted to disk), so they are not exploitable here. Re-check when ExcelJS releases an update.
- **Usage counters** keep historical database names (`npc_message`, `generation`, `regeneration`) that are mapped to AI messages, health checks and file imports in `src/lib/plans.ts`.

## Roadmap

Two-way sync with Google Sheets · alerts when a sheet's health drops · team sharing and roles · saved views · audit export · localisation (right-to-left and Urdu).
