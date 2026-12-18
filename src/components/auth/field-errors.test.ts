import { describe, expect, it } from "vitest";
import { problemCountText, summarizeErrors } from "./field-errors";

describe("summarizeErrors", () => {
  it("orders errors like the form", () => {
    const errors = { password: "Too short", email: "Invalid" };
    expect(summarizeErrors(errors, ["fullName", "email", "password"])).toEqual([
      { id: "email", message: "Invalid" },
      { id: "password", message: "Too short" },
    ]);
  });
  it("keeps unknown keys last and skips empty messages", () => {
    expect(summarizeErrors({ form: "Oops", email: "", password: "Bad" }, ["email", "password"])).toEqual([
      { id: "password", message: "Bad" },
      { id: "form", message: "Oops" },
    ]);
  });
  it("returns nothing for no errors", () => {
    expect(summarizeErrors({}, ["email"])).toEqual([]);
  });
});

describe("problemCountText", () => {
  it("pluralises", () => {
    expect(problemCountText(1)).toBe("There is 1 problem with the form");
    expect(problemCountText(3)).toBe("There are 3 problems with the form");
  });
});
