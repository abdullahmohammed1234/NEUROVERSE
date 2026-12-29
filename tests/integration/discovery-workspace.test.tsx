import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { APP_VERSION } from '@/config/app';
import type { SimulationParameters } from '@/engine/core';
import { DEFAULT_LIF_PARAMETERS, DEFAULT_LIF_SETTINGS, runLifSimulation, summarizeLifResult } from '@/engine/neurons/lif';
import {
  clonedDefaultParameters,
  executeExperiment,
  exportExperimentJson,
  getExperimentAdapter,
  MAX_IMPORT_CHARS,
  parseExperimentImport,
} from '@/experiments';
import type { ExperimentRecord } from '@/experiments/types';
import { HISTORY_STORAGE_KEY, useExperimentHistoryStore } from '@/stores/experimentHistoryStore';
import { useExperimentLibraryStore } from '@/stores/experimentLibraryStore';
import { renderApp } from '../support/renderApp';

function stamp(second: number): string {
  return new Date(Date.UTC(2026, 11, 28, 12, 0, second)).toISOString();
}

function makeRecord(
  modelId: string,
  options: { id: string; title: string; second: number; params?: Record<string, unknown> },
): ExperimentRecord {
  const adapter = getExperimentAdapter(modelId)!;
  const parameters = { ...clonedDefaultParameters(modelId), ...(options.params ?? {}) } as SimulationParameters;
  const settings = adapter.defaultSettings(parameters);
  return executeExperiment(
    {
      title: options.title,
      researchQuestion: `Question for ${options.title}?`,
      description: 'Integration-test saved record.',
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

function makeFile(content: string, name = 'experiment.json'): File {
  const file = new File([content], name, { type: 'application/json' });
  Object.defineProperty(file, 'text', { value: () => Promise.resolve(content) });
  return file;
}

beforeEach(() => {
  useExperimentLibraryStore.setState({ experiments: [] });
  useExperimentHistoryStore.setState({ entries: [], comparedIds: [] });
  localStorage.clear();
});

describe('DISCOVERY workspace — creation, execution, saving, and reporting', () => {
  it('configures a model through its actual schema, validates, executes the existing engine, saves, and opens a full report', async () => {
    const user = userEvent.setup();
    renderApp(['/labs/discovery']);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Experiment Studio' }, { timeout: 5000 }),
    ).toBeInTheDocument();
    const main = screen.getByRole('main');

    // Ten registered models are offered; NEUROSCAPE is not a runnable model.
    const modelRadios = within(main).getAllByRole('radio');
    expect(modelRadios).toHaveLength(10);
    expect(within(main).queryByRole('radio', { name: /NEUROSCAPE/i })).toBeNull();
    expect(within(main).getByText(/NEUROGENESIS · v1\.0\.0/)).toBeInTheDocument();
    expect(within(main).getByText(/10 registered models · NEUROSCAPE excluded/)).toBeInTheDocument();

    // No model is preselected; execution is blocked until a model is chosen.
    expect(within(main).getByTestId('run-experiment')).toBeDisabled();
    expect(within(main).getByText(/Select a registered model to configure and run an experiment/)).toBeInTheDocument();

    await user.type(within(main).getByLabelText('Experiment title'), 'LIF current amplitude check');
    await user.type(
      within(main).getByLabelText('Research question or hypothesis'),
      'How does current amplitude affect spiking in the LIF model?',
    );
    await user.type(within(main).getByLabelText('Description (optional)'), 'Created in an integration test.');
    await user.click(within(main).getByRole('radio', { name: /Leaky Integrate-and-Fire/i }));

    // Actual LIF schema control appears with unit/default context, plus the LIF initial condition.
    const amplitude = await within(main).findByRole('spinbutton', { name: /^Current amplitude/ });
    expect(amplitude).toHaveValue(2);
    expect(within(main).getByRole('spinbutton', { name: /^Initial membrane potential/ })).toHaveValue(-70);
    expect(within(main).getByTestId('seed-summary')).toHaveTextContent(/Deterministic/i);
    expect(within(main).getByRole('spinbutton', { name: /^Timestep/ })).toHaveValue(0.1);

    // Invalid parameter values are reported and disable Run.
    await user.clear(amplitude);
    await user.type(amplitude, '6');
    const threshold = within(main).getByRole('spinbutton', { name: /^Spike threshold/ });
    await user.clear(threshold);
    await user.type(threshold, '-70');
    await waitFor(() => expect(within(main).getByTestId('validation-errors')).toHaveTextContent(/Threshold must be greater than/));
    expect(within(main).getByTestId('run-experiment')).toBeDisabled();

    await user.clear(threshold);
    await user.type(threshold, '-55');
    const runButton = within(main).getByTestId('run-experiment');
    await waitFor(() => expect(runButton).toBeEnabled());
    await user.click(runButton);

    const results = await within(main).findByTestId('studio-results', {}, { timeout: 4000 });
    const finalSummary = summarizeLifResult(
      runLifSimulation({ ...DEFAULT_LIF_PARAMETERS, currentAmplitude: 6 }, DEFAULT_LIF_SETTINGS, { seed: 0 }),
    );
    expect(results).toHaveTextContent('Spike count');
    expect(results).toHaveTextContent(String(finalSummary.spikeCount));
    expect(within(results).getAllByRole('img').length).toBeGreaterThan(0);
    expect(within(results).getByText('Grounded interpretation')).toBeInTheDocument();
    expect(within(results).getByText('Unsaved run')).toBeInTheDocument();

    // Nothing is saved to the library or run history until Save experiment.
    expect(useExperimentLibraryStore.getState().experiments).toHaveLength(0);
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);
    const saveButton = within(main).getByTestId('save-experiment');
    await user.click(saveButton);
    expect(await within(main).findByText('Saved to library')).toBeInTheDocument();
    expect(useExperimentLibraryStore.getState().experiments).toHaveLength(1);
    const saved = useExperimentLibraryStore.getState().experiments[0]!;
    expect(saved.title).toBe('LIF current amplitude check');
    expect(saved.modelId).toBe('neurogenesis-lif');
    expect(saved.parameters.currentAmplitude).toBe(6);
    expect(saved.summary.spikeCount).toBe(finalSummary.spikeCount);
    expect(saved.origin).toBe('local');
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);
    expect(localStorage.getItem(HISTORY_STORAGE_KEY)).toBeNull();

    // Saved experiment opens a complete A–G report built from actual values.
    await user.click(within(main).getByTestId('open-report'));
    expect(await within(main).findByTestId('experiment-report')).toBeInTheDocument();
    for (const letter of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) {
      expect(within(main).getByRole('heading', { level: 2, name: new RegExp(`^${letter}\\.`) })).toBeInTheDocument();
    }
    const report = within(main).getByTestId('experiment-report');
    expect(report).toHaveTextContent('LIF current amplitude check');
    expect(report).toHaveTextContent('Spike count');
    expect(report).toHaveTextContent(String(finalSummary.spikeCount));
    expect(report).toHaveTextContent('Observation vs interpretation');
    expect(report).toHaveTextContent('peer-reviewed research paper');
    expect(report).toHaveTextContent('makes no claim of scientific validation');
    expect(report).toHaveTextContent('Hodgkin, A. L.');
    expect(report).toHaveTextContent('doi:10.1113/jphysiol.1952.sp004764');
  }, 20000);
});

describe('DISCOVERY workspace — library, comparison, import, recompute, duplicate, delete', () => {
  it('supports search, filters, compatible and incompatible comparison, duplication, and deletion with confirmation', async () => {
    const user = userEvent.setup();
    const lifA = makeRecord('neurogenesis-lif', { id: 'exp-lif-a', title: 'LIF amplitude 4', second: 1, params: { currentAmplitude: 4 } });
    const lifB = makeRecord('neurogenesis-lif', { id: 'exp-lif-b', title: 'LIF amplitude 6', second: 2, params: { currentAmplitude: 6 } });
    const ddm = makeRecord('cognition-ddm', { id: 'exp-ddm', title: 'DDM baseline', second: 3, params: { trialCount: 20 } });
    const store = useExperimentLibraryStore.getState();
    expect(store.addExperiment(lifA).ok).toBe(true);
    expect(store.addExperiment(lifB).ok).toBe(true);
    expect(store.addExperiment(ddm).ok).toBe(true);

    renderApp(['/labs/discovery?tab=library']);
    const main = screen.getByRole('main');
    const library = await within(main).findByTestId('discovery-library', {}, { timeout: 5000 });
    expect(within(library).getAllByTestId('library-entry')).toHaveLength(3);
    expect(library).toHaveTextContent('3 of 24 local experiments saved in this browser');

    // Search.
    await user.type(within(library).getByLabelText('Search'), 'DDM');
    expect(within(library).getAllByTestId('library-entry')).toHaveLength(1);
    expect(within(library).getByText('DDM baseline')).toBeInTheDocument();
    await user.clear(within(library).getByLabelText('Search'));

    // Laboratory filter then model filter.
    await user.selectOptions(within(library).getByLabelText('Filter by laboratory'), 'neurogenesis');
    expect(within(library).getAllByTestId('library-entry')).toHaveLength(2);
    expect(within(library).getByLabelText('Filter by model')).toHaveValue('all');
    await user.click(within(library).getByRole('button', { name: 'Clear filters' }));

    // Sort by title.
    await user.selectOptions(within(library).getByLabelText('Sort'), 'title');
    const sortedTitles = within(library).getAllByTestId('library-entry').map((entry) => within(entry).getByRole('heading').textContent);
    expect(sortedTitles).toEqual(['DDM baseline', 'LIF amplitude 4', 'LIF amplitude 6']);
    await user.selectOptions(within(library).getByLabelText('Sort'), 'newest');

    // Compatible same-model comparison shows actual configuration and metric differences.
    const entryA = within(library).getAllByTestId('library-entry').find((entry) => entry.getAttribute('data-experiment-id') === 'exp-lif-a')!;
    const entryB = within(library).getAllByTestId('library-entry').find((entry) => entry.getAttribute('data-experiment-id') === 'exp-lif-b')!;
    const entryDdm = within(library).getAllByTestId('library-entry').find((entry) => entry.getAttribute('data-experiment-id') === 'exp-ddm')!;
    await user.click(within(entryA).getByTestId('compare-toggle'));
    await user.click(within(entryB).getByTestId('compare-toggle'));
    const compatible = await within(library).findByTestId('library-comparison');
    expect(within(compatible).getByText(/Same model and version · v1\.0\.0/)).toBeInTheDocument();
    expect(within(compatible).getByText(/Differing configuration/)).toBeInTheDocument();
    expect(within(compatible).getAllByText(/Current amplitude \(nA\)/).length).toBeGreaterThan(0);
    expect(within(compatible).getByText(/Actual time-series differences/)).toBeInTheDocument();
    expect(within(compatible).getAllByText(/Final y differs/).length).toBeGreaterThan(0);

    // Incompatible cross-model comparison is rejected with an explicit explanation.
    await user.click(within(library).getByRole('button', { name: 'Clear selection' }));
    await user.click(within(entryA).getByTestId('compare-toggle'));
    await user.click(within(entryDdm).getByTestId('compare-toggle'));
    const incompatible = await within(library).findByTestId('comparison-incompatible');
    expect(incompatible).toHaveTextContent(/Different models have different parameters, units, and output definitions/);
    expect(incompatible).toHaveTextContent(/does not invent a shared metric/);

    // Duplicate configuration loads an unsaved copy into the studio without copying results.
    await user.click(within(library).getByRole('button', { name: 'Clear selection' }));
    await user.click(within(entryA).getByTestId('duplicate-experiment'));
    expect(await within(main).findByTestId('discovery-studio')).toBeInTheDocument();
    expect(within(main).getByLabelText('Experiment title')).toHaveValue('LIF amplitude 4 (copy)');
    expect(within(main).getByTestId('studio-status')).toHaveTextContent(/Configuration duplicated from “LIF amplitude 4”/);
    expect(within(main).queryByTestId('studio-results')).toBeNull();
    expect(useExperimentLibraryStore.getState().experiments).toHaveLength(3);
    const copiedAmplitude = within(main).getByRole('spinbutton', { name: /^Current amplitude/ }) as HTMLInputElement;
    expect(copiedAmplitude.value).toBe('4');

    // Back to library: delete asks for confirmation and only removes after confirmation.
    await user.click(within(main).getByRole('button', { name: /^Library/ }));
    const libraryAgain = await within(main).findByTestId('discovery-library');
    expect(within(libraryAgain).getAllByTestId('library-entry')).toHaveLength(3);
    const deleteEntry = within(libraryAgain).getAllByTestId('library-entry').find((entry) => entry.getAttribute('data-experiment-id') === 'exp-ddm')!;
    await user.click(within(deleteEntry).getByTestId('delete-experiment'));
    expect(await within(deleteEntry).findByTestId('delete-confirmation')).toBeInTheDocument();
    expect(useExperimentLibraryStore.getState().experiments).toHaveLength(3);
    await user.click(within(deleteEntry).getByRole('button', { name: 'Cancel' }));
    expect(within(libraryAgain).queryByTestId('delete-confirmation')).toBeNull();
    await user.click(within(deleteEntry).getByTestId('delete-experiment'));
    await user.click(await within(libraryAgain).findByTestId('confirm-delete'));
    await waitFor(() => expect(useExperimentLibraryStore.getState().experiments).toHaveLength(2));
    expect(within(libraryAgain).queryByText('DDM baseline')).toBeNull();
    expect(within(libraryAgain).getByTestId('library-feedback')).toHaveTextContent(/Deleted “DDM baseline”/);

    // Delete confirmation is never shown when opening a report; report has no automatic execution.
    const openButton = within(within(libraryAgain).getAllByTestId('library-entry')[0]!).getByTestId('open-experiment');
    await user.click(openButton);
    expect(await within(main).findByTestId('experiment-report')).toBeInTheDocument();
  }, 20000);

  it('imports validated JSON without executing, labels provenance, recomputes explicitly, and archives unavailable versions', async () => {
    const user = userEvent.setup();
    const validImport = makeRecord('neurogenesis-lif', { id: 'exp-import-valid', title: 'Imported LIF', second: 5, params: { currentAmplitude: 5 } });
    const validJson = exportExperimentJson(validImport, stamp(6));
    const badJson = JSON.stringify({
      format: 'neuroverse.experiment',
      exportSchemaVersion: 1,
      exportedAt: stamp(6),
      application: { name: 'NEUROVERSE', version: APP_VERSION },
      engineSpecVersion: '0.2.0',
      experiment: { schemaVersion: 1 },
    });

    const unknownSource = makeRecord('neurogenesis-lif', { id: 'exp-archive-me', title: 'Legacy model import', second: 7 });
    const unknownEnvelope = JSON.parse(exportExperimentJson(unknownSource, stamp(8)));
    unknownEnvelope.experiment.modelId = 'legacy-model';
    unknownEnvelope.experiment.modelVersion = '9.9.9';
    unknownEnvelope.experiment.laboratoryId = 'legacy';
    unknownEnvelope.experiment.id = 'exp-archive-import';
    unknownEnvelope.experiment.title = 'Unavailable version record';
    const archivedResult = parseExperimentImport(JSON.stringify(unknownEnvelope), stamp(9));
    expect(archivedResult.ok).toBe(true);
    expect(archivedResult.record?.execution.status).toBe('archived');

    renderApp(['/labs/discovery?tab=library']);
    const main = screen.getByRole('main');
    const library = await within(main).findByTestId('discovery-library', {}, { timeout: 5000 });
    const fileInput = within(library).getByLabelText('Import experiment JSON file') as HTMLInputElement;

    // Malformed import is rejected with explicit errors and nothing is stored or executed.
    await user.upload(fileInput, makeFile(badJson, 'bad.json'));
    const importErrors = await within(library).findByTestId('import-errors');
    expect(importErrors).toHaveTextContent(/Missing required fields/i);
    expect(useExperimentLibraryStore.getState().experiments).toHaveLength(0);
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);

    // Valid import is added as imported stored results without recomputation.
    await user.upload(fileInput, makeFile(validJson, 'valid.json'));
    await waitFor(() => expect(useExperimentLibraryStore.getState().experiments).toHaveLength(1));
    const imported = useExperimentLibraryStore.getState().experiments[0]!;
    expect(imported.origin).toBe('imported');
    expect(imported.importedAt).toBeTruthy();
    expect(imported.summary).toEqual(validImport.summary);
    expect(imported.execution.executedAt).toBe(validImport.execution.executedAt);
    expect(imported.execution.computeTimeMs).toBe(validImport.execution.computeTimeMs);
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);
    expect(localStorage.getItem(HISTORY_STORAGE_KEY)).toBeNull();
    const feedback = await within(library).findByTestId('library-feedback');
    expect(feedback).toHaveTextContent(/Imported “Imported LIF” as stored results\. Nothing was executed automatically/i);
    expect(await within(library).findByText('Imported · not recomputed')).toBeInTheDocument();
    const importedEntry = within(library).getAllByTestId('library-entry')[0]!;
    expect(importedEntry).toHaveTextContent(/Imported stored results — these values have not been recomputed in this build/);

    // Recompute is explicit, runs the current engine, labels the result recomputed, and reports agreement.
    await user.click(within(importedEntry).getByTestId('recompute-experiment'));
    await waitFor(() => expect(within(library).getByTestId('library-feedback')).toHaveTextContent(/agrees with the stored summary/i));
    const recomputed = useExperimentLibraryStore.getState().experiments[0]!;
    expect(recomputed.origin).toBe('recomputed');
    expect(recomputed.id).toBe('exp-import-valid');
    expect(within(library).getByText('Recomputed')).toBeInTheDocument();

    // Unavailable model version is imported as archived; recompute and duplicate are disabled.
    const archivedRecord = archivedResult.record!;
    expect(archivedRecord.origin).toBe('imported');
    await user.upload(fileInput, makeFile(JSON.stringify(unknownEnvelope), 'archive.json'));
    await waitFor(() => expect(useExperimentLibraryStore.getState().experiments).toHaveLength(2));
    expect(useExperimentLibraryStore.getState().experiments.some((item) => item.execution.status === 'archived')).toBe(true);
    const archivedEntry = within(library).getAllByTestId('library-entry').find((entry) => entry.getAttribute('data-experiment-id') === 'exp-archive-import')!;
    expect(within(archivedEntry).getByText('Archived')).toBeInTheDocument();
    expect(within(archivedEntry).getByTestId('recompute-experiment')).toBeDisabled();
    expect(within(archivedEntry).getByTestId('duplicate-experiment')).toBeDisabled();
    expect(archivedEntry).toHaveTextContent(/is not available in this build, so the record is archived/i);
    expect(within(library).getByTestId('library-feedback')).toHaveTextContent(/Imported “Unavailable version record” as archived data\. Nothing was executed/i);

    // Open archived report: archived caveats visible, no computation.
    await user.click(within(archivedEntry).getByTestId('open-experiment'));
    const report = await within(main).findByTestId('experiment-report');
    expect(within(report).getByText('Archived record')).toBeInTheDocument();
    expect(within(report).getByTestId('report-warnings')).toHaveTextContent(/cannot be recomputed/i);
    expect(report).toHaveTextContent(/Archived record: the model version is unavailable in this build, so stored results cannot be reproduced here/);
  }, 20000);

  it('uses stored data only for a version-mismatched record in the library card and report view', async () => {
    const user = userEvent.setup();
    const source = makeRecord('neurogenesis-lif', {
      id: 'exp-old-version',
      title: 'Old LIF version',
      second: 11,
      params: { currentAmplitude: 5 },
    });
    const envelope = JSON.parse(exportExperimentJson(source, stamp(12)));
    envelope.experiment.modelVersion = '0.9.0';
    const parsed = parseExperimentImport(JSON.stringify(envelope), stamp(13));
    expect(parsed.ok).toBe(true);
    const archived = parsed.record!;
    expect(archived.execution.status).toBe('archived');
    expect(archived.modelId).toBe('neurogenesis-lif');
    expect(archived.modelVersion).toBe('0.9.0');
    useExperimentLibraryStore.getState().addExperiment(archived);

    renderApp(['/labs/discovery?tab=library']);
    const main = screen.getByRole('main');
    const library = await within(main).findByTestId('discovery-library', {}, { timeout: 5000 });
    const entry = within(library).getAllByTestId('library-entry')[0]!;
    // The current adapter must not format an old-version record.
    expect(entry).toHaveTextContent(/Stored result summary preserved \(model version unavailable in this build\)/);
    expect(entry).toHaveTextContent(/restingPotential=-70/);
    expect(entry).not.toHaveTextContent(/Current amplitude=5/);
    expect(within(entry).getByTestId('recompute-experiment')).toBeDisabled();

    await user.click(within(entry).getByTestId('open-experiment'));
    const report = await within(main).findByTestId('experiment-report');
    expect(within(report).getByText('Archived record')).toBeInTheDocument();
    expect(within(report).queryByRole('button', { name: /Recompute/i })).toBeNull();
    expect(report).toHaveTextContent('Parameter key');
    expect(report).not.toHaveTextContent(/Current amplitude/);
    expect(report).toHaveTextContent(/numerical method description is unavailable because this model version is not installed in this build/i);
    expect(report).toHaveTextContent(/NEUROGENESIS/);
  }, 20000);

  it('rejects clearly oversized import files before reading them into memory', async () => {
    const user = userEvent.setup();
    renderApp(['/labs/discovery?tab=library']);
    const library = await within(screen.getByRole('main')).findByTestId('discovery-library', {}, { timeout: 5000 });
    const fileInput = within(library).getByLabelText('Import experiment JSON file') as HTMLInputElement;
    const huge = new File(['{}'], 'huge.json', { type: 'application/json' });
    Object.defineProperty(huge, 'size', { value: MAX_IMPORT_CHARS * 4 + 1 });
    let textRead = false;
    Object.defineProperty(huge, 'text', {
      value: () => {
        textRead = true;
        return Promise.resolve('{}');
      },
    });
    await user.upload(fileInput, huge);
    const errors = await within(library).findByTestId('import-errors');
    expect(errors).toHaveTextContent(/larger than the 2,000,000 character import limit/i);
    expect(textRead).toBe(false);
    expect(useExperimentLibraryStore.getState().experiments).toHaveLength(0);
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);
  }, 20000);
});
