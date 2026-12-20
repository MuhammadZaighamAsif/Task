"use client";

import { Notice } from "@/components/admin/parts";
import { Button } from "@/components/ui/button";

/** A failed read (database or Stripe) shows here instead of a blank page. No details are shown: they can contain customer data. */
export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4">
      <Notice tone="warn" title="The admin couldn't load this page">
        A data source didn&apos;t answer. Nothing was changed. Try again in a moment.
      </Notice>
      <Button type="button" variant="outline" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
