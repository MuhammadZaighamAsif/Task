"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteDataset, errorMessage, updateDataset } from "./api";
import { pluralize } from "./format";

/** The spreadsheet behind a tab, as the dialogs need to know it. */
export type TabTarget = { id: string; label: string; rowCount: number };

export function RenameTabDialog({
  tab,
  onOpenChange,
  onRenamed,
}: {
  tab: TabTarget | null;
  onOpenChange: (open: boolean) => void;
  onRenamed: (id: string, name: string) => void;
}) {
  return (
    <Dialog open={tab !== null} onOpenChange={onOpenChange}>
      <DialogContent>{tab ? <RenameForm key={tab.id} tab={tab} onClose={() => onOpenChange(false)} onRenamed={onRenamed} /> : null}</DialogContent>
    </Dialog>
  );
}

function RenameForm({ tab, onClose, onRenamed }: { tab: TabTarget; onClose: () => void; onRenamed: (id: string, name: string) => void }) {
  const [name, setName] = useState(tab.label);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!trimmed) {
      setError("Give the tab a name.");
      return;
    }
    if (trimmed === tab.label) {
      onClose();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateDataset(tab.id, { tabName: trimmed });
      onRenamed(tab.id, trimmed);
      toast.success("Tab renamed");
      onClose();
    } catch (failure) {
      setError(errorMessage(failure));
      setSaving(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Rename tab</DialogTitle>
        <DialogDescription>The other tabs and the assistant will use the new name.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="rename-tab">Tab name</Label>
        <Input
          id="rename-tab"
          value={name}
          maxLength={120}
          autoFocus
          autoComplete="off"
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "rename-tab-error" : undefined}
          className="h-11 sm:h-9"
        />
        {error ? (
          <p id="rename-tab-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving} className="h-11 sm:h-9">
          Cancel
        </Button>
        <Button type="submit" disabled={saving || !trimmed} className="h-11 sm:h-9">
          {saving ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
          Save name
        </Button>
      </DialogFooter>
    </form>
  );
}

export function DeleteTabDialog({
  tab,
  onOpenChange,
  onDeleted,
}: {
  tab: TabTarget | null;
  onOpenChange: (open: boolean) => void;
  onDeleted: (id: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);

  async function confirm() {
    if (!tab) return;
    setDeleting(true);
    try {
      await deleteDataset(tab.id);
      toast.success(`Deleted the tab "${tab.label}"`);
      onDeleted(tab.id);
      onOpenChange(false);
    } catch (failure) {
      toast.error(errorMessage(failure));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog open={tab !== null} onOpenChange={(open) => (deleting ? undefined : onOpenChange(open))}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this tab?</DialogTitle>
          <DialogDescription>
            {tab ? (
              <>
                <span className="font-medium text-foreground">{tab.label}</span> and its {pluralize(tab.rowCount, "row")} will be permanently
                deleted, along with its change history. The other tabs stay. This can&apos;t be undone. You can export it first if you want a copy.
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={deleting} className="h-11 sm:h-9">
            Keep it
          </Button>
          <Button type="button" variant="destructive" onClick={() => void confirm()} disabled={deleting} className="h-11 sm:h-9">
            {deleting ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
            Delete tab
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Deleting a whole workbook: every tab, one after the other. */
export function DeleteWorkbookDialog({
  workbook,
  onOpenChange,
  onDeleted,
}: {
  workbook: { title: string; tabs: TabTarget[] } | null;
  onOpenChange: (open: boolean) => void;
  onDeleted: (id: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);

  async function confirm() {
    if (!workbook) return;
    setDeleting(true);
    let removed = 0;
    try {
      for (const tab of workbook.tabs) {
        await deleteDataset(tab.id);
        removed += 1;
        onDeleted(tab.id);
      }
      toast.success(`Deleted "${workbook.title}" and its ${pluralize(removed, "tab")}`);
      onOpenChange(false);
    } catch (failure) {
      const left = workbook.tabs.length - removed;
      toast.error(`${errorMessage(failure)} ${removed > 0 ? `${pluralize(left, "tab")} could not be deleted.` : ""}`.trim());
    } finally {
      setDeleting(false);
    }
  }

  const rows = workbook ? workbook.tabs.reduce((sum, tab) => sum + tab.rowCount, 0) : 0;
  return (
    <Dialog open={workbook !== null} onOpenChange={(open) => (deleting ? undefined : onOpenChange(open))}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this workbook?</DialogTitle>
          <DialogDescription>
            {workbook ? (
              <>
                <span className="font-medium text-foreground">{workbook.title}</span> with its {pluralize(workbook.tabs.length, "tab")} and{" "}
                {pluralize(rows, "row")} will be permanently deleted, along with their change history. This can&apos;t be undone. To remove just
                one tab, open the workbook and delete it from there.
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={deleting} className="h-11 sm:h-9">
            Keep it
          </Button>
          <Button type="button" variant="destructive" onClick={() => void confirm()} disabled={deleting} className="h-11 sm:h-9">
            {deleting ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
            Delete workbook
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
