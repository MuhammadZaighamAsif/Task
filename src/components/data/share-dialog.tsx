"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Eye, Link2, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { disableShare, enableShare, errorMessage, fetchShare, type ShareStatus } from "./api";

/**
 * Turn a read-only public link on or off for one spreadsheet. Anyone with the link can look at the rows and
 * column names, nothing more: no editing, no history, no account details. Stopping the share kills the address.
 */
export function ShareDialog({ datasetId, open, onOpenChange }: { datasetId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [status, setStatus] = useState<ShareStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      try {
        const next = await fetchShare(datasetId);
        if (cancelled) return;
        setLoadError(null);
        setStatus(next);
      } catch (error) {
        if (!cancelled) setLoadError(errorMessage(error));
      }
    })();
    return () => {
      cancelled = true;
      setStatus(null);
      setLoadError(null);
      setCopied(false);
    };
  }, [open, datasetId]);

  const link = status?.shared ? `${window.location.origin}${status.path}` : "";

  async function change(action: () => Promise<ShareStatus>, done: string) {
    setBusy(true);
    try {
      setStatus(await action());
      setCopied(false);
      toast.success(done);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: select the text so Ctrl+C works.
      input.current?.select();
      toast.error("Couldn't copy. The link is selected, press Ctrl+C.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (busy ? undefined : onOpenChange(next))}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share this spreadsheet</DialogTitle>
          <DialogDescription>Anyone with the link can view this sheet. They can&apos;t edit it, and they don&apos;t need an account.</DialogDescription>
        </DialogHeader>

        {loadError ? (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {loadError}
          </p>
        ) : status === null ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground" role="status">
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            Checking…
          </div>
        ) : status.shared ? (
          <div className="flex flex-col gap-3">
            <div className="flex gap-2">
              <Input ref={input} readOnly value={link} aria-label="Share link" onFocus={(event) => event.currentTarget.select()} className="h-11 min-w-0 flex-1 sm:h-9" />
              <Button type="button" onClick={() => void copy()} className="h-11 gap-1.5 sm:h-9">
                {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
              <li className="flex gap-2">
                <Eye aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                They see the sheet&apos;s name, columns and every row, live. Later edits show up for them too.
              </li>
              <li className="flex gap-2">
                <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                Your email, history and other sheets stay private. Search engines are asked not to list it.
              </li>
            </ul>
          </div>
        ) : (
          <div className="flex gap-2 rounded-lg bg-muted/60 px-3 py-3 text-sm text-muted-foreground">
            <Link2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            Sharing is off. Make a link to send this sheet to a colleague, a client or a customer. Only people you give the link to can open it.
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy} className="h-11 sm:h-9">
            Close
          </Button>
          {status?.shared ? (
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() => void change(() => disableShare(datasetId), "Sharing stopped. The old link no longer works.")}
              className="h-11 sm:h-9"
            >
              {busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
              Stop sharing
            </Button>
          ) : status ? (
            <Button type="button" disabled={busy} onClick={() => void change(() => enableShare(datasetId), "Link created")} className="h-11 gap-1.5 sm:h-9">
              {busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Link2 aria-hidden="true" />}
              Create share link
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
