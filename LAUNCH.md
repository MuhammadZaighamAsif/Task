# SheetPilot launch checklist

Everything below is account setup that has to be done in each service's dashboard. The code is ready for it. Work top to bottom: each section says how to confirm it worked.

Never paste a secret key into chat, a commit or an issue. Secrets go only into Vercel's environment variables (and `.env` locally).

**Payments stay in Stripe test mode for now.** Nobody can be charged real money, and the test card below is the only one that works. Everything about live mode is kept at the end of section 4 for later, and is not needed to run the site as it is.

Live site: https://sheetpilot-three.vercel.app. If you move to your own domain, replace it everywhere below and in `NEXT_PUBLIC_APP_URL`.

---

## 1. Email (two separate things)

SheetPilot sends email in two ways. Both can use the same Resend account.

| Email | Sent by | Needs |
|---|---|---|
| Sign-up confirmation, password reset | **Supabase Auth** | Custom SMTP in Supabase (section 3) |
| Weekly health report (Pro, opt-in) | **The app**, through the Resend API | `RESEND_API_KEY`, `EMAIL_FROM`, `CRON_SECRET` (section 2) |

Supabase's built-in sender allows only a few emails an hour and is meant for testing. Without custom SMTP, real users will not receive their confirmation email.

### Set up Resend

1. Create an account at https://resend.com.
2. **Domains → Add domain.** Use a domain you own (for example `yourdomain.com`). Add the DNS records Resend shows (SPF, DKIM and the return-path record) at your domain registrar, then press Verify. Until the domain is verified you can only send to your own address.
3. **API Keys → Create API key** with "Sending access". Copy it once.
4. Choose the sender address, for example `SheetPilot <reports@yourdomain.com>`. It must be on the verified domain.

Done when: Resend shows the domain as **Verified**.

---

## 2. Vercel

Project → Settings → Environment Variables. Set each for **Production** (and Preview if you use it), then **redeploy**: changes only apply to new deployments.

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (`sb_publishable_…`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase secret key (`sb_secret_…`). Server only |
| `GEMINI_API_KEY` | Google AI key. Use a **paid** key before real customer data (see README) |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODELS` | As in `.env.example` (check the models exist for your key) |
| `STRIPE_SECRET_KEY` | `sk_test_…` (stays in test mode for now) |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` of the endpoint in section 4 |
| `STRIPE_PRICE_PRO_MONTHLY`, `STRIPE_PRICE_PRO_YEARLY` | `price_…` ids from the **same** Stripe mode as the secret key |
| `NEXT_PUBLIC_APP_URL` | `https://sheetpilot-three.vercel.app` (no trailing slash). Used for Stripe return links and email links |
| `RESEND_API_KEY` | From section 1 |
| `EMAIL_FROM` | e.g. `SheetPilot <reports@yourdomain.com>` |
| `CRON_SECRET` | A long random string you make up (for example 32+ random characters). Vercel Cron sends it as `Authorization: Bearer …`; without it the weekly-report route rejects every request |
| `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` | Optional: your domain, for cookie-less analytics |
| `CSP_ENFORCE` | Leave empty until you have checked the browser console for violations (section 6) |

Other Vercel points:

- **Cron:** `vercel.json` already schedules `/api/cron/weekly-report` for Mondays at 08:00 UTC. Check Project → Settings → Cron Jobs after the deploy.
- **Plan:** Vercel Hobby is for non-commercial use. Move to a paid plan before charging real customers.
- **Function time:** the weekly-report route asks for up to 300 seconds. Confirm your plan allows that duration.

Done when: a redeploy finishes and the site loads. The Supabase publishable URL and key being wrong shows as a failed sign-in, not a build error.

---

## 3. Supabase

### Database

1. SQL editor (or `npx supabase db push`): apply every file in `supabase/migrations/` **in order**. The last two matter for launch:
   - `20261219100000_chat_threads.sql`: saved assistant conversations (without it History says "unavailable").
   - `20261219110000_trial_and_reports.sql`: the 7-day trial and the weekly-report opt-in (without it the trial is not offered and reports stay off).
   - `20261219130000_workbook_tabs.sql`: links the tabs of a multi-sheet import (tab strip, and the assistant seeing the other tabs). Without it everything still works, but importing several sheets from one workbook fails.
2. Confirm Row Level Security is on for every table (Table editor shows an "RLS enabled" badge).

### Auth URLs

Authentication → URL Configuration:

- **Site URL:** `https://sheetpilot-three.vercel.app`
- **Redirect URLs:** add `https://sheetpilot-three.vercel.app/auth/callback`. Keep `http://localhost:3000/auth/callback` only if you still develop locally.

### Custom SMTP (so confirmation and reset emails arrive)

Authentication → Emails → SMTP Settings (the menu location moves between dashboard versions: search "SMTP"). Turn on custom SMTP and enter Resend's SMTP details:

| Field | Value |
|---|---|
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | your Resend API key |
| Sender email | an address on your verified domain, e.g. `no-reply@yourdomain.com` |
| Sender name | `SheetPilot` |

Then raise the email rate limit under Authentication → Rate Limits to something sensible for your launch size.

Done when: signing up with a fresh address (not your Resend account's) delivers the confirmation email within a minute, and the link lands on the site signed in.

---

## 4. Stripe

Everything here is in **test mode** (the "Z sandbox" account) and stays that way for now.

Status: the webhook destination `sheetpilot-production` exists in the sandbox, pointing at `https://sheetpilot-three.vercel.app/api/stripe/webhook`, with the four events below. What remains is pasting its signing secret into Vercel (step 3).

1. **Product:** "SheetPilot Pro" with two recurring prices: **$8 / month** and **$64 / year**. Put the two `price_…` ids in `STRIPE_PRICE_PRO_MONTHLY` and `STRIPE_PRICE_PRO_YEARLY`.
2. **Customer portal:** Settings → Billing → Customer portal → save a configuration (cancellation, payment-method updates, invoice history). Without a saved configuration the "Manage billing" button fails.
3. **Webhook:** Developers → Webhooks → Add endpoint: `https://sheetpilot-three.vercel.app/api/stripe/webhook`, events:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`

   Copy the endpoint's **signing secret** (`whsec_…`) into `STRIPE_WEBHOOK_SECRET`. Without it, upgrades still work (the return page upgrades the plan) but renewals and cancellations are not picked up.
4. **Keys:** set `STRIPE_SECRET_KEY` to the key of the same mode as the prices and webhook. A live key with test price ids (or the reverse) fails at checkout.
5. Redeploy.

Done when: checkout with card `4242 4242 4242 4242` returns to the app as Pro, the Stripe dashboard shows the webhook delivered with a `200`, and cancelling in the portal drops the plan back to Free.

### Later, only if you decide to take real money

Live mode is a separate Stripe account state with its own products, prices, keys, webhook and customer portal. Nothing carries over from test mode. You would repeat steps 1 to 5 there, swap `STRIPE_SECRET_KEY`, both price ids and `STRIPE_WEBHOOK_SECRET` in Vercel for the live ones, redeploy, and make one small real payment (then refund it) to confirm the loop. Until then, do not announce paid plans as real: Pro upgrades are test payments.

---

## 5. Test the email end to end

After sections 1, 2 and 3:

1. **Auth email:** sign up with a new address. Check the confirmation arrives and the link works. Then use "Forgot password" and confirm the reset email arrives.
2. **Weekly report (without waiting for Monday):**
   1. Sign in as a Pro or trial user with at least one spreadsheet, and turn on the weekly report in Settings.
   2. Call the route with your secret from your own terminal (the value never leaves your machine):

      ```bash
      curl -i -H "Authorization: Bearer YOUR_CRON_SECRET" https://sheetpilot-three.vercel.app/api/cron/weekly-report
      ```

   3. Read the JSON answer:
      - `401 unauthorized`: `CRON_SECRET` is missing on Vercel or the value does not match (also redeploy after setting it).
      - `email_not_configured`: `RESEND_API_KEY` or `EMAIL_FROM` is missing.
      - `service_role_missing`: `SUPABASE_SERVICE_ROLE_KEY` is missing.
      - `ok: true` with `sent` above 0: check the inbox.
3. In Resend → Emails, confirm the message shows as **Delivered**, not bounced.

---

## 6. Before you announce

- [ ] **CSP:** open every page with the browser console open and look for Content-Security-Policy violations. If clean, set `CSP_ENFORCE=true` and redeploy. If anything is blocked, fix the policy first.
- [ ] **Gemini:** switch to a paid key and review Google's data terms. Free-tier prompts may be used by Google to improve its products.
- [ ] **Stripe:** payments are in test mode by choice. If you later go live, follow "Later, only if you decide to take real money" in section 4 first.
- [ ] **Vercel plan** allows commercial use.
- [ ] **Legal pages** (`/privacy`, `/terms`) name a real contact address and match what you actually do with data.
- [ ] **Backups:** Supabase project → Database → Backups: know what your plan keeps.
- [ ] **Monitoring:** decide where you will see errors (Vercel logs at minimum) and who watches them.
