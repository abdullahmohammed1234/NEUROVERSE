import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_ARTIFICIAL_PARAMETERS,
  DEFAULT_RATE_TIMING_PARAMETERS,
  DEFAULT_SPIKING_NETWORK_PARAMETERS,
  DEFAULT_SPIKING_NETWORK_SETTINGS,
  RATE_TIMING_DEFAULT_SETTINGS,
  artificialNetworkModel,
  artificialSettingsFor,
  rateTimingModel,
  runArtificialSimulation,
  runRateTimingSimulation,
  runSpikingNetworkSimulation,
  spikingNetworkModel,
  summarizeArtificialResult,
  summarizeRateTimingResult,
  summarizeSpikingNetworkResult,
  type ArtificialNetworkParameters,
  type RateTimingParameters,
  type SpikingNetworkParameters,
} from '@/engine';
import { formatDecimal } from '@/laboratories/neurosynth/format';
import {
  isArtificialHistoryEntry,
  isRateTimingHistoryEntry,
  isSpikingHistoryEntry,
  useExperimentHistoryStore,
} from '@/stores/experimentHistoryStore';
import { renderApp } from '../support/renderApp';

function fmt(value: number, digits = 2): string {
  return formatDecimal(value, digits);
}

async function openNeurosynth() {
  renderApp(['/labs/neurosynth']);
  await screen.findByRole('heading', { level: 1, name: 'Artificial Feedforward Network' });
}

function spinbutton(name: string): HTMLInputElement {
  return screen.getByRole('spinbutton', { name }) as HTMLInputElement;
}

function typeNumber(name: string, value: string) {
  fireEvent.change(spinbutton(name), { target: { value } });
}

function heading(name: string, level: 1 | 2 | 3 | 4) {
  return screen.getByRole('heading', { level, name });
}

function expectedArtificial(overrides: Partial<ArtificialNetworkParameters> = {}) {
  const params = { ...DEFAULT_ARTIFICIAL_PARAMETERS, ...overrides } as ArtificialNetworkParameters;
  const result = runArtificialSimulation(params, artificialSettingsFor(params));
  return { params, result, summary: summarizeArtificialResult(result) };
}

function expectedSpiking(overrides: Partial<SpikingNetworkParameters> = {}) {
  const params = { ...DEFAULT_SPIKING_NETWORK_PARAMETERS, ...overrides } as SpikingNetworkParameters;
  const settings = { ...DEFAULT_SPIKING_NETWORK_SETTINGS };
  const result = runSpikingNetworkSimulation(params, settings);
  return { params, settings, result, summary: summarizeSpikingNetworkResult(result) };
}

function expectedRateTiming(overrides: Partial<RateTimingParameters> = {}) {
  const params = { ...DEFAULT_RATE_TIMING_PARAMETERS, ...overrides } as RateTimingParameters;
  const result = runRateTimingSimulation(params, RATE_TIMING_DEFAULT_SETTINGS);
  return { params, result, summary: summarizeRateTimingResult(result) };
}

beforeEach(() => {
  useExperimentHistoryStore.setState({ entries: [], comparedIds: [] });
  localStorage.clear();
});

describe('NEUROSYNTH workspace · artificial feedforward network', () => {
  it('shows an honest empty state with the documented defaults before any run', async () => {
    await openNeurosynth();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText('Available · M3')).toBeInTheDocument();
    expect(screen.getByText(/NEUROSYNTH · Experiment N-01 · Model neurosynth-artificial-network v1\.0\.0/)).toBeInTheDocument();
    expect(heading('Artificial Feedforward Network', 1)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Artificial network' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Spiking network' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Rate vs timing' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryAllByTestId('history-entry')).toHaveLength(0);

    // Nothing is trained or plotted before Run.
    const empty = screen.getByTestId('artificial-empty-state');
    expect(empty).toHaveTextContent('No trained network yet');
    expect(empty).toHaveTextContent(/Nothing is trained or plotted until you run the model: no placeholder curve and no invented boundary\./);
    expect(screen.queryByTestId('artificial-loss-plot')).toBeNull();
    expect(screen.queryByTestId('artificial-boundary-plot')).toBeNull();
    expect(screen.queryByTestId('artificial-metrics')).toBeNull();
    expect(screen.queryByTestId('artificial-predictions')).toBeNull();
    expect(document.querySelector('polyline')).toBeNull();
    expect(screen.queryByTestId('artificial-no-boundary')).toBeNull();
    expect(screen.getByText('No training run yet', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();

    // Defaults: 2→4→1 tanh network on XOR, η 0.5, 800 epochs, initialisation seed 7.
    expect(spinbutton('Input units').value).toBe('2');
    expect(spinbutton('Hidden units').value).toBe('4');
    expect(spinbutton('Output units').value).toBe('1');
    expect(spinbutton('Learning rate').value).toBe('0.5');
    expect(spinbutton('Epochs').value).toBe('800');
    expect(spinbutton('Initialisation seed').value).toBe('7');
    expect(screen.getByRole('button', { name: 'Tanh' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Sigmoid' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'XOR' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Two clusters' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText(/validation error/)).toBeNull();

    // Scientific notes and verified references are rendered.
    expect(heading('How the artificial network learns', 3)).toBeInTheDocument();
    const doiLinks = within(screen.getByRole('main'))
      .getAllByRole('link')
      .filter((link) => (link.getAttribute('href') ?? '').startsWith('https://doi.org/'));
    expect(doiLinks.length).toBeGreaterThanOrEqual(3);
    expect(
      screen.getByText(/The loss curve shows whether training is reducing the mean squared error over epochs\./),
    ).toBeInTheDocument();
  });

  it('trains the default XOR network, records history with the per-model wording, compares runs, reopens, and marks outdated plots', async () => {
    await openNeurosynth();
    const expected800 = expectedArtificial();
    expect(expected800.summary.sampleCount).toBe(4);
    expect(expected800.summary.parameterCount).toBe(17);

    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    const metrics = await screen.findByTestId('artificial-metrics');
    const correct = expected800.summary.decisions.filter(Boolean).length;

    expect(
      screen.getByText(
        `Training complete: loss ${fmt(expected800.summary.initialLoss, 4)} → ${fmt(expected800.summary.finalLoss, 5)} over 800 epochs; ${correct} of 4 samples classified correctly.`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Training results', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.queryByTestId('artificial-empty-state')).toBeNull();
    expect(metrics).toHaveTextContent(`Initial loss${fmt(expected800.summary.initialLoss, 4)}`);
    expect(metrics).toHaveTextContent(`Final loss${fmt(expected800.summary.finalLoss, 5)}`);
    expect(metrics).toHaveTextContent(`Accuracy${Math.round(expected800.summary.accuracy * 100)}%`);
    expect(metrics).toHaveTextContent(`Parameters${expected800.summary.parameterCount}values`);

    // Computed figures: loss curve and 33 × 33 decision boundary, both labelled as images.
    const lossPlot = screen.getByTestId('artificial-loss-plot');
    expect(lossPlot).toHaveAttribute('role', 'img');
    expect(lossPlot.getAttribute('aria-label')).toMatch(/Training loss over 800 epochs/);
    const boundaryPlot = screen.getByTestId('artificial-boundary-plot');
    expect(boundaryPlot).toHaveAttribute('role', 'img');
    expect(boundaryPlot.getAttribute('aria-label')).toContain('evaluated on a 33 by 33 grid from -0.25 to 1.25');
    expect(screen.queryByTestId('artificial-no-boundary')).toBeNull();

    // Predictions and errors for all four samples come from the engine output.
    const predictionItems = within(screen.getByTestId('artificial-predictions')).getAllByRole('listitem');
    expect(predictionItems).toHaveLength(4);
    for (let index = 0; index < 4; index += 1) {
      const prediction = expected800.result.data.predictions[index]!;
      expect(predictionItems[index]).toHaveTextContent(
        `Sample ${index + 1} · x = [${prediction.input.map((value) => fmt(value, 2)).join(', ')}]`,
      );
      expect(predictionItems[index]).toHaveTextContent(
        `${prediction.correct ? 'Correct' : 'Incorrect'} · predicted ${prediction.prediction} · target ${fmt(prediction.target[0] ?? 0, 2)}`,
      );
      expect(predictionItems[index]).toHaveTextContent(
        `output a = [${prediction.output.map((value) => fmt(value, 4)).join(', ')}]`,
      );
      expect(predictionItems[index]).toHaveTextContent(`error ${fmt(prediction.error, 5)}`);
    }

    // Reproducibility record side panel facts.
    expect(screen.getByRole('heading', { level: 2, name: /Run record/ })).toBeInTheDocument();
    expect(screen.getByText('Seed field').closest('div')).toHaveTextContent('Seed field7');
    expect(screen.getByText('Randomness mode').closest('div')).toHaveTextContent('Randomness modeSeeded (initialisation only)');
    expect(screen.getByText('Initialisation').closest('div')).toHaveTextContent('Xavier-uniform · mulberry32 seed 7 · biases 0');

    // History wording: 12 records per MODEL, 36 total.
    expect(
      screen.getByText('1 run stored locally · newest first · up to 12 kept per model · 36 total'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/per lab(oratory)?\b/i)).toBeNull();
    let historyEntries = screen.getAllByTestId('history-entry');
    expect(historyEntries).toHaveLength(1);
    expect(historyEntries[0]).toHaveTextContent(
      `loss ${fmt(expected800.summary.finalLoss, 4)} · ${Math.round(expected800.summary.accuracy * 100)}% correct`,
    );
    expect(historyEntries[0]).toHaveTextContent(
      `2→4→1 · tanh · XOR · η 0.5 · 800 epochs · seed 7`,
    );

    let stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(1);
    const firstEntry = stored[0]!;
    if (!isArtificialHistoryEntry(firstEntry)) throw new Error('Expected artificial history entry');
    expect(firstEntry.modelId).toBe('neurosynth-artificial-network');
    expect(firstEntry.record.modelVersion).toBe('1.0.0');
    expect(firstEntry.record.experimentId).toBe('neurosynth-n01-artificial-network');
    expect(firstEntry.record.parameters).toEqual(expected800.params);
    expect(firstEntry.record.settings).toEqual({ dt: 1, duration: 800, unit: 'steps' });
    expect(firstEntry.record.initialConditions).toEqual({ initialization: 'xavier-uniform', initSeed: 7 });
    expect(firstEntry.record.seed).toBe(7);
    expect(firstEntry.record.randomness).toBe('seeded');
    expect(firstEntry.record.results?.output).toEqual(expected800.summary);
    expect(firstEntry.record.references).toEqual(artificialNetworkModel.references);
    expect(firstEntry.record.limitations).toEqual(artificialNetworkModel.limitations);

    // Changing a control marks the displayed result outdated; history is untouched.
    typeNumber('Epochs', '300');
    expect(screen.getByText('Previous training run', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getAllByText('Outdated').length).toBeGreaterThan(0);
    expect(
      screen.getByText(/Outdated plots: these figures were computed with the previous configuration \(2→4→1, tanh, 800 epochs\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Configuration changed\. The displayed loss, predictions, and boundary belong to the previous configuration/),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(1);

    // Retrain at 300 epochs: a second record is stored and the metrics reflect the new run.
    const expected300 = expectedArtificial({ epochs: 300 });
    expect(expected300.summary.epochs).toBe(300);
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await screen.findByText('Training results', { selector: 'h3' });
    expect(screen.getAllByTestId('history-entry')).toHaveLength(2);
    expect(
      screen.getByText('2 runs stored locally · newest first · up to 12 kept per model · 36 total'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('artificial-metrics')).toHaveTextContent(
      `Final loss${fmt(expected300.summary.finalLoss, 5)}`,
    );
    stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(2);
    expect(stored[0]?.record.parameters.epochs).toBe(300);
    expect(stored[1]?.record.parameters.epochs).toBe(800);

    // Compare the two runs: the comparison panel lists the differing epoch count.
    historyEntries = screen.getAllByTestId('history-entry');
    fireEvent.click(within(historyEntries[0]!).getByRole('button', { name: 'Compare' }));
    expect(screen.getByText(/Select one more run of the same model to compare\./)).toBeInTheDocument();
    fireEvent.click(within(historyEntries[1]!).getByRole('button', { name: 'Compare' }));
    const comparison = screen.getByTestId('history-comparison');
    expect(comparison).toHaveTextContent('Compare two runs');
    const epochRows = within(comparison)
      .getAllByRole('rowheader', { name: 'Epochs' })
      .map((cell) => cell.closest('tr')?.textContent?.replace(/\s+/g, '') ?? '');
    expect(epochRows.some((row) => /Epochs300800$/.test(row))).toBe(true);

    // Reopen the oldest run (800 epochs): controls are reconstructed and the recomputation matches the record.
    fireEvent.click(within(historyEntries[1]!).getByRole('button', { name: /^Reopen run/ }));
    expect(await screen.findByText('Reopened training run', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('Reopened · matches record')).toBeInTheDocument();
    expect(
      screen.getByText(/Reopened run from \d{2}:\d{2}:\d{2}: retraining with initialisation seed 7 matches the stored record\./),
    ).toBeInTheDocument();
    expect(spinbutton('Epochs').value).toBe('800');
    expect(screen.getByTestId('artificial-metrics')).toHaveTextContent(
      `Final loss${fmt(expected800.summary.finalLoss, 5)}`,
    );
    expect(screen.getByText('Recomputed from stored record')).toBeInTheDocument();
    // Reopening does not add or mutate history records.
    stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(2);
    expect(stored[1]?.record.parameters.epochs).toBe(800);
    expect(stored[1]?.summary).toEqual(expected800.summary);
  });

  it('blocks invalid architectures, supports two-cluster / sigmoid / multi-output runs, and clears results with Reset', async () => {
    await openNeurosynth();

    // XOR needs 2 inputs and 1 output.
    typeNumber('Input units', '3');
    expect(
      screen.getByText('The XOR dataset needs 2 inputs and 1 output. Use two-cluster for other dimensions.'),
    ).toBeInTheDocument();
    expect(screen.getByText('1 validation error — fix the highlighted fields to enable Run.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();

    // Switching to two-cluster makes a 3-input network valid; the boundary view is unavailable at that dimension.
    fireEvent.click(screen.getByRole('button', { name: 'Two clusters' }));
    expect(screen.queryByText(/The XOR dataset needs/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
    const expectedThreeInputs = expectedArtificial({ inputDim: 3, dataset: 'two-cluster' });
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await screen.findByTestId('artificial-metrics');
    expect(screen.getByTestId('artificial-no-boundary')).toHaveTextContent(
      'The decision-boundary view is defined for 2-input networks. This run has 3 input units;',
    );
    expect(screen.queryByTestId('artificial-boundary-plot')).toBeNull();
    expect(screen.getByTestId('artificial-loss-plot')).toBeInTheDocument();
    expect(screen.getByTestId('artificial-metrics')).toHaveTextContent(
      `Initial loss${fmt(expectedThreeInputs.summary.initialLoss, 4)}`,
    );
    expect(screen.getAllByTestId('history-entry')).toHaveLength(1);

    // Restore defaults: the stored result is marked outdated until the next run.
    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));
    expect(spinbutton('Input units').value).toBe('2');
    expect(screen.getByRole('button', { name: 'XOR' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Previous training run', { selector: 'h3' })).toBeInTheDocument();

    // Reset clears the displayed result without touching history or the configuration.
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByTestId('artificial-empty-state')).toBeInTheDocument();
    expect(screen.queryByTestId('artificial-metrics')).toBeNull();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(1);

    // Sigmoid activation with the two-cluster dataset and two outputs trains; unit 1 boundary is still drawn.
    fireEvent.click(screen.getByRole('button', { name: 'Sigmoid' }));
    fireEvent.click(screen.getByRole('button', { name: 'Two clusters' }));
    typeNumber('Output units', '2');
    const expectedSigmoid = expectedArtificial({ activation: 'sigmoid', dataset: 'two-cluster', outputDim: 2 });
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await screen.findByTestId('artificial-metrics');
    expect(screen.getByTestId('artificial-boundary-plot')).toBeInTheDocument();
    expect(within(screen.getByTestId('artificial-predictions')).getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByTestId('artificial-metrics')).toHaveTextContent(
      `Final loss${fmt(expectedSigmoid.summary.finalLoss, 5)}`,
    );
    const entries = useExperimentHistoryStore.getState().entries;
    expect(entries).toHaveLength(2);
    expect(entries[0]?.record.parameters.activation).toBe('sigmoid');
    expect(entries[0]?.record.parameters.dataset).toBe('two-cluster');
    expect(entries[0]?.record.parameters.outputDim).toBe(2);

    // Validation also rejects an out-of-range learning rate and non-integer seeds.
    typeNumber('Learning rate', '2');
    expect(screen.getByText('Learning rate must lie between 0.001 and 1 so training stays stable.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));
    typeNumber('Initialisation seed', '2.5');
    expect(screen.getByText('Initialisation seed must be an integer from 0 to 4294967295.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));
    expect(screen.queryByText(/validation error/)).toBeNull();
  });
});

describe('NEUROSYNTH workspace · spiking network', () => {
  it('shows the spiking network empty state, runs regular and Poisson inputs, records both, and reopens the regular run', async () => {
    await openNeurosynth();
    fireEvent.click(screen.getByRole('button', { name: 'Spiking network' }));
    await screen.findByRole('heading', { level: 1, name: 'Spiking Network' });

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Spiking network' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/NEUROSYNTH · Experiment N-02 · Model neurosynth-spiking-network v1\.0\.0/)).toBeInTheDocument();
    expect(screen.getByTestId('spiking-empty-state')).toHaveTextContent('No spike raster yet');
    expect(screen.queryByTestId('spiking-raster-plot')).toBeNull();
    expect(screen.queryByTestId('spiking-membrane-plot')).toBeNull();
    expect(screen.queryByTestId('spiking-metrics')).toBeNull();
    expect(screen.getByText('Available · M3')).toBeInTheDocument();
    expect(screen.getByText('Deterministic regular input')).toBeInTheDocument();

    // Defaults: regular input at 40/80/120 Hz, weights [1, 1.5, 2; 1, 1.5, −2] nA, seed 11 disabled.
    expect(spinbutton('Input 1 rate').value).toBe('40');
    expect(spinbutton('Input 2 rate').value).toBe('80');
    expect(spinbutton('Input 3 rate').value).toBe('120');
    expect(spinbutton('Weight input 1 → output 1').value).toBe('1');
    expect(spinbutton('Weight input 2 → output 1').value).toBe('1.5');
    expect(spinbutton('Weight input 3 → output 1').value).toBe('2');
    expect(spinbutton('Weight input 1 → output 2').value).toBe('1');
    expect(spinbutton('Weight input 2 → output 2').value).toBe('1.5');
    expect(spinbutton('Weight input 3 → output 2').value).toBe('-2');
    expect(spinbutton('Poisson seed').value).toBe('11');
    expect(spinbutton('Poisson seed')).toBeDisabled();
    expect(spinbutton('Timestep').value).toBe('1');
    expect(spinbutton('Duration').value).toBe('200');
    expect(screen.getByRole('button', { name: 'Regular' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Poisson' })).toHaveAttribute('aria-pressed', 'false');

    const expectedRegular = expectedSpiking();
    expect(expectedRegular.summary.inputSpikeCounts).toEqual([8, 16, 24]);
    expect(expectedRegular.summary.outputSpikeCounts).toEqual([14, 0]);
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    const metrics = await screen.findByTestId('spiking-metrics');
    expect(
      screen.getByText(
        `Spiking network complete: ${expectedRegular.summary.inputSpikeCounts.join(' / ')} input spikes drove output 1 to ${expectedRegular.summary.outputSpikeCounts[0]} spikes (${fmt(expectedRegular.summary.outputRatesHz[0], 1)} Hz) and output 2 to ${expectedRegular.summary.outputSpikeCounts[1]} spikes (${fmt(expectedRegular.summary.outputRatesHz[1], 1)} Hz).`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Spiking-network results', { selector: 'h3' })).toBeInTheDocument();
    expect(metrics).toHaveTextContent(new RegExp(`Output 1 spikes\\s*${expectedRegular.summary.outputSpikeCounts[0]}\\s*spikes`));
    expect(metrics).toHaveTextContent(new RegExp(`Output 2 spikes\\s*${expectedRegular.summary.outputSpikeCounts[1]}\\s*spikes`));
    expect(metrics).toHaveTextContent(`rate ${fmt(expectedRegular.summary.outputRatesHz[0], 2)} Hz over 200 ms`);
    expect(metrics).toHaveTextContent('Regular trains · deterministic');

    const raster = screen.getByTestId('spiking-raster-plot');
    expect(raster).toHaveAttribute('role', 'img');
    expect(raster.getAttribute('aria-label')).toContain('Spike raster');
    const membrane = screen.getByTestId('spiking-membrane-plot');
    expect(membrane).toHaveAttribute('role', 'img');
    expect(membrane.getAttribute('aria-label')).toContain('Membrane potential traces');
    expect(screen.getByText('LIF · V_th −55 mV')).toBeInTheDocument();

    const weightTable = screen.getByTestId('spiking-weight-table');
    const weightRows = within(weightTable).getAllByRole('row');
    expect(weightRows).toHaveLength(3);
    expect(within(weightTable).getByRole('rowheader', { name: 'Output 1' }).closest('tr')).toHaveTextContent(
      `${expectedRegular.summary.outputSpikeCounts[0]}${fmt(expectedRegular.summary.outputRatesHz[0], 2)}${fmt(expectedRegular.summary.firstOutputSpikeMs[0] ?? 0, 2)}`,
    );
    expect(within(weightTable).getByRole('rowheader', { name: 'Output 2' }).closest('tr')).toHaveTextContent(
      `${expectedRegular.summary.outputSpikeCounts[1]}${fmt(expectedRegular.summary.outputRatesHz[1], 2)}—`,
    );

    expect(screen.getByText('Seed field').closest('div')).toHaveTextContent('Seed field0');
    expect(screen.getByText('Randomness mode').closest('div')).toHaveTextContent('Deterministic · seed field unused');
    expect(screen.getByText('1 run stored locally · newest first · up to 12 kept per model · 36 total')).toBeInTheDocument();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(1);

    let stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(1);
    const regularEntry = stored[0]!;
    if (!isSpikingHistoryEntry(regularEntry)) throw new Error('Expected spiking history entry');
    expect(regularEntry.record.modelVersion).toBe('1.0.0');
    expect(regularEntry.record.experimentId).toBe('neurosynth-n02-spiking-network');
    expect(regularEntry.record.parameters).toEqual(expectedRegular.params);
    expect(regularEntry.record.settings).toEqual({ dt: 1, duration: 200, unit: 'ms' });
    expect(regularEntry.record.initialConditions).toEqual({ inputMode: 'regular' });
    expect(regularEntry.record.randomness).toBe('deterministic');
    expect(regularEntry.record.seed).toBe(0);
    expect(regularEntry.record.results?.output).toEqual(expectedRegular.summary);
    expect(regularEntry.record.references).toEqual(spikingNetworkModel.references);
    expect(regularEntry.record.limitations).toEqual(spikingNetworkModel.limitations);

    // Switch to Poisson input: the seed becomes editable and the old plots are marked outdated.
    fireEvent.click(screen.getByRole('button', { name: 'Poisson' }));
    expect(spinbutton('Poisson seed')).toBeEnabled();
    expect(spinbutton('Poisson seed').value).toBe('11');
    expect(screen.getByText('Seeded Poisson input')).toBeInTheDocument();
    expect(screen.getByText('Previous network run', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText(/Outdated plots: these figures were computed with the previous configuration/)).toBeInTheDocument();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(1);

    const expectedPoisson = expectedSpiking({ inputMode: 'poisson' });
    expect(expectedPoisson.summary.randomness).toBe('seeded');
    expect(expectedPoisson.summary.seedUsed).toBe(11);
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await screen.findByText('Spiking-network results', { selector: 'h3' });
    expect(screen.getByTestId('spiking-metrics')).toHaveTextContent(
      new RegExp(`Output 1 spikes\\s*${expectedPoisson.summary.outputSpikeCounts[0]}\\s*spikes`),
    );
    expect(screen.getByText('Seed field').closest('div')).toHaveTextContent('Seed field11');
    expect(screen.getByText('Randomness mode').closest('div')).toHaveTextContent(
      'Seeded · mulberry32 seed 11',
    );
    expect(screen.getAllByTestId('history-entry')).toHaveLength(2);
    stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(2);
    const poissonEntry = stored[0]!;
    if (!isSpikingHistoryEntry(poissonEntry)) throw new Error('Expected spiking history entry');
    expect(poissonEntry.record.parameters.inputMode).toBe('poisson');
    expect(poissonEntry.record.randomness).toBe('seeded');
    expect(poissonEntry.record.seed).toBe(11);
    expect(poissonEntry.record.initialConditions).toEqual({ inputMode: 'poisson' });
    expect(poissonEntry.summary).toEqual(expectedPoisson.summary);

    // Reopen the regular run (oldest of the two): controls and deterministic results are reconstructed.
    const historyEntries = screen.getAllByTestId('history-entry');
    fireEvent.click(within(historyEntries[1]!).getByRole('button', { name: /^Reopen run/ }));
    expect(await screen.findByText('Reopened network run', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('Reopened · matches record')).toBeInTheDocument();
    expect(
      screen.getByText(/Reopened run from \d{2}:\d{2}:\d{2}: recomputation matches the stored record\./),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Regular' })).toHaveAttribute('aria-pressed', 'true');
    expect(spinbutton('Poisson seed')).toBeDisabled();
    expect(screen.getByTestId('spiking-metrics')).toHaveTextContent(
      new RegExp(`Output 1 spikes\\s*${expectedRegular.summary.outputSpikeCounts[0]}\\s*spikes`),
    );
    expect(screen.getByText('Recomputed from stored record')).toBeInTheDocument();
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(2);

    // Invalid weights and rates block Run; restoring defaults clears the errors.
    typeNumber('Weight input 3 → output 2', '12');
    expect(spinbutton('Weight input 3 → output 2')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    expect(screen.getByText(/1 validation error — fix the highlighted fields to enable Run\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));
    expect(spinbutton('Weight input 3 → output 2').value).toBe('-2');
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
    typeNumber('Input 1 rate', '300');
    expect(spinbutton('Input 1 rate')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));
    expect(screen.queryByText(/validation error/)).toBeNull();
  });
});

describe('NEUROSYNTH workspace · rate coding versus spike timing', () => {
  it('compares the constructed trains, shows window dependence, compares two windows, and reopens deterministically', async () => {
    await openNeurosynth();
    fireEvent.click(screen.getByRole('button', { name: 'Rate vs timing' }));
    await screen.findByRole('heading', { level: 1, name: 'Rate Coding vs Spike Timing' });

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Rate vs timing' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/NEUROSYNTH · Experiment N-03 · Model neurosynth-rate-vs-timing v1\.0\.0/)).toBeInTheDocument();
    expect(screen.getByTestId('rate-timing-empty-state')).toHaveTextContent('No window analysis yet');
    expect(screen.queryByTestId('rate-timing-plot')).toBeNull();
    expect(screen.queryByTestId('rate-timing-metrics')).toBeNull();
    expect(screen.getByText('Deterministic · constructed trains')).toBeInTheDocument();
    expect(spinbutton('Window start').value).toBe('0');
    expect(spinbutton('Window length').value).toBe('400');

    const expectedWhole = expectedRateTiming();
    expect(expectedWhole.summary.regularCountInWindow).toBe(8);
    expect(expectedWhole.summary.burstyCountInWindow).toBe(8);
    expect(expectedWhole.summary.regularRateHz).toBe(20);
    expect(expectedWhole.summary.burstyRateHz).toBe(20);
    expect(expectedWhole.summary.equalRateInWindow).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    const metrics = await screen.findByTestId('rate-timing-metrics');
    expect(
      screen.getByText('Window 0–400 ms: both trains have 8 spikes and the same rate (20 Hz), but different spike timing.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Window analysis results', { selector: 'h3' })).toBeInTheDocument();
    expect(metrics).toHaveTextContent('Regular in window8spikes');
    expect(metrics).toHaveTextContent('Bursty in window8spikes');
    expect(metrics).toHaveTextContent('r = 8 / 0.4 s = 20 Hz');
    expect(metrics).toHaveTextContent('Observation window0–400ms');
    expect(metrics).toHaveTextContent('T = 400 ms · half-open [start, end)');
    expect(metrics).toHaveTextContent('Whole-window rates20 / 20Hz');

    const plot = screen.getByTestId('rate-timing-plot');
    expect(plot).toHaveAttribute('role', 'img');
    expect(plot.getAttribute('aria-label')).toContain(
      'Observation window 0 to 400 milliseconds. Regular train: 8 spikes in the window, rate 20 hertz. Bursty train: 8 spikes in the window, rate 20 hertz.',
    );

    // Rate-based and timing-based representations are both shown, with the ordered spike times.
    const sweep = screen.getByTestId('rate-window-sweep');
    const sweepRows = within(sweep).getAllByRole('row');
    expect(sweepRows).toHaveLength(6);
    expect(within(sweep).getByRole('rowheader', { name: /^0–400 ms/ }).closest('tr')).toHaveTextContent('selected');
    expect(within(sweep).getByRole('rowheader', { name: /^0–100 ms/ }).closest('tr')).toHaveTextContent('100220440');
    expect(within(sweep).getByRole('rowheader', { name: /^200–300 ms/ }).closest('tr')).toHaveTextContent('10022000');
    const rateBlock = screen.getByText('Rate-based representation', { selector: 'h4' }).closest('div') as HTMLElement;
    const timingBlock = screen.getByText('Timing-based representation', { selector: 'h4' }).closest('div') as HTMLElement;
    expect(rateBlock).toHaveTextContent('8 / 0.4 s = 20 Hz');
    expect(rateBlock).toHaveTextContent('Rates in windowEqual');
    expect(timingBlock).toHaveTextContent('25, 75, 125, 175, 225, 275, 325, 375');
    expect(timingBlock).toHaveTextContent('20, 30, 40, 50, 300, 310, 320, 330');
    expect(timingBlock).toHaveTextContent('50, 50, 50, 50, 50, 50, 50 / 10, 10, 10, 250, 10, 10, 10');
    expect(
      screen.getByText(/Firing rate is therefore a property of the chosen observation window, and rate and timing are complementary descriptions of the same spike train — not mutually exclusive codes\./),
    ).toBeInTheDocument();
    expect(screen.getByText('Constructed example', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText(/Both spike trains are hand-constructed teaching patterns with 8 spikes each\./)).toBeInTheDocument();

    expect(screen.getByText('Seed field').closest('div')).toHaveTextContent('Seed field0');
    expect(screen.getByText('Randomness mode').closest('div')).toHaveTextContent('Deterministic · constructed spike times');
    expect(screen.getByText('1 run stored locally · newest first · up to 12 kept per model · 36 total')).toBeInTheDocument();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(1);

    let stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(1);
    const wholeEntry = stored[0]!;
    if (!isRateTimingHistoryEntry(wholeEntry)) throw new Error('Expected rate-timing history entry');
    expect(wholeEntry.record.modelVersion).toBe('1.0.0');
    expect(wholeEntry.record.experimentId).toBe('neurosynth-n03-rate-vs-timing');
    expect(wholeEntry.record.parameters).toEqual({ windowStartMs: 0, windowDurationMs: 400 });
    expect(wholeEntry.record.initialConditions).toEqual({ spikeSet: 'constructed-regular-bursty-8' });
    expect(wholeEntry.record.randomness).toBe('deterministic');
    expect(wholeEntry.record.seed).toBe(0);
    expect(wholeEntry.record.settings).toEqual({ dt: 1, duration: 400, unit: 'ms' });
    expect(wholeEntry.record.results?.output).toEqual(expectedWhole.summary);
    expect(wholeEntry.record.references).toEqual(rateTimingModel.references);
    expect(wholeEntry.record.limitations).toEqual(rateTimingModel.limitations);

    // Move the window to 0–100 ms: old plot is outdated; after Run the rates are 20 Hz vs 40 Hz.
    typeNumber('Window length', '100');
    expect(screen.getByText('Previous window analysis', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText(/Outdated plot: this figure was computed with the previous observation window \(0–400 ms\)/)).toBeInTheDocument();
    expect(screen.getByText(/Observation window changed\. The displayed counts and rates belong to the previous window/)).toBeInTheDocument();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(1);

    const expectedFirst100 = expectedRateTiming({ windowStartMs: 0, windowDurationMs: 100 });
    expect(expectedFirst100.summary.regularCountInWindow).toBe(2);
    expect(expectedFirst100.summary.burstyCountInWindow).toBe(4);
    expect(expectedFirst100.summary.equalRateInWindow).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await screen.findByText('Window analysis results', { selector: 'h3' });
    expect(
      screen.getByText('Window 0–100 ms: regular 2 spikes (20 Hz) vs bursty 4 spikes (40 Hz). The whole-window rates remain 20 Hz for both.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('rate-timing-metrics')).toHaveTextContent('r = 4 / 0.1 s = 40 Hz');
    expect(screen.getByTestId('rate-timing-plot').getAttribute('aria-label')).toContain(
      'Observation window 0 to 100 milliseconds. Regular train: 2 spikes in the window, rate 20 hertz. Bursty train: 4 spikes in the window, rate 40 hertz.',
    );
    expect(screen.getAllByTestId('history-entry')).toHaveLength(2);

    // Window 200–300 ms (a reference window in the sweep): the bursty train is silent while the regular train still reports 20 Hz.
    typeNumber('Window start', '200');
    const expectedSecond100 = expectedRateTiming({ windowStartMs: 200, windowDurationMs: 100 });
    expect(expectedSecond100.summary.regularCountInWindow).toBe(2);
    expect(expectedSecond100.summary.burstyCountInWindow).toBe(0);
    expect(expectedSecond100.summary.burstyRateHz).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await screen.findByText('Window analysis results', { selector: 'h3' });
    expect(
      screen.getByText('Window 200–300 ms: regular 2 spikes (20 Hz) vs bursty 0 spikes (0 Hz). The whole-window rates remain 20 Hz for both.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('rate-timing-metrics')).toHaveTextContent('Bursty in window0spikes');
    expect(screen.getByTestId('rate-window-sweep')).toHaveTextContent('200–300 msselected');
    expect(screen.getAllByTestId('history-entry')).toHaveLength(3);
    expect(
      screen.getByText('3 runs stored locally · newest first · up to 12 kept per model · 36 total'),
    ).toBeInTheDocument();

    stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(3);
    expect(stored.map((entry) => entry.record.parameters)).toEqual([
      { windowStartMs: 200, windowDurationMs: 100 },
      { windowStartMs: 0, windowDurationMs: 100 },
      { windowStartMs: 0, windowDurationMs: 400 },
    ]);

    // Compare the 200–300 ms and 0–100 ms analyses: the window bounds and the bursty rate differ.
    const historyEntries = screen.getAllByTestId('history-entry');
    fireEvent.click(within(historyEntries[0]!).getByRole('button', { name: 'Compare' }));
    fireEvent.click(within(historyEntries[1]!).getByRole('button', { name: 'Compare' }));
    const comparison = screen.getByTestId('history-comparison');
    expect(comparison).toHaveTextContent('Compare two runs');
    expect(within(comparison).getByRole('rowheader', { name: 'Window start (ms)' }).closest('tr')).toHaveTextContent('2000');
    expect(within(comparison).getByRole('rowheader', { name: 'Regular rate' }).closest('tr')).toHaveTextContent('20 Hz20 Hz');
    expect(within(comparison).getByRole('rowheader', { name: 'Bursty rate' }).closest('tr')).toHaveTextContent('0 Hz40 Hz');

    // Reopen the whole-window run (oldest): deterministic recomputation matches the stored summary.
    fireEvent.click(within(historyEntries[2]!).getByRole('button', { name: /^Reopen run/ }));
    expect(await screen.findByText('Reopened window analysis', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('Reopened · matches record')).toBeInTheDocument();
    expect(
      screen.getByText(/Reopened run from \d{2}:\d{2}:\d{2}: deterministic recomputation matches the stored record\./),
    ).toBeInTheDocument();
    expect(spinbutton('Window start').value).toBe('0');
    expect(spinbutton('Window length').value).toBe('400');
    expect(screen.getByTestId('rate-timing-metrics')).toHaveTextContent('Regular in window8spikes');
    expect(screen.getByText('Recomputed from stored record')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Artificial network' })).toBeEnabled();
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(3);

    // Invalid window: start 390 ms with length 50 ms ends after 400 ms and disables Run.
    typeNumber('Window start', '390');
    typeNumber('Window length', '50');
    expect(
      screen.getByText('The observation window must end at or before 400 ms.'),
    ).toBeInTheDocument();
    expect(spinbutton('Window length')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('1 validation error — fix the highlighted fields to enable Run.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));
    expect(spinbutton('Window start').value).toBe('0');
    expect(spinbutton('Window length').value).toBe('400');
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();

    // Switching back to the artificial section returns to the first experiment with its own empty state.
    fireEvent.click(screen.getByRole('button', { name: 'Artificial network' }));
    await screen.findByRole('heading', { level: 1, name: 'Artificial Feedforward Network' });
    expect(screen.getByTestId('artificial-empty-state')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});
