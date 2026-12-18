import "server-only";

import { redirect } from "next/navigation";
import { getViewer, type Viewer } from "@/lib/entitlements";

/** The current viewer, treating an unreachable auth backend as signed out. */
export async function getViewerSafe(): Promise<Viewer | null> {
  try {
    return await getViewer();
  } catch {
    return null;
  }
}

/** Send signed-in (non-guest) visitors away from sign-in / sign-up pages. */
export async function redirectIfSignedIn(destination: string): Promise<Viewer | null> {
  const viewer = await getViewerSafe();
  if (viewer && !viewer.isGuest) redirect(destination);
  return viewer;
}
