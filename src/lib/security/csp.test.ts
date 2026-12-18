import { describe, expect, it } from "vitest";
import { PLAUSIBLE_ORIGIN, buildCsp, cspHeaderName, generateNonce, isCspEnforced } from "./csp";

function directive(csp: string, name: string): string[] {
  const found = csp.split("; ").find((d) => d.startsWith(`${name} `) || d === name);
  return found ? found.split(" ").slice(1) : [];
}

describe("buildCsp", () => {
  const csp = buildCsp({ nonce: "abc123" });

  it("locks down the dangerous directives", () => {
    expect(directive(csp, "default-src")).toEqual(["'self'"]);
    expect(directive(csp, "object-src")).toEqual(["'none'"]);
    expect(directive(csp, "base-uri")).toEqual(["'self'"]);
    expect(directive(csp, "frame-ancestors")).toEqual(["'none'"]);
  });

  it("allows scripts by nonce with strict-dynamic and no eval in production", () => {
    const script = directive(csp, "script-src");
    expect(script).toContain("'nonce-abc123'");
    expect(script).toContain("'strict-dynamic'");
    expect(script).not.toContain("'unsafe-eval'");
    expect(script).not.toContain("'unsafe-inline'");
  });

  it("allows unsafe-eval and websockets only in development", () => {
    const dev = buildCsp({ nonce: "n", isDev: true });
    expect(directive(dev, "script-src")).toContain("'unsafe-eval'");
    expect(directive(dev, "connect-src")).toContain("ws:");
    expect(directive(csp, "connect-src")).not.toContain("ws:");
  });

  it("allows Supabase for connect and inline styles for styles only", () => {
    expect(directive(csp, "connect-src")).toEqual(expect.arrayContaining(["'self'", "https://*.supabase.co", "wss://*.supabase.co"]));
    expect(directive(csp, "style-src")).toContain("'unsafe-inline'");
    expect(directive(csp, "style-src").some((v) => v.startsWith("'nonce-"))).toBe(false);
  });

  it("allows data: images and Stripe form targets", () => {
    expect(directive(csp, "img-src")).toContain("data:");
    expect(directive(csp, "form-action")).toEqual(expect.arrayContaining(["'self'", "https://checkout.stripe.com", "https://billing.stripe.com"]));
  });

  it("adds Plausible only when a domain is configured", () => {
    expect(csp).not.toContain("plausible");
    const withPlausible = buildCsp({ nonce: "n", plausibleDomain: "example.com" });
    expect(directive(withPlausible, "script-src")).toContain(PLAUSIBLE_ORIGIN);
    expect(directive(withPlausible, "connect-src")).toContain(PLAUSIBLE_ORIGIN);
  });

  it("adds a custom Supabase domain but not a *.supabase.co one or garbage", () => {
    const custom = buildCsp({ nonce: "n", supabaseUrl: "https://db.example.com" });
    expect(directive(custom, "connect-src")).toEqual(expect.arrayContaining(["https://db.example.com", "wss://db.example.com"]));
    expect(directive(buildCsp({ nonce: "n", supabaseUrl: "https://abc.supabase.co" }), "connect-src")).toHaveLength(3);
    expect(directive(buildCsp({ nonce: "n", supabaseUrl: "not a url" }), "connect-src")).toHaveLength(3);
  });

  it("upgrades insecure requests only when asked", () => {
    expect(csp).not.toContain("upgrade-insecure-requests");
    expect(buildCsp({ nonce: "n", upgradeInsecureRequests: true })).toMatch(/; upgrade-insecure-requests$/);
  });
});

describe("generateNonce", () => {
  it("is base64, long enough and unique", () => {
    const a = generateNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(a.length).toBeGreaterThanOrEqual(22);
    expect(generateNonce()).not.toBe(a);
  });
});

describe("enforcement switch", () => {
  it("is report-only unless CSP_ENFORCE is exactly true", () => {
    expect(isCspEnforced(undefined)).toBe(false);
    expect(isCspEnforced("")).toBe(false);
    expect(isCspEnforced("1")).toBe(false);
    expect(isCspEnforced("true")).toBe(true);
    expect(isCspEnforced(" TRUE ")).toBe(true);
    expect(cspHeaderName(false)).toBe("Content-Security-Policy-Report-Only");
    expect(cspHeaderName(true)).toBe("Content-Security-Policy");
  });
});
