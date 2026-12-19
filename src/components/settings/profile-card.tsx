"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { FormField, fieldAria } from "@/components/auth/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { displayNameSchema } from "@/lib/auth/schemas";
import { updateDisplayName } from "@/app/dashboard/settings/actions";

export function ProfileCard({
  email,
  displayName,
  createdAt,
}: {
  email: string;
  displayName: string | null;
  /** Pre-formatted on the server to avoid hydration mismatches. */
  createdAt: string;
}) {
  const [saved, setSaved] = useState(displayName ?? "");
  const [name, setName] = useState(displayName ?? "");
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  const dirty = name.trim() !== saved;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = displayNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    startTransition(async () => {
      const result = await updateDisplayName(parsed.data);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(result.displayName ?? "");
      setName(result.displayName ?? "");
      toast.success("Profile updated");
    });
  }

  return (
    <Card>
      <form method="post" onSubmit={onSubmit} noValidate aria-busy={pending}>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>How you appear across the app.</CardDescription>
        </CardHeader>
        <CardContent className="mt-4 space-y-4">
          <FormField id="displayName" label="Display name" error={error}>
            <Input
              id="displayName"
              name="name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              className="h-9 max-w-md"
              {...fieldAria("displayName", error)}
            />
          </FormField>
          <FormField id="email" label="Email" hint="Your email is used to sign in and can't be changed here.">
            <Input id="email" value={email} readOnly disabled autoComplete="email" className="h-9 max-w-md" aria-describedby="email-hint" />
          </FormField>
          <p className="text-sm text-muted-foreground">
            Member since <span className="text-foreground">{createdAt}</span>
          </p>
        </CardContent>
        <CardFooter className="mt-4 justify-end">
          <Button type="submit" disabled={pending || !dirty} className="max-sm:h-11">
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
