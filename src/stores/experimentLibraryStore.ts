import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';
import {
  EXPERIMENT_LIBRARY_SCHEMA_VERSION,
  EXPERIMENT_LIBRARY_STORAGE_KEY,
  MAX_SAVED_EXPERIMENTS,
  sanitizeStoredExperiments,
} from '@/experiments/importExport';
import type { ExperimentRecord } from '@/experiments/types';

export {
  EXPERIMENT_LIBRARY_SCHEMA_VERSION,
  EXPERIMENT_LIBRARY_STORAGE_KEY,
} from '@/experiments/importExport';

/**
 * DISCOVERY experiment library.
 *
 * Deliberately separate from the existing per-model run history
 * (`neuroverse.history`, schema 1, 12 per model / 36 total). The library keeps
 * up to 24 full research experiment records in `neuroverse.experiments`
 * (schema 1). Every record is re-validated defensively on hydration.
 */
interface PersistedLibrary {
  experiments: ExperimentRecord[];
}

export interface ExperimentLibraryState {
  experiments: ExperimentRecord[];
  /** Add a new record. Rejects duplicate IDs and a full library instead of silently evicting. */
  addExperiment: (record: ExperimentRecord) => { ok: boolean; message: string };
  /** Replace an existing record in place (used by recomputation and execution updates). */
  replaceExperiment: (record: ExperimentRecord) => boolean;
  removeExperiment: (id: string) => void;
  clearLibrary: () => void;
}

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function migratePersistedLibrary(persisted: unknown): PersistedLibrary {
  if (isRecordObject(persisted)) {
    return { experiments: sanitizeStoredExperiments(persisted.experiments) };
  }
  return { experiments: [] };
}

function createSafeStorage(): PersistStorage<PersistedLibrary> {
  return {
    getItem: (name) => {
      if (typeof localStorage === 'undefined') return null;
      try {
        const raw = localStorage.getItem(name);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (!isRecordObject(parsed)) return null;
        const version = typeof parsed.version === 'number' ? parsed.version : 0;
        const migrated = migratePersistedLibrary(parsed.state);
        return { state: migrated, version };
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      if (typeof localStorage === 'undefined') return;
      try {
        localStorage.setItem(name, JSON.stringify(value));
      } catch {
        // Storage may be full or blocked; the in-memory library still works.
      }
    },
    removeItem: (name) => {
      if (typeof localStorage === 'undefined') return;
      try {
        localStorage.removeItem(name);
      } catch {
        // Ignore storage failures.
      }
    },
  };
}

export const useExperimentLibraryStore = create<ExperimentLibraryState>()(
  persist(
    (set, get) => ({
      experiments: [],
      addExperiment: (record) => {
        const existing = get().experiments;
        if (existing.some((item) => item.id === record.id)) {
          return { ok: false, message: `An experiment with ID "${record.id}" is already in the library.` };
        }
        if (existing.length >= MAX_SAVED_EXPERIMENTS) {
          return {
            ok: false,
            message: `The experiment library is full (${MAX_SAVED_EXPERIMENTS} experiments). Delete an experiment before saving another.`,
          };
        }
        set({ experiments: [record, ...existing] });
        return { ok: true, message: 'Experiment saved to the library.' };
      },
      replaceExperiment: (record) => {
        const existing = get().experiments;
        if (!existing.some((item) => item.id === record.id)) return false;
        set({ experiments: existing.map((item) => (item.id === record.id ? record : item)) });
        return true;
      },
      removeExperiment: (id) => {
        set({ experiments: get().experiments.filter((item) => item.id !== id) });
      },
      clearLibrary: () => set({ experiments: [] }),
    }),
    {
      name: EXPERIMENT_LIBRARY_STORAGE_KEY,
      version: EXPERIMENT_LIBRARY_SCHEMA_VERSION,
      storage: createSafeStorage(),
      partialize: (state) => ({ experiments: state.experiments }),
      migrate: (persisted) => migratePersistedLibrary(persisted),
      merge: (persisted, current) => ({
        ...current,
        experiments: sanitizeStoredExperiments(
          isRecordObject(persisted) ? persisted.experiments : undefined,
        ),
      }),
    },
  ),
);
