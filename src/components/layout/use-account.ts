"use client";

import { useEffect, useState } from "react";
import type { Plan } from "@/lib/plans";
import { createClient } from "@/lib/supabase/client";

/**
 * Who is looking at a public page. The marketing pages are the same HTML for everyone (served from
 * the CDN cache), so this is worked out in the browser: the session comes from the cookie with no
 * network call, and the plan is one small read of the person's own profile row.
 */
export type Account =
  | { status: "loading" }
  | { status: "visitor" }
  | { status: "user"; email: string; displayName: string | null; plan: Plan; trialEligible: boolean };

type ProfileRow = { display_name: string | null; plan: string | null; trial_used_at: string | null };

let cached: Account | null = null;
let inflight: Promise<Account> | null = null;
let watching = false;
const listeners = new Set<(account: Account) => void>();

async function fetchAccount(): Promise<Account> {
  try {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user || user.is_anonymous) return { status: "visitor" };
    const email = user.email ?? "";
    const { data: row, error } = await supabase
      .from("profiles")
      .select("display_name, plan, trial_used_at")
      .eq("id", user.id)
      .maybeSingle<ProfileRow>();
    const plan: Plan = row?.plan === "pro" ? "pro" : "free";
    // A trial is only offered when the profile could actually be read and shows none used yet.
    const trialEligible = plan === "free" && !error && row !== null && row?.trial_used_at === null;
    return { status: "user", email, displayName: row?.display_name ?? null, plan, trialEligible };
  } catch {
    return { status: "visitor" };
  }
}

function load(): Promise<Account> {
  if (cached) return Promise.resolve(cached);
  inflight ??= fetchAccount().then((account) => {
    cached = account;
    inflight = null;
    return account;
  });
  return inflight;
}

function watchSignIns() {
  if (watching) return;
  watching = true;
  createClient().auth.onAuthStateChange((event) => {
    if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
    cached = null;
    inflight = null;
    void load().then((account) => listeners.forEach((notify) => notify(account)));
  });
}

export function useAccount(): Account {
  const [account, setAccount] = useState<Account>({ status: "loading" });
  useEffect(() => {
    let alive = true;
    const notify = (next: Account) => {
      if (alive) setAccount(next);
    };
    listeners.add(notify);
    watchSignIns();
    void load().then(notify);
    return () => {
      alive = false;
      listeners.delete(notify);
    };
  }, []);
  return account;
}
