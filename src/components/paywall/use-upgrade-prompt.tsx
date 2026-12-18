"use client";

import { useCallback, useMemo, useState } from "react";
import type { LimitReachedBody } from "@/lib/plans";
import { UpgradePrompt, type ProFeature } from "./upgrade-prompt";

type Reason = LimitReachedBody["limit"];

/**
 * Convenience wrapper around <UpgradePrompt />.
 *
 *   const { openFor, element } = useUpgradePrompt();
 *   // on an HTTP 402: openFor(body.limit, pathname)
 *   // from a Pro-only button: openFor("pro_feature", pathname, "fix_all")
 *   // in JSX:         {element}
 */
export function useUpgradePrompt(): {
  openFor: (reason: Reason, returnTo?: string, feature?: ProFeature) => void;
  element: React.ReactNode;
} {
  const [state, setState] = useState<{ open: boolean; reason: Reason; returnTo?: string; feature?: ProFeature }>({
    open: false,
    reason: "npc_message",
  });

  const openFor = useCallback((reason: Reason, returnTo?: string, feature?: ProFeature) => {
    setState({ open: true, reason, returnTo, feature });
  }, []);

  const onOpenChange = useCallback((open: boolean) => {
    // Keep reason and returnTo so the content doesn't change while the dialog animates out.
    setState((current) => ({ ...current, open }));
  }, []);

  const element = useMemo(
    () => (
      <UpgradePrompt
        open={state.open}
        onOpenChange={onOpenChange}
        reason={state.reason}
        feature={state.feature}
        returnTo={state.returnTo}
      />
    ),
    [state, onOpenChange],
  );

  return { openFor, element };
}
