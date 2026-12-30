import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHALLENGE_STORAGE_KEY } from '@/challenges/types';
import { useChallengeStore } from '@/challenges/store';
import { EXPERIMENT_LIBRARY_STORAGE_KEY } from '@/experiments/importExport';
import { PROTOCOL_STORAGE_KEY } from '@/experiments/protocol';
import { SWEEP_LIBRARY_STORAGE_KEY } from '@/experiments/sweep';
import { PREFERENCES_STORAGE_KEY } from '@/services/theme';
import { useExperimentHistoryStore, HISTORY_STORAGE_KEY } from '@/stores/experimentHistoryStore';
import { useExperimentLibraryStore } from '@/stores/experimentLibraryStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useProtocolStore } from '@/stores/protocolStore';
import {
  classifyStorageFailure,
  resetStorageStatus,
  retryFailedStorageWrites,
  useStorageStatusStore,
  writeStorageItem,
  writeStorageJson,
} from '@/stores/storageStatus';
import { useSweepLibraryStore } from '@/stores/sweepLibraryStore';

const originalSetItem = Storage.prototype.setItem;

function blockWrites(errorFactory: () => unknown) {
  return vi.spyOn(Storage.prototype, 'setItem').mockImplementation((key, value) => {
    if (blocked) throw errorFactory();
    return originalSetItem.call(localStorage, key, value);
  });
}

let blocked = true;

function unblockWrites(): void {
  blocked = false;
}

beforeEach(() => {
  blocked = true;
  resetStorageStatus();
});

afterEach(() => {
  blocked = false;
  vi.restoreAllMocks();
});

describe('local storage failure tracking', () => {
  it('classifies quota, blocked, and unknown errors', () => {
    expect(classifyStorageFailure(new DOMException('full', 'QuotaExceededError'))).toBe('quota');
    expect(classifyStorageFailure({ code: 22, message: 'QuotaExceededError' })).toBe('quota');
    expect(classifyStorageFailure(new DOMException('no access', 'SecurityError'))).toBe('blocked');
    expect(classifyStorageFailure(new Error('localStorage is blocked by policy'))).toBe('blocked');
    expect(classifyStorageFailure(new Error('something else'))).toBe('unknown');
  });

  it('keeps theme changes in memory, warns once, and recovers the latest value on retry', () => {
    blockWrites(() => new DOMException('Quota exceeded', 'QuotaExceededError'));
    const notifications = vi.fn();
    const unsubscribe = useStorageStatusStore.subscribe(notifications);

    usePreferencesStore.getState().setTheme('dark');
    expect(usePreferencesStore.getState().theme).toBe('dark');
    expect(localStorage.getItem(PREFERENCES_STORAGE_KEY)).toBeNull();
    expect(useStorageStatusStore.getState().failures).toEqual({
      [PREFERENCES_STORAGE_KEY]: 'quota',
    });
    expect(notifications).toHaveBeenCalledTimes(1);

    // Repeated failed writes keep the latest value but do not create new alerts.
    usePreferencesStore.getState().setTheme('light');
    usePreferencesStore.getState().setTheme('dark');
    expect(notifications).toHaveBeenCalledTimes(1);
    expect(useStorageStatusStore.getState().failures).toEqual({
      [PREFERENCES_STORAGE_KEY]: 'quota',
    });
    unsubscribe();

    // A retry while storage is still blocked keeps the warning stable.
    expect(retryFailedStorageWrites()).toBe(false);
    expect(useStorageStatusStore.getState().recoveryCount).toBe(0);
    expect(useStorageStatusStore.getState().failures[PREFERENCES_STORAGE_KEY]).toBe('quota');

    unblockWrites();
    expect(retryFailedStorageWrites()).toBe(true);
    expect(useStorageStatusStore.getState().failures).toEqual({});
    expect(useStorageStatusStore.getState().recoveryCount).toBe(1);
    expect(JSON.parse(localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? '{}').state.theme).toBe('dark');
  });

  it('recovers automatically when the window regains focus', () => {
    blockWrites(() => new DOMException('Storage access denied', 'SecurityError'));
    usePreferencesStore.getState().setTheme('dark');
    expect(useStorageStatusStore.getState().failures[PREFERENCES_STORAGE_KEY]).toBe('blocked');
    expect(localStorage.getItem(PREFERENCES_STORAGE_KEY)).toBeNull();

    unblockWrites();
    window.dispatchEvent(new Event('focus'));
    expect(useStorageStatusStore.getState().failures).toEqual({});
    expect(useStorageStatusStore.getState().recoveryCount).toBe(1);
    expect(JSON.parse(localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? '{}').state.theme).toBe('dark');
  });

  it('reports failures from all six persisted stores and flushes them together', () => {
    blockWrites(() => new DOMException('Quota exceeded', 'QuotaExceededError'));
    useChallengeStore.setState({ progress: {} });

    usePreferencesStore.getState().setTheme('dark');
    useExperimentHistoryStore.getState().clearHistory();
    useExperimentLibraryStore.getState().clearLibrary();
    useSweepLibraryStore.getState().clearSweeps();
    useProtocolStore.getState().clearProtocols();
    useChallengeStore.getState().markStarted('make-neuron-fire');

    const expectedKeys = [
      PREFERENCES_STORAGE_KEY,
      HISTORY_STORAGE_KEY,
      EXPERIMENT_LIBRARY_STORAGE_KEY,
      SWEEP_LIBRARY_STORAGE_KEY,
      PROTOCOL_STORAGE_KEY,
      CHALLENGE_STORAGE_KEY,
    ];
    expect(Object.keys(useStorageStatusStore.getState().failures).sort()).toEqual([...expectedKeys].sort());
    expect(Object.values(useStorageStatusStore.getState().failures).every((reason) => reason === 'quota')).toBe(true);

    unblockWrites();
    expect(retryFailedStorageWrites()).toBe(true);
    for (const key of expectedKeys) expect(localStorage.getItem(key)).not.toBeNull();
    expect(useStorageStatusStore.getState().failures).toEqual({});
  });

  it('does not throw when a payload cannot be serialized', () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(writeStorageJson('neuroverse.test', circular)).toBe(false);
    expect(useStorageStatusStore.getState().failures['neuroverse.test']).toBe('unknown');
    expect(localStorage.getItem('neuroverse.test')).toBeNull();
  });

  it('drops an older pending value when a newer value cannot be serialized', () => {
    const key = 'neuroverse.test.serialization';
    localStorage.removeItem(key);
    blockWrites(() => new DOMException('Quota exceeded', 'QuotaExceededError'));
    expect(writeStorageJson(key, { version: 1 })).toBe(false);
    expect(useStorageStatusStore.getState().failures[key]).toBe('quota');

    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(writeStorageJson(key, circular)).toBe(false);
    expect(useStorageStatusStore.getState().failures[key]).toBe('unknown');

    // The stale valid value must not be retried, and invalid text must never be written.
    unblockWrites();
    expect(retryFailedStorageWrites()).toBe(false);
    expect(localStorage.getItem(key)).toBeNull();

    // A later serializable save succeeds and clears the warning.
    expect(writeStorageJson(key, { version: 2 })).toBe(true);
    expect(JSON.parse(localStorage.getItem(key) ?? 'null')).toEqual({ version: 2 });
    expect(useStorageStatusStore.getState().failures).toEqual({});
  });

  it('does not let an automatic retry overwrite a newer stored value', () => {
    const key = 'neuroverse.test.automatic-retry';
    localStorage.removeItem(key);
    blockWrites(() => new DOMException('Quota exceeded', 'QuotaExceededError'));
    expect(writeStorageItem(key, 'older-pending')).toBe(false);
    expect(useStorageStatusStore.getState().failures[key]).toBe('quota');

    // Another tab or writer saves newer data before this tab retries.
    unblockWrites();
    originalSetItem.call(localStorage, key, 'newer-external');
    window.dispatchEvent(new Event('focus'));
    expect(localStorage.getItem(key)).toBe('newer-external');
    expect(useStorageStatusStore.getState().failures[key]).toBe('quota');

    window.dispatchEvent(new StorageEvent('storage', { key, newValue: 'newer-external' }));
    expect(localStorage.getItem(key)).toBe('newer-external');
    expect(useStorageStatusStore.getState().failures[key]).toBe('quota');

    // An explicit clear in another tab (key === null) is not undone automatically.
    localStorage.removeItem(key);
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(localStorage.getItem(key)).toBeNull();
    expect(useStorageStatusStore.getState().failures[key]).toBe('quota');

    // Manual retry is an explicit save and flushes the latest in-memory value.
    expect(retryFailedStorageWrites()).toBe(true);
    expect(localStorage.getItem(key)).toBe('older-pending');
    expect(useStorageStatusStore.getState().failures).toEqual({});
  });
});
