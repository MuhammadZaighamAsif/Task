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
  openFirst,
}: {
  initialDatasets: DatasetSummary[];
  loadFailed: boolean;
  plan: Plan;
  datasetLimit: number;
  proDatasetLimit: number;
  /** Open this dialog on arrival (links from the overview and the "New spreadsheet" menu). */
  openFirst?: "blank" | "link";
}) {
  const router = useRouter();
  const [datasets, setDatasets] = useState(initialDatasets);
  const fileInput = useRef<HTMLInputElement>(null);
  const [linkOpen, setLinkOpen] = useState(openFirst === "link");
  const [blankOpen, setBlankOpen] = useState(openFirst === "blank");
  // A multi-sheet import refreshes the page with new server data; take it in.
  const [seen, setSeen] = useState(initialDatasets);
  if (seen !== initialDatasets) {
    setSeen(initialDatasets);
    setDatasets(initialDatasets);
  }
  const atLimit = datasets.length >= datasetLimit;
  const { state, error, busy, uploadFile, importFromLink, reportProblem, startSample, startBlank, upgradeElement, pickerElement } = useDatasetCreation({
    returnTo: "/dashboard/data",
    atDatasetLimit: atLimit,
  });
  const empty = datasets.length === 0;

  function openPicker() {
    fileInput.current?.click();
  }

  // The dialog is open already; drop `?new=…` so a refresh does not open it again.
  useEffect(() => {
    if (openFirst) window.history.replaceState(window.history.state, "", "/dashboard/data");
  }, [openFirst]);

  // The "New spreadsheet" menu in the sidebar/top bar acts in place while this page is open.
  useEffect(() => {
    function onNew(event: Event) {
      const kind = (event as CustomEvent<NewSpreadsheetKind>).detail;
      if (kind === "blank") setBlankOpen(true);
      else if (kind === "link") setLinkOpen(true);
      else fileInput.current?.click();
    }
    window.addEventListener(NEW_SPREADSHEET_EVENT, onNew);
    return () => window.removeEventListener(NEW_SPREADSHEET_EVENT, onNew);
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={Table2}
        title="My data"
        description="Your spreadsheets, as clean tables you can search, edit and ask questions about."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="lg" variant="outline" onClick={() => setBlankOpen(true)} disabled={busy} className="h-11 gap-2 sm:h-9">
              <Plus aria-hidden="true" />
              New blank sheet
            </Button>
            <Button size="lg" variant="outline" onClick={() => setLinkOpen(true)} disabled={busy} className="h-11 gap-2 sm:h-9">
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
          <UploadDropzone state={state} error={error} onFile={(file) => void uploadFile(file)} onProblem={reportProblem} inputRef={fileInput} />
        </section>
      ) : (
        <>
          <DatasetList
            datasets={datasets}
            onRenamed={(updated) => {
              setDatasets((current) => current.map((d) => (d.id === updated.id ? { ...d, name: updated.name, updatedAt: updated.updatedAt } : d)));
              router.refresh();
            }}
            onDeleted={(id) => {
              setDatasets((current) => current.filter((d) => d.id !== id));
              router.refresh();
            }}
          />
          <UploadDropzone state={state} error={error} onFile={(file) => void uploadFile(file)} onProblem={reportProblem} compact inputRef={fileInput} />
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
