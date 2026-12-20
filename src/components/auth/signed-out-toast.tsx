"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { SIGNED_OUT_PARAM } from "@/lib/auth/sign-out";

/** After signing out the person lands on the home page with a flag; say it worked, then tidy the address. */
export function SignedOutToast() {
  const params = useSearchParams();
  const pathname = usePathname();
  const flagged = params.get(SIGNED_OUT_PARAM) === "1";

  useEffect(() => {
    if (!flagged) return;
    // A fixed id keeps development's double effect run from showing it twice.
    toast.success("You've been signed out", { id: "signed-out" });
    const rest = new URLSearchParams(window.location.search);
    rest.delete(SIGNED_OUT_PARAM);
    const query = rest.toString();
    window.history.replaceState(window.history.state, "", `${pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }, [flagged, pathname]);

  return null;
}
