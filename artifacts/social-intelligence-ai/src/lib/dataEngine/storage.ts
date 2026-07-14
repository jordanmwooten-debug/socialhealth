// App-wide dataset persistence to browser storage (localStorage), gated by a "save locally" flag.
import type { Dataset } from "./types";
import type { CalendarPost } from "./strategyEngine";
import type { ContentStrategy, MonthlyReportSummary } from "@workspace/api-client-react";

const DATASET_KEY = "sia:dataset:v1";
const SAVE_LOCALLY_KEY = "sia:save-locally:v1";
const STRATEGY_KEY = "sia:strategy:v1";
const CALENDAR_KEY = "sia:calendar:v1";
const REPORT_KEY = "sia:report:v1";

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

// ---------------------------------------------------------------------------
// Content Strategy / Calendar / Monthly Report persistence.
// Kept in localStorage (not gated by "save locally", since these are
// generated artifacts rather than uploaded data) so the Export Center can
// offer the most recently generated strategy, calendar, and report.
// ---------------------------------------------------------------------------

export interface StoredStrategy {
  strategy: ContentStrategy;
  generatedAt: string;
}

export function saveStrategyToStorage(strategy: ContentStrategy): void {
  try {
    const stored: StoredStrategy = { strategy, generatedAt: new Date().toISOString() };
    localStorage.setItem(STRATEGY_KEY, JSON.stringify(stored));
  } catch {
    // Ignore quota/storage errors -- in-memory state still works this session.
  }
}

export function loadStrategyFromStorage(): StoredStrategy | null {
  try {
    const raw = localStorage.getItem(STRATEGY_KEY);
    return raw ? (JSON.parse(raw) as StoredStrategy) : null;
  } catch {
    return null;
  }
}

export function saveCalendarToStorage(calendar: CalendarPost[]): void {
  try {
    localStorage.setItem(CALENDAR_KEY, JSON.stringify(calendar));
  } catch {
    // Ignore quota/storage errors.
  }
}

export function loadCalendarFromStorage(): CalendarPost[] | null {
  try {
    const raw = localStorage.getItem(CALENDAR_KEY);
    return raw ? (JSON.parse(raw) as CalendarPost[]) : null;
  } catch {
    return null;
  }
}

export interface StoredReport {
  periodLabel: string;
  generatedAt: string;
  summary: MonthlyReportSummary | null;
}

export function saveReportToStorage(report: StoredReport): void {
  try {
    localStorage.setItem(REPORT_KEY, JSON.stringify(report));
  } catch {
    // Ignore quota/storage errors.
  }
}

export function loadReportFromStorage(): StoredReport | null {
  try {
    const raw = localStorage.getItem(REPORT_KEY);
    return raw ? (JSON.parse(raw) as StoredReport) : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Full local reset (Settings page "reset all data"). Removes every key this
// app writes, but nothing else -- other artifacts on the same domain (e.g.
// Aline) use a different key prefix and are never touched.
// ---------------------------------------------------------------------------

const APP_STORAGE_PREFIX = "sia:";

export function clearAllAppData(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(APP_STORAGE_PREFIX)) keysToRemove.push(key);
    }
    for (const key of keysToRemove) localStorage.removeItem(key);
  } catch {
    // no-op
  }
}
