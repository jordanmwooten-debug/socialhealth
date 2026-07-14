// App-wide dataset persistence to browser storage (localStorage), gated by a "save locally" flag.
import type { Dataset } from "./types";

const DATASET_KEY = "sia:dataset:v1";
const SAVE_LOCALLY_KEY = "sia:save-locally:v1";

export function getSaveLocallyPreference(): boolean {
  try {
    const raw = localStorage.getItem(SAVE_LOCALLY_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function setSaveLocallyPreference(value: boolean): void {
  try {
    localStorage.setItem(SAVE_LOCALLY_KEY, String(value));
    if (!value) {
      localStorage.removeItem(DATASET_KEY);
    }
  } catch {
    // Storage may be unavailable (e.g. private browsing); fail silently.
  }
}

export function loadDatasetFromStorage(): Dataset | null {
  try {
    const raw = localStorage.getItem(DATASET_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Dataset;
  } catch {
    return null;
  }
}

export function saveDatasetToStorage(dataset: Dataset): void {
  if (!getSaveLocallyPreference()) return;
  try {
    localStorage.setItem(DATASET_KEY, JSON.stringify(dataset));
  } catch {
    // Ignore quota errors -- the in-memory copy still works for this session.
  }
}

export function clearDatasetFromStorage(): void {
  try {
    localStorage.removeItem(DATASET_KEY);
  } catch {
    // no-op
  }
}
