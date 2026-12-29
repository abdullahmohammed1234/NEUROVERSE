import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';
import {
  MAX_SAVED_SWEEPS,
  registerSweepIds,
  sanitizeStoredSweeps,
  SWEEP_LIBRARY_SCHEMA_VERSION,
  SWEEP_LIBRARY_STORAGE_KEY,
  type SweepRecord,
} from '@/experiments/sweep';

export {
  MAX_SAVED_SWEEPS,
  SWEEP_LIBRARY_SCHEMA_VERSION,
  SWEEP_LIBRARY_STORAGE_KEY,
} from '@/experiments/sweep';

/**
 * PARAMETER LAB sweep library.
 *
 * Deliberately separate from per-model run history (`neuroverse.history`,
 * schema 1, 12 per model / 36 total) and from the DISCOVERY experiment library
 * (`neuroverse.experiments`, schema 1, 24 saved experiments). This store keeps
 * up to 24 separately versioned sweep records in `neuroverse.sweeps` (schema
 * 1). Every record is re-validated defensively on hydration and import.
 */
interface PersistedSweepLibrary {
  sweeps: SweepRecord[];
}

export interface SweepLibraryState {
  sweeps: SweepRecord[];
  addSweep: (record: SweepRecord) => { ok: boolean; message: string };
  removeSweep: (id: string) => void;
  clearSweeps: () => void;
}

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function migratePersistedSweepLibrary(persisted: unknown): PersistedSweepLibrary {
  if (isRecordObject(persisted)) {
    const sweeps = sanitizeStoredSweeps(persisted.sweeps);
    registerSweepIds(sweeps.map((item) => item.id));
    return { sweeps };
  }
  return { sweeps: [] };
}

function createSafeStorage(): PersistStorage<PersistedSweepLibrary> {
  return {
    getItem: (name) => {
      if (typeof localStorage === 'undefined') return null;
      try {
        const raw = localStorage.getItem(name);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (!isRecordObject(parsed)) return null;
        const version = typeof parsed.version === 'number' ? parsed.version : 0;
        return { state: migratePersistedSweepLibrary(parsed.state), version };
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

export const useSweepLibraryStore = create<SweepLibraryState>()(
  persist(
    (set, get) => ({
      sweeps: [],
      addSweep: (record) => {
        const existing = get().sweeps;
        if (existing.some((item) => item.id === record.id)) {
          return { ok: false, message: `A sweep with ID "${record.id}" is already in the sweep library.` };
        }
        if (existing.length >= MAX_SAVED_SWEEPS) {
          return {
            ok: false,
            message: `The sweep library is full (${MAX_SAVED_SWEEPS} sweeps). Delete a sweep before saving another.`,
          };
        }
        registerSweepIds([...existing.map((item) => item.id), record.id]);
        set({ sweeps: [record, ...existing] });
        return { ok: true, message: 'Sweep saved to the local sweep library.' };
      },
      removeSweep: (id) => {
        const sweeps = get().sweeps.filter((item) => item.id !== id);
        registerSweepIds(sweeps.map((item) => item.id));
        set({ sweeps });
      },
      clearSweeps: () => {
        registerSweepIds([]);
        set({ sweeps: [] });
      },
    }),
    {
      name: SWEEP_LIBRARY_STORAGE_KEY,
      version: SWEEP_LIBRARY_SCHEMA_VERSION,
      storage: createSafeStorage(),
      partialize: (state) => ({ sweeps: state.sweeps }),
      migrate: (persisted) => migratePersistedSweepLibrary(persisted),
      merge: (persisted, current) => {
        const sweeps = sanitizeStoredSweeps(isRecordObject(persisted) ? persisted.sweeps : undefined);
        registerSweepIds(sweeps.map((item) => item.id));
        return { ...current, sweeps };
      },
    },
  ),
);
