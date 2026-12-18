"use client";

import { useId, useState } from "react";
import { Eye, EyeOff, TriangleAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Password field with a show/hide toggle and a Caps Lock warning. Accepts all
 * <input> props. The warning is plain text with an icon, so it does not rely on
 * colour, and sits in a polite live region.
 */
export function PasswordInput({
  className,
  onKeyDown,
  onKeyUp,
  onBlur,
  ...props
}: Omit<React.ComponentProps<"input">, "type">) {
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const capsId = useId();

  const describedBy = [props["aria-describedby"], capsLock ? capsId : undefined].filter(Boolean).join(" ") || undefined;

  return (
    <div>
      <div className="relative">
        <Input
          {...props}
          aria-describedby={describedBy}
          type={visible ? "text" : "password"}
          className={cn("h-11 pr-12", className)}
          onKeyDown={(e) => {
            setCapsLock(e.getModifierState("CapsLock"));
            onKeyDown?.(e);
          }}
          onKeyUp={(e) => {
            setCapsLock(e.getModifierState("CapsLock"));
            onKeyUp?.(e);
          }}
          onBlur={(e) => {
            setCapsLock(false);
            onBlur?.(e);
          }}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          {visible ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
        </button>
      </div>
      <p id={capsId} aria-live="polite" className={cn("flex items-center gap-1.5 text-sm font-medium text-foreground", capsLock && "mt-2")}>
        {capsLock ? (
          <>
            <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
            Caps Lock is on
          </>
        ) : null}
      </p>
    </div>
  );
}
