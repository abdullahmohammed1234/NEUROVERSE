import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';
import {
  capHistoryEntries,
  createHistoryEntry,
  isRecordObject,
  sanitizeHistoryEntries,
  type AddHistoryEntryInput,
  type ExperimentHistoryEntry,
  type HistoryModelId,
} from './historyCodecs';

/**
 * Local experiment history for all available laboratories.
 *
 * Every completed simulation stores a frozen reproducibility record (compact
 * summary only, no sample arrays) plus display metadata. The record is the
 * source of truth for "Reopen", which reruns the engine from the stored
 * parameters and settings. Entries are discriminated by top-level `modelId`
 * and `laboratoryId`; legacy LIF entries without those fields are rebuilt
 * from their record. At most 12 entries per model and 36 in total are kept
 * in localStorage (schema version 1).
 */

export const HISTORY_STORAGE_KEY = 'neuroverse.history';
export const HISTORY_SCHEMA_VERSION = 1;
/** Per-model cap (alias kept for existing imports). */
export const MAX_HISTORY_ENTRIES = 12;
/** Total cap across all models. */
export const MAX_TOTAL_HISTORY_ENTRIES = 36;

export type {
  AddHistoryEntryInput,
  ArtificialHistoryEntry,
  BasalGangliaHistoryEntry,
  DdmHistoryEntry,
  ExperimentHistoryEntry,
  HistoryExecution,
  HistoryLaboratoryId,
  HistoryModelId,
  HopfieldHistoryEntry,
  LifHistoryEntry,
  NeurochemHistoryEntry,
  RateTimingHistoryEntry,
  SpikingHistoryEntry,
  StdpHistoryEntry,
  WavesHistoryEntry,
} from './historyCodecs';
export {
  isArtificialHistoryEntry,
  isBasalGangliaHistoryEntry,
  isDdmHistoryEntry,
  isHopfieldHistoryEntry,
  isLifHistoryEntry,
  isNeurochemHistoryEntry,
  isRateTimingHistoryEntry,
  isSpikingHistoryEntry,
  isStdpHistoryEntry,
  isWavesHistoryEntry,
  sanitizeHistoryEntries,
} from './historyCodecs';

/** LIF label helper, kept with its original signature for existing callers. */
export { buildLifRunLabel as buildRunLabel } from './historyCodecs';

interface PersistedHistory {
  entries: ExperimentHistoryEntry[];
}

export interface ExperimentHistoryState {
  entries: ExperimentHistoryEntry[];
  /** IDs selected for side-by-side comparison; never more than two, always the same model. */
  comparedIds: string[];
  addRun: (input: AddHistoryEntryInput) => ExperimentHistoryEntry;
  removeEntry: (id: string) => void;
  clearHistory: () => void;
  toggleCompare: (id: string) => void;
  clearCompare: () => void;
}

/** Migrate any stored version to the current shape; unknown data is dropped. */
export function migratePersistedHistory(persisted: unknown): PersistedHistory {
  if (isRecordObject(persisted)) {
    return { entries: sanitizeHistoryEntries(persisted.entries) };
  }
  return { entries: [] };
}

function createEntryId(existing: readonly ExperimentHistoryEntry[]): string {
  const stamp = Date.now().toString(36);
  let id = `run-${stamp}`;
  let suffix = 1;
  while (existing.some((entry) => entry.id === id)) {
    id = `run-${stamp}-${suffix}`;
    suffix += 1;
  }
  return id;
}

/* ------------------------------------------------------------------ storage */

function createSafeStorage(): PersistStorage<PersistedHistory> {
  return {
    getItem: (name) => {
      if (typeof localStorage === 'undefined') return null;
      try {
        const raw = localStorage.getItem(name);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (!isRecordObject(parsed)) return null;
        const version = typeof parsed.version === 'number' ? parsed.version : 0;
        return {
          state: migratePersistedHistory(parsed.state),
          version,
        };
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      if (typeof localStorage === 'undefined') return;
      try {
        localStorage.setItem(name, JSON.stringify(value));
      } catch {
        // Storage may be full or blocked; the in-memory history still works.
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

/* -------------------------------------------------------------------- store */

export const useExperimentHistoryStore = create<ExperimentHistoryState>()(
  persist(
    (set, get) => ({
      entries: [],
      comparedIds: [],
      addRun: (input) => {
        const existing = get().entries;
        const entry = createHistoryEntry(input, createEntryId(existing));
        const entries = capHistoryEntries([entry, ...existing]);
        const keptIds = new Set(entries.map((item) => item.id));
        set({
          entries,
          comparedIds: get().comparedIds.filter((id) => keptIds.has(id)),
        });
        return entry;
      },
      removeEntry: (id) => {
        set({
          entries: get().entries.filter((entry) => entry.id !== id),
          comparedIds: get().comparedIds.filter((comparedId) => comparedId !== id),
        });
      },
      clearHistory: () => set({ entries: [], comparedIds: [] }),
      toggleCompare: (id) => {
        const state = get();
        const target = state.entries.find((entry) => entry.id === id);
        if (!target) return;
        const current = state.comparedIds;
        if (current.includes(id)) {
          set({ comparedIds: current.filter((comparedId) => comparedId !== id) });
          return;
        }
        // Only runs of the same model can be compared. A selection from a
        // different model is reset to the newly selected run.
        const sameModel = current.filter((comparedId) => {
          const entry = state.entries.find((candidate) => candidate.id === comparedId);
          return entry !== undefined && entry.modelId === (target.modelId as HistoryModelId);
        });
        if (sameModel.length !== current.length) {
          set({ comparedIds: [id] });
          return;
        }
        if (sameModel.length >= 2) {
          set({ comparedIds: [sameModel[1] as string, id] });
          return;
        }
        set({ comparedIds: [...sameModel, id] });
      },
      clearCompare: () => set({ comparedIds: [] }),
    }),
    {
      name: HISTORY_STORAGE_KEY,
      version: HISTORY_SCHEMA_VERSION,
      storage: createSafeStorage(),
      partialize: (state) => ({ entries: state.entries }),
      migrate: (persisted) => migratePersistedHistory(persisted),
      merge: (persisted, current) => ({
        ...current,
        entries: sanitizeHistoryEntries(
          isRecordObject(persisted) ? persisted.entries : undefined,
        ),
      }),
    },
  ),
);
