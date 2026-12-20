"use client";

import { useEffect, useState, type ReactNode } from "react";
import { prepareSignOut } from "./sign-out";

/**
 * A sign-out form that works without JavaScript (it is a plain POST) and, with it, clears the
 * browser's private data first and shows a "Signing out…" state while the request is on its way.
 * `children` receives that state so a button can disable itself and change its label.
 */
export function SignOutForm({
  children,
  className,
  hidden,
  formRef,
}: {
  children?: (pending: boolean) => ReactNode;
  className?: string;
  hidden?: boolean;
  formRef?: React.Ref<HTMLFormElement>;
}) {
  const [pending, setPending] = useState(false);
  // Coming back to this page from the browser's memory (Back button) must not leave it stuck on "Signing out…".
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) setPending(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);
  return (
    <form
      ref={formRef}
      action="/auth/signout"
      method="post"
      hidden={hidden}
      className={className}
      onSubmit={(event) => {
        // A second click while the first is still in flight must not post again.
        if (pending) {
          event.preventDefault();
          return;
        }
        setPending(true);
        prepareSignOut();
      }}
    >
      {children?.(pending)}
    </form>
  );
}
