"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, LayoutDashboard, LifeBuoy, LogOut, Rocket, Settings } from "lucide-react";
import { useTheme } from "next-themes";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { siteConfig } from "@/config/site";
import type { Plan } from "@/lib/plans";
import { THEME_OPTIONS } from "./theme-toggle";

function initialsOf(displayName: string | null, email: string): string {
  const source = (displayName?.trim() || email.split("@")[0] || "?").trim();
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  const letters =
    parts.length > 1 ? `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}` : source.slice(0, 2);
  return letters.toUpperCase() || "?";
}

// Menu rows get 44px targets on touch screens.
const ITEM = "max-lg:min-h-11";

/** Account menu: who you are, your plan, account links, theme and sign out. */
export function UserMenu({
  email,
  displayName,
  plan,
}: {
  email: string;
  displayName: string | null;
  plan: Plan;
}) {
  const { theme, setTheme } = useTheme();
  // The same menu serves the marketing header, where a way back into the app is needed.
  const inApp = usePathname().startsWith("/dashboard");
  const initials = initialsOf(displayName, email);
  const name = displayName?.trim() || email;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="size-9 rounded-full max-lg:size-11"
            aria-label={`Account menu for ${name}`}
          />
        }
      >
        <Avatar>
          <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">{initials}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center gap-3 px-2 py-2">
            <Avatar size="lg">
              <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">{initials}</AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-foreground">{name}</span>
              {displayName ? <span className="block truncate text-xs font-normal">{email}</span> : null}
              <Badge variant={plan === "pro" ? "default" : "secondary"} className="mt-1">
                {plan === "pro" ? "Pro plan" : "Free plan"}
              </Badge>
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {inApp ? null : (
          <DropdownMenuItem className={ITEM} render={<Link href="/dashboard" />}>
            <LayoutDashboard aria-hidden="true" />
            Dashboard
          </DropdownMenuItem>
        )}
        <DropdownMenuItem className={ITEM} render={<Link href="/dashboard/settings" />}>
          <Settings aria-hidden="true" />
          Settings
        </DropdownMenuItem>
        <DropdownMenuItem className={ITEM} render={<Link href="/dashboard/billing" />}>
          <CreditCard aria-hidden="true" />
          Billing
        </DropdownMenuItem>
        <DropdownMenuItem className={ITEM} render={<Link href={siteConfig.help.href} />}>
          <LifeBuoy aria-hidden="true" />
          Help center
        </DropdownMenuItem>
        {plan === "free" ? (
          <DropdownMenuItem className={`${ITEM} font-medium text-primary`} render={<Link href="/pricing" />}>
            <Rocket aria-hidden="true" />
            Upgrade to Pro
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={(value) => setTheme(String(value))}>
            {THEME_OPTIONS.map(({ value, label, Icon }) => (
              <DropdownMenuRadioItem key={value} value={value} className={ITEM}>
                <Icon aria-hidden="true" />
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <form action="/auth/signout" method="post">
          <DropdownMenuItem render={<button type="submit" className="w-full" />} nativeButton closeOnClick={false} className={ITEM}>
            <LogOut aria-hidden="true" />
            Sign out
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
