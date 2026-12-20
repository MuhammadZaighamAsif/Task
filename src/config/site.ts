/**
 * Product configuration. This is the single place to rename the product and
 * change its marketing copy: every page reads from here.
 */
export const siteConfig = {
  name: "SheetPilot",
  tagline: "Ask your spreadsheet. Get exact answers and changes you can undo.",
  description:
    "Upload the Excel or CSV file your business runs on. Ask questions in plain English, get numbers calculated from your data, and approve every change before it happens.",
  /**
   * Landing hero copy: the promise in two lines (the second shown muted), then one sentence of how.
   * Kept apart from `tagline`, which page titles and share images use.
   */
  hero: {
    eyebrow: "AI for the spreadsheets your business runs on",
    lines: ["Ask your spreadsheet anything.", "Get the exact answer."],
    subhead:
      "Upload an Excel or CSV file and ask in plain English. Every number is calculated from your rows and shows its working, and changes wait for your OK.",
  },
  /** Who we are building for first (used in marketing copy). */
  audience: "small businesses that run on spreadsheets",
  /** Shown in the footer and legal pages. */
  company: "SheetPilot",
  /**
   * Where people write for help (footer, legal pages, billing errors). Set NEXT_PUBLIC_SUPPORT_EMAIL to a
   * mailbox you really read; the fallback is only a placeholder.
   */
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "zaighamasif06@gmail.com",

  /** Public marketing navigation. */
  nav: [
    { label: "Features", href: "/#features" },
    { label: "How it works", href: "/#how-it-works" },
    { label: "Pricing", href: "/pricing" },
    { label: "Free health check", href: "/health-check" },
    { label: "Help", href: "/help" },
  ],

  /** Signed-in app navigation (dashboard sidebar and mobile tab bar), in sidebar sections (`group`). Icons are lucide-react names. */
  appNav: [
    { label: "Overview", href: "/dashboard", icon: "LayoutDashboard", group: "Workspace" },
    { label: "My data", href: "/dashboard/data", icon: "Table2", group: "Workspace" },
    { label: "Billing", href: "/dashboard/billing", icon: "CreditCard", group: "Account" },
    { label: "Settings", href: "/dashboard/settings", icon: "Settings", group: "Account" },
  ],

  /**
   * The product's main action: where a new user should go first. The dashboard
   * checklist, empty states and command palette link here.
   */
  primaryAction: {
    label: "Upload a spreadsheet",
    href: "/dashboard/data",
    description: "Drop in an Excel or CSV file, or try a sample, and manage it in seconds.",
  },

  /** Landing page feature grid (bento). `id` picks the tile layout and its mini visual. Icons are lucide-react names. */
  features: [
    { id: "ask", icon: "MessageSquare", title: "Ask in plain English", description: "\"Who owes me more than $500?\" You get one exact number, labelled with what was added up, not a paragraph of guesses." },
    { id: "health", icon: "Stethoscope", title: "Free data health check", description: "Finds duplicates, empty cells and likely typos in any sheet. Try it without an account, then fix what it finds in one click." },
    { id: "charts", icon: "BarChart3", title: "Charts that answer back", description: "Turn any answer into a bar, line, area or donut chart. Pin the ones you want to the top of the sheet, and they stay current as your data changes." },
    { id: "alerts", icon: "BellRing", title: "Alerts when a number moves", description: "Watch a total or a count and get flagged when you open the sheet, and emailed when it crosses the line you set." },
    { id: "upload", icon: "Upload", title: "Upload Excel or CSV", description: "Drop in a file. Columns and types, such as dates and currency, are detected for you." },
    { id: "table", icon: "Table2", title: "A clean table to work in", description: "Search, sort, filter and edit rows without formulas that break." },
    { id: "share", icon: "Link2", title: "Share a read-only link", description: "Send a live view of a sheet to your accountant or a client. They can look but not touch, and you can switch the link off any time." },
    { id: "recipes", icon: "BookMarked", title: "Save questions as recipes", description: "Keep the questions you ask every week and run them again on any sheet in one click." },
    { id: "export", icon: "Download", title: "Your data stays yours", description: "Export to Excel, CSV or a PDF report whenever you like. There is no lock-in." },
    { id: "history", icon: "History", title: "Every edit is logged", description: "See what changed and when, and undo an edit or an assistant change with one click." },
  ],

  faq: [
    { q: "What can I upload?", a: "Excel (.xlsx) and CSV files up to 5 MB, or a Google Sheets link. The first row should hold your column names. A workbook with several sheets opens as tabs. The Free plan holds one spreadsheet of up to 500 rows; Pro holds up to 100 spreadsheets of 20,000 rows each." },
    { q: "Can I use a Google Sheet?", a: "Yes. Share the sheet as \"anyone with the link can view\", paste the link, and SheetPilot imports one tab per link. It is a one-time copy, not a live sync." },
    { q: "Will the assistant change my data without asking?", a: "No. For any change it shows exactly which rows will change and how, and nothing is saved until you click Confirm. Afterwards you can undo it from the change history." },
    { q: "Can the AI get a number wrong?", a: "The AI does not do the arithmetic. It turns your question into a plan, and our code calculates the result from your rows, so counts and totals match your sheet. It can still misread an unclear question, which is why every answer says what was counted or added up and which columns were used." },
    { q: "What does the AI see of my data?", a: "Your column names, the row count and up to 15 sample rows, so it understands the formats. It never receives your whole sheet. Processing is done by Google's Gemini models." },
    { q: "Is my data private?", a: "Your sheets are protected by row-level security in the database, so only your account can read them. Payments are handled by Stripe, and we never see your card number." },
    { q: "How is my data handled?", a: "Your sheets and saved assistant conversations stay in your account, and deleting a sheet or your account removes them. The assistant is sent column names, row counts, up to 15 sample rows and your question, processed by Google Gemini. Google's free tier may use content to improve its products. The free health check reads your file in memory and discards it. The privacy policy has the details." },
    { q: "Can I get my data back out?", a: "Yes. Export to Excel or CSV at any time, or save a PDF report of what you see." },
    { q: "Can I share a sheet with someone else?", a: "Yes. Create a read-only link from the Share button. Anyone with the link sees a live view of that sheet but cannot edit it or see your other sheets, and you can turn the link off at any time." },
    { q: "How do alerts work?", a: "Pick a total or a count, a condition and a number, for example \"Total owed is above 5,000\". SheetPilot checks it whenever you open the sheet and once a day in the background, and emails you the first time it trips. It writes again only after the number has gone back under the line and crossed it anew, so you are not emailed every day." },
    { q: "What does the health check do, and does it cost anything?", a: "It scans a sheet for duplicate rows, missing values, wrong formats and likely typos. The standalone checker needs no sign-up. Signed-in accounts also get health checks inside the app: 3 a day on Free, 50 on Pro." },
    { q: "Can I cancel Pro?", a: "Any time, from the Billing page. You keep Pro until the end of the period you paid for, then your account moves back to Free. New accounts can also try Pro free for 7 days without adding a card." },
  ],

  /** Plan comparison, used by the pricing page and the upgrade prompt. */
  plans: {
    free: {
      name: "Free",
      description: "For trying it with one spreadsheet.",
      features: ["1 spreadsheet, up to 500 rows", "15 AI messages per day", "3 data health checks per day", "Export to Excel or CSV"],
    },
    pro: {
      name: "Pro",
      description: "For businesses that run on their data every day.",
      features: [
        "Up to 100 spreadsheets, 20,000 rows each",
        "500 AI messages per day",
        "50 data health checks per day",
        "Change history with undo (your last 200 changes; Free shows the last 10)",
        "Fix all health-check issues in one step",
        "Weekly data health report by email",
        "7-day free trial, no card needed (first time only)",
      ],
    },
  },

  /** Help center: public page with searchable answers and a contact option. */
  help: {
    href: "/help",
    topics: [
      {
        id: "getting-started",
        title: "Getting started",
        articles: [
          { q: "How do I create an account?", a: "Click \"Get started\" at the top of any page, enter your email and a password of at least 8 characters, and you're in. No credit card is needed." },
          { q: "How do I upload my spreadsheet?", a: "Open My data and drop an Excel (.xlsx) or CSV file of up to 5 MB onto the upload area. You can also import a Google Sheet or start from a sample. Make sure the first row has your column names." },
          { q: "Can I import a Google Sheet?", a: "Yes. On My data choose Import from Google Sheets and paste a link that is shared as \"anyone with the link can view\". One tab is imported per link, as a one-time copy." },
          { q: "What happens to a workbook with several sheets?", a: "You choose which sheets to import, and each one opens as a tab in the same workbook. Use Add tab, Rename tab or Delete tab on the tab bar, or ask the assistant to do it." },
          { q: "How do I switch between light and dark mode?", a: "Use the sun and moon button in the top bar. Choose Light, Dark or System to follow your device." },
        ],
      },
      {
        id: "data",
        title: "Working with your data",
        articles: [
          { q: "How do I edit a cell?", a: "Double-click a cell and type. Your edits are held in a bar at the bottom of the table until you click Save (or press Ctrl+S), so you can still discard them." },
          { q: "How do I search, sort and filter?", a: "Use the search box above the table to search every column, click a column name to sort, and use Filters to narrow the rows." },
          { q: "How do I undo a change?", a: "Open the More menu on the spreadsheet and choose History and undo. Every edit and assistant change is listed there and can be undone. Free shows your last 10 changes and Pro your last 200. Importing a file or deleting a whole spreadsheet cannot be undone from here." },
          { q: "How do I export my data?", a: "Open the More menu and choose Export to Excel or Export to CSV. You can export at any time, on any plan." },
          { q: "Which keyboard shortcuts are there?", a: "Press ? on a spreadsheet to see them all. Ctrl+K (⌘K on a Mac) searches the whole app and Ctrl+J (⌘J) opens the assistant." },
        ],
      },
      {
        id: "assistant",
        title: "The AI assistant",
        articles: [
          { q: "How do I open the assistant?", a: "Click the round assistant button in the bottom-right corner of any dashboard page, or press Ctrl+J (⌘J on a Mac). On a spreadsheet, it knows about that data." },
          { q: "What can I ask?", a: "Questions like \"How many orders are unpaid?\" or \"Show customers from Lahore\", and requests like \"Mark these as paid\" or \"Delete rows with no email\"." },
          { q: "Will it change my data without asking?", a: "No. For any change it shows exactly which rows will change and how. Nothing happens until you click Confirm, and you can undo it afterwards." },
          { q: "Is there a limit on one message?", a: "One message can hold up to three questions and one change. Anything beyond that is left for your next message, and the assistant tells you." },
          { q: "Can it look at more than one sheet?", a: "Yes. Choose Also use another sheet in the assistant to compare the open sheet with up to two others, for example to find customers with no invoice." },
          { q: "Are my conversations saved?", a: "Yes, per spreadsheet. Open the history icon at the top of the assistant to find, rename or delete them." },
        ],
      },
      {
        id: "health",
        title: "Data health check",
        articles: [
          { q: "What does the health check look for?", a: "Exact and likely duplicate rows, missing values, wrong formats (emails, dates, phone numbers, amounts), categories spelled several ways, extra spaces and unusually large or small numbers." },
          { q: "Is the free health check private?", a: "It reads your file in memory, checks the first 2,000 rows of the first sheet, and discards the file as soon as the result is sent back. Nothing is saved or sent to an AI. See the privacy policy for details." },
          { q: "How do I fix what it finds?", a: "Open a spreadsheet and choose Health check. Each fix shows a preview first and can be undone from the history. Pro also has Fix all, which applies every fix after one confirmation." },
        ],
      },
      {
        id: "usage",
        title: "Usage and limits",
        articles: [
          { q: "What are daily limits?", a: "Each plan includes a daily allowance of AI messages, health checks and file imports. Your dashboard shows how much you've used today." },
          { q: "When do limits reset?", a: "Every day at midnight UTC." },
          { q: "What happens when I reach my limit?", a: "You'll see a message explaining which limit you reached and your options. You can wait until the reset or upgrade to Pro for higher limits." },
        ],
      },
      {
        id: "billing",
        title: "Plans and billing",
        articles: [
          { q: "How do I upgrade to Pro?", a: "Go to Pricing or Billing, choose monthly or yearly, and pay securely with Stripe. Pro starts immediately." },
          { q: "How does the free trial work?", a: "New accounts can try Pro free for 7 days without adding a card. If you don't add one before the trial ends, your account returns to Free and nothing is charged. Each account gets one trial." },
          { q: "How do I cancel?", a: "Open Billing in your dashboard and click \"Update card or cancel\". You keep Pro until the end of the period you paid for." },
          { q: "Where are my invoices?", a: "All invoices are listed on the Billing page, with links to view or download each one." },
          { q: "Can I try a payment without being charged?", a: "Checkout currently runs in Stripe test mode, so no real money moves. Use card 4242 4242 4242 4242 with any future expiry date and any CVC." },
        ],
      },
      {
        id: "account",
        title: "Account and security",
        articles: [
          { q: "I forgot my password.", a: "On the sign-in page, click \"Forgot password?\" and we'll email you a reset link. Open it in the same browser." },
          { q: "How do I change my name or password?", a: "Open Settings from the dashboard sidebar or your account menu." },
          { q: "How do I sign out on all my devices?", a: "Open Settings and choose Sign out of all devices. This ends every session, including this one." },
          { q: "How do I delete my account?", a: "Open Settings and scroll to the Danger zone. If you're on Pro, cancel your subscription in Billing first. Deleting your account removes your profile, sheets and conversations." },
        ],
      },
    ],
  },
} as const;

export type SiteConfig = typeof siteConfig;
