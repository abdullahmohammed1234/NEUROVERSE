import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { APP_VERSION } from '@/config/app';
import { executeExperiment, getExperimentAdapter, clonedDefaultParameters } from '@/experiments';
import type { ExperimentRecord } from '@/experiments/types';
import type { SimulationParameters } from '@/engine/core';
import { createProtocolFromDraft, emptyProtocolDraft, PROTOCOL_STORAGE_KEY } from '@/experiments/protocol';
import { executeSweep, registerSweepIds, type SweepRecord } from '@/experiments/sweep';
import { useExperimentHistoryStore } from '@/stores/experimentHistoryStore';
import { useExperimentLibraryStore } from '@/stores/experimentLibraryStore';
import { useProtocolStore } from '@/stores/protocolStore';
import { useSweepLibraryStore } from '@/stores/sweepLibraryStore';
import { renderApp } from '../support/renderApp';

function makeLifRecord(id: string, currentAmplitude: number, title: string): ExperimentRecord {
  const adapter = getExperimentAdapter('neurogenesis-lif')!;
  const parameters = { ...clonedDefaultParameters('neurogenesis-lif'), currentAmplitude } as SimulationParameters;
  return executeExperiment(
    {
      title,
      researchQuestion: 'How does current amplitude affect spiking?',
      description: 'Integration-test record for M10–M12.',
      modelId: 'neurogenesis-lif',
      parameters,
      settings: adapter.defaultSettings(parameters),
      initialCondition: adapter.defaultInitialValue(parameters),
    },
    {
      id,
      createdAt: '2026-12-29T10:00:00.000Z',
      executedAt: '2026-12-29T10:00:00.000Z',
      computeTimeMs: 1.2,
      appVersion: APP_VERSION,
      origin: 'local',
    },
  ).record;
}

async function makeLifSweep(id: string, title: string): Promise<SweepRecord> {
  registerSweepIds([id]);
  const record = await executeSweep({
    title,
    researchQuestion: 'How does injected current change LIF spiking?',
    modelId: 'neurogenesis-lif',
    parameterKey: 'currentAmplitude',
    min: 1,
    max: 4,
    pointCount: 2,
    seedPolicy: { mode: 'fixed', baseSeed: 0 },
  });
  return { ...record, id };
}

const protocol = createProtocolFromDraft(
  {
    ...emptyProtocolDraft('neurogenesis-lif'),
    independentVariableKey: 'currentAmplitude',
    independentMin: 0,
    independentMax: 5,
    plannedValue: 2,
    title: 'Current amplitude plan',
    researchQuestion: 'How does current amplitude alter LIF firing?',
    hypothesis: 'Raising current amplitude will raise spike count in this model.',
    dependentVariable: 'spikeCount',
    plannedAnalysis: 'Inspect spike count across the range and note direction.',
  },
  [],
  '2026-12-29T09:00:00.000Z',
);

beforeEach(() => {
  useExperimentLibraryStore.setState({ experiments: [] });
  useExperimentHistoryStore.setState({ entries: [], comparedIds: [] });
  useProtocolStore.setState({ protocols: [] });
  useSweepLibraryStore.setState({ sweeps: [] });
  registerSweepIds([]);
  localStorage.clear();
});

describe('M10 Experiment Designer integration', () => {
  it('validates, saves, reloads, deletes, and loads a protocol into Experiment Studio as configuration only', async () => {
    const user = userEvent.setup();
    renderApp(['/labs/discovery?tab=designer']);
    // The Designer tab is a lazy chunk; allow more than the 1 s default for it to load under parallel test load.
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Experiment Designer' }, { timeout: 10_000 }),
    ).toBeInTheDocument();
    const main = screen.getByRole('main');

    expect(within(main).getByTestId('save-protocol')).toBeDisabled();
    expect(within(main).getByTestId('protocol-validation-errors')).toHaveTextContent(/Protocol title is required/i);

    await user.type(within(main).getByLabelText('Protocol title'), 'Current amplitude plan');
    await user.type(within(main).getByLabelText('Research question'), 'How does current amplitude alter LIF firing?');
    await user.type(within(main).getByLabelText(/Hypothesis or prediction/i), 'Raising current amplitude will raise spike count.');
    await user.selectOptions(within(main).getByLabelText('Independent variable'), 'currentAmplitude');
    await user.clear(within(main).getByLabelText(/^Minimum independent value/));
    await user.type(within(main).getByLabelText(/^Minimum independent value/), '0');
    await user.clear(within(main).getByLabelText('Maximum independent value'));
    await user.type(within(main).getByLabelText('Maximum independent value'), '5');
    await user.clear(within(main).getByLabelText('Planned value for the studio preview'));
    await user.type(within(main).getByLabelText('Planned value for the studio preview'), '3');
    await user.type(within(main).getByLabelText('Dependent variable / output metric'), 'spikeCount');
    await user.type(within(main).getByLabelText(/Planned analysis/i), 'Inspect spike count across the range.');

    await waitFor(() => expect(within(main).getByTestId('save-protocol')).toBeEnabled());
    expect(within(main).getByTestId('protocol-preview')).toHaveTextContent(/currentAmplitude/);
    await user.click(within(main).getByTestId('save-protocol'));
    expect(await within(main).findByTestId('protocol-entry')).toHaveTextContent('Current amplitude plan');
    expect(useProtocolStore.getState().protocols).toHaveLength(1);
    expect(localStorage.getItem(PROTOCOL_STORAGE_KEY)).toContain('Current amplitude plan');
    expect(useExperimentLibraryStore.getState().experiments).toHaveLength(0);

    // Reloading restores the saved form.
    await user.click(within(main).getByTestId('load-protocol'));
    expect(within(main).getByLabelText('Protocol title')).toHaveValue('Current amplitude plan');
    expect(within(main).getByTestId('protocol-status')).toHaveTextContent(/Nothing has run/i);

    // Protocol use prepopulates Studio without executing or saving results.
    await user.click(within(main).getByTestId('protocol-use-in-studio'));
    expect(await within(screen.getByRole('main')).findByTestId('discovery-studio')).toBeInTheDocument();
    await waitFor(() => expect(within(screen.getByRole('main')).getByLabelText('Experiment title')).toHaveValue('Current amplitude plan'));
    expect(within(screen.getByRole('main')).getByRole('spinbutton', { name: /^Current amplitude/ })).toHaveValue(3);
    expect(within(screen.getByRole('main')).queryByTestId('studio-results')).toBeNull();

    // Back to Designer: delete requires confirmation.
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Designer' }));
    await user.click(await within(screen.getByRole('main')).findByTestId('delete-protocol'));
    expect(within(screen.getByRole('main')).getByTestId('protocol-delete-confirmation')).toBeInTheDocument();
    expect(useProtocolStore.getState().protocols).toHaveLength(1);
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Confirm delete' }));
    expect(useProtocolStore.getState().protocols).toHaveLength(0);
    expect(within(screen.getByRole('main')).getByTestId('protocol-library-empty')).toBeInTheDocument();
  });
});

describe('M11 Comparison Studio integration', () => {
  it('compares compatible experiments and sweeps, and refuses incompatible pairs with an explanation', async () => {
    const a = makeLifRecord('exp-a', 2, 'Amplitude 2');
    const b = makeLifRecord('exp-b', 4, 'Amplitude 4');
    const ddmAdapter = getExperimentAdapter('cognition-ddm')!;
    const ddmParams = { ...clonedDefaultParameters('cognition-ddm') } as SimulationParameters;
    const other = executeExperiment(
      {
        title: 'DDM record',
        researchQuestion: 'Choice with drift?',
        description: 'Incompatible model.',
        modelId: 'cognition-ddm',
        parameters: ddmParams,
        settings: ddmAdapter.defaultSettings(ddmParams),
        initialCondition: ddmAdapter.defaultInitialValue(ddmParams),
      },
      { id: 'exp-ddm', createdAt: '2026-12-29T10:00:00.000Z', executedAt: '2026-12-29T10:00:00.000Z', computeTimeMs: 1, appVersion: APP_VERSION, origin: 'local' },
    ).record;
    const sweepA = await makeLifSweep('sweep-a', 'First LIF sweep');
    const sweepB = await makeLifSweep('sweep-b', 'Second LIF sweep');
    useExperimentLibraryStore.setState({ experiments: [a, b, other] });
    useSweepLibraryStore.setState({ sweeps: [sweepA, sweepB] });

    const user = userEvent.setup();
    renderApp(['/labs/discovery?tab=compare']);
    expect(await screen.findByTestId('comparison-studio')).toBeInTheDocument();
    const main = screen.getByRole('main');

    await user.selectOptions(within(main).getByLabelText('Record A'), 'exp-a');
    await user.selectOptions(within(main).getByLabelText('Record B'), 'exp-b');
    const result = await within(main).findByTestId('comparison-studio-result');
    expect(result).toHaveTextContent(/Same model and version/i);
    expect(result).toHaveTextContent(/Derived numeric summary deltas/i);
    expect(result).toHaveTextContent(/Spike count/i);

    await user.selectOptions(within(main).getByLabelText('Record B'), 'exp-ddm');
    await waitFor(() => expect(within(main).getByTestId('comparison-studio-result')).toHaveTextContent(/Not comparable/i));
    expect(within(main).getByTestId('comparison-studio-result')).toHaveTextContent(/different models/i);

    await user.click(within(main).getByRole('button', { name: 'Parameter sweeps' }));
    await user.selectOptions(within(main).getByLabelText('Sweep A'), 'sweep-a');
    await user.selectOptions(within(main).getByLabelText('Sweep B'), 'sweep-b');
    const sweepResult = await within(main).findByTestId('comparison-studio-result');
    expect(sweepResult).toHaveTextContent(/Same model, version, parameter and grid/i);
    expect(within(main).getByTestId('sweep-comparison-summary')).toHaveTextContent(/Spike count/i);
    expect(sweepResult).toHaveTextContent(/Derived statistic/i);
  });
});

describe('M12 Research Report Studio integration', () => {
  it('builds extended H–K report sections from stored records and downloads Markdown', async () => {
    const a = makeLifRecord('exp-a', 2, 'Amplitude 2');
    const b = makeLifRecord('exp-b', 4, 'Amplitude 4');
    const sweepA = await makeLifSweep('sweep-a', 'First LIF sweep');
    const sweepB = await makeLifSweep('sweep-b', 'Second LIF sweep');
    useExperimentLibraryStore.setState({ experiments: [a, b] });
    useProtocolStore.setState({ protocols: [protocol] });
    useSweepLibraryStore.setState({ sweeps: [sweepA, sweepB] });

    const user = userEvent.setup();
    renderApp(['/labs/discovery?tab=report-studio']);
    expect(await within(await screen.findByTestId('report-studio')).findByRole('heading', { level: 2, name: 'Research Report Studio' })).toBeInTheDocument();
    const main = screen.getByRole('main');

    await user.selectOptions(within(main).getByLabelText(/^Experiment \(required\)/), 'exp-a');
    await user.selectOptions(within(main).getByLabelText(/^Research protocol \(optional\)/), protocol.id);
    await user.selectOptions(within(main).getByLabelText(/^Comparison experiment \(optional\)/), 'exp-b');
    const sweepOne = within(main).getByLabelText(/First LIF sweep/);
    await user.click(sweepOne);
    await user.click(within(main).getByLabelText(/Second LIF sweep/));
    await user.type(within(main).getByLabelText(/Analyst notes/), 'Higher current coincided with more spikes in this model.');

    const report = await within(main).findByTestId('experiment-report');
    expect(report).toHaveTextContent('Research protocol');
    expect(report).toHaveTextContent('Comparison and derived statistics');
    expect(report).toHaveTextContent('Related parameter sweeps');
    expect(report).toHaveTextContent('Analyst notes (interpretation, not observation)');
    expect(report).toHaveTextContent(/Derived section/i);
    expect(report).toHaveTextContent(/not computed model output/i);
    expect(report).toHaveTextContent('Higher current coincided with more spikes');
    const headings = within(report).getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    for (const letter of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K']) {
      expect(headings.some((text) => text?.trim().startsWith(`${letter}.`)), `section ${letter}`).toBe(true);
    }

    await user.click(within(main).getByTestId('research-report-export-json'));
    const exportStatus = await within(main).findByTestId('report-studio-feedback');
    expect(exportStatus).toHaveTextContent(/Extended research JSON exported/);
    const exportButton = within(main).getByTestId('research-report-export-json');
    expect(exportButton).toBeEnabled();
  });

  it('shows an honest empty state when there are no saved experiments', async () => {
    renderApp(['/labs/discovery?tab=report-studio']);
    expect(await screen.findByTestId('report-studio-empty')).toHaveTextContent(/No saved experiment to report yet/i);
  });
});
