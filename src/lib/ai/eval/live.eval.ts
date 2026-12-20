/**
 * Runs every scenario against the real model and reports how many it got right.
 *
 *   npm run eval:ai
 *
 * It spends a few dozen Gemini requests of the key in .env.local, so it only runs when asked for. Use it before
 * changing the assistant's prompt or switching model, and again after. The data is made up (see fixtures.ts).
 *
 * Settings (all optional):  AI_EVAL_RUNS=3  tries each scenario three times; it passes when most tries do.
 *                           AI_EVAL_MIN=0.9 fraction of scenarios that must pass (default 0.85).
 *                           AI_EVAL_ONLY=rename  only scenarios whose id or title contains this text.
 *                           AI_EVAL_THINKING=0   thinking budget in tokens (default: the model's own).
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generate } from "@/lib/ai/gemini";
import { runPipeline, type Ask } from "./harness";
import { SCENARIOS } from "./scenarios";

function loadEnvFile() {
  if (process.env.GEMINI_API_KEY) return;
  for (const file of [".env.local", ".env"]) {
    if (!existsSync(file)) continue;
    try {
      process.loadEnvFile(file);
    } catch {
      // Unreadable: the check below says the key is missing.
    }
    if (process.env.GEMINI_API_KEY) return;
  }
}

const thinking = process.env.AI_EVAL_THINKING === undefined || process.env.AI_EVAL_THINKING === "" ? undefined : Number(process.env.AI_EVAL_THINKING);

const liveAsk: Ask = ({ system, turns }) =>
  generate({
    system,
    turns,
    json: true,
    temperature: 0.2,
    maxOutputTokens: 1800,
    timeoutMs: 45_000,
    ...(thinking !== undefined && Number.isFinite(thinking) ? { thinkingBudget: thinking } : {}),
  });

type Row = { id: string; group: string; title: string; passed: number; runs: number; why: string };

describe("assistant evaluation against the real model", () => {
  it("scores the scenarios", async () => {
    loadEnvFile();
    expect(process.env.GEMINI_API_KEY, "GEMINI_API_KEY is not set (put it in .env.local)").toBeTruthy();

    const runs = Math.max(1, Number(process.env.AI_EVAL_RUNS ?? 1));
    const minimum = Number(process.env.AI_EVAL_MIN ?? 0.85);
    const only = (process.env.AI_EVAL_ONLY ?? "").toLowerCase();
    const chosen = SCENARIOS.filter((s) => !only || s.id.includes(only) || s.title.toLowerCase().includes(only));
    expect(chosen.length, "No scenario matches AI_EVAL_ONLY").toBeGreaterThan(0);

    const rows: Row[] = [];
    for (const scenario of chosen) {
      let passed = 0;
      let why = "";
      for (let i = 0; i < runs; i += 1) {
        try {
          const outcome = await runPipeline({ sheet: scenario.sheet, others: scenario.others, tabs: scenario.tabs, messages: scenario.messages, ask: liveAsk });
          const problem = scenario.check(outcome);
          if (problem === null) passed += 1;
          else why = problem;
        } catch (error) {
          why = error instanceof Error ? error.message : String(error);
        }
      }
      rows.push({ id: scenario.id, group: scenario.group, title: scenario.title, passed, runs, why: passed * 2 > runs ? "" : why });
    }

    const good = rows.filter((r) => r.passed * 2 > r.runs);
    const score = good.length / rows.length;
    const lines = [
      `# Assistant evaluation: ${good.length} of ${rows.length} scenarios passed (${Math.round(score * 100)}%)`,
      `Model chain: ${process.env.GEMINI_MODEL ?? "default"} · tries per scenario: ${runs} · ${new Date().toISOString()}`,
      "",
      "| Result | Group | Scenario | Tries passed | What went wrong |",
      "|---|---|---|---|---|",
      ...rows.map((r) => `| ${r.passed * 2 > r.runs ? "pass" : "FAIL"} | ${r.group} | ${r.title.replace(/\|/g, "/")} | ${r.passed}/${r.runs} | ${r.why.replace(/\|/g, "/")} |`),
    ];
    mkdirSync("test-results", { recursive: true });
    writeFileSync("test-results/ai-eval-latest.md", `${lines.join("\n")}\n`);
    console.log(`\n${lines.join("\n")}\n`);

    expect(score, `Only ${good.length} of ${rows.length} scenarios passed; see test-results/ai-eval-latest.md`).toBeGreaterThanOrEqual(minimum);
  }, 900_000);
});
