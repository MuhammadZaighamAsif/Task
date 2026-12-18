import { siteConfig } from "@/config/site";
import type { Plan } from "@/lib/plans";

export type ChecklistItem = {
  id: "account" | "first-request" | "profile" | "upgrade";
  title: string;
  description: string;
  done: boolean;
  /** Optional steps never block the "all set" state. */
  optional: boolean;
  href: string;
  cta: string;
};

export type Checklist = { items: ChecklistItem[]; completed: number; total: number };

export function buildChecklist(input: { displayName: string | null; plan: Plan; hasUsage: boolean }): Checklist {
  const { primaryAction } = siteConfig;
  const items: ChecklistItem[] = [
    {
      id: "account",
      title: "Create your account",
      description: "You're signed in and ready to go.",
      done: true,
      optional: false,
      href: "/dashboard",
      cta: "View account",
    },
    {
      id: "first-request",
      title: primaryAction.label,
      description: primaryAction.description,
      done: input.hasUsage,
      optional: false,
      href: primaryAction.href,
      cta: primaryAction.label,
    },
    {
      id: "profile",
      title: "Add your name",
      description: "So your account and receipts show who you are.",
      done: Boolean(input.displayName?.trim()),
      optional: false,
      href: "/dashboard/settings",
      cta: "Open settings",
    },
    {
      id: "upgrade",
      title: "Upgrade to Pro",
      description: "Raise your daily limits and unlock every Pro feature.",
      done: input.plan === "pro",
      optional: true,
      href: "/pricing",
      cta: "See plans",
    },
  ];
  return { items, completed: items.filter((i) => i.done).length, total: items.length };
}

/** The first required step that is not done yet, or `undefined` when none are left. */
export function nextStep(checklist: Checklist): ChecklistItem | undefined {
  return checklist.items.find((item) => !item.done && !item.optional);
}

/** True when every required step is done (optional steps such as upgrading do not count). */
export function isAllSet(checklist: Checklist): boolean {
  return nextStep(checklist) === undefined;
}
