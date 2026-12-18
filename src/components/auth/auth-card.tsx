import type { ReactNode } from "react";

/** Heading block + body + footer line used by every auth page. */
export function AuthCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="w-full max-w-sm">
      <div className="mb-8 space-y-2.5">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">{title}</h1>
        {description ? <p className="text-base text-muted-foreground">{description}</p> : null}
      </div>
      {children}
      {footer ? <div className="mt-8 text-center text-base text-muted-foreground [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center sm:text-sm">
          {footer}
        </div> : null}
    </div>
  );
}
