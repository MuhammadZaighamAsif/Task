"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import type { DatasetSummary } from "@/lib/data/types";
import { deleteDataset, errorMessage, updateDataset } from "./api";
import { pluralize } from "./format";

export const NAME_MAX = 120;

export function RenameDatasetDialog({
  dataset,
  onOpenChange,
  onRenamed,
}: {
  dataset: DatasetSummary | null;
  onOpenChange: (open: boolean) => void;
  onRenamed: (dataset: DatasetSummary) => void;
}) {
  return (
    <Dialog open={dataset !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        {dataset ? <RenameForm key={dataset.id} dataset={dataset} onClose={() => onOpenChange(false)} onRenamed={onRenamed} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function RenameForm({
  dataset,
  onClose,
  onRenamed,
}: {
  dataset: DatasetSummary;
  onClose: () => void;
  onRenamed: (dataset: DatasetSummary) => void;
}) {
  const [name, setName] = useState(dataset.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!trimmed) {
      setError("Give your spreadsheet a name.");
      return;
    }
    if (trimmed === dataset.name) {
      onClose();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await updateDataset(dataset.id, { name: trimmed });
      onRenamed(updated);
      toast.success("Renamed");
      onClose();
    } catch (failure) {
      setError(errorMessage(failure));
      setSaving(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Rename spreadsheet</DialogTitle>
        <DialogDescription>Pick a name you will recognise. This does not change your original file.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="rename-dataset">Name</Label>
        <Input
          id="rename-dataset"
          value={name}
          maxLength={NAME_MAX}
          autoFocus
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "rename-error" : undefined}
          className="h-11 sm:h-9"
        />
        {error ? (
          <p id="rename-error" role="alert" className="text-sm text-destructive">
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

export function DeleteDatasetDialog({
  dataset,
  onOpenChange,
  onDeleted,
}: {
  dataset: DatasetSummary | null;
  onOpenChange: (open: boolean) => void;
  onDeleted: (id: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);

  async function confirm() {
    if (!dataset) return;
    setDeleting(true);
    try {
      await deleteDataset(dataset.id);
      toast.success(`Deleted "${dataset.name}"`);
      onDeleted(dataset.id);
      onOpenChange(false);
    } catch (failure) {
      toast.error(errorMessage(failure));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog open={dataset !== null} onOpenChange={(open) => (deleting ? undefined : onOpenChange(open))}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this spreadsheet?</DialogTitle>
          <DialogDescription>
            {dataset ? (
              <>
                <span className="font-medium text-foreground">{dataset.name}</span> and its {pluralize(dataset.rowCount, "row")} will be
                permanently deleted, along with its change history. This can&apos;t be undone. You can export it first if you want a
                copy.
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
            Delete spreadsheet
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
