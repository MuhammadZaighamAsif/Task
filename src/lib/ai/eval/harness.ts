import type { AiResult, AiTurn } from "@/lib/ai/gemini";
import {
  buildDataSystemPrompt,
  COPILOT_LIMITS,
  isComparePlan,
  resolveIntent,
  type AnyQuery,
  type ResolvedIntent,
  type ValidatedIntent,
} from "@/lib/ai/data-copilot";
import {
  buildCopiedRows,
  filterRows,
  runCompare,
  runQuery,
  validateCompare,
  validateCopy,
  validatePlan,
  validateQuery,
  type CompareSheet,
  type CopyRowsOutcome,
} from "@/lib/data/engine";
import type { ActionPlan, CopyRowsPlan, QueryResult } from "@/lib/data/types";
import { validateTabChange, type TabChange, type TabInfo } from "@/lib/data/workbook";
import { TODAY, type Sheet } from "./fixtures";

export type ChatMessage = { role: "user" | "assistant"; content: string };

/** What the scenario's last step produced, worked out the way the app works it out (the model never computes). */
export type Outcome = {
  resolved: ResolvedIntent;
  /** How many times the model was asked (2 means the first answer was refused and it got a second try). */
  calls: number;
  /** The answers to read-only questions, computed from the fixture rows. */
  questions: { query: AnyQuery; result: QueryResult }[];
  /** The one change that would be previewed, and how many rows (or cells) it would touch. */
  action: { plan: ActionPlan | CopyRowsPlan; affected: number; copy?: CopyRowsOutcome } | null;
  moreChanges: boolean;
  /** The change to the workbook's tabs that would be proposed. */
  tabChange: TabChange | null;
  /** Plain-text answer, when the model chose to explain instead of query or change. */
  answer: string | null;
};

/** How a scenario talks to a model: a scripted one in the always-on tests, the real one in the live evaluation. */
export type Ask = (input: { system: string; turns: AiTurn[] }) => Promise<AiResult>;

export type PipelineInput = {
  sheet: Sheet;
  /** Other sheets the person picked (or other tabs of the workbook). The model may compare with or copy from them. */
  others?: Sheet[];
  messages: ChatMessage[];
  ask: Ask;
  /** The tabs of the open workbook. Default: the sheet on its own, as for a spreadsheet with no other tabs. */
  tabs?: readonly TabInfo[];
};

/** The id of the open sheet when a scenario does not list tabs. */
export const OPEN_TAB_ID = "00000000-0000-4000-8000-0000000000aa";

/** A stable id per other sheet, in the shape the app uses, so the model can refer to it. */
export function otherId(index: number): string {
  return `00000000-0000-4000-8000-00000000000${index + 1}`;
}

/** The route's steps without the database: prompt, model, validation, then the numbers computed from the rows. */
export async function runPipeline(input: PipelineInput): Promise<Outcome> {
  const { sheet, messages } = input;
  const others = (input.others ?? []).map((other, i) => ({ id: otherId(i), ...other }));
  const compareSheets: CompareSheet[] = others.map((o) => ({ id: o.id, name: o.name, columns: o.columns }));

  // As in the route: the open sheet is the current tab; a sheet on its own is a workbook of one.
  const tabs: (TabInfo & { current?: boolean })[] = (input.tabs ?? [{ id: OPEN_TAB_ID, label: sheet.name, rowCount: sheet.rows.length }]).map((t) => ({ ...t, ...(t.id === (input.tabs?.[0]?.id ?? OPEN_TAB_ID) ? { current: true } : {}) }));
  const system = buildDataSystemPrompt({
    datasetName: sheet.name,
    columns: sheet.columns,
    rowCount: sheet.rows.length,
    sampleRows: sheet.rows.slice(0, COPILOT_LIMITS.sampleRows).map((r) => r.data),
    today: TODAY,
    otherSheets: others.map((o) => ({
      id: o.id,
      name: o.name,
      columns: o.columns,
      rowCount: o.rows.length,
      sampleRows: o.rows.slice(0, COPILOT_LIMITS.otherSampleRows).map((r) => r.data),
    })),
    tabs,
  });

  const turns: AiTurn[] = messages.map((m) => ({ role: m.role === "user" ? "user" : "model", text: m.content }));
  // What the answer may repeat: the user's words, plus facts the prompt gave the model (as the route does).
  const allowedText = [
    ...turns.filter((t) => t.role === "user").map((t) => t.text),
    sheet.name,
    String(sheet.rows.length),
    ...sheet.columns.map((c) => c.label),
    ...others.flatMap((o) => [o.name, String(o.rows.length), ...o.columns.map((c) => c.label)]),
  ].join("\n");

  let calls = 0;
  const resolved = await resolveIntent({
    turns,
    allowedText,
    ask: (attemptTurns) => {
      calls += 1;
      return input.ask({ system, turns: attemptTurns });
    },
    validateTab: (change) => validateTabChange(change, tabs),
    validateQuery: (plan) => validateQuery(plan, sheet.columns),
    validatePlan: (plan) => validatePlan(plan, sheet.columns),
    ...(compareSheets.length > 0
      ? {
          validateCompare: (plan: unknown) => validateCompare(plan, sheet.columns, compareSheets),
          validateCopy: (plan: unknown) => validateCopy(plan, sheet.columns, compareSheets),
        }
      : {}),
  });

  const outcome: Outcome = { resolved, calls, questions: [], action: null, moreChanges: false, tabChange: null, answer: null };
  if (!resolved.ok) return outcome;

  const compute = (query: AnyQuery): QueryResult => {
    if (isComparePlan(query)) {
      const other = others.find((o) => o.id === query.other.datasetId);
      if (!other) throw new Error(`The plan names a sheet that was not offered: ${query.other.datasetId}`);
      return runCompare(sheet.rows, sheet.columns, other.rows, { id: other.id, name: other.name, columns: other.columns }, query, sheet.name);
    }
    return runQuery(sheet.rows, sheet.columns, query);
  };

  const prepare = (plan: ActionPlan | CopyRowsPlan) => {
    if (plan.kind === "copy_rows") {
      const other = others.find((o) => o.id === plan.from.datasetId);
      if (!other) throw new Error(`The plan copies from a sheet that was not offered: ${plan.from.datasetId}`);
      const copy = buildCopiedRows(other.rows, { id: other.id, name: other.name, columns: other.columns }, sheet.columns, plan);
      return { plan, affected: copy.rows.length, copy };
    }
    const affected =
      plan.kind === "update" || plan.kind === "delete" ? filterRows(sheet.rows, plan.where, sheet.columns).length : plan.kind === "insert" ? plan.rows.length : 0;
    return { plan, affected };
  };

  const intent: ValidatedIntent = resolved.intent;
  switch (intent.type) {
    case "answer":
      outcome.answer = intent.text;
      break;
    case "query":
      outcome.questions = [{ query: intent.query, result: compute(intent.query) }];
      break;
    case "action":
      outcome.action = prepare(intent.plan);
      break;
    case "tab":
      outcome.tabChange = intent.change;
      break;
    case "multi":
      outcome.questions = intent.queries.map((q) => ({ query: q.query, result: compute(q.query) }));
      outcome.action = intent.action ? prepare(intent.action.plan) : null;
      outcome.moreChanges = intent.moreChanges;
      break;
  }
  return outcome;
}

/** A model that gives these replies in order (the last one repeats). */
export function scriptedModel(replies: readonly string[]): Ask {
  let next = 0;
  return async () => {
    const text = replies[Math.min(next, replies.length - 1)];
    next += 1;
    return { ok: true, text };
  };
}
