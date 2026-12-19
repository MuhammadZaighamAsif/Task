"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useUpgradePrompt } from "@/components/paywall/use-upgrade-prompt";
import { ApiError, createBlankDataset, createSampleDataset, errorMessage, importGoogleSheet, inspectUpload, uploadDataset, type ImportResult } from "./api";
import { checkFile } from "./file-check";
import { pluralize } from "./format";
import type { ColumnType } from "@/lib/data/types";
import { SheetPickerDialog, type PendingWorkbook } from "./sheet-picker-dialog";
import { needsPicker } from "./sheet-selection";

export type CreationState =
  | { kind: "idle" }
  | { kind: "uploading"; name: string; size: number; phase: "reading" | "opening"; sheets?: number }
  | { kind: "link" }
  | { kind: "blank" }
  | { kind: "sample"; sampleId: string };

/**
 * Shared logic for turning a file, a Google Sheets link (or a sample) into new
 * spreadsheets: runs the request, shows plain errors, opens the upgrade prompt on
 * plan limits and navigates to the new dataset (or the list, after several).
 */
export function useDatasetCreation({
  returnTo,
  atDatasetLimit = false,
  atImportLimit = false,
}: {
  returnTo: string;
  atDatasetLimit?: boolean;
  /** Today's file imports are used up. Files and Google Sheets links count as imports; samples and blank sheets don't. */
  atImportLimit?: boolean;
}) {
  const router = useRouter();
  const { openFor, element: upgradeElement } = useUpgradePrompt();
  const [state, setState] = useState<CreationState>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ file: File; workbook: PendingWorkbook } | null>(null);

  const handleFailure = useCallback(
    (failure: unknown): string | null => {
      setState({ kind: "idle" });
      if (failure instanceof ApiError && failure.status === 402 && failure.limit) {
        openFor(failure.limit, returnTo);
        return null;
      }
      return errorMessage(failure);
    },
    [openFor, returnTo],
  );

  const showFailure = useCallback(
    (failure: unknown) => {
      const message = handleFailure(failure);
      if (message) {
        setError(message);
        toast.error(message);
      }
    },
    [handleFailure],
  );

  /** After an import: open a single new spreadsheet, or land on the list after several. */
  const finish = useCallback(
    (result: ImportResult, opening: CreationState) => {
      const { datasets, skipped } = result;
      if (skipped.length > 0) {
        const names = skipped.map((s) => s.sheet).filter(Boolean);
        toast.message(`Skipped ${pluralize(skipped.length, "sheet")}${names.length ? `: ${names.join(", ")}` : ""}`, {
          description: skipped[0].message,
        });
      }
      if (datasets.length > 1) {
        setState({ kind: "idle" });
        toast.success(`Imported ${pluralize(datasets.length, "spreadsheet")}`, { description: datasets.map((d) => d.name).join(", ") });
        router.push("/dashboard/data");
        router.refresh();
        return;
      }
      setState(opening);
      router.push(`/dashboard/data/${datasets[0].id}`);
    },
    [router],
  );

  const importFile = useCallback(
    async (file: File, sheets?: string[]) => {
      setState({ kind: "uploading", name: file.name, size: file.size, phase: "reading", sheets: sheets?.length });
      try {
        finish(await uploadDataset(file, sheets), { kind: "uploading", name: file.name, size: file.size, phase: "opening" });
      } catch (failure) {
        showFailure(failure);
      }
    },
    [finish, showFailure],
  );

  const uploadFile = useCallback(
    async (file: File) => {
      setError(null);
      const problem = checkFile(file);
      if (problem) {
        setError(problem);
        return;
      }
      if (atDatasetLimit) {
        openFor("datasets", returnTo);
        return;
      }
      if (atImportLimit) {
        openFor("regeneration", returnTo);
        return;
      }
      if (!file.name.toLowerCase().endsWith(".xlsx")) {
        await importFile(file);
        return;
      }
      // A workbook may hold several sheets: look first, and only ask when there is a choice.
      setState({ kind: "uploading", name: file.name, size: file.size, phase: "reading" });
      try {
        const inspected = await inspectUpload(file);
        if (needsPicker(inspected.sheets)) {
          setState({ kind: "idle" });
          setPending({
            file,
            workbook: { fileName: file.name, sheets: inspected.sheets, remaining: inspected.capacity.remaining, rowLimit: inspected.rowLimit },
          });
          return;
        }
      } catch (failure) {
        showFailure(failure);
        return;
      }
      await importFile(file);
    },
    [atDatasetLimit, atImportLimit, importFile, openFor, returnTo, showFailure],
  );

  const importFromLink = useCallback(
    async (url: string): Promise<string | null> => {
      setError(null);
      if (atDatasetLimit) {
        openFor("datasets", returnTo);
        return null;
      }
      if (atImportLimit) {
        openFor("regeneration", returnTo);
        return null;
      }
      setState({ kind: "link" });
      try {
        finish(await importGoogleSheet(url), { kind: "link" });
        return null;
      } catch (failure) {
        return handleFailure(failure);
      }
    },
    [atDatasetLimit, atImportLimit, finish, handleFailure, openFor, returnTo],
  );

  const startSample = useCallback(
    async (sampleId: string) => {
      setError(null);
      if (atDatasetLimit) {
        openFor("datasets", returnTo);
        return;
      }
      setState({ kind: "sample", sampleId });
      try {
        const { id } = await createSampleDataset(sampleId);
        router.push(`/dashboard/data/${id}`);
      } catch (failure) {
        showFailure(failure);
      }
    },
    [atDatasetLimit, openFor, returnTo, router, showFailure],
  );

  /** Resolves with an error message to show in the dialog, or null when the sheet was created. */
  const startBlank = useCallback(
    async (input: { name: string; columns: { label: string; type: ColumnType }[] }): Promise<string | null> => {
      setError(null);
      if (atDatasetLimit) {
        openFor("datasets", returnTo);
        return null;
      }
      setState({ kind: "blank" });
      try {
        const { id } = await createBlankDataset(input);
        router.push(`/dashboard/data/${id}`);
        return null;
      } catch (failure) {
        return handleFailure(failure);
      }
    },
    [atDatasetLimit, handleFailure, openFor, returnTo, router],
  );

  const pickerElement = (
    <SheetPickerDialog
      pending={pending?.workbook ?? null}
      onCancel={() => setPending(null)}
      onConfirm={(names) => {
        const file = pending?.file;
        setPending(null);
        if (file) void importFile(file, names);
      }}
    />
  );

  /** Show the "your free spreadsheet is in use" prompt now, before the person picks a file or fills a form. */
  const promptUpgrade = useCallback(() => openFor("datasets", returnTo), [openFor, returnTo]);
  /** The same, when the day's file imports are used up instead of the spreadsheet allowance. */
  const promptImportLimit = useCallback(() => openFor("regeneration", returnTo), [openFor, returnTo]);

  return {
    state,
    error,
    promptUpgrade,
    promptImportLimit,
    busy: state.kind !== "idle",
    clearError: () => setError(null),
    reportProblem: setError,
    uploadFile,
    importFromLink,
    startSample,
    startBlank,
    upgradeElement,
    pickerElement,
  };
}
