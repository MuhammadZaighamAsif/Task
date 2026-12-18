import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = { title: "Terms of service" };

// Placeholder terms for a demo product. Replace with reviewed terms before launch.
export default function TermsPage() {
  return (
    <LegalPage title="Terms of service" updated="December 2026">
      <section>
        <h2>Using {siteConfig.name}</h2>
        <p>
          By creating an account you agree to use {siteConfig.name} lawfully and not to abuse, overload or attempt
          to break the service. You are responsible for activity on your account.
        </p>
      </section>
      <section>
        <h2>Plans and billing</h2>
        <p>
          The Free plan is free forever within its daily limits. Pro is billed monthly or yearly in advance
          through Stripe and renews automatically until you cancel. You can cancel at any time from the Billing
          page; you keep Pro until the end of the period you paid for.
        </p>
      </section>
      <section>
        <h2>AI output</h2>
        <p>
          {siteConfig.name} uses AI models to generate content. Output can be inaccurate: review it before relying
          on it.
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
