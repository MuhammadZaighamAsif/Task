# SheetPilot: submission note

| | |
|---|---|
| **Live product** | https://sheetpilot-three.vercel.app |
| **Code** | https://github.com/MuhammadZaighamAsif/Task (see `README.md` to run it locally) |
| **Walkthrough (Loom)** | _add the public Loom link_ (script at the bottom) |

---

## 1. The idea

**What it is.** SheetPilot turns the Excel or CSV file a small business already runs on into a clean, searchable, editable table, with an AI assistant that answers questions about it and makes changes **only after the owner has seen a preview and clicked Confirm**. Every change can be undone.

**Who it is for.** Owners and staff of small businesses that run on spreadsheets: shops and distributors tracking stock, freelancers and agencies tracking invoices, clinics and schools tracking people and payments. They are comfortable in Excel but not confident enough to trust a formula, a macro or an AI with their only copy of the data.

**Why now.** AI can now reliably turn a sentence like *"mark unpaid invoices older than 30 days as overdue"* into a structured action. The hard part has moved from "can it understand me?" to "can I trust it with my data?". Most AI-on-spreadsheet tools answer the first question. SheetPilot is built around the second.

**What is different** (as I understand the alternatives: Copilot in Excel, Gemini in Google Sheets, Airtable AI, uploading a file to a general chatbot; I have not tested them side by side, so treat this as a positioning claim rather than a benchmark):

- The AI **never does arithmetic and never touches the data directly.** It writes a small, validated plan; a deterministic engine runs it. Totals are exact and previews show exactly what will change.
- **Preview, confirm, undo** is the core interaction, not an afterthought.
- It is a simple table for people who do not want formulas, plus a plain-language **data health check** that finds duplicates, missing values and inconsistent spelling.

## 2. The user journey (first open to the moment of value)

1. **Landing page:** the promise in one line, a realistic product mock, "Get started free". No card.
2. **Sign up:** email and password, straight into the app.
3. **My data:** one big drop zone, plus six ready-made sample sheets and a *Blank sheet* option (name it, pick your own columns, type straight into the empty row), so a user with no file at hand still reaches value in under a minute.
4. **Upload:** the file is read and understood automatically (columns, types, currency, dates), and the table opens.
5. **The moment of value:** the user clicks the floating assistant and asks *"What is the total of all Unpaid invoices?"* and gets an exact, labelled number in seconds. Then *"Standardise the Status column"* shows **"3 rows will change"** with the exact before and after. **Confirm** applies it; **Undo** restores it.
6. **The upgrade moment:** limits show up where the user is working, not on a pricing page. A second spreadsheet, a file over 500 rows, or a day's AI messages hitting the cap opens an upgrade dialog that names the limit that was hit.

## 3. Monetisation

**Pricing.** Free forever, and Pro at **$8/month or $64/year** (about a third off yearly). Stripe Checkout, a customer portal for cards, invoices and cancelling, and an in-app billing page. Stripe shows local currency where it can (it offered PKR in my test).

| | Free | Pro |
|---|---|---|
| Spreadsheets | 1 | 100 |
| Rows per sheet | 500 | 20,000 |
| AI messages / day | 15 | 500 |
| Health checks / day | 3 | 50 |
| Change history | last 10 | last 200 |

**Where the paywall sits and why.** Free is enough to experience the whole loop on one real spreadsheet (upload, ask, preview, confirm, undo). The limits are chosen to bite exactly when a user has proved the product works for them:

- **Second spreadsheet:** someone with more than one sheet is a real business user.
- **Over 500 rows:** a real file, not a toy.
- **Daily AI messages:** heavy daily use is the clearest sign of value.

**Why people will pay.** The product saves recurring hours of cleaning and checking, and it removes the fear of an AI breaking the only copy of the data. $8 a month is small next to an hour of a bookkeeper's or the owner's own time. I have **not** validated willingness to pay with real customers; the plan below is how I would find out.

**Cost control.** All limits are enforced on the server and metered atomically in the database. The AI call sends only column names, a row count and up to 15 sample rows, never the full table, which keeps the per-message cost small and bounded by the daily caps. I have not measured cost per active user.

## 4. Getting the first 100 paying users

I would not start with ads. The product is easiest to sell by showing it on the buyer's own file.

1. **Founder-led, hands-on (first ~20).** Pick one narrow group (for example small retailers and distributors in a single city). Visit or call 50 of them, offer to import their real sheet live in 15 minutes, and show the health check on it. The health check on their own data is the demo; the duplicates and missing values it finds are the sales pitch. Ask for the $8 on the spot.
2. **Show the trust loop in short video.** A 30-second clip of "I asked AI to clean a messy sheet. Here is the preview before it touched anything. Undo." works on TikTok, Reels, Shorts and LinkedIn because the preview is visual and the fear it answers is universal.
3. **Accountants and bookkeepers as a channel.** They manage many small clients' sheets. Offer a referral share or a multi-client plan. One partner can bring many users.
4. **Where the pain is already discussed.** Excel and small-business communities, and local business groups, answering real "how do I clean this sheet" questions with a one-click demo. Not spam: genuine help with a sample file.
5. **Template pages that open in the app.** "Inventory tracker", "customer ledger" and "expense sheet" pages, each with a button that loads the matching sample into SheetPilot.

**A rough funnel to plan against** (an assumption, not a measurement): if about 5 to 8 in 100 activated free users convert, reaching 100 paying users needs roughly 1,500 to 2,000 users who have uploaded a file. The first thing I would measure is **activation**: the share of sign-ups who upload or open a sample, then confirm one change.

## 5. Key decisions and trade-offs

- **The model describes, the code computes.** It costs flexibility (one question or change per message) and buys exact numbers and safe edits. For business data, that is the right trade.
- **Server-side everything that matters:** plan limits, usage metering, authorization, plan state. The browser is never trusted.
- **One config file for product copy** (`src/config/site.ts`), so renaming or repositioning the product is a one-file change. I used that when I changed direction earlier in the project.
- **Security first on a data product:** row-level security on every table, validated AI output, in-memory file parsing, security headers, an idempotent Stripe webhook.
- **Fewer features, done well.** I cut multi-sheet workbooks, teams and Google Sheets sync to keep the core loop (upload, ask, preview, confirm, undo) polished.

## 6. What I would build next, and known gaps

Next: multi-part assistant requests; multi-sheet workbooks and Google Sheets sync; a public "paste a sheet, get a health score" page as a lead magnet; teams and sharing; scheduled health reports; Urdu and right-to-left support.

Honest gaps in this version (also listed in the README): one change per assistant message (up to three questions); 5 MB and 20,000 rows; no live Google Sheets sync (a link imports once); development uses Gemini's free tier, so real customer data would need a paid key and a data-terms review; email confirmation is on but uses Supabase's rate-limited default sender, so custom SMTP is needed before real users arrive; the Content-Security-Policy is report-only until `CSP_ENFORCE=true` and allows inline scripts; the Stripe webhook secret must be configured on deployment (the upgrade itself works without it, renewals and cancellations need it).

---

## Walkthrough script (aim for 7 to 8 minutes)

| Time | Show | Say |
|---|---|---|
| 0:00 | Landing page | The problem: businesses run on spreadsheets and cannot trust AI with them. The promise: ask in plain English, approve every change, undo anything. |
| 0:45 | Sign up, My data | No card, straight in. One drop zone, plus samples. |
| 1:15 | Upload a messy Excel file | Columns, currency, dates and yes/no are detected automatically; show the "Rs 12,500" text becoming PKR 12,500. |
| 2:15 | The table | Search, sort, filters, inline edit, add row. |
| 3:15 | Ask: "total of all Unpaid invoices" | The number is calculated by code, not guessed; the label says what was measured. |
| 4:00 | Ask: "Standardise the Status column" | The preview shows exactly 3 rows. Confirm. Open History. Undo. The values return exactly. |
| 5:15 | Health check | Score, plain-language findings, one-click fix goes through the same preview. |
| 6:00 | Hit a limit, then the upgrade dialog | The paywall names the limit. Stripe test checkout with `4242 4242 4242 4242`. |
| 7:00 | Billing page | Pro active, card, paid invoice, customer portal. |
| 7:30 | Close | The key decision (the AI never computes or writes directly), what I would build next, and the honest gaps. |
