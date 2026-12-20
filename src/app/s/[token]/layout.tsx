import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NO_INDEX } from "@/lib/seo";

// A shared sheet is for the people who were given the link, so search engines stay out and the address
// is not passed on to other sites in the Referer header.
export const metadata: Metadata = { robots: NO_INDEX, referrer: "no-referrer" };

export default function SharedLayout({ children }: { children: ReactNode }) {
  return children;
}
