import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { siteConfig } from "@/config/site";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Privacy policy",
  description: `How ${siteConfig.name} handles your spreadsheets, your account and the data sent to the AI assistant.`,
  path: "/privacy",
});

const link = "text-foreground underline underline-offset-4";

// A plain-language description of what the product does with data. Keep it in step with the code,
// and have it reviewed by a lawyer before relying on it commercially.
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="December 2026">
      <section>
        <h2>What we collect and store</h2>
        <p>
          When you create an account we store your email address, an optional display name and your plan. We
          store the spreadsheets you upload (their columns and rows), the change history of those sheets, and your
          saved assistant conversations. We record daily usage counts so we can show your limits. Payments are
          processed by Stripe: we never see or store your card number.
        </p>
      </section>
      <section>
        <h2>What is sent to the AI</h2>
        <p>
          When you ask the assistant something, we send Google Gemini the name of the sheet, its column names and
          types, its row count, up to 15 sample rows (long cells are shortened), and your question together with
          the recent messages of that conversation. If you choose to compare other sheets, up to 5 sample rows from
          each of up to 2 of them are included too. When a question matches exactly one row, that one row is also sent so the assistant can describe it in words. The assistant never receives the whole sheet. It only plans
          what to compute or change: the numbers are calculated by our own code, and nothing is changed until you
          confirm a preview.
        </p>
        <p className="mt-3">
          Google&apos;s free Gemini tier may use submitted content to improve Google&apos;s products; its paid tier does
          not. Unless this deployment states that it uses a paid key, assume the free-tier terms apply. Do not
          ask the assistant about sheets that contain information you are not allowed to share with a service
          provider.
        </p>
      </section>
      <section>
        <h2>Assistant conversations</h2>
        <p>
          Your assistant conversations are saved to your account so you can come back to them. You can delete a
          conversation at any time, and conversations about a spreadsheet are deleted together with it.
        </p>
      </section>
      <section>
        <h2>Free health check (no account)</h2>
        <p>
          The public <Link className={link} href="/health-check">health check</Link> reads the file you drop in
          memory on our server, runs fixed rules on its first 2,000 rows and sends back the result. The file is
          discarded as soon as the response is sent: it is not saved, it is not sent to any AI, and the page sets no
          cookies. Results show only counts and a few shortened examples. Our hosting provider may keep ordinary
          request logs (such as time, address and page), but not the contents of your file.
        </p>
      </section>
      <section>
        <h2>Who processes your data</h2>
        <p>
          We use a few providers that handle data on our behalf: Supabase hosts the database and sign-in (your
          account, sheets and conversations), Stripe processes payments and subscriptions, and Google provides the
          Gemini models behind the assistant. If analytics is switched on we use Plausible, which does not use
          cookies and does not track you across sites. We do not sell your data.
        </p>
      </section>
      <section>
        <h2>Who can see it</h2>
        <p>
          Your sheets and conversations are protected by row-level security in the database, so other accounts
          cannot read them. The people who run {siteConfig.name} and its providers can technically access stored
          data to operate the service.
        </p>
      </section>
      <section>
        <h2>Deleting your data</h2>
        <p>
          Deleting a spreadsheet removes its rows, its change history and the conversations about it. Deleting your
          account from Settings removes your profile, usage data, sheets and conversations. If you are on Pro,
          cancel your subscription first. Stripe may keep billing records it is required to keep. Data already
          sent to a provider such as Google is governed by that provider&apos;s own terms.
        </p>
      </section>
      <section>
        <h2>Contact</h2>
        <p>
          Questions? Email{" "}
          <a className={link} href={`mailto:${siteConfig.supportEmail}`}>
            {siteConfig.supportEmail}
          </a>
          .
        </p>
      </section>
    </LegalPage>
  );
}
