import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { APP_VERSION } from '@/config/app';
import type { SimulationParameters } from '@/engine/core';
import {
  clonedDefaultParameters,
  createExperimentResearchPackage,
  executeExperiment,
  exportResearchPackageJson,
  getExperimentAdapter,
} from '@/experiments';
import type { ExperimentRecord } from '@/experiments/types';
import { HISTORY_STORAGE_KEY, useExperimentHistoryStore } from '@/stores/experimentHistoryStore';
import { useExperimentLibraryStore } from '@/stores/experimentLibraryStore';
import { useResearchPackageStore } from '@/stores/researchPackageStore';
import { renderApp } from '../support/renderApp';

function stamp(second: number): string {
  return new Date(Date.UTC(2026, 11, 28, 12, 0, second)).toISOString();
}

function makeRecord(
  modelId: string,
  options: { id: string; title: string; second: number },
): ExperimentRecord {
  const adapter = getExperimentAdapter(modelId)!;
  const parameters = clonedDefaultParameters(modelId) as SimulationParameters;
  const settings = adapter.defaultSettings(parameters);
  return executeExperiment(
    {
      title: options.title,
      researchQuestion: `Question for ${options.title}?`,
      description: 'Integration-test saved record for research packages.',
      modelId,
      parameters,
      settings,
      initialCondition: adapter.defaultInitialValue(parameters),
    },
    {
      id: options.id,
      createdAt: stamp(options.second),
      executedAt: stamp(options.second),
      computeTimeMs: 1.5,
      appVersion: APP_VERSION,
      origin: 'local',
    },
  ).record;
}

function makeFile(content: string, name = 'research-package.json'): File {
  const file = new File([content], name, { type: 'application/json' });
  Object.defineProperty(file, 'text', { value: () => Promise.resolve(content) });
  return file;
}

beforeEach(() => {
  useExperimentLibraryStore.setState({ experiments: [] });
  useResearchPackageStore.setState({ packages: [] });
  useExperimentHistoryStore.setState({ entries: [], comparedIds: [] });
  localStorage.clear();
});

describe('DISCOVERY research packages', () => {
  it('creates a package from a saved experiment, recomputes explicitly, imports as stored data, rejects malformed files, and deletes with confirmation', async () => {
    useExperimentLibraryStore.setState({
      experiments: [
        makeRecord('neurogenesis-lif', { id: 'pkg-exp-1', title: 'LIF evidence record', second: 1 }),
        makeRecord('neurogenesis-lif', { id: 'pkg-exp-2', title: 'Second LIF record', second: 2 }),
      ],
    });

    renderApp(['/labs/discovery?tab=packages']);
    await screen.findByTestId('research-packages');
    expect(screen.getByTestId('package-library-empty')).toBeInTheDocument();

    // The create action is blocked until a saved experiment is selected.
    const createButton = screen.getByTestId('create-package-from-experiment');
    expect(createButton).toBeDisabled();
    fireEvent.change(screen.getByTestId('package-experiment-select'), { target: { value: 'pkg-exp-1' } });
    expect(createButton).toBeEnabled();

    fireEvent.change(screen.getByLabelText(/Package title/), { target: { value: 'Packaged LIF experiment' } });
    fireEvent.change(screen.getByLabelText(/Hypothesis/), {
      target: { value: 'Larger current raises the firing rate.' },
    });
    fireEvent.click(createButton);

    await waitFor(() => expect(useResearchPackageStore.getState().packages).toHaveLength(1));
    const created = useResearchPackageStore.getState().packages[0]!;
    expect(created.provenance.origin).toBe('original');
    expect(created.title).toBe('Packaged LIF experiment');
    expect(created.researchQuestion).toBe('Question for LIF evidence record?');

    const inspector = await screen.findByTestId('package-inspector');
    expect(screen.getByTestId('package-origin')).toHaveTextContent('Original stored results');
    expect(inspector).toHaveTextContent('Packaged LIF experiment');
    expect(inspector).toHaveTextContent('Configuration hash');
    expect(inspector).toHaveTextContent('neurogenesis-lif v1.0.0');
    expect(inspector).toHaveTextContent('Hypothesis: Larger current raises the firing rate.');
    expect(inspector).toHaveTextContent('Provenance origin');
    expect(within(inspector).getByTestId('package-report')).toHaveTextContent(/Markdown report/);
    // Packaging uses stored outputs and never records a new history run.
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);

    // Explicit recompute reproduces the stored output and marks the package as recomputed.
    fireEvent.click(within(inspector).getByTestId('recompute-package'));
    await waitFor(() => expect(screen.getByTestId('package-origin')).toHaveTextContent('Recomputed results'));
    const recomputed = useResearchPackageStore.getState().packages[0]!;
    expect(recomputed.packageId).toBe(created.packageId);
    expect(recomputed.provenance.origin).toBe('recomputed');
    expect(recomputed.provenance.recomputeMatchesStored).toBe(true);
    expect(screen.getByTestId('package-feedback')).toHaveTextContent(/agree with the stored outputs/);
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);

    // Import a second valid package: stored as imported, never executed or reproduced on import.
    const secondPkg = createExperimentResearchPackage(
      useExperimentLibraryStore.getState().experiments[1]!,
      { title: 'Imported LIF package', existing: [] },
    );
    fireEvent.change(screen.getByTestId('import-package-file'), {
      target: { files: [makeFile(exportResearchPackageJson(secondPkg))] },
    });
    await waitFor(() => expect(useResearchPackageStore.getState().packages).toHaveLength(2));
    const imported = useResearchPackageStore
      .getState()
      .packages.find((pkg) => pkg.packageId === secondPkg.packageId)!;
    expect(imported.provenance.origin).toBe('imported');
    await waitFor(() => expect(screen.getByTestId('package-origin')).toHaveTextContent('Imported stored results'));
    expect(screen.getByTestId('package-feedback')).toHaveTextContent(/Imported .* as stored data/);
    expect(screen.getByTestId('package-feedback')).toHaveTextContent(/Nothing was executed automatically/);
    expect(within(screen.getByTestId('package-inspector')).getByTestId('package-warnings')).toHaveTextContent(
      /not presented as independently reproduced until Recompute succeeds/,
    );
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);
    expect(localStorage.getItem(HISTORY_STORAGE_KEY)).toBeNull();

    // Imported results become recomputed only after an explicit recompute.
    fireEvent.click(within(screen.getByTestId('package-inspector')).getByTestId('recompute-package'));
    await waitFor(() => expect(screen.getByTestId('package-origin')).toHaveTextContent('Recomputed results'));
    expect(
      useResearchPackageStore.getState().packages.find((pkg) => pkg.packageId === secondPkg.packageId)!.provenance
        .origin,
    ).toBe('recomputed');

    // A malformed file is rejected and the library is unchanged.
    fireEvent.change(screen.getByTestId('import-package-file'), {
      target: { files: [makeFile('{"format":"not-a-package"}', 'bad.json')] },
    });
    expect(await screen.findByTestId('package-import-errors')).toBeInTheDocument();
    expect(screen.getByTestId('package-feedback')).toHaveTextContent(/Import rejected/);
    expect(useResearchPackageStore.getState().packages).toHaveLength(2);

    // Delete asks for confirmation, then removes exactly the selected package.
    const entries = within(screen.getByTestId('package-list')).getAllByTestId('package-entry');
    const deletedId = entries[0]!.getAttribute('data-package-id');
    fireEvent.click(within(entries[0]!).getByTestId('delete-package'));
    expect(within(entries[0]!).getByTestId('package-delete-confirmation')).toBeInTheDocument();
    expect(useResearchPackageStore.getState().packages).toHaveLength(2);
    fireEvent.click(within(entries[0]!).getByTestId('confirm-delete-package'));
    await waitFor(() => expect(useResearchPackageStore.getState().packages).toHaveLength(1));
    expect(useResearchPackageStore.getState().packages.some((pkg) => pkg.packageId === deletedId)).toBe(false);
    expect(screen.getByTestId('package-list').querySelectorAll('[data-testid="package-entry"]')).toHaveLength(1);
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);
  }, 20000);
});
