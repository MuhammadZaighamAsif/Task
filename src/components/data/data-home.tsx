"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Link2, Plus, Table2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NEW_SPREADSHEET_EVENT, type NewSpreadsheetKind } from "@/components/dashboard/new-spreadsheet-menu";
import { PageHeader } from "@/components/dashboard/page-header";
import type { Plan } from "@/lib/plans";
import type { DatasetSummary } from "@/lib/data/types";
import { BlankSheetDialog } from "./blank-sheet-dialog";
import { DatasetList } from "./dataset-list";
import { GoogleSheetsDialog } from "./google-sheets-dialog";
import { usageSentence } from "./plan-usage";
import { SampleCards } from "./sample-cards";
import { UploadDropzone } from "./upload-dropzone";
import { useDatasetCreation } from "./use-dataset-creation";

export function DataHome({
  initialDatasets,
  loadFailed,
  plan,
  datasetLimit,
  proDatasetLimit,
  importsLeft,
  openFirst,
}: {
  initialDatasets: DatasetSummary[];
  loadFailed: boolean;
  plan: Plan;
  datasetLimit: number;
  proDatasetLimit: number;
  /** File imports left today (uploads and Google Sheets links). Samples and blank sheets don't use any. */
  importsLeft: number;
  /** Open this dialog on arrival (links from the overview and the "New spreadsheet" menu). */
  openFirst?: "blank" | "link";
}) {
  const router = useRouter();
  const [datasets, setDatasets] = useState(initialDatasets);
  const fileInput = useRef<HTMLInputElement>(null);
  // At the plan limit a "new blank/link" shortcut shows the upgrade prompt instead of the form.
  const startsAtLimit = initialDatasets.length >= datasetLimit;
  const [linkOpen, setLinkOpen] = useState(openFirst === "link" && !startsAtLimit);
  const [blankOpen, setBlankOpen] = useState(openFirst === "blank" && !startsAtLimit);
  // A multi-sheet import refreshes the page with new server data; take it in.
  const [seen, setSeen] = useState(initialDatasets);
  if (seen !== initialDatasets) {
    setSeen(initialDatasets);
    setDatasets(initialDatasets);
  }
  const atLimit = datasets.length >= datasetLimit;
  const atImportLimit = importsLeft <= 0;
  const { state, error, busy, uploadFile, importFromLink, reportProblem, startSample, startBlank, promptUpgrade, promptImportLimit, upgradeElement, pickerElement } =
    useDatasetCreation({
      returnTo: "/dashboard/data",
      atDatasetLimit: atLimit,
      atImportLimit,
    });
  // What to show instead of a file picker or a Google Sheets link: the spreadsheet allowance first, then today's imports.
  const fileBlock = atLimit ? promptUpgrade : atImportLimit ? promptImportLimit : undefined;
  const empty = datasets.length === 0;

  // At the plan limit every way to add a spreadsheet shows the upgrade prompt straight away,
  // instead of opening a file picker or a form that could only end in the same prompt.
  function openPicker() {
    if (fileBlock) fileBlock();
    else fileInput.current?.click();
  }
  function openBlank() {
    if (atLimit) promptUpgrade();
    else setBlankOpen(true);
  }
  function openLink() {
    if (fileBlock) fileBlock();
    else setLinkOpen(true);
  }

  // The dialog is open already; drop `?new=…` so a refresh does not open it again.
  useEffect(() => {
    if (openFirst) window.history.replaceState(window.history.state, "", "/dashboard/data");
  }, [openFirst]);

  // Arrived through a "new blank/link" shortcut while at the limit.
  useEffect(() => {
    if (openFirst && startsAtLimit) promptUpgrade();
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The "New spreadsheet" menu in the sidebar/top bar acts in place while this page is open.
  useEffect(() => {
    function onNew(event: Event) {
      const kind = (event as CustomEvent<NewSpreadsheetKind>).detail;
      if (atLimit) promptUpgrade();
      else if (kind === "blank") setBlankOpen(true);
      else if (atImportLimit) promptImportLimit();
      else if (kind === "link") setLinkOpen(true);
      else fileInput.current?.click();
    }
    window.addEventListener(NEW_SPREADSHEET_EVENT, onNew);
    return () => window.removeEventListener(NEW_SPREADSHEET_EVENT, onNew);
  }, [atLimit, atImportLimit, promptUpgrade, promptImportLimit]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={Table2}
        title="My data"
        description="Your spreadsheets, as clean tables you can search, edit and ask questions about."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="lg" variant="outline" onClick={openBlank} disabled={busy} className="h-11 gap-2 sm:h-9">
              <Plus aria-hidden="true" />
              New blank sheet
            </Button>
            <Button size="lg" variant="outline" onClick={openLink} disabled={busy} className="h-11 gap-2 sm:h-9">
              <Link2 aria-hidden="true" />
              Import from Google Sheets
            </Button>
            <Button size="lg" onClick={openPicker} disabled={busy} className="h-11 gap-2 sm:h-9">
              <Upload aria-hidden="true" />
              Upload spreadsheet
            </Button>
          </div>
        }
      />

      {loadFailed ? (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          We couldn&apos;t load your spreadsheets just now. Refresh the page to try again.
        </p>
      ) : null}

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {usageSentence({ used: datasets.length, limit: datasetLimit, plan, proLimit: proDatasetLimit })}
        {plan === "free" ? (
          <>
            {" "}
            <Link href="/pricing" className="font-medium text-primary underline-offset-4 hover:underline">
              See Pro
            </Link>
          </>
        ) : null}
      </p>

      {empty ? (
        <section aria-labelledby="empty-title" className="flex flex-col gap-4">
          <div className="space-y-1">
            <h2 id="empty-title" className="text-lg font-semibold tracking-tight text-foreground">
              Start with the spreadsheet you use most
            </h2>
            <p className="max-w-2xl text-sm text-muted-foreground">
              Customers, orders, inventory… Upload it and you get a clean table you can search and edit, plus an AI assistant that
              answers questions about it. You approve every change, and you can undo it.
            </p>
          </div>
          <UploadDropzone state={state} error={error} onFile={(file) => void uploadFile(file)} onProblem={reportProblem} inputRef={fileInput} onBlocked={fileBlock} />
        </section>
      ) : (
        <>
          <DatasetList
            datasets={datasets}
            onRenamed={(updated) => {
              setDatasets((current) => current.map((d) => (d.id === updated.id ? { ...d, name: updated.name, updatedAt: updated.updatedAt } : d)));
              router.refresh();
            }}
            onTabRenamed={(id, name) => {
              setDatasets((current) => current.map((d) => (d.id === id && d.workbook ? { ...d, workbook: { ...d.workbook, tabName: name } } : d)));
              router.refresh();
            }}
            onDeleted={(id) => {
              setDatasets((current) => current.filter((d) => d.id !== id));
              router.refresh();
            }}
          />
          <UploadDropzone state={state} error={error} onFile={(file) => void uploadFile(file)} onProblem={reportProblem} compact inputRef={fileInput} onBlocked={fileBlock} />
        </>
      )}

      {empty || !atLimit ? <SampleCards state={state} disabled={busy} onPick={(id) => void startSample(id)} onBlank={() => setBlankOpen(true)} /> : null}
      {upgradeElement}
      {pickerElement}
      <BlankSheetDialog open={blankOpen} onOpenChange={setBlankOpen} onCreate={startBlank} />
      <GoogleSheetsDialog open={linkOpen} onOpenChange={setLinkOpen} onImport={importFromLink} />
    </div>
  );
}
