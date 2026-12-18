import { describe, expect, it } from "vitest";
import {
  ASSISTANT_LIMITS,
  assistantErrorMessage,
  buildSystemPrompt,
  buildTurns,
  createChatRequestSchema,
  formatAssistantText,
  parseInline,
  type ChatTurn,
} from "./assistant";

const schema = createChatRequestSchema();
const user = (content: string): ChatTurn => ({ role: "user", content });
const bot = (content: string): ChatTurn => ({ role: "assistant", content });

describe("createChatRequestSchema", () => {
  it("accepts a conversation that ends with a user message", () => {
    const result = schema.safeParse({ messages: [user("Hi"), bot("Hello!"), user("Help me")] });
    expect(result.success).toBe(true);
  });

  it("trims content", () => {
    const result = schema.safeParse({ messages: [user("  Hi  ")] });
    expect(result.success && result.data.messages[0].content).toBe("Hi");
  });

  it("rejects empty, whitespace-only and oversized content", () => {
    expect(schema.safeParse({ messages: [user("")] }).success).toBe(false);
    expect(schema.safeParse({ messages: [user("   ")] }).success).toBe(false);
    expect(schema.safeParse({ messages: [user("x".repeat(ASSISTANT_LIMITS.maxContentLength))] }).success).toBe(true);
    expect(schema.safeParse({ messages: [user("x".repeat(ASSISTANT_LIMITS.maxContentLength + 1))] }).success).toBe(false);
  });

  it("enforces 1 to 20 messages", () => {
    expect(schema.safeParse({ messages: [] }).success).toBe(false);
    const twenty = Array.from({ length: 20 }, (_, i) => (i % 2 === 0 ? user("q") : bot("a")));
    twenty[19] = user("last");
    expect(schema.safeParse({ messages: twenty }).success).toBe(true);
    expect(schema.safeParse({ messages: [...twenty.slice(1), bot("a"), user("again")] }).success).toBe(false);
  });

  it("requires the last message to be from the user", () => {
    expect(schema.safeParse({ messages: [user("Hi"), bot("Hello")] }).success).toBe(false);
  });

  it("rejects unknown roles and missing fields", () => {
    expect(schema.safeParse({ messages: [{ role: "system", content: "x" }] }).success).toBe(false);
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ messages: [{ role: "user" }] }).success).toBe(false);
  });
});

describe("buildSystemPrompt", () => {
  it("asks for plain, honest, safe answers", () => {
    const prompt = buildSystemPrompt();
    expect(prompt).toMatch(/plain/i);
    expect(prompt).toMatch(/not sure/i);
    expect(prompt).toMatch(/decline/i);
    expect(prompt).toMatch(/HTML/);
  });
});

describe("buildTurns", () => {
  it("maps assistant to model", () => {
    expect(buildTurns([user("a"), bot("b"), user("c")])).toEqual([
      { role: "user", text: "a" },
      { role: "model", text: "b" },
      { role: "user", text: "c" },
    ]);
  });

  it("keeps only the last 12 messages", () => {
    const many = Array.from({ length: 19 }, (_, i) => (i % 2 === 0 ? user(`u${i}`) : bot(`a${i}`)));
    const turns = buildTurns(many);
    expect(turns).toHaveLength(11); // 12th-from-last is a model turn and is dropped
    expect(turns[0].role).toBe("user");
    expect(turns[turns.length - 1].text).toBe("u18");
  });

  it("never starts with a model turn", () => {
    const turns = buildTurns([bot("hello"), user("hi")]);
    expect(turns).toEqual([{ role: "user", text: "hi" }]);
    expect(buildTurns([bot("only")])).toEqual([]);
  });
});

describe("assistantErrorMessage", () => {
  it("maps every kind to a friendly sentence without technical detail", () => {
    for (const kind of ["quota", "overloaded", "model", "timeout", "safety", "other"] as const) {
      const message = assistantErrorMessage(kind);
      expect(message.length).toBeGreaterThan(20);
      expect(message).not.toMatch(/gemini|api|429|503|quota|token/i);
    }
  });

  it("distinguishes busy, timeout and safety", () => {
    expect(assistantErrorMessage("overloaded")).toMatch(/busy/i);
    expect(assistantErrorMessage("quota")).toBe(assistantErrorMessage("overloaded"));
    expect(assistantErrorMessage("timeout")).toMatch(/longer than expected/i);
    expect(assistantErrorMessage("safety")).toMatch(/can't help/i);
  });
});

describe("formatAssistantText", () => {
  it("splits paragraphs on blank lines", () => {
    expect(formatAssistantText("One.\n\nTwo.\n\n\nThree.")).toEqual([
      { type: "paragraph", text: "One." },
      { type: "paragraph", text: "Two." },
      { type: "paragraph", text: "Three." },
    ]);
  });

  it("keeps single line breaks inside a paragraph", () => {
    expect(formatAssistantText("Line one\nLine two")).toEqual([{ type: "paragraph", text: "Line one\nLine two" }]);
  });

  it("turns bullets into a list, with - * and bullet characters", () => {
    expect(formatAssistantText("Ideas:\n- a\n* b\n• c")).toEqual([
      { type: "paragraph", text: "Ideas:" },
      { type: "list", ordered: false, items: ["a", "b", "c"] },
    ]);
  });

  it("turns numbered lines into an ordered list", () => {
    expect(formatAssistantText("1. First\n2. Second\n3) Third")).toEqual([
      { type: "list", ordered: true, items: ["First", "Second", "Third"] },
    ]);
  });

  it("starts a new list when the list type changes", () => {
    expect(formatAssistantText("- a\n1. b")).toEqual([
      { type: "list", ordered: false, items: ["a"] },
      { type: "list", ordered: true, items: ["b"] },
    ]);
  });

  it("joins indented continuation lines to the previous item", () => {
    expect(formatAssistantText("- first\n  more of first\n- second")).toEqual([
      { type: "list", ordered: false, items: ["first more of first", "second"] },
    ]);
  });

  it("does not mistake bold text for a bullet", () => {
    expect(formatAssistantText("**Note** this")).toEqual([{ type: "paragraph", text: "**Note** this" }]);
  });

  it("handles headings and fenced code", () => {
    expect(formatAssistantText("## Title\nBody\n```js\nconst a = 1;\n```")).toEqual([
      { type: "heading", text: "Title" },
      { type: "paragraph", text: "Body" },
      { type: "code", text: "const a = 1;" },
    ]);
  });

  it("returns HTML as plain data and normalises CRLF", () => {
    expect(formatAssistantText("<script>alert(1)</script>\r\n\r\nok")).toEqual([
      { type: "paragraph", text: "<script>alert(1)</script>" },
      { type: "paragraph", text: "ok" },
    ]);
  });

  it("returns nothing for blank input", () => {
    expect(formatAssistantText("  \n\n ")).toEqual([]);
  });
});

describe("parseInline", () => {
  it("splits bold and code runs", () => {
    expect(parseInline("Use **bold** and `code` here")).toEqual([
      { type: "text", text: "Use " },
      { type: "bold", text: "bold" },
      { type: "text", text: " and " },
      { type: "code", text: "code" },
      { type: "text", text: " here" },
    ]);
  });

  it("leaves unmatched markers as text", () => {
    expect(parseInline("2 * 3 ** 4 and `open")).toEqual([{ type: "text", text: "2 * 3 ** 4 and `open" }]);
  });
});
