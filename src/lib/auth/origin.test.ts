import { describe, expect, it } from "vitest";
import { isSameOrigin } from "./origin";

const h = (o: Record<string, string>) => new Headers(o);

describe("isSameOrigin", () => {
  it("allows requests without an Origin header", () => {
    expect(isSameOrigin(h({ host: "app.test" }))).toBe(true);
  });
  it("allows a matching origin and rejects others", () => {
    expect(isSameOrigin(h({ origin: "https://app.test", host: "app.test" }))).toBe(true);
    expect(isSameOrigin(h({ origin: "https://evil.test", host: "app.test" }))).toBe(false);
    expect(isSameOrigin(h({ origin: "not a url", host: "app.test" }))).toBe(false);
  });
  it("prefers x-forwarded-host", () => {
    expect(isSameOrigin(h({ origin: "https://app.test", host: "internal:3000", "x-forwarded-host": "app.test" }))).toBe(true);
  });
});
