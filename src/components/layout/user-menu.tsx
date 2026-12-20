"use client";

import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Plan } from "@/lib/plans";
import { AccountAvatar, AccountMenuItems, accountName } from "./account-menu";

/** Account menu behind the avatar button: in the dashboard's top bar and the marketing header. */
export function UserMenu({
  email,
  displayName,
  plan,
  className,
  isAdmin,
}: {
  email: string;
  displayName: string | null;
  plan: Plan;
  className?: string;
  isAdmin?: boolean;
}) {
  // The same menu serves the marketing header, where a way back into the app is needed.
  const inApp = usePathname().startsWith("/dashboard");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className={`size-9 rounded-full max-lg:size-11 ${className ?? ""}`}
            aria-label={`Account menu for ${accountName(displayName, email)}`}
          />
        }
      >
        <AccountAvatar displayName={displayName} email={email} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <AccountMenuItems email={email} displayName={displayName} plan={plan} inApp={inApp} isAdmin={isAdmin} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
