import type { Plan } from "@/lib/plans";

/** "1 of 1 spreadsheet on Free · Upgrade for up to 100" */
export function usageSentence(input: { used: number; limit: number; plan: Plan; proLimit: number }): string {
  const { used, limit, plan, proLimit } = input;
  const noun = limit === 1 ? "spreadsheet" : "spreadsheets";
  const planName = plan === "pro" ? "Pro" : "Free";
  const base = `${used.toLocaleString("en-US")} of ${limit.toLocaleString("en-US")} ${noun} on ${planName}`;
  return plan === "pro" ? base : `${base} · Upgrade for up to ${proLimit.toLocaleString("en-US")}.`;
}
