"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { prepareSignOut } from "@/components/auth/sign-out";
import { SignOutForm } from "@/components/auth/sign-out-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";

export function SessionsCard() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOutEverywhere() {
    setPending(true);
    try {
      const { error } = await createClient().auth.signOut({ scope: "global" });
      if (error) {
        toast.error("We couldn't sign you out of all devices. Please try again.");
        return;
      }
      // Same housekeeping as a normal sign out: wipe this browser's private data and tell other tabs.
      prepareSignOut();
      toast.success("Signed out of all devices");
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sessions</CardTitle>
        <CardDescription>Sign out of this browser only, or end every session on every device.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 sm:flex-row">
        <SignOutForm>
          {(signingOut) => (
            <Button type="submit" variant="outline" className="w-full sm:w-auto" disabled={signingOut}>
              {signingOut ? "Signing out…" : "Sign out"}
            </Button>
          )}
        </SignOutForm>
        <Button type="button" variant="outline" onClick={signOutEverywhere} disabled={pending}>
          {pending ? "Signing out…" : "Sign out of all devices"}
        </Button>
      </CardContent>
    </Card>
  );
}
