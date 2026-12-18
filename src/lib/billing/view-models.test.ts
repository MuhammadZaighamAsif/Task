import { describe, expect, it } from "vitest";
import {
  cardBrandLabel,
  describeSubscriptionStatus,
  invoiceStatusInfo,
  toInvoiceView,
  toPaymentMethodView,
  toReceiptView,
  toSubscriptionView,
} from "./view-models";

describe("describeSubscriptionStatus", () => {
  it("active with a renewal date", () => {
    const info = describeSubscriptionStatus({ status: "active", periodEndIso: "2027-03-04T00:00:00.000Z" });
    expect(info).toMatchObject({ label: "Active", tone: "success" });
    expect(info.detail).toContain("Mar 4, 2027");
  });

  it("scheduled cancellation shows the end date", () => {
    const info = describeSubscriptionStatus({
      status: "active",
      cancelAtPeriodEnd: true,
      periodEndIso: "2027-03-04T00:00:00.000Z",
    });
    expect(info.label).toBe("Cancels on Mar 4, 2027");
    expect(info.tone).toBe("warning");
  });

  it("prefers an explicit cancel_at date over the period end", () => {
    const info = describeSubscriptionStatus({
      status: "active",
      cancelAtIso: "2027-05-01T00:00:00.000Z",
      periodEndIso: "2027-03-04T00:00:00.000Z",
    });
    expect(info.label).toBe("Cancels on May 1, 2027");
  });

  it.each([
    ["past_due", "Past due", "danger"],
    ["unpaid", "Unpaid", "danger"],
    ["canceled", "Canceled", "neutral"],
    ["trialing", "Trial", "success"],
    ["incomplete", "Incomplete", "warning"],
    ["paused", "Paused", "neutral"],
    ["weird", "Unknown", "neutral"],
  ])("%s -> %s", (status, label, tone) => {
    expect(describeSubscriptionStatus({ status })).toMatchObject({ label, tone });
  });
});

describe("toSubscriptionView", () => {
  it("maps price, interval and renewal", () => {
    const view = toSubscriptionView({
      id: "sub_1",
      status: "active",
      cancel_at_period_end: false,
      items: {
        data: [
          {
            current_period_end: 1_800_000_000,
            price: { unit_amount: 6400, currency: "usd", recurring: { interval: "year" } },
          },
        ],
      },
    });
    expect(view.interval).toBe("year");
    expect(view.amountLabel).toBe("$64.00");
    expect(view.currentPeriodEnd).toBe(new Date(1_800_000_000 * 1000).toISOString());
    expect(view.statusInfo.label).toBe("Active");
    expect(view.cancelAtPeriodEnd).toBe(false);
  });

  it("handles missing items and unknown intervals", () => {
    const view = toSubscriptionView({
      id: "sub_2",
      status: "active",
      cancel_at_period_end: true,
      items: { data: [{ price: { unit_amount: null, currency: "usd", recurring: { interval: "week" } } }] },
    });
    expect(view.interval).toBeNull();
    expect(view.amountLabel).toBeNull();
    expect(view.currentPeriodEnd).toBeNull();
    expect(view.statusInfo.label).toBe("Cancels at period end");
  });
});

describe("cardBrandLabel / toPaymentMethodView", () => {
  it("labels brands", () => {
    expect(cardBrandLabel("visa")).toBe("Visa");
    expect(cardBrandLabel("american_express")).toBe("American Express");
    expect(cardBrandLabel("unknown")).toBe("Card");
    expect(cardBrandLabel(undefined)).toBe("Card");
    expect(cardBrandLabel("eftpos_au")).toBe("Eftpos au");
  });

  const now = new Date("2026-12-17T00:00:00Z");

  it("maps a card", () => {
    const view = toPaymentMethodView(
      { type: "card", card: { brand: "visa", last4: "4242", exp_month: 4, exp_year: 2030 } },
      now,
    );
    expect(view).toMatchObject({ brandLabel: "Visa", last4: "4242", expiry: "04 / 2030", expired: false });
  });

  it("flags expired cards but not the current expiry month", () => {
    const base = { brand: "visa", last4: "0002" };
    expect(toPaymentMethodView({ card: { ...base, exp_month: 11, exp_year: 2026 } }, now)?.expired).toBe(true);
    expect(toPaymentMethodView({ card: { ...base, exp_month: 12, exp_year: 2026 } }, now)?.expired).toBe(false);
  });

  it("returns null for non-card methods", () => {
    expect(toPaymentMethodView({ type: "sepa_debit" })).toBeNull();
    expect(toPaymentMethodView(null)).toBeNull();
  });
});

describe("invoices", () => {
  it("maps statuses", () => {
    expect(invoiceStatusInfo("paid")).toEqual({ label: "Paid", tone: "success" });
    expect(invoiceStatusInfo("open").tone).toBe("warning");
    expect(invoiceStatusInfo("uncollectible").tone).toBe("danger");
    expect(invoiceStatusInfo(null).label).toBe("Unknown");
  });

  it("maps an invoice to a view model", () => {
    const view = toInvoiceView({
      id: "in_1",
      number: "ABC-0001",
      created: 1_800_000_000,
      currency: "usd",
      total: 6400,
      status: "paid",
      description: null,
      hosted_invoice_url: "https://invoice.stripe.com/i/x",
      invoice_pdf: "http://insecure.example/pdf",
      lines: { data: [{ description: "1 x Pro (at $64.00 / year)" }] },
    });
    expect(view).toMatchObject({
      id: "in_1",
      amountLabel: "$64.00",
      statusLabel: "Paid",
      description: "1 x Pro (at $64.00 / year)",
      hostedUrl: "https://invoice.stripe.com/i/x",
      pdfUrl: null,
    });
    expect(view?.dateLabel).toBe("Jan 15, 2027");
  });

  it("falls back to the invoice number, then a generic label; skips invoices without id", () => {
    const base = { created: 1_800_000_000, currency: "usd", total: 0 };
    expect(toInvoiceView({ ...base, id: "in_2", number: "N-2" })?.description).toBe("Invoice N-2");
    expect(toInvoiceView({ ...base, id: "in_3" })?.description).toBe("Subscription");
    expect(toInvoiceView({ ...base, id: null })).toBeNull();
  });
});

describe("toReceiptView", () => {
  it("combines the session, subscription and invoice", () => {
    const receipt = toReceiptView(
      {
        amount_total: 800,
        currency: "usd",
        invoice: { hosted_invoice_url: "https://invoice.stripe.com/i/y", number: "R-1" },
        subscription: {
          id: "sub_1",
          status: "active",
          items: {
            data: [{ current_period_end: 1_800_000_000, price: { unit_amount: 800, currency: "usd", recurring: { interval: "month" } } }],
          },
        },
      },
      "Pro",
    );
    expect(receipt).toMatchObject({
      planName: "Pro",
      interval: "month",
      amountLabel: "$8.00",
      invoiceUrl: "https://invoice.stripe.com/i/y",
      invoiceNumber: "R-1",
    });
    expect(receipt.nextBilling).toBe(new Date(1_800_000_000 * 1000).toISOString());
  });

  it("tolerates unexpanded references", () => {
    const receipt = toReceiptView({ amount_total: null, currency: null, invoice: "in_1", subscription: "sub_1" }, "Pro");
    expect(receipt).toMatchObject({ amountLabel: null, interval: null, nextBilling: null, invoiceUrl: null });
  });
});

describe("trial status", () => {
  it("tells a card-free trial to add a card to keep Pro", () => {
    const info = describeSubscriptionStatus({
      status: "trialing",
      periodEndIso: "2027-03-04T00:00:00.000Z",
      hasPaymentMethod: false,
    });
    expect(info.detail).toBe("Trial ends on Mar 4, 2027; add a card to keep Pro.");
  });

  it("explains what happens when a card is already on the subscription", () => {
    const info = describeSubscriptionStatus({
      status: "trialing",
      periodEndIso: "2027-03-04T00:00:00.000Z",
      hasPaymentMethod: true,
    });
    expect(info.detail).toContain("Mar 4, 2027");
    expect(info.detail).toContain("card is then charged");
  });

  it("shows the trial end as the renewal date and flags a missing card", () => {
    const view = toSubscriptionView({
      id: "sub_t",
      status: "trialing",
      trial_end: 1_800_000_000,
      default_payment_method: null,
      items: { data: [{ current_period_end: 1_900_000_000, price: { unit_amount: 800, currency: "usd", recurring: { interval: "month" } } }] },
    });
    expect(view.trialing).toBe(true);
    expect(view.needsCard).toBe(true);
    expect(view.currentPeriodEnd).toBe(new Date(1_800_000_000 * 1000).toISOString());
    expect(view.statusInfo.label).toBe("Trial");
    expect(view.statusInfo.detail).toContain("add a card to keep Pro");
  });

  it("does not ask for a card once one is attached, and never flags paid subscriptions", () => {
    const withCard = toSubscriptionView({ id: "s", status: "trialing", trial_end: 1_800_000_000, default_payment_method: { id: "pm_1" } });
    expect(withCard.needsCard).toBe(false);
    const paid = toSubscriptionView({ id: "s", status: "active", default_payment_method: null });
    expect(paid.trialing).toBe(false);
    expect(paid.needsCard).toBe(false);
  });
});
