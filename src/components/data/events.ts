import {
  COPILOT_OPEN_EVENT,
  DATASET_CHANGED_EVENT,
  TABLE_FILTER_EVENT,
  type CopilotOpenDetail,
  type DatasetChangedDetail,
  type ResultWhere,
  type TableFilterDetail,
} from "@/lib/data/types";

/** Tell every open view (table, history, copilot) that a dataset's data changed. */
export function notifyDatasetChanged(datasetId: string, scope?: DatasetChangedDetail["scope"]): void {
  window.dispatchEvent(new CustomEvent<DatasetChangedDetail>(DATASET_CHANGED_EVENT, { detail: { datasetId, scope } }));
}

/** Open the floating AI assistant, optionally with a prompt filled in. */
export function openCopilot(prompt?: string): void {
  window.dispatchEvent(new CustomEvent<CopilotOpenDetail>(COPILOT_OPEN_EVENT, { detail: prompt ? { prompt } : {} }));
}

/** Subscribe to changes for one dataset. Returns the unsubscribe function. */
export function onDatasetChanged(datasetId: string, handler: (scope: DatasetChangedDetail["scope"]) => void): () => void {
  function listener(event: Event) {
    const detail = (event as CustomEvent<DatasetChangedDetail | undefined>).detail;
    if (!detail || detail.datasetId === datasetId) handler(detail?.scope);
  }
  window.addEventListener(DATASET_CHANGED_EVENT, listener);
  return () => window.removeEventListener(DATASET_CHANGED_EVENT, listener);
}

/** Filter the open table to the rows an answer was worked out from. */
export function showRowsInTable(datasetId: string, where: ResultWhere): void {
  window.dispatchEvent(new CustomEvent<TableFilterDetail>(TABLE_FILTER_EVENT, { detail: { datasetId, where } }));
}

/** Ask the tab strip to open its "Add a tab" dialog (used by the Add menu). */
export const ADD_TAB_EVENT = "workbook:add-tab";
export function requestAddTab(): void {
  window.dispatchEvent(new Event(ADD_TAB_EVENT));
}

/** The pinned charts of a dataset changed (one was pinned or unpinned): the strip on the sheet reloads. */
export const PINS_CHANGED_EVENT = "dataset:pins-changed";
export function notifyPinsChanged(datasetId: string): void {
  window.dispatchEvent(new CustomEvent<{ datasetId: string }>(PINS_CHANGED_EVENT, { detail: { datasetId } }));
}
export function onPinsChanged(datasetId: string, handler: () => void): () => void {
  function listener(event: Event) {
    const detail = (event as CustomEvent<{ datasetId: string } | undefined>).detail;
    if (!detail || detail.datasetId === datasetId) handler();
  }
  window.addEventListener(PINS_CHANGED_EVENT, listener);
  return () => window.removeEventListener(PINS_CHANGED_EVENT, listener);
}
