"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AuthNotice } from "@/components/auth/auth-notice";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type DeleteResponse = { ok: boolean; error?: string };

export function DeleteAccountCard({
  email,
  available,
  hasActiveSubscription,
}: {
  email: string;
  /** False when the server cannot delete accounts (service role not configured). */
  available: boolean;
  hasActiveSubscription: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const blocked = !available || hasActiveSubscription;
  const matches = typed.trim().toLowerCase() === email.toLowerCase();

  function onOpenChange(next: boolean) {
    if (pending) return;
    setOpen(next);
    if (!next) {
      setTyped("");
      setError(null);
    }
  }

  async function onConfirm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!matches || pending) return;
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmEmail: typed.trim() }),
      });
      const data = (await res.json().catch(() => null)) as DeleteResponse | null;
      if (!res.ok || !data?.ok) {
        setError(data?.error ?? "We couldn't delete your account. Please try again.");
        return;
      }
      toast.success("Your account has been deleted");
      setOpen(false);
      router.push("/");
      router.refresh();
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="ring-destructive/30">
      <CardHeader>
        <CardTitle className="text-destructive">Danger zone</CardTitle>
        <CardDescription>
          Permanently delete your account and all associated data. This can&apos;t be undone.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {hasActiveSubscription ? (
          <AuthNotice tone="info">
            You have an active Pro subscription. Cancel it in{" "}
            <Link href="/dashboard/billing" className="font-medium underline underline-offset-4">
              Billing
            </Link>{" "}
            before deleting your account.
          </AuthNotice>
        ) : !available ? (
          <AuthNotice tone="info">
            Self-service deletion isn&apos;t available right now. Contact support and we&apos;ll delete your account for
            you.
          </AuthNotice>
        ) : null}
        <Button
          type="button"
          variant="destructive"
          disabled={blocked}
          onClick={() => setOpen(true)}
        >
          Delete account
        </Button>
      </CardContent>

      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <form method="post" onSubmit={onConfirm} className="grid gap-4" aria-busy={pending}>
            <DialogHeader>
              <DialogTitle>Delete your account?</DialogTitle>
              <DialogDescription>
                This permanently deletes your account, profile and usage history. To confirm, type your email address{" "}
                <span className="font-medium text-foreground">{email}</span>.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="confirm-email">Your email</Label>
              <Input
                id="confirm-email"
                name="confirm-email"
                type="email"
                autoComplete="off"
                autoFocus
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                aria-describedby={error ? "confirm-email-error" : undefined}
                aria-invalid={error ? true : undefined}
                placeholder={email}
              />
              {error ? (
                <p id="confirm-email-error" role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={!matches || pending}>
                {pending ? "Deleting…" : "Delete account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
