import { describe, expect, it } from "vitest";
import { authHref, safeNextPath } from "./redirect";

describe("safeNextPath", () => {
  it("accepts relative paths with query strings", () => {
    expect(safeNextPath("/world/abc?demo=1")).toBe("/world/abc?demo=1");
    expect(safeNextPath("/dashboard")).toBe("/dashboard");
  });

  it("rejects absolute and protocol-relative URLs", () => {
    expect(safeNextPath("https://evil.example")).toBeNull();
    expect(safeNextPath("//evil.example")).toBeNull();
    expect(safeNextPath("/\\evil.example")).toBeNull();
    expect(safeNextPath("javascript:alert(1)")).toBeNull();
  });

  it("rejects control characters and empty values", () => {
    expect(safeNextPath("/ok\nSet-Cookie: x")).toBeNull();
    expect(safeNextPath("")).toBeNull();
    expect(safeNextPath(undefined)).toBeNull();
    expect(safeNextPath(null)).toBeNull();
  });

  it("uses the fallback and takes the first array value", () => {
    expect(safeNextPath("nope", "/dashboard")).toBe("/dashboard");
    expect(safeNextPath(["/a", "/b"])).toBe("/a");
  });
});

describe("authHref", () => {
  it("keeps next and upgrade params", () => {
    expect(authHref("/signup", { next: "/create", upgrade: true })).toBe("/signup?next=%2Fcreate&upgrade=1");
    expect(authHref("/login", {})).toBe("/login");
  });

  it("keeps plan and interval only together with a plan", () => {
    expect(authHref("/signup", { plan: "pro", interval: "year" })).toBe("/signup?plan=pro&interval=year");
    expect(authHref("/signup", { interval: "year" })).toBe("/signup");
  });
});
