import { describe, expect, it } from "vitest";
import { SIGNED_OUT_PARAM, clearPrivateSessionData, signInAgainHref, signedOutRedirect } from "./sign-out";

function fakeStorage(entries: Record<string, string>) {
  const data = new Map(Object.entries(entries));
  return {
    data,
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    removeItem: (key: string) => void data.delete(key),
  };
}

describe("signedOutRedirect", () => {
  it("goes to the home page with a notice flag, on the same origin", () => {
    const url = signedOutRedirect("https://app.example.com/auth/signout");
    expect(url.origin).toBe("https://app.example.com");
    expect(url.pathname).toBe("/");
    expect(url.searchParams.get(SIGNED_OUT_PARAM)).toBe("1");
  });
});

describe("clearPrivateSessionData", () => {
  it("removes every assistant conversation key and nothing else", () => {
    const storage = fakeStorage({
      "copilot:conversation:v1:u1:general": "[]",
      "copilot:conversation:v1:u1:abc": "[]",
      "copilot:thread:v1:u1:abc": "t1",
      "sheetpilot:fullscreen": "1",
      other: "x",
    });
    expect(clearPrivateSessionData(storage)).toBe(3);
    expect([...storage.data.keys()].sort()).toEqual(["other", "sheetpilot:fullscreen"]);
  });

  it("returns 0 when storage is blocked", () => {
    const blocked = {
      get length(): number {
        throw new Error("blocked");
      },
      key: () => null,
      removeItem: () => undefined,
    };
    expect(clearPrivateSessionData(blocked)).toBe(0);
  });
});

describe("signInAgainHref", () => {
  it("keeps the dashboard page you were on", () => {
    expect(signInAgainHref("/dashboard/data/orders", "?tab=2")).toBe("/login?next=%2Fdashboard%2Fdata%2Forders%3Ftab%3D2");
  });
  it("sends everything else to plain sign in", () => {
    expect(signInAgainHref("/pricing")).toBe("/login");
    expect(signInAgainHref("//evil.com")).toBe("/login");
  });
});
