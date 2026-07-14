// App-wide dataset state, persisted to browser storage.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { Dataset } from "./types";
import {
  clearDatasetFromStorage,
  getSaveLocallyPreference,
  loadDatasetFromStorage,
  saveDatasetToStorage,
  setSaveLocallyPreference,
} from "./storage";

interface DatasetContextValue {
  dataset: Dataset | null;
  setDataset: (dataset: Dataset | null) => void;
  clearDataset: () => void;
  saveLocally: boolean;
  setSaveLocally: (value: boolean) => void;
  isDemo: boolean;
}

const DatasetContext = createContext<DatasetContextValue | null>(null);

export function DatasetProvider({ children }: { children: ReactNode }) {
  const [dataset, setDatasetState] = useState<Dataset | null>(() => loadDatasetFromStorage());
  const [saveLocally, setSaveLocallyState] = useState<boolean>(() => getSaveLocallyPreference());

  const setDataset = useCallback(
    (next: Dataset | null) => {
      setDatasetState(next);
      if (next) {
        saveDatasetToStorage(next);
      } else {
        clearDatasetFromStorage();
      }
    },
    [],
  );

  const clearDataset = useCallback(() => {
    setDatasetState(null);
    clearDatasetFromStorage();
  }, []);

  const setSaveLocally = useCallback((value: boolean) => {
    setSaveLocallyState(value);
    setSaveLocallyPreference(value);
  }, []);

  // Re-persist whenever the save-locally preference turns on (so current session data isn't lost).
  useEffect(() => {
    if (saveLocally && dataset) {
      saveDatasetToStorage(dataset);
    }
  }, [saveLocally, dataset]);

  const value = useMemo<DatasetContextValue>(
    () => ({
      dataset,
      setDataset,
      clearDataset,
      saveLocally,
      setSaveLocally,
      isDemo: dataset?.source === "demo",
    }),
    [dataset, setDataset, clearDataset, saveLocally, setSaveLocally],
  );

  return <DatasetContext.Provider value={value}>{children}</DatasetContext.Provider>;
}

export function useDataset(): DatasetContextValue {
  const ctx = useContext(DatasetContext);
  if (!ctx) throw new Error("useDataset must be used within a DatasetProvider");
  return ctx;
}
