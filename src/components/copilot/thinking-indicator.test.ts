import { describe, expect, it } from "vitest";
import { stepAt } from "./thinking-indicator";

const steps = [
  { from: 0, text: "a" },
  { from: 2, text: "b" },
  { from: 6, text: "c" },
];

describe("stepAt", () => {
  it("moves through the steps as time passes and stays on the last one", () => {
    expect([0, 1, 2, 5, 6, 40].map((s) => stepAt(steps, s))).toEqual([0, 0, 1, 1, 2, 2]);
  });
  it("is the only step when there is one", () => {
    expect(stepAt([{ from: 0, text: "x" }], 30)).toBe(0);
  });
});
