"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BAD_LINK_MESSAGE, parseGoogleSheetsUrl } from "@/lib/data/google-sheets";

/** Paste a link to a Google Sheet that anyone with the link can view. */
export function GoogleSheetsDialog({
  open,
  onOpenChange,
  onImport,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Resolves with an error message to show, or null when the dialog should close. */
  onImport: (url: string) => Promise<string | null>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>{open ? <LinkForm onClose={() => onOpenChange(false)} onImport={onImport} /> : null}</DialogContent>
    </Dialog>
  );
}

function LinkForm({ onClose, onImport }: { onClose: () => void; onImport: (url: string) => Promise<string | null> }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const text = url.trim();
    if (!text) {
      setError("Paste the link to your Google Sheet.");
      return;
    }
    // The server checks again; this just saves a round trip for an obvious mistake.
    if (!parseGoogleSheetsUrl(text)) {
      setError(BAD_LINK_MESSAGE);
      return;
    }
    setBusy(true);
    setError(null);
    const problem = await onImport(text);
    if (problem) {
      setError(problem);
      setBusy(false);
      return;
    }
    onClose();
  }

  return (
    <form method="post" onSubmit={submit} noValidate className="grid gap-4">
      <DialogHeader className="pr-8">
        <DialogTitle>Import from Google Sheets</DialogTitle>
        <DialogDescription>
          In Google Sheets, choose Share, set General access to &ldquo;Anyone with the link&rdquo; as Viewer, then copy the link and paste it here. We read a copy once and
          never change your sheet.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="google-sheet-link">Link to your sheet</Label>
        <Input
          id="google-sheet-link"
          type="url"
          inputMode="url"
          autoComplete="off"
          autoFocus
          placeholder="https://docs.google.com/spreadsheets/d/…"
          value={url}
          disabled={busy}
          onChange={(event) => setUrl(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "google-sheet-error" : "google-sheet-hint"}
          className="h-11 sm:h-9"
        />
        {error ? (
          <p id="google-sheet-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : (
          <p id="google-sheet-hint" className="text-xs text-muted-foreground">
            To import a particular tab, open that tab first so its address ends in #gid=…
          </p>
        )}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={busy} className="h-11 sm:h-9">
          Cancel
        </Button>
        <Button type="submit" disabled={busy} className="h-11 sm:h-9">
          {busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
          {busy ? "Importing…" : "Import sheet"}
        </Button>
      </DialogFooter>
    </form>
  );
}
