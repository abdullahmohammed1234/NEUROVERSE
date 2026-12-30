import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { useExperimentHistoryStore } from '@/stores/experimentHistoryStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import { resetStorageStatus } from '@/stores/storageStatus';
import { installBrowserMocks, resetMediaQueries } from './support/browserMocks';

installBrowserMocks();
// Lazy laboratory chunks resolve through real dynamic imports in tests; give
// findBy/waitFor enough time when many test files load them in parallel.
configure({ asyncUtilTimeout: 5000 });

beforeEach(() => {
  resetMediaQueries();
  resetStorageStatus();
  usePreferencesStore.setState({ theme: 'system' });
  useWorkspaceStore.setState({ previewFigure: 'neuron' });
  useExperimentHistoryStore.setState({ entries: [], comparedIds: [] });
  localStorage.clear();
  document.documentElement.dataset.theme = 'light';
  document.documentElement.style.colorScheme = '';
});

afterEach(() => {
  cleanup();
});
