import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Section heading in the pricing page's style. `title` is the point in one line; `tail` continues it in muted text
 * at the same size, so the message lands in a single read. `description` is an optional smaller line below.
 */
export function SectionHeading({
  eyebrow,
  title,
  tail,
  description,
  className,
  align = "center",
  id,
}: {
  eyebrow?: string;
  title: string;
  tail?: string;
  description?: ReactNode;
  className?: string;
  align?: "center" | "left";
  id?: string;
}) {
  return (
    <div className={cn("max-w-4xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow ? <p className="text-sm font-medium text-primary">{eyebrow}</p> : null}
      <h2
        id={id}
        className="mt-3 text-3xl leading-[1.15] font-semibold tracking-tight text-balance text-foreground sm:text-4xl"
      >
        {title}
        {tail ? <span className="text-muted-foreground"> {tail}</span> : null}
      </h2>
      {description ? (
        <p className="mx-auto mt-4 max-w-prose text-base text-pretty text-muted-foreground sm:text-lg">{description}</p>
      ) : null}
    </div>
  );
}
