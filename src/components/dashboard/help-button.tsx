"use client";

import Link from "next/link";
import { CircleHelp } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

/** "?" icon in the top bar that opens the help center. */
export function HelpButton() {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            href={siteConfig.help.href}
            aria-label="Help center"
            data-slot="button"
            className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "max-lg:size-11")}
          />
        }
      >
        <CircleHelp aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent>Help center</TooltipContent>
    </Tooltip>
  );
}
