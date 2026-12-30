import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';
import { readStorageItem, removeStorageItem, writeStorageJson } from '@/stores/storageStatus';
import {
  CIRCUIT_LIBRARY_SCHEMA_VERSION,
  CIRCUIT_LIBRARY_STORAGE_KEY,
  MAX_SAVED_CIRCUITS,
  sanitizeStoredCircuits,
  type CircuitRecord,
} from '@/engine/networks/circuit';

export {
  CIRCUIT_LIBRARY_SCHEMA_VERSION,
  CIRCUIT_LIBRARY_STORAGE_KEY,
  MAX_SAVED_CIRCUITS,
} from '@/engine/networks/circuit';

/**
 * NEUROPATH circuit library. Stored separately from per-lab run history
 * (`neuroverse.history`) and experiment/sweep libraries: up to 24 circuit
 * records in `neuroverse.circuits` (schema 1). Every record is re-validated
 * defensively on hydration and import.
 */
interface PersistedCircuitLibrary {
  circuits: CircuitRecord[];
}

export interface CircuitLibraryState {
  circuits: CircuitRecord[];
  addCircuit: (record: CircuitRecord) => { ok: boolean; message: string };
  replaceCircuit: (record: CircuitRecord) => boolean;
  removeCircuit: (id: string) => void;
  clearCircuits: () => void;
}

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function migratePersistedCircuitLibrary(persisted: unknown): PersistedCircuitLibrary {
  if (isRecordObject(persisted)) {
    return { circuits: sanitizeStoredCircuits(persisted.circuits) };
  }
  return { circuits: [] };
}

function createSafeStorage(): PersistStorage<PersistedCircuitLibrary> {
  return {
    getItem: (name) => {
      try {
        const raw = readStorageItem(name);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (!isRecordObject(parsed)) return null;
        const version = typeof parsed.version === 'number' ? parsed.version : 0;
        return { state: migratePersistedCircuitLibrary(parsed.state), version };
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      writeStorageJson(name, value);
    },
    removeItem: (name) => {
      removeStorageItem(name);
    },
  };
}

export const useCircuitLibraryStore = create<CircuitLibraryState>()(
  persist(
    (set, get) => ({
      circuits: [],
      addCircuit: (record) => {
        const existing = get().circuits;
        if (existing.some((item) => item.id === record.id)) {
          return { ok: false, message: `A circuit with ID "${record.id}" is already in the circuit library.` };
        }
        if (existing.length >= MAX_SAVED_CIRCUITS) {
          return {
            ok: false,
            message: `The circuit library is full (${MAX_SAVED_CIRCUITS} circuits). Delete a circuit before saving another.`,
          };
        }
        set({ circuits: [record, ...existing] });
        return { ok: true, message: 'Circuit saved to the local circuit library.' };
      },
      replaceCircuit: (record) => {
        const existing = get().circuits;
        if (!existing.some((item) => item.id === record.id)) return false;
        set({ circuits: existing.map((item) => (item.id === record.id ? record : item)) });
        return true;
      },
      removeCircuit: (id) => {
        set({ circuits: get().circuits.filter((item) => item.id !== id) });
      },
      clearCircuits: () => set({ circuits: [] }),
    }),
    {
      name: CIRCUIT_LIBRARY_STORAGE_KEY,
      version: CIRCUIT_LIBRARY_SCHEMA_VERSION,
      storage: createSafeStorage(),
      partialize: (state) => ({ circuits: state.circuits }),
      migrate: (persisted) => migratePersistedCircuitLibrary(persisted),
      merge: (persisted, current) => ({
        ...current,
        circuits: sanitizeStoredCircuits(
          isRecordObject(persisted) ? persisted.circuits : undefined,
        ),
      }),
    },
  ),
);
