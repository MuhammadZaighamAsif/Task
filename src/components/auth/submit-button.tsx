import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Full-width primary submit button with a spinner while pending. */
export function SubmitButton({
  loading,
  loadingText,
  children,
  disabled,
}: {
  loading: boolean;
  loadingText: string;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <Button type="submit" size="lg" disabled={loading || disabled} className="h-11 w-full text-base">
      {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
      {loading ? loadingText : children}
    </Button>
  );
}
