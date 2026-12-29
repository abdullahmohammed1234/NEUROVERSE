import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';
import {
  MAX_SAVED_PROTOCOLS,
  PROTOCOL_SCHEMA_VERSION,
  PROTOCOL_STORAGE_KEY,
  PROTOCOL_STORAGE_SCHEMA_VERSION,
  type ExperimentProtocol,
} from '@/experiments/protocol';

interface PersistedProtocols {
  protocols: ExperimentProtocol[];
}

export interface ProtocolStoreState {
  protocols: ExperimentProtocol[];
  addProtocol: (protocol: ExperimentProtocol) => { ok: boolean; message: string };
  removeProtocol: (id: string) => void;
  clearProtocols: () => void;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sanitizeStoredProtocols(raw: unknown): ExperimentProtocol[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const kept: ExperimentProtocol[] = [];
  for (const item of raw) {
    if (kept.length >= MAX_SAVED_PROTOCOLS) break;
    if (!isObject(item) || item.schemaVersion !== PROTOCOL_SCHEMA_VERSION) continue;
    if (typeof item.id !== 'string' || item.id.length === 0 || typeof item.title !== 'string') continue;
    if (typeof item.modelId !== 'string' || typeof item.modelVersion !== 'string') continue;
    if (!isObject(item.independentVariable) || typeof item.independentVariable.key !== 'string') continue;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    kept.push(item as unknown as ExperimentProtocol);
  }
  return kept;
}

function createSafeStorage(): PersistStorage<PersistedProtocols> {
  return {
    getItem: (name) => {
      if (typeof localStorage === 'undefined') return null;
      try {
        const raw = localStorage.getItem(name);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (!isObject(parsed)) return null;
        return {
          state: { protocols: sanitizeStoredProtocols(isObject(parsed.state) ? parsed.state.protocols : undefined) },
          version: typeof parsed.version === 'number' ? parsed.version : 0,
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
        // The in-memory protocol library remains usable when storage is blocked.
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

export const useProtocolStore = create<ProtocolStoreState>()(
  persist(
    (set, get) => ({
      protocols: [],
      addProtocol: (protocol) => {
        const existing = get().protocols;
        if (existing.some((item) => item.id === protocol.id)) {
          return { ok: false, message: `A protocol with ID "${protocol.id}" already exists.` };
        }
        if (existing.length >= MAX_SAVED_PROTOCOLS) {
          return { ok: false, message: `The protocol library is full (${MAX_SAVED_PROTOCOLS}). Delete a protocol before saving another.` };
        }
        set({ protocols: [protocol, ...existing] });
        return { ok: true, message: 'Protocol saved locally.' };
      },
      removeProtocol: (id) => set({ protocols: get().protocols.filter((item) => item.id !== id) }),
      clearProtocols: () => set({ protocols: [] }),
    }),
    {
      name: PROTOCOL_STORAGE_KEY,
      version: PROTOCOL_STORAGE_SCHEMA_VERSION,
      storage: createSafeStorage(),
      partialize: (state) => ({ protocols: state.protocols }),
      merge: (persisted, current) => ({
        ...current,
        protocols: sanitizeStoredProtocols(isObject(persisted) ? persisted.protocols : undefined),
      }),
    },
  ),
);
