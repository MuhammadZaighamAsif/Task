"use client";

import Link from "next/link";
import { CreditCard, LayoutDashboard, LifeBuoy, Loader2, LogOut, Rocket, Settings, ShieldCheck } from "lucide-react";
import { useTheme } from "next-themes";
import { SignOutForm } from "@/components/auth/sign-out-form";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { siteConfig } from "@/config/site";
import type { Plan } from "@/lib/plans";
import { THEME_OPTIONS } from "./theme-toggle";

export function initialsOf(displayName: string | null, email: string): string {
  const source = (displayName?.trim() || email.split("@")[0] || "?").trim();
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  const letters = parts.length > 1 ? `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}` : source.slice(0, 2);
  return letters.toUpperCase() || "?";
}

/** What to call the person: their name, else their email. */
export function accountName(displayName: string | null, email: string): string {
  return displayName?.trim() || email;
}

/** The round initials badge used by every account control. */
export function AccountAvatar({ displayName, email, size }: { displayName: string | null; email: string; size?: "sm" | "lg" }) {
  return (
    <Avatar size={size}>
      <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">{initialsOf(displayName, email)}</AvatarFallback>
    </Avatar>
  );
}

// Menu rows get 44px targets on touch screens.
const ITEM = "max-lg:min-h-11";

/**
 * The inside of the account menu: who you are, your plan, account links, theme and sign out. It is
 * shared by the avatar in the top bar and the account row at the bottom of the sidebar.
 */
export function AccountMenuItems({
  email,
  displayName,
  plan,
  inApp,
  isAdmin = false,
}: {
  email: string;
  displayName: string | null;
  plan: Plan;
  /** Already inside the dashboard, so a "Dashboard" link would be pointless. */
  inApp: boolean;
  /** Only a hint to show the link. The admin pages check the allowlist on the server themselves. */
  isAdmin?: boolean;
}) {
  const { theme, setTheme } = useTheme();
  const name = accountName(displayName, email);

  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel className="flex items-center gap-3 px-2 py-2">
          <AccountAvatar displayName={displayName} email={email} size="lg" />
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
      {isAdmin ? (
        <DropdownMenuItem className={ITEM} render={<Link href="/admin" />}>
          <ShieldCheck aria-hidden="true" />
          Admin
        </DropdownMenuItem>
      ) : null}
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
      <SignOutForm>
        {(pending) => (
          <DropdownMenuItem
            render={<button type="submit" className="w-full" disabled={pending} />}
            nativeButton
            closeOnClick={false}
            className={ITEM}
          >
            {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <LogOut aria-hidden="true" />}
            {pending ? "Signing out…" : "Sign out"}
          </DropdownMenuItem>
        )}
      </SignOutForm>
    </>
  );
}
