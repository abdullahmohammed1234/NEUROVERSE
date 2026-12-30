import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PREFERENCES_STORAGE_KEY } from '@/services/theme';
import { resetStorageStatus, useStorageStatusStore } from '@/stores/storageStatus';
import { renderApp } from '../support/renderApp';

let blocked = true;
const originalSetItem = Storage.prototype.setItem;

function installWriteBlock(error: 'quota' | 'security'): void {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation((key, value) => {
    if (blocked) {
      throw error === 'quota'
        ? new DOMException('Quota exceeded', 'QuotaExceededError')
        : new DOMException('Storage access denied', 'SecurityError');
    }
    return originalSetItem.call(localStorage, key, value);
  });
}

beforeEach(() => {
  blocked = true;
  resetStorageStatus();
});

afterEach(() => {
  blocked = false;
  vi.restoreAllMocks();
});

describe('local storage warning banner', () => {
  it('shows an accessible warning for quota failures, avoids duplicates, and recovers on retry', async () => {
    const user = userEvent.setup();
    installWriteBlock('quota');
    renderApp(['/']);

    const themeGroup = screen.getByRole('group', { name: 'Theme' });
    await user.click(within(themeGroup).getByRole('button', { name: 'Dark theme' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    const warning = screen.getByTestId('storage-warning');
    expect(warning).toBeVisible();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Changes are not being saved in this browser.');
    expect(alert).toHaveTextContent('kept in memory only');
    expect(alert).toHaveTextContent('may be lost after a reload or when you close this browser');
    expect(warning).toHaveTextContent('Browser storage is full.');
    expect(warning).toHaveTextContent('Export important experiments, sweeps, or protocols from DISCOVERY');
    expect(screen.getByTestId('storage-warning-keys')).toHaveTextContent('theme preference');
    expect(within(warning).getByRole('button', { name: 'Retry saving' })).toBeEnabled();
    expect(localStorage.getItem(PREFERENCES_STORAGE_KEY)).toBeNull();

    // Another failed write must not create a second alert.
    await user.click(within(themeGroup).getByRole('button', { name: 'Light theme' }));
    await user.click(within(themeGroup).getByRole('button', { name: 'Dark theme' }));
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getAllByTestId('storage-warning')).toHaveLength(1);
    expect(useStorageStatusStore.getState().failures).toEqual({
      [PREFERENCES_STORAGE_KEY]: 'quota',
    });

    // Retry while still blocked keeps the warning and shows a polite note.
    await user.click(within(warning).getByRole('button', { name: 'Retry saving' }));
    expect(screen.getByTestId('storage-warning')).toBeVisible();
    expect(screen.getByTestId('storage-retry-status')).toHaveTextContent('Still unable to save.');
    expect(screen.getAllByRole('alert')).toHaveLength(1);

    // Persistent storage becomes available again; retry writes the latest state.
    blocked = false;
    await user.click(screen.getByRole('button', { name: 'Retry saving' }));
    await waitFor(() => expect(screen.queryByTestId('storage-warning')).not.toBeInTheDocument());
    expect(screen.getByTestId('storage-recovered')).toHaveAttribute('role', 'status');
    expect(screen.getByTestId('storage-recovered')).toHaveTextContent('Local saving is available again');
    expect(JSON.parse(localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? '{}').state.theme).toBe('dark');
    expect(useStorageStatusStore.getState().failures).toEqual({});
    expect(useStorageStatusStore.getState().recoveryCount).toBe(1);
  });

  it('explains blocked browser storage', async () => {
    const user = userEvent.setup();
    installWriteBlock('security');
    renderApp(['/']);

    await user.click(within(screen.getByRole('group', { name: 'Theme' })).getByRole('button', { name: 'Dark theme' }));
    const warning = screen.getByTestId('storage-warning');
    expect(warning).toHaveTextContent('Your browser is blocking local storage.');
    expect(screen.getByRole('alert')).toHaveTextContent('may be lost after a reload or when you close this browser');
    expect(useStorageStatusStore.getState().failures[PREFERENCES_STORAGE_KEY]).toBe('blocked');
  });
});
