import { describe, expect, it } from "vitest";
import { isSidebarShortcut } from "./sidebar-collapse";

const key = (over: Partial<Parameters<typeof isSidebarShortcut>[0]> = {}) => ({ key: "b", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, ...over });

describe("isSidebarShortcut", () => {
  it("is Ctrl+B or Cmd+B", () => {
    expect(isSidebarShortcut(key(), false)).toBe(true);
    expect(isSidebarShortcut(key({ ctrlKey: false, metaKey: true, key: "B" }), false)).toBe(true);
  });
  it("is not B alone, with other modifiers, or while typing", () => {
    expect(isSidebarShortcut(key({ ctrlKey: false }), false)).toBe(false);
    expect(isSidebarShortcut(key({ shiftKey: true }), false)).toBe(false);
    expect(isSidebarShortcut(key({ altKey: true }), false)).toBe(false);
    expect(isSidebarShortcut(key(), true)).toBe(false);
  });
});
