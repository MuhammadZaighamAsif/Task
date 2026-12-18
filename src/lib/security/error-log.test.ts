import { describe, expect, it } from "vitest";
import { formatRequestError } from "./error-log";

const NOW = new Date("2026-12-18T10:00:00.000Z");

describe("formatRequestError", () => {
  it("logs route, method, digest and error name/message", () => {
    const error = Object.assign(new TypeError("boom"), { digest: "abc123" });
    const line = formatRequestError(
      error,
      { path: "/api/datasets/1", method: "POST" },
      { routePath: "/api/datasets/[id]", routeType: "route" },
      NOW,
    );
    expect(line).toEqual({
      level: "error",
      event: "request_error",
      time: "2026-12-18T10:00:00.000Z",
      method: "POST",
      path: "/api/datasets/1",
      routePath: "/api/datasets/[id]",
      routeType: "route",
      digest: "abc123",
      errorName: "TypeError",
      errorMessage: "boom",
    });
  });

  it("drops the query string and fragment from the path", () => {
    const line = formatRequestError(new Error("x"), { path: "/reset?token=secret&email=a@b.co#x", method: "GET" }, {}, NOW);
    expect(line.path).toBe("/reset");
    expect(JSON.stringify(line)).not.toContain("secret");
  });

  it("never includes headers, even if the request object has them", () => {
    const request = { path: "/p", method: "GET", headers: { cookie: "sb=secret" } };
    expect(JSON.stringify(formatRequestError(new Error("x"), request, {}, NOW))).not.toContain("secret");
  });

  it("handles non-Error values and a missing digest", () => {
    expect(formatRequestError("plain", { path: "/", method: "GET" }, {}, NOW)).toMatchObject({
      errorName: "string",
      errorMessage: "plain",
      digest: null,
      routePath: null,
    });
    expect(formatRequestError({ weird: true }, { path: "/", method: "GET" }, {}, NOW).errorMessage).toBe("Unknown error");
  });

  it("truncates very long messages", () => {
    const line = formatRequestError(new Error("x".repeat(1000)), { path: "/", method: "GET" }, {}, NOW);
    expect(line.errorMessage.length).toBeLessThan(310);
    expect(line.errorMessage.endsWith("…")).toBe(true);
  });

  it("produces a single line of JSON", () => {
    const line = formatRequestError(new Error("a\nb"), { path: "/", method: "GET" }, {}, NOW);
    expect(JSON.stringify(line)).not.toContain("\n");
  });
});
