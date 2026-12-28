import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HOPFIELD_PARAMETERS,
  DEFAULT_HOPFIELD_SETTINGS,
  DEFAULT_STDP_PARAMETERS,
  DEFAULT_STDP_SETTINGS,
  hopfieldModel,
  runHopfieldSimulation,
  runStdpSimulation,
  stdpModel,
  summarizeHopfieldResult,
} from '@/engine';
import { useExperimentHistoryStore } from '@/stores/experimentHistoryStore';
import { renderApp } from '../support/renderApp';

function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

async function openMemora() {
  renderApp(['/labs/memora']);
  await screen.findByRole('heading', { level: 1, name: 'Spike-Timing-Dependent Plasticity' });
}

function spinbutton(name: string): HTMLInputElement {
  return screen.getByRole('spinbutton', { name }) as HTMLInputElement;
}

function changeNumber(name: string, value: string) {
  fireEvent.change(spinbutton(name), { target: { value } });
}

function textbox(name: string): HTMLInputElement {
  return screen.getByRole('textbox', { name }) as HTMLInputElement;
}

function clickButton(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
}

async function openAssociativeTab() {
  await openMemora();
  fireEvent.click(screen.getByRole('button', { name: 'Associative memory' }));
  await screen.findByRole('heading', { level: 1, name: 'Associative Memory: Hopfield Network' });
}

describe('MEMORA workspace', () => {
  it('opens on the STDP studio with a coherent section nav, live pair rule, and honest empty states', async () => {
    await openMemora();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText(/MEMORA · Experiment M-01 · Model memora-stdp v1\.0\.0/)).toBeInTheDocument();
    expect(screen.getByText('Available · M2')).toBeInTheDocument();
    expect(screen.getByText('Deterministic model')).toBeInTheDocument();
    expect(screen.getByText('Pair rule live · protocol not run')).toBeInTheDocument();

    // Coherent MEMORA navigation across the three connected experiences.
    const nav = screen.getByRole('navigation', { name: 'MEMORA sections' });
    const plasticityTab = within(nav).getByRole('button', { name: 'Synaptic plasticity' });
    const associativeTab = within(nav).getByRole('button', { name: 'Associative memory' });
    const notesTab = within(nav).getByRole('button', { name: 'Memory research notes' });
    expect(plasticityTab).toHaveAttribute('aria-pressed', 'true');
    expect(associativeTab).toHaveAttribute('aria-pressed', 'false');
    expect(notesTab).toHaveAttribute('aria-pressed', 'false');

    // Honest initial states: no fabricated protocol trace, results, record, or history.
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
    expect(screen.getByTestId('stdp-protocol-empty')).toHaveTextContent(/No protocol run yet/);
    expect(screen.queryByTestId('stdp-pair-table')).toBeNull();
    expect(screen.getByText('No protocol run yet', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText(/No protocol run recorded yet/)).toBeInTheDocument();
    expect(screen.getByText(/No saved STDP runs yet/)).toBeInTheDocument();

    // Default illustrative parameters and spike trains.
    expect(spinbutton('Presynaptic spike time').value).toBe('20');
    expect(spinbutton('Postsynaptic spike time').value).toBe('30');
    expect(spinbutton('Potentiation amplitude A+').value).toBe('0.05');
    expect(spinbutton('Depression amplitude A−').value).toBe('0.05');
    expect(spinbutton('Potentiation time constant τ+').value).toBe('20');
    expect(spinbutton('Depression time constant τ−').value).toBe('20');
    expect(spinbutton('Initial weight w').value).toBe('0.5');
    expect(spinbutton('Minimum weight w_min').value).toBe('0');
    expect(spinbutton('Maximum weight w_max').value).toBe('1');
    expect(textbox('Presynaptic spike train').value).toBe('10, 30, 50');
    expect(textbox('Postsynaptic spike train').value).toBe('25, 45, 65');

    // Live single-pair evaluation: Δt = 30 − 20 = +10 ms → +0.05·exp(−0.5) = +0.0303.
    expect(screen.getByTestId('stdp-live-delta-t')).toHaveTextContent('+10 ms');
    expect(screen.getByTestId('stdp-live-delta-w')).toHaveTextContent('+0.0303');
    expect(screen.getByTestId('stdp-live-weight-after')).toHaveTextContent('0.5303');
    expect(screen.getByTestId('stdp-live-classification')).toHaveTextContent('Potentiation');
    expect(screen.getByTestId('stdp-live-pair')).toHaveTextContent(
      'Δw = +A+ · exp(−Δt / τ+) = 0.05 · exp(−10 / 20) = +0.0303',
    );
    expect(screen.getByTestId('stdp-live-pair')).toHaveTextContent(/within bounds/);

    // The learning-window curve is computed from the actual rule and marks the live pair.
    const windowPlot = screen.getByRole('img', {
      name: /STDP learning window Δw against spike timing Δt from minus 100 to plus 100 milliseconds/,
    });
    expect(windowPlot).toHaveAttribute('data-testid', 'stdp-learning-window');
    expect(windowPlot.getAttribute('aria-label')).toContain('A+ = 0.05, τ+ = 20 ms; A− = 0.05, τ− = 20 ms');
    expect(windowPlot.getAttribute('aria-label')).toContain('Current pair: Δt = +10 ms, Δw = +0.0303');
    expect(windowPlot.querySelector('polyline, path')).not.toBeNull();

    const timeline = screen.getByRole('img', { name: /Single-pair timeline from 0 to 100 milliseconds/ });
    expect(timeline.getAttribute('aria-label')).toContain(
      'Presynaptic spike at 20 milliseconds (orange marker); postsynaptic spike at 30 milliseconds (jade marker)',
    );

    // Scientific explanation, pairing convention, references, and registered model are visible.
    expect(screen.getByRole('heading', { name: 'How pair-based STDP works' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pairing convention' })).toBeInTheDocument();
    expect(screen.getAllByText(/all-to-all/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/not as a universal description of synaptic plasticity/i).length).toBeGreaterThan(0);
    const doiLinks = within(screen.getByRole('main')).getAllByRole('link').filter((link) =>
      (link.getAttribute('href') ?? '').startsWith('https://doi.org/'),
    );
    expect(doiLinks.length).toBeGreaterThanOrEqual(stdpModel.references.length);
  });

  it('recomputes the learning window and live weight when spike timing, rule amplitudes, time constants, and clipping change', async () => {
    await openMemora();
    const windowPlot = () => screen.getByTestId('stdp-learning-window');

    // Move the presynaptic spike after the postsynaptic spike: Δt = 30 − 40 = −10 ms → depression.
    changeNumber('Presynaptic spike time', '40');
    expect(screen.getByTestId('stdp-live-delta-t')).toHaveTextContent('-10 ms');
    expect(screen.getByTestId('stdp-live-classification')).toHaveTextContent('Depression');
    expect(screen.getByTestId('stdp-live-delta-w')).toHaveTextContent('-0.0303');
    expect(screen.getByTestId('stdp-live-weight-after')).toHaveTextContent('0.4697');
    expect(screen.getByTestId('stdp-live-pair')).toHaveTextContent(
      'Δw = −A− · exp(Δt / τ−) = −0.05 · exp(-10 / 20) = -0.0303',
    );
    expect(windowPlot().getAttribute('aria-label')).toContain('Current pair: Δt = -10 ms, Δw = -0.0303');

    // Equal spike times: Δt = 0 gives zero change under this convention.
    changeNumber('Postsynaptic spike time', '40');
    expect(screen.getByTestId('stdp-live-delta-t')).toHaveTextContent('0 ms');
    expect(screen.getByTestId('stdp-live-classification')).toHaveTextContent('No change');
    expect(screen.getByTestId('stdp-live-delta-w')).toHaveTextContent('0');
    expect(screen.getByTestId('stdp-live-weight-after')).toHaveTextContent('0.5');
    expect(screen.getByTestId('stdp-live-pair')).toHaveTextContent(
      'Δw = 0 (Δt = 0: simultaneous spikes give no change under this convention)',
    );

    // Back to Δt = +10 ms (pre 40, post 50) and raise A+ to 0.1: Δw = 0.1·exp(−10/20) = +0.0607.
    changeNumber('Postsynaptic spike time', '50');
    expect(screen.getByTestId('stdp-live-delta-t')).toHaveTextContent('+10 ms');
    changeNumber('Potentiation amplitude A+', '0.1');
    expect(screen.getByTestId('stdp-live-delta-w')).toHaveTextContent('+0.0607');
    expect(screen.getByTestId('stdp-live-weight-after')).toHaveTextContent('0.5607');
    expect(windowPlot().getAttribute('aria-label')).toContain('A+ = 0.1, τ+ = 20 ms');

    // Shorten τ+ to 10 ms: Δw = 0.1·exp(−10/10) = +0.0368.
    changeNumber('Potentiation time constant τ+', '10');
    expect(screen.getByTestId('stdp-live-delta-w')).toHaveTextContent('+0.0368');
    expect(screen.getByTestId('stdp-live-weight-after')).toHaveTextContent('0.5368');
    expect(windowPlot().getAttribute('aria-label')).toContain('A+ = 0.1, τ+ = 10 ms');
    expect(
      screen.getByRole('img', { name: /Single-pair timeline from 0 to 100 milliseconds/ }).getAttribute('aria-label'),
    ).toContain('Presynaptic spike at 40 milliseconds (orange marker); postsynaptic spike at 50 milliseconds (jade marker)');

    // Clipping: w = 0.95, A+ = 0.2, τ+ = 10 ms → raw 0.95 + 0.0736 = 1.0236 → clipped to 1.
    changeNumber('Initial weight w', '0.95');
    changeNumber('Potentiation amplitude A+', '0.2');
    expect(screen.getByTestId('stdp-live-delta-w')).toHaveTextContent('+0.0736');
    expect(screen.getByTestId('stdp-live-weight-after')).toHaveTextContent('1');
    expect(screen.getByTestId('stdp-live-pair')).toHaveTextContent('clipped to [0, 1]');

    // Restore defaults puts every control and live value back.
    clickButton('Restore defaults');
    expect(spinbutton('Presynaptic spike time').value).toBe('20');
    expect(spinbutton('Postsynaptic spike time').value).toBe('30');
    expect(spinbutton('Potentiation amplitude A+').value).toBe('0.05');
    expect(spinbutton('Potentiation time constant τ+').value).toBe('20');
    expect(spinbutton('Initial weight w').value).toBe('0.5');
    expect(screen.getByTestId('stdp-live-delta-t')).toHaveTextContent('+10 ms');
    expect(screen.getByTestId('stdp-live-weight-after')).toHaveTextContent('0.5303');
    expect(screen.getByText('Defaults restored.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
  });

  it('blocks invalid STDP parameters and spike ordering, with the reason shown', async () => {
    await openMemora();

    changeNumber('Potentiation amplitude A+', '0');
    expect(screen.getByText('Potentiation amplitude must be greater than zero.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    expect(screen.getByTestId('stdp-live-pair')).toHaveTextContent(/live pair calculation is unavailable/);
    expect(screen.getByText(/learning window is unavailable until A\+, A−, τ\+, and τ− are finite and greater than zero/)).toBeInTheDocument();
    expect(screen.queryByTestId('stdp-learning-window')).toBeNull();
    clickButton('Restore defaults');
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();

    // Weight bounds must stay ordered and contain the initial weight.
    changeNumber('Maximum weight w_max', '0');
    expect(screen.getByText('Maximum weight must be greater than the minimum weight.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    clickButton('Restore defaults');
    changeNumber('Initial weight w', '1.2');
    expect(screen.getByText('Initial weight must lie between the minimum and maximum weight.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    clickButton('Restore defaults');

    // Spike trains must be strictly increasing inside the 0–100 ms window.
    fireEvent.change(textbox('Presynaptic spike train'), { target: { value: '30, 10' } });
    expect(screen.getByText('Presynaptic spike times must be strictly increasing.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
    clickButton('Restore defaults');
    expect(textbox('Presynaptic spike train').value).toBe('10, 30, 50');
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);

    fireEvent.change(textbox('Postsynaptic spike train'), { target: { value: '25, 140' } });
    expect(screen.getByText('Postsynaptic spike times must lie between 0 and 100 ms.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    clickButton('Restore defaults');
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
  });

  it('runs the all-to-all protocol, shows pair table and metrics, records a deterministic entry, and reopens it identically', async () => {
    await openMemora();
    const expected = runStdpSimulation(
      { ...DEFAULT_STDP_PARAMETERS, preTrainMs: [...DEFAULT_STDP_PARAMETERS.preTrainMs], postTrainMs: [...DEFAULT_STDP_PARAMETERS.postTrainMs] },
      { ...DEFAULT_STDP_SETTINGS },
      { seed: 0 },
    );
    expect(expected.data.pairCount).toBe(9);
    expect(expected.data.potentiationPairs).toBe(6);
    expect(expected.data.depressionPairs).toBe(3);
    expect(expected.data.clippedPairs).toBe(0);
    const finalWeight = fmt(expected.data.protocolWeightAfter, 4);

    fireEvent.click(screen.getByRole('button', { name: 'Run' }));

    expect(
      screen.getByText(
        `Protocol recorded: 9 all-to-all pairs applied; weight 0.5 → ${finalWeight} (${expected.data.protocolWeightChange < 0 ? '-' : '+'}${fmt(Math.abs(expected.data.protocolWeightChange), 4)}).`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Recorded protocol results')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeEnabled();

    // Metrics cards.
    const metrics = screen.getByTestId('stdp-metrics');
    expect(metrics).toHaveTextContent(/Pairs applied\s*9\s*pairs/);
    expect(metrics).toHaveTextContent(/6 pot · 3 dep · 0 zero/);
    expect(metrics).toHaveTextContent(new RegExp(`Weight after\\s*${finalWeight.replace('.', '\\.')}`));
    expect(metrics).toHaveTextContent(/0 pairs clipped at bounds/);
    expect(metrics).toHaveTextContent('Observed change');
    expect(metrics).toHaveTextContent(
      `${expected.data.protocolWeightChange < 0 ? '-' : '+'}${fmt(Math.abs(expected.data.protocolWeightChange), 4)}`,
    );

    // Protocol trace is drawn from the recorded run.
    const trace = screen.getByTestId('stdp-protocol-trace');
    expect(trace.getAttribute('aria-label')).toContain(
      `Weight starts at 0.5 and ends at ${finalWeight} after 9 pairs over 0 to 100 milliseconds. 6 potentiation pairs, 3 depression pairs, 0 zero-change pairs, 0 clipped at the weight bounds.`,
    );
    const traceShape = trace.querySelector('polyline, path');
    expect(traceShape).not.toBeNull();
    const traceGeometry = traceShape?.getAttribute('points') ?? traceShape?.getAttribute('d') ?? '';
    expect(traceGeometry.length).toBeGreaterThan(50);
    expect(screen.queryByTestId('stdp-protocol-empty')).toBeNull();
    expect(screen.getAllByText('Recorded protocol').length).toBeGreaterThan(0);

    // Pair-by-pair table in the documented all-to-all application order.
    const table = screen.getByTestId('stdp-pair-table');
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(10);
    const first = within(rows[1]!).getAllByRole('cell');
    expect(first[0]).toHaveTextContent('1');
    expect(first[1]).toHaveTextContent('10');
    expect(first[2]).toHaveTextContent('25');
    expect(first[3]).toHaveTextContent('+15');
    expect(first[4]).toHaveTextContent('Potentiation');
    expect(first[5]).toHaveTextContent('+0.0236');
    expect(first[6]).toHaveTextContent('0.5 → 0.5236');
    const second = within(rows[2]!).getAllByRole('cell');
    expect(second[1]).toHaveTextContent('30');
    expect(second[2]).toHaveTextContent('25');
    expect(second[3]).toHaveTextContent('-5');
    expect(second[4]).toHaveTextContent('Depression');
    expect(second[5]).toHaveTextContent('-0.0389');
    expect(second[6]).toHaveTextContent('0.5236 → 0.4847');
    const last = within(rows[9]!).getAllByRole('cell');
    expect(last[1]).toHaveTextContent('50');
    expect(last[2]).toHaveTextContent('65');
    expect(last[3]).toHaveTextContent('+15');
    expect(last[6]).toHaveTextContent(finalWeight);

    // Reproducibility record side panel.
    expect(screen.getAllByText('memora-stdp · v1.0.0').length).toBeGreaterThan(0);
    expect(screen.getByText('Deterministic · no random seed used')).toBeInTheDocument();
    expect(screen.getByText('All-to-all · applied at later spike · clipped after each pair')).toBeInTheDocument();
    expect(
      screen.getByText(`${stdpModel.references.length} references · ${stdpModel.limitations.length} limitations`),
    ).toBeInTheDocument();
    expect(screen.getByText('0 (unused; schema requires a number)')).toBeInTheDocument();
    expect(screen.getByText(/deterministic · schema v1/)).toBeInTheDocument();

    // History entry and store record.
    let entries = screen.getAllByTestId('history-entry');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toHaveTextContent('Δt +10 ms · w 0.5 → ' + fmt(expected.data.protocolWeightAfter, 3));
    expect(entries[0]).toHaveTextContent(
      /All-to-all protocol: 9 pairs \(6 pot · 3 dep · 0 zero · 0 clipped\)/,
    );
    expect(entries[0]).toHaveTextContent(
      new RegExp(`pre \\[10, 30, 50\\] ms · post \\[25, 45, 65\\] ms · deterministic · schema v1`),
    );
    const stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(1);
    const entry = stored[0]!;
    expect(entry.modelId).toBe('memora-stdp');
    if (entry.modelId !== 'memora-stdp') throw new Error('unexpected entry model');
    expect(entry.record.modelVersion).toBe('1.0.0');
    expect(entry.record.experimentId).toBe('memora-stdp-pair-protocol');
    expect(entry.record.randomness).toBe('deterministic');
    expect(entry.record.seed).toBe(0);
    expect(entry.record.parameters.preTrainMs).toEqual([10, 30, 50]);
    expect(entry.record.parameters.postTrainMs).toEqual([25, 45, 65]);
    expect(entry.record.initialConditions).toEqual({ initialWeight: 0.5 });
    expect(entry.record.results).not.toBeNull();
    expect(entry.record.results?.output).toEqual(entry.summary);
    expect(entry.record.references).toEqual(stdpModel.references);
    expect(entry.record.limitations).toEqual(stdpModel.limitations);

    // Change the post spike time: live values update (Δt = 40 − 20 = +20 ms → +0.05·exp(−1) = +0.0184),
    // the recorded run is marked outdated, and history is untouched.
    changeNumber('Postsynaptic spike time', '40');
    expect(screen.getByTestId('stdp-live-delta-t')).toHaveTextContent('+20 ms');
    expect(screen.getByTestId('stdp-live-weight-after')).toHaveTextContent('0.5184');
    expect(screen.getByText('Previous protocol run')).toBeInTheDocument();
    expect(
      screen.getByText(/Outdated result: these numbers and the pair table were computed with the previous/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Configuration changed\. The recorded protocol result belongs to the previous configuration/)).toBeInTheDocument();
    expect(screen.getByText('This record belongs to the previous configuration. Run again to record the current one.')).toBeInTheDocument();
    expect(screen.getByText(/Outdated protocol trace computed with the previous configuration/)).toBeInTheDocument();
    // The displayed table still belongs to the previous (default) run until Run is pressed again.
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent('+15');
    expect(screen.getAllByTestId('history-entry')).toHaveLength(1);

    // Run again with the new single-pair timing: the spike trains (and pair table) are unchanged,
    // the recorded single pair becomes Δt = +20 ms, and a second deterministic record is added.
    const expectedSecond = runStdpSimulation(
      {
        ...DEFAULT_STDP_PARAMETERS,
        preTrainMs: [...DEFAULT_STDP_PARAMETERS.preTrainMs],
        postTrainMs: [...DEFAULT_STDP_PARAMETERS.postTrainMs],
        postSpikeMs: 40,
      },
      { ...DEFAULT_STDP_SETTINGS },
      { seed: 0 },
    );
    expect(expectedSecond.data.pairCount).toBe(9);
    const secondSummary = `Δt +20 ms · w 0.5 → ${fmt(expectedSecond.data.protocolWeightAfter, 3)}`;
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(screen.queryByText('Previous protocol run')).toBeNull();
    entries = screen.getAllByTestId('history-entry');
    expect(entries).toHaveLength(2);
    expect(entries[0]).toHaveTextContent(secondSummary);
    expect(entries[1]).toHaveTextContent('Δt +10 ms · w 0.5 → ' + fmt(expected.data.protocolWeightAfter, 3));
    const singlePairRow = screen.getByText('Single pair (recorded)').closest('div') as HTMLElement;
    expect(singlePairRow).toHaveTextContent('Δt +20 ms · Δw +0.0184 (potentiation)');
    expect(screen.getByTestId('stdp-metrics')).toHaveTextContent(
      new RegExp(`Weight after\\s*${fmt(expectedSecond.data.protocolWeightAfter, 4).replace('.', '\\.')}`),
    );
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent('+15');

    // Reopen the older default run: parameters, live cards, metrics, and status are reconstructed.
    fireEvent.click(within(entries[1]!).getByRole('button', { name: /^Reopen run/ }));
    expect(spinbutton('Postsynaptic spike time').value).toBe('30');
    expect(screen.getByTestId('stdp-live-delta-t')).toHaveTextContent('+10 ms');
    expect(screen.getByText('Reopened protocol run')).toBeInTheDocument();
    expect(screen.getByText('Reopened · matches record')).toBeInTheDocument();
    expect(screen.getByText(/deterministic recomputation matches the stored record/)).toBeInTheDocument();
    expect(screen.getByTestId('stdp-metrics')).toHaveTextContent(/Pairs applied\s*9\s*pairs/);
    expect(within(screen.getByTestId('stdp-pair-table')).getAllByRole('row')[1]).toHaveTextContent('+15');
    expect(screen.getAllByTestId('history-entry')).toHaveLength(2);
    expect(screen.getAllByText('Recomputed from stored record').length).toBeGreaterThanOrEqual(1);
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(2);

    // Reset clears the on-screen result but keeps parameters and history.
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByTestId('stdp-protocol-empty')).toBeInTheDocument();
    expect(screen.getByText(/Protocol result cleared\. Parameters are unchanged/)).toBeInTheDocument();
    expect(spinbutton('Postsynaptic spike time').value).toBe('30');
    expect(screen.getAllByTestId('history-entry')).toHaveLength(2);
  });

  it('associative memory: stores and removes patterns, retrieves a seeded noisy cue, records it, and reopens deterministically', async () => {
    await openAssociativeTab();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText(/MEMORA · Experiment M-02 · Model memora-hopfield v1\.0\.0/)).toBeInTheDocument();
    expect(screen.getByText('Available · M2')).toBeInTheDocument();
    expect(screen.getByText('Seeded randomness')).toBeInTheDocument();
    expect(screen.getByText('Cue preview live · retrieval not run')).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'MEMORA sections' })).getByRole('button', { name: 'Associative memory' })).toHaveAttribute('aria-pressed', 'true');

    // Stored patterns and honest initial states.
    expect(screen.getAllByTestId('hopfield-stored-pattern')).toHaveLength(3);
    expect(screen.getByText('Memory store · 3 / 6 patterns')).toBeInTheDocument();
    expect(screen.getByTestId('hopfield-retrieved-empty')).toBeInTheDocument();
    expect(screen.getByTestId('hopfield-energy-empty')).toBeInTheDocument();
    expect(screen.getByText('No retrieval run yet', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText(/No retrieval run recorded yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
    expect(screen.queryByTestId('hopfield-metrics')).toBeNull();

    // Default controls: 10×10, p = 0.2, seed 1, asynchronous, 20 iterations.
    expect(screen.getByRole('combobox', { name: 'Grid size' })).toHaveValue('10');
    expect(spinbutton('Flip probability').value).toBe('0.2');
    expect(spinbutton('Noise seed').value).toBe('1');
    expect(spinbutton('Iteration limit').value).toBe('20');
    expect(screen.getByRole('button', { name: 'Cue' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Asynchronous' })).toHaveAttribute('aria-pressed', 'true');

    // Live seeded cue preview: deterministic given p and seed, generated before any run.
    const initialCue = screen.getByTestId('hopfield-live-cue').textContent;
    expect(initialCue).toMatch(/Live cue for the current controls: \d+ of 100 bits flipped \(p = 0\.2, seed 1, mulberry32\)\./);
    const cuePreview = /Live cue for the current controls: (\d+) of 100 bits flipped/.exec(initialCue ?? '');
    expect(Number(cuePreview?.[1])).toBeGreaterThan(0);
    expect(screen.getByText(new RegExp(`^${cuePreview?.[1]} bits? flipped · p = 0\\.2, seed 1$`))).toBeInTheDocument();

    // Editable grid toggles individual cells between +1 and −1.
    const editor = screen.getByRole('group', { name: /Editable pattern\. 10 by 10 editable grid/ });
    const firstCell = within(editor).getAllByRole('button')[0]!;
    expect(firstCell).toHaveAttribute('aria-label', 'Row 1, column 1: +1. Activate to flip.');
    fireEvent.click(firstCell);
    expect(firstCell).toHaveAttribute('aria-label', 'Row 1, column 1: −1. Activate to flip.');
    fireEvent.click(firstCell);
    expect(firstCell).toHaveAttribute('aria-label', 'Row 1, column 1: +1. Activate to flip.');

    // Store an extra pattern from a preset, then remove it again.
    fireEvent.click(screen.getByRole('button', { name: 'Load Vertical split preset into the editor' }));
    fireEvent.click(screen.getByRole('button', { name: 'Store editor pattern in memory' }));
    expect(screen.getAllByTestId('hopfield-stored-pattern')).toHaveLength(4);
    expect(screen.getByText('Memory store · 4 / 6 patterns')).toBeInTheDocument();
    expect(screen.getByText(/Pattern stored\. Memory now holds 4 patterns; target remains #1\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove pattern 4' }));
    expect(screen.getAllByTestId('hopfield-stored-pattern')).toHaveLength(3);
    expect(screen.getByText('Memory store · 3 / 6 patterns')).toBeInTheDocument();
    expect(screen.getByText(/Pattern 4 removed\. Memory holds 3 patterns; target is #1\./)).toBeInTheDocument();

    // Target selection: switch to pattern 2 and back to pattern 1.
    fireEvent.click(screen.getByRole('button', { name: 'Set pattern 2 as the target' }));
    let storedPatterns = screen.getAllByTestId('hopfield-stored-pattern');
    expect(within(storedPatterns[1]!).getByText('Target')).toBeInTheDocument();
    expect(within(storedPatterns[0]!).queryByText('Target')).toBeNull();
    expect(within(storedPatterns[0]!).getByRole('button', { name: 'Set pattern 1 as the target' })).toBeInTheDocument();
    expect(screen.getByText('Target pattern #2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Set pattern 1 as the target' }));
    storedPatterns = screen.getAllByTestId('hopfield-stored-pattern');
    expect(within(storedPatterns[0]!).getByText('Target')).toBeInTheDocument();
    expect(screen.getByTestId('hopfield-live-cue').textContent).toBe(initialCue);

    // Compute the expected default retrieval independently through the engine.
    const expected = runHopfieldSimulation(
      { ...DEFAULT_HOPFIELD_PARAMETERS, patternsEncoded: DEFAULT_HOPFIELD_PARAMETERS.patternsEncoded },
      { ...DEFAULT_HOPFIELD_SETTINGS },
    );
    expect(expected.data.exactRecall).toBe(true);
    expect(expected.data.converged).toBe(true);
    const accuracy = fmt(expected.data.retrievalAccuracy * 100, 1) + '%';

    fireEvent.click(screen.getByRole('button', { name: 'Run' }));

    const metrics = await screen.findByTestId('hopfield-metrics');
    const metricCell = (label: string) => within(metrics).getByText(label).closest('div') as HTMLElement;
    expect(metricCell('Retrieval accuracy')).toHaveTextContent('Retrieval accuracy');
    expect(metricCell('Retrieval accuracy')).toHaveTextContent(accuracy);
    expect(metricCell('Retrieval accuracy')).toHaveTextContent('1 − bit errors after / N');
    expect(metricCell('Exact recall')).toHaveTextContent('Exact recallYesRetrieved equals target bit for bit');
    expect(metricCell('Bit errors')).toHaveTextContent(`Bit errors${expected.data.bitErrorsBefore} → 0Cue vs target → retrieved vs target`);
    expect(metricCell('Iterations')).toHaveTextContent(
      `Iterations${expected.data.iterations}Converged: a full iteration changed nothing`,
    );
    expect(metricCell('Final energy')).toHaveTextContent(`Final energy${fmt(expected.data.energyFinal, 3)}Initial ${fmt(expected.data.energyInitial, 3)}`);
    expect(metricCell('Network')).toHaveTextContent('Network10010×10 · 3 stored · asynchronous');
    expect(metrics).toHaveTextContent('Overlap with target');

    const verdict = screen.getByTestId('hopfield-verdict');
    expect(verdict).toHaveTextContent(
      `Exact recall. The retrieved pattern matches the target in all 100 bits after ${expected.data.iterations} ${expected.data.iterations === 1 ? 'iteration' : 'iterations'} and converged.`,
    );
    expect(screen.getByText(/Retrieval recorded: the target pattern was recovered exactly after/)).toBeInTheDocument();
    expect(screen.getByText('Recorded retrieval results')).toBeInTheDocument();
    expect(screen.queryByTestId('hopfield-retrieved-empty')).toBeNull();
    expect(screen.queryByTestId('hopfield-energy-empty')).toBeNull();
    expect(
      screen.getAllByRole('img', { name: /^Retrieved pattern\. 10 by 10 grid, 100 cells/ }).length,
    ).toBe(1);
    const energyTrace = screen.getByTestId('hopfield-energy-trace');
    expect(energyTrace.getAttribute('aria-label')).toContain('Asynchronous updates visit one neuron at a time, so energy never increases.');
    expect(energyTrace.getAttribute('aria-label')).toContain('Energy starts at');
    expect(screen.getAllByText('Exact recall · 0 bit errors').length).toBeGreaterThan(0);

    // Reproducibility record and history.
    expect(screen.getAllByText('memora-hopfield · v1.0.0').length).toBeGreaterThan(0);
    expect(screen.getByText('Seeded · mulberry32(seed = 1) for cue corruption')).toBeInTheDocument();
    expect(screen.getByText('From corrupted cue')).toBeInTheDocument();
    expect(screen.getByText('Asynchronous (one neuron at a time)')).toBeInTheDocument();
    expect(screen.getByText(`${hopfieldModel.references.length} references · ${hopfieldModel.limitations.length} limitations`)).toBeInTheDocument();
    const seedRow = screen.getByText('Seed field').closest('div') as HTMLElement;
    expect(seedRow).toHaveTextContent('Seed field1');

    let entries = screen.getAllByTestId('history-entry');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toHaveTextContent(`${accuracy} accuracy · 0 err · ${expected.data.iterations} it · converged`);
    expect(entries[0]).toHaveTextContent(/10×10 · cue \d+ bit errors → retrieved matches the target exactly/);
    expect(entries[0]).toHaveTextContent(/p 0\.2 · seed 1 \(mulberry32\) · cue init · asynchronous · limit 20/);
    const stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(1);
    const entry = stored[0]!;
    expect(entry.modelId).toBe('memora-hopfield');
    if (entry.modelId !== 'memora-hopfield') throw new Error('unexpected entry model');
    expect(entry.record.modelVersion).toBe('1.0.0');
    expect(entry.record.experimentId).toBe('memora-hopfield-recall');
    expect(entry.record.randomness).toBe('seeded');
    expect(entry.record.seed).toBe(1);
    expect(entry.summary.seedUsed).toBe(1);
    expect(entry.record.initialConditions).toEqual({ initPattern: 'cue' });
    expect(entry.record.results).not.toBeNull();
    expect(entry.record.results?.output).toEqual(entry.summary);
    expect(entry.summary.exactRecall).toBe(true);
    expect(entry.summary.cueBitErrors).toBe(expected.data.bitErrorsBefore);
    expect(entry.summary.iterations).toBe(expected.data.iterations);
    expect(entry.record.references).toEqual(hopfieldModel.references);
    expect(entry.record.limitations).toEqual(hopfieldModel.limitations);

    // Change the seed: live cue preview changes immediately, the recorded run becomes outdated, history is untouched.
    changeNumber('Noise seed', '2');
    expect(screen.getByTestId('hopfield-live-cue')).toHaveTextContent(/Live cue for the current controls: \d+ of 100 bits flipped \(p = 0\.2, seed 2, mulberry32\)\./);
    expect(screen.getByText('Previous retrieval')).toBeInTheDocument();
    expect(screen.getByText(/Outdated result: these numbers, the grids, and the energy trace were computed with the previous configuration/)).toBeInTheDocument();
    expect(screen.getByText(/Configuration changed\. The recorded retrieval belongs to the previous configuration/)).toBeInTheDocument();
    expect(screen.getByText(/Outdated: these grids belong to the recorded run with the previous configuration/)).toBeInTheDocument();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(1);

    // Run again with seed 2 → second history entry; reopening the older run restores seed 1 and identical results.
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    entries = screen.getAllByTestId('history-entry');
    expect(entries).toHaveLength(2);
    expect(entries[0]).toHaveTextContent('seed 2 (mulberry32)');
    expect(entries[1]).toHaveTextContent('seed 1 (mulberry32)');
    fireEvent.click(within(entries[1]!).getByRole('button', { name: /^Reopen run/ }));
    expect(spinbutton('Noise seed').value).toBe('1');
    expect(screen.getByTestId('hopfield-live-cue').textContent).toBe(initialCue);
    expect(screen.getByText('Reopened retrieval')).toBeInTheDocument();
    expect(screen.getByText('Reopened · matches record')).toBeInTheDocument();
    expect(screen.getByText(/recomputation with seed 1 reproduces the stored record and the same corrupted cue/)).toBeInTheDocument();
    expect(screen.getByTestId('hopfield-metrics')).toHaveTextContent(
      `Bit errors${expected.data.bitErrorsBefore} → 0`,
    );
    expect(screen.getAllByTestId('history-entry')).toHaveLength(2);
    expect(screen.getByText('Recomputed from stored record')).toBeInTheDocument();

    // Invalid flip probability blocks Run and hides the cue preview honestly.
    changeNumber('Flip probability', '0.9');
    expect(screen.getByText('Flip probability must lie between 0 and 0.5.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    expect(screen.getByTestId('hopfield-live-cue')).toHaveTextContent(
      'Live cue for the current controls: unavailable until the flip probability and seed are valid.',
    );
    // The grids still show the previous recorded run (marked outdated), not a fabricated new cue.
    expect(screen.getByText('Previous retrieval')).toBeInTheDocument();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(2);
    expect(screen.getByText(/Fix the highlighted configuration issues to enable Run\./)).toBeInTheDocument();

    clickButton('Restore defaults');
    expect(screen.queryByText('Flip probability must lie between 0 and 0.5.')).toBeNull();
    expect(spinbutton('Flip probability').value).toBe('0.2');
    expect(spinbutton('Noise seed').value).toBe('1');
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
    expect(screen.getByTestId('hopfield-live-cue').textContent).toBe(initialCue);
    expect(screen.getByText(/Defaults restored\. The recorded retrieval is outdated/)).toBeInTheDocument();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(2);

    // Reset clears the on-screen retrieval but keeps parameters and history.
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByTestId('hopfield-retrieved-empty')).toBeInTheDocument();
    expect(screen.getByTestId('hopfield-energy-empty')).toBeInTheDocument();
    expect(screen.getByText('No retrieval run yet')).toBeInTheDocument();
    expect(spinbutton('Flip probability').value).toBe('0.2');
    expect(screen.getAllByTestId('history-entry')).toHaveLength(2);
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(2);
  });

  it('reports a converged non-target state as not recalled and marks p = 0 as deterministic', async () => {
    await openAssociativeTab();

    // p = 0 draws no random numbers; starting from the sign-inverted cue of pattern 1.
    changeNumber('Flip probability', '0');
    expect(screen.getByText('Deterministic · p = 0')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Inverted cue' }));
    expect(screen.getByRole('button', { name: 'Inverted cue' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('hopfield-live-cue')).toHaveTextContent(
      'Live cue for the current controls: 0 of 100 bits flipped (p = 0; no random numbers drawn, seed unused).',
    );

    const expected = runHopfieldSimulation(
      { ...DEFAULT_HOPFIELD_PARAMETERS, noiseProbability: 0, initMode: 'inverted' },
      { ...DEFAULT_HOPFIELD_SETTINGS },
    );
    const expectedSummary = summarizeHopfieldResult(expected);
    expect(expected.data.exactRecall).toBe(false);
    expect(expected.data.converged).toBe(true);
    expect(expected.data.bitErrorsAfter).toBe(expected.data.neuronCount);
    expect(expected.data.retrievalAccuracy).toBe(0);
    expect(expectedSummary.randomness).toBe('none');
    expect(expectedSummary.seedUsed).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    const metrics = await screen.findByTestId('hopfield-metrics');
    const metricCell = (label: string) => within(metrics).getByText(label).closest('div') as HTMLElement;
    expect(metricCell('Retrieval accuracy')).toHaveTextContent('0%');
    expect(metricCell('Exact recall')).toHaveTextContent('Exact recallNo');
    expect(metricCell('Exact recall')).toHaveTextContent('Retrieved differs from target; not recalled');
    expect(metricCell('Bit errors')).toHaveTextContent(`Bit errors0 → ${expected.data.bitErrorsAfter}`);
    expect(screen.getByTestId('hopfield-verdict')).toHaveTextContent(/^Not recalled\. The retrieved pattern differs from the target in 100 bits\./);
    expect(screen.getByTestId('hopfield-verdict')).toHaveTextContent(
      'Retrieval converged to a different state (another stored pattern, a mixture, or a spurious attractor); settling is not the same as recalling the target.',
    );
    expect(screen.getByText(/Converging is not the same as recalling the target\./)).toBeInTheDocument();
    expect(screen.getByText('Not recalled · 100 bits differ from target')).toBeInTheDocument();

    // The record and history declare deterministic execution with an unused seed field.
    expect(screen.getByText('Deterministic · p = 0 consumes no random numbers')).toBeInTheDocument();
    expect(screen.getByText('From sign-inverted cue')).toBeInTheDocument();
    const seedRow = screen.getByText('Seed field').closest('div') as HTMLElement;
    expect(seedRow).toHaveTextContent('Seed field0');
    const entries = screen.getAllByTestId('history-entry');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toHaveTextContent('0% accuracy · 100 err');
    expect(entries[0]).toHaveTextContent(/no randomness consumed \(p = 0\)/);
    expect(entries[0]).toHaveTextContent(/differs from the target \(100 errors; not recalled\)/);

    const stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(1);
    const entry = stored[0]!;
    expect(entry.modelId).toBe('memora-hopfield');
    if (entry.modelId !== 'memora-hopfield') throw new Error('unexpected entry model');
    expect(entry.record.randomness).toBe('deterministic');
    expect(entry.record.seed).toBe(0);
    expect(entry.summary.randomness).toBe('none');
    expect(entry.summary.seedUsed).toBeNull();
    expect(entry.summary.exactRecall).toBe(false);
    expect(entry.summary.retrievalAccuracy).toBe(0);
    expect(entry.record.initialConditions).toEqual({ initPattern: 'inverted' });
  });

  it('memory research notes explain both models, their limits, and cite verified references', async () => {
    await openMemora();
    fireEvent.click(screen.getByRole('button', { name: 'Memory research notes' }));
    await screen.findByRole('heading', { level: 1, name: 'Memory Research Notes' });

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const nav = screen.getByRole('navigation', { name: 'MEMORA sections' });
    expect(within(nav).getByRole('button', { name: 'Memory research notes' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(nav).getByRole('button', { name: 'Synaptic plasticity' })).toHaveAttribute('aria-pressed', 'false');

    expect(screen.getByRole('heading', { level: 2, name: /Two ideas, two models/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Synaptic plasticity: STDP/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Associative memory: Hopfield network/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Why neither model is human memory/ })).toBeInTheDocument();

    // A single comparison table contrasts the two distinct models.
    const tables = screen.getAllByRole('table');
    expect(tables).toHaveLength(1);
    expect(tables[0]).toHaveTextContent('Synaptic plasticity studio (STDP)');
    expect(tables[0]).toHaveTextContent('Associative memory lab (Hopfield)');
    expect(tables[0].textContent).toContain('w_ij = (1/N) Σ_μ x_i^μ x_j^μ');

    expect(screen.getByText(/Human memory is spread across multiple systems and brain regions\./)).toBeInTheDocument();
    expect(screen.getByText(/not a model of remembering/)).toBeInTheDocument();
    expect(screen.getAllByText(/0\.138·N/).length).toBeGreaterThan(0);
    expect(screen.getByText(/\[10\] sources|10 sources|10 sources:/)).toBeInTheDocument();
    expect(screen.getAllByText('Synaptic plasticity').length).toBeGreaterThan(0);
    expect(screen.getAllByText('memora-stdp · v1.0.0').length).toBeGreaterThan(0);
    expect(screen.getAllByText('memora-hopfield · v1.0.0').length).toBeGreaterThan(0);

    // Every MEMORA source that has a DOI renders as an external link (the textbook without a DOI stays plain text).
    const links = within(screen.getByRole('main')).getAllByRole('link');
    expect(links.length).toBeGreaterThanOrEqual(9);
    for (const link of links) {
      expect(link.getAttribute('href')).toMatch(/^https:\/\//);
    }
    expect(links.some((link) => link.getAttribute('href')?.includes('10.1073/pnas.79.8.2554'))).toBe(true);
    expect(links.some((link) => link.getAttribute('href')?.includes('10.1126/science.275.5297.213'))).toBe(true);
  });
});
