import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SectionHeading({
  eyebrow,
  title,
  description,
  className,
  align = "center",
  id,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  className?: string;
  align?: "center" | "left";
  id?: string;
}) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow ? (
        <p className="text-sm font-medium tracking-wide text-foreground/70 uppercase">{eyebrow}</p>
      ) : null}
      <h2
        id={id}
        className="mt-2 text-2xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl"
      >
        {title}
      </h2>
      {description ? (
        <p className="mx-auto mt-3 max-w-prose text-base text-pretty text-muted-foreground sm:mt-4 sm:text-lg">
          {description}
        </p>
      ) : null}
    </div>
  );
}
