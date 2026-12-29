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

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isBoundedString(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length <= maxLength;
}

function isNonEmptyBoundedString(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength;
}

function isStringList(value: unknown, maxItems: number, maxLength: number): value is string[] {
  return Array.isArray(value) && value.length <= maxItems && value.every((item) => isBoundedString(item, maxLength));
}

function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && !Number.isNaN(Date.parse(value));
}

function sanitizeProtocol(value: unknown): ExperimentProtocol | null {
  if (!isObject(value) || value.schemaVersion !== PROTOCOL_SCHEMA_VERSION) return null;
  if (!isNonEmptyBoundedString(value.id, 200) || !isNonEmptyBoundedString(value.title, 300)) return null;
  if (!isBoundedString(value.researchQuestion, 5000) || !isBoundedString(value.hypothesis, 5000)) return null;
  if (!isBoundedString(value.background, 10000) || !isBoundedString(value.controlledNotes, 4000)) return null;
  if (!isBoundedString(value.dependentVariable, 1000) || !isBoundedString(value.plannedAnalysis, 5000)) return null;
  if (!isBoundedString(value.expectedLimitationsNotes, 6000)) return null;
  if (!isNonEmptyBoundedString(value.modelId, 100) || !isNonEmptyBoundedString(value.modelVersion, 40)) return null;
  if (!isNonEmptyBoundedString(value.laboratoryId, 100)) return null;
  if (!isIsoTimestamp(value.createdAt) || !isIsoTimestamp(value.updatedAt)) return null;

  const variable = value.independentVariable;
  if (!isObject(variable) || !isNonEmptyBoundedString(variable.key, 100)) return null;
  if (!isBoundedString(variable.label, 200) || !isBoundedString(variable.unit, 100)) return null;
  if (!isFiniteNumber(variable.min) || !isFiniteNumber(variable.max) || !isFiniteNumber(variable.plannedValue)) return null;
  if (variable.min >= variable.max) return null;

  const seed = value.seedPolicy;
  if (!isObject(seed) || (seed.mode !== 'deterministic' && seed.mode !== 'fixed' && seed.mode !== 'increment')) return null;
  if (!Number.isInteger(seed.baseSeed) || (seed.baseSeed as number) < 0) return null;
  if (!(seed.seedParameterKey === null || isNonEmptyBoundedString(seed.seedParameterKey, 100))) return null;
  if (!isNonEmptyBoundedString(seed.description, 1000)) return null;

  if (!isObject(value.initialConditions)) return null;
  for (const [key, item] of Object.entries(value.initialConditions)) {
    if (key.length === 0 || key.length > 100) return null;
    if (isFiniteNumber(item) || typeof item === 'boolean' || typeof item === 'string') {
      if (typeof item === 'string' && item.length > 500) return null;
    } else if (Array.isArray(item)) {
      if (item.length > 100 || !item.every((entry) => isFiniteNumber(entry))) return null;
    } else {
      return null;
    }
  }

  if (!isStringList(value.controlledVariables, 200, 500)) return null;
  if (!isStringList(value.expectedLimitations, 1000, 6000)) return null;
  if (!Array.isArray(value.parameterRanges) || value.parameterRanges.length > 100) return null;
  for (const range of value.parameterRanges) {
    if (!isObject(range)) return null;
    if (!isNonEmptyBoundedString(range.key, 100) || !isBoundedString(range.label, 200) || !isBoundedString(range.unit, 100)) return null;
    if (!isFiniteNumber(range.min) || !isFiniteNumber(range.max)) return null;
  }

  return value as unknown as ExperimentProtocol;
}

/** Strictly validate stored protocol records so malformed browser storage cannot crash the Designer or Report Studio. */
export function sanitizeStoredProtocols(raw: unknown): ExperimentProtocol[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const kept: ExperimentProtocol[] = [];
  for (const item of raw) {
    if (kept.length >= MAX_SAVED_PROTOCOLS) break;
    const protocol = sanitizeProtocol(item);
    if (!protocol || seen.has(protocol.id)) continue;
    seen.add(protocol.id);
    kept.push(protocol);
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
