import { create } from 'zustand';

export type StorageFailureReason = 'quota' | 'blocked' | 'unavailable' | 'unknown';

export interface StorageStatusState {
  /** Failed storage keys mapped to the reason the last write failed. */
  failures: Record<string, StorageFailureReason>;
  /** Number of times the app moved from a failed state back to a healthy state. */
  recoveryCount: number;
  lastRecoveredAt: number | null;
}

type PendingOperation =
  | { readonly kind: 'set'; readonly value: string; readonly baseline: string | null | undefined }
  | { readonly kind: 'remove'; readonly baseline: string | null | undefined };

/** Latest unsaved operation for each key. The newest in-memory value always wins. */
const pendingOperations = new Map<string, PendingOperation>();

export const useStorageStatusStore = create<StorageStatusState>()(() => ({
  failures: {},
  recoveryCount: 0,
  lastRecoveredAt: null,
}));

function getLocalStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // Some privacy modes throw while accessing the localStorage getter itself.
    return null;
  }
}

function readBaseline(storage: Storage, key: string): string | null | undefined {
  try {
    return storage.getItem(key);
  } catch {
    // Blocked storage can reject reads too; retry still attempts the write.
    return undefined;
  }
}

export function classifyStorageFailure(error: unknown): StorageFailureReason {
  const candidate = error as { name?: unknown; code?: unknown; message?: unknown } | null;
  const name = typeof candidate?.name === 'string' ? candidate.name : '';
  const message = typeof candidate?.message === 'string' ? candidate.message : '';
  const code = typeof candidate?.code === 'number' ? candidate.code : null;
  if (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    code === 1014 ||
    /quota|storage.*full|exceeded/i.test(message)
  ) {
    return 'quota';
  }
  if (
    name === 'SecurityError' ||
    code === 18 ||
    /blocked|denied|security|disabled|not allowed/i.test(message)
  ) {
    return 'blocked';
  }
  return 'unknown';
}

function reportFailure(key: string, reason: StorageFailureReason, operation?: PendingOperation): void {
  if (operation) pendingOperations.set(key, operation);
  const state = useStorageStatusStore.getState();
  // Repeated failures for the same key and reason must not re-notify or churn state.
  if (state.failures[key] === reason) return;
  useStorageStatusStore.setState({ failures: { ...state.failures, [key]: reason } });
}

function clearFailure(key: string): void {
  pendingOperations.delete(key);
  const state = useStorageStatusStore.getState();
  if (!(key in state.failures)) return;
  const failures = { ...state.failures };
  delete failures[key];
  const allClear = Object.keys(failures).length === 0;
  useStorageStatusStore.setState({
    failures,
    ...(allClear ? { recoveryCount: state.recoveryCount + 1, lastRecoveredAt: Date.now() } : {}),
  });
}

/** Read a persisted value. Storage read failures leave the in-memory default in place. */
export function readStorageItem(key: string): string | null {
  try {
    return getLocalStorage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/**
 * Write a persisted value. On failure, remember the latest value for retry and
 * mark the key as unsaved so the in-memory-only warning can appear.
 */
export function writeStorageItem(key: string, value: string): boolean {
  const storage = getLocalStorage();
  if (!storage) {
    reportFailure(key, 'unavailable', { kind: 'set', value, baseline: undefined });
    return false;
  }
  const baseline = readBaseline(storage, key);
  try {
    storage.setItem(key, value);
    clearFailure(key);
    return true;
  } catch (error) {
    reportFailure(key, classifyStorageFailure(error), { kind: 'set', value, baseline });
    return false;
  }
}

/** Serialize and write a persisted JSON payload with shared failure reporting. */
export function writeStorageJson(key: string, value: unknown): boolean {
  let serialized: string;
  try {
    const result = JSON.stringify(value);
    if (typeof result !== 'string') throw new Error('Persisted value is not JSON serializable.');
    serialized = result;
  } catch {
    // An unserializable value cannot be retried safely. Drop any older pending
    // write for this key so a retry cannot persist stale or invalid data.
    pendingOperations.delete(key);
    reportFailure(key, 'unknown');
    return false;
  }
  return writeStorageItem(key, serialized);
}

/** Remove a persisted value and report blocked or unavailable storage. */
export function removeStorageItem(key: string): boolean {
  const storage = getLocalStorage();
  if (!storage) {
    reportFailure(key, 'unavailable', { kind: 'remove', baseline: undefined });
    return false;
  }
  const baseline = readBaseline(storage, key);
  try {
    storage.removeItem(key);
    clearFailure(key);
    return true;
  } catch (error) {
    reportFailure(key, classifyStorageFailure(error), { kind: 'remove', baseline });
    return false;
  }
}

/** Storage adapter for zustand's createJSONStorage that reports failed writes. */
export function createSafeStateStorage() {
  return {
    getItem: (name: string) => readStorageItem(name),
    setItem: (name: string, value: string) => {
      writeStorageItem(name, value);
    },
    removeItem: (name: string) => {
      removeStorageItem(name);
    },
  };
}

export interface StorageRetryOptions {
  /**
   * Automatic retries skip a key when its stored value changed after the
   * failed write, so an older pending value cannot overwrite newer data from
   * another tab or another writer. Manual retries save the in-memory value.
   */
  readonly onlyIfUnchanged?: boolean;
}

/**
 * Retry every key that currently has an unsaved in-memory value. The function
 * returns true when no failures remain. Repeated failures keep the existing
 * warning without creating a new notification.
 */
export function retryFailedStorageWrites(options: StorageRetryOptions = {}): boolean {
  for (const [key, operation] of [...pendingOperations.entries()]) {
    try {
      const storage = getLocalStorage();
      if (!storage) {
        reportFailure(key, 'unavailable', operation);
        continue;
      }
      if (options.onlyIfUnchanged && operation.baseline !== undefined) {
        const current = storage.getItem(key);
        if (current !== operation.baseline) continue;
      }
      if (operation.kind === 'set') storage.setItem(key, operation.value);
      else storage.removeItem(key);
      clearFailure(key);
    } catch (error) {
      reportFailure(key, classifyStorageFailure(error), operation);
    }
  }
  return Object.keys(useStorageStatusStore.getState().failures).length === 0;
}

/** Clear tracking state. Used by tests and never by normal app flows. */
export function resetStorageStatus(): void {
  pendingOperations.clear();
  useStorageStatusStore.setState({ failures: {}, recoveryCount: 0, lastRecoveredAt: null });
}

// Retry once when the tab becomes active again or when another tab changes
// storage. This recovers automatically after permissions or free space return.
if (typeof window !== 'undefined') {
  const flaggedWindow = window as Window & { __neuroverseStorageRetryBound?: boolean };
  if (!flaggedWindow.__neuroverseStorageRetryBound) {
    flaggedWindow.__neuroverseStorageRetryBound = true;
    const retryAutomatically = () => {
      if (Object.keys(useStorageStatusStore.getState().failures).length > 0) {
        retryFailedStorageWrites({ onlyIfUnchanged: true });
      }
    };
    window.addEventListener('focus', retryAutomatically);
    window.addEventListener('pageshow', retryAutomatically);
    window.addEventListener('storage', (event) => {
      if (Object.keys(useStorageStatusStore.getState().failures).length === 0) return;
      // A clear in another tab removes every key. Do not automatically restore
      // pending values over that explicit action.
      if (event.key === null) return;
      // The baseline check in retryFailedStorageWrites also skips the key that
      // the other tab just wrote, which prevents storage-event loops.
      retryAutomatically();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') retryAutomatically();
    });
  }
}
