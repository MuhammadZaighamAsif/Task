import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { siteConfig } from "@/config/site";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Terms of service",
  description: `The terms for using ${siteConfig.name}, in plain language.`,
  path: "/terms",
});

// Plain-language terms. Keep them in step with the privacy policy, and have them reviewed by a lawyer
// before relying on them commercially.
export default function TermsPage() {
  return (
    <LegalPage title="Terms of service" updated="December 2026">
      <section>
        <h2>Using {siteConfig.name}</h2>
        <p>
          By creating an account you agree to use {siteConfig.name} lawfully and not to abuse, overload or attempt
          to break the service. Keep your password safe: you are responsible for activity on your account.
        </p>
      </section>
      <section>
        <h2>Your data</h2>
        <p>
          You keep ownership of the spreadsheets and other content you upload. We use it only to provide the
          service, as described in the privacy policy. You can export your data or delete it at any time. Only
          upload data you are allowed to share with a service provider.
        </p>
      </section>
      <section>
        <h2>Plans and billing</h2>
        <p>
          The Free plan is free within its daily limits. Pro is billed monthly or yearly in advance through Stripe
          and renews automatically until you cancel. New accounts can try Pro free for 7 days without a card, once
          per account. Any tax that applies is shown before you pay. You can cancel at any time from the Billing
          page, and you keep Pro until the end of the period you paid for. Cancelling stops future charges but does
          not refund the current period.
        </p>
      </section>
      <section>
        <h2>AI output</h2>
        <p>
          {siteConfig.name} uses AI models to interpret your requests. Totals and counts are calculated by code from
          your data, and changes are shown in a preview that waits for your confirmation. The AI can still
          misunderstand a request, so review each answer and each preview before you rely on it or confirm it.
        </p>
      </section>
      <section>
        <h2>Free health check</h2>
        <p>
          The public health check is provided as is and is rate limited. Only upload files you are allowed to share
          with us. Files are processed in memory and not stored; see the privacy policy.
        </p>
      </section>
      <section>
        <h2>Availability</h2>
        <p>
          We work to keep {siteConfig.name} available and your data safe, but the service is provided as is, without
          warranties, and we cannot promise it will always be uninterrupted or error free. Keep a copy of important
          data by using Export.
        </p>
      </section>
      <section>
        <h2>Changes and termination</h2>
        <p>
          We may update these terms or the service. We may suspend accounts that break these terms. You can delete
          your account at any time from Settings.
        </p>
      </section>
      <section>
        <h2>Contact</h2>
        <p>
          Questions about these terms? Email{" "}
          <a className="text-foreground underline underline-offset-4" href={`mailto:${siteConfig.supportEmail}`}>
            {siteConfig.supportEmail}
          </a>
          .
        </p>
      </section>
    </LegalPage>
  );
}
