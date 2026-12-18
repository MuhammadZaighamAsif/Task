import {
  COPILOT_OPEN_EVENT,
  DATASET_CHANGED_EVENT,
  type CopilotOpenDetail,
  type DatasetChangedDetail,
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
