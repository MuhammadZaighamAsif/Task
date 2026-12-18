import { describe, expect, it } from "vitest";
import { PLAUSIBLE_ORIGIN, buildCsp, cspHeaderName, isCspEnforced } from "./csp";

function directive(csp: string, name: string): string[] {
  const found = csp.split("; ").find((d) => d.startsWith(`${name} `) || d === name);
  return found ? found.split(" ").slice(1) : [];
}

describe("buildCsp", () => {
  const csp = buildCsp({});

  it("locks down the dangerous directives", () => {
    expect(directive(csp, "default-src")).toEqual(["'self'"]);
    expect(directive(csp, "object-src")).toEqual(["'none'"]);
    expect(directive(csp, "base-uri")).toEqual(["'self'"]);
    expect(directive(csp, "frame-ancestors")).toEqual(["'none'"]);
  });

  it("allows only its own scripts plus inline bootstrap, and no eval in production", () => {
    const script = directive(csp, "script-src");
    expect(script).toEqual(["'self'", "'unsafe-inline'"]);
    expect(script).not.toContain("'unsafe-eval'");
  });

  it("allows unsafe-eval and websockets only in development", () => {
    const dev = buildCsp({ isDev: true });
    expect(directive(dev, "script-src")).toContain("'unsafe-eval'");
    expect(directive(dev, "connect-src")).toContain("ws:");
    expect(directive(csp, "connect-src")).not.toContain("ws:");
  });

  it("allows Supabase for connect and inline styles for styles only", () => {
    expect(directive(csp, "connect-src")).toEqual(expect.arrayContaining(["'self'", "https://*.supabase.co", "wss://*.supabase.co"]));
    expect(directive(csp, "style-src")).toContain("'unsafe-inline'");
  });

  it("allows data: images and Stripe form targets", () => {
    expect(directive(csp, "img-src")).toContain("data:");
    expect(directive(csp, "form-action")).toEqual(expect.arrayContaining(["'self'", "https://checkout.stripe.com", "https://billing.stripe.com"]));
  });

  it("adds Plausible only when a domain is configured", () => {
    expect(csp).not.toContain("plausible");
    const withPlausible = buildCsp({ plausibleDomain: "example.com" });
    expect(directive(withPlausible, "script-src")).toContain(PLAUSIBLE_ORIGIN);
    expect(directive(withPlausible, "connect-src")).toContain(PLAUSIBLE_ORIGIN);
  });

  it("adds a custom Supabase domain but not a *.supabase.co one or garbage", () => {
    const custom = buildCsp({ supabaseUrl: "https://db.example.com" });
    expect(directive(custom, "connect-src")).toEqual(expect.arrayContaining(["https://db.example.com", "wss://db.example.com"]));
    expect(directive(buildCsp({ supabaseUrl: "https://abc.supabase.co" }), "connect-src")).toHaveLength(3);
    expect(directive(buildCsp({ supabaseUrl: "not a url" }), "connect-src")).toHaveLength(3);
  });

  it("upgrades insecure requests only when asked", () => {
    expect(csp).not.toContain("upgrade-insecure-requests");
    expect(buildCsp({ upgradeInsecureRequests: true })).toMatch(/; upgrade-insecure-requests$/);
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
