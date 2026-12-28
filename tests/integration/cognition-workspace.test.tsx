import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_DDM_PARAMETERS,
  DEFAULT_DDM_SETTINGS,
  ddmModel,
  runDdmSimulation,
  summarizeDdmResult,
  type DdmParameters,
  type DdmRunSummary,
  type SimulationSettings,
} from '@/engine';
import { formatDecimal } from '@/laboratories/neurosynth/format';
import {
  isDdmHistoryEntry,
  useExperimentHistoryStore,
} from '@/stores/experimentHistoryStore';
import { renderApp } from '../support/renderApp';

function fmt(value: number, digits = 2): string {
  return formatDecimal(value, digits);
}

function pct(value: number | null): string {
  return value === null ? '—' : `${formatDecimal(value * 100, 1)}%`;
}

function timeText(value: number | null): string {
  return value === null ? '—' : `${formatDecimal(value, 1)} ms`;
}

async function openCognition() {
  renderApp(['/labs/cognition']);
  await screen.findByRole('heading', { level: 1, name: 'Drift Diffusion Decision Model' });
}

function spinbutton(name: string): HTMLInputElement {
  return screen.getByRole('spinbutton', { name }) as HTMLInputElement;
}

function typeNumber(name: string, value: string) {
  fireEvent.change(spinbutton(name), { target: { value } });
}

function expectedDdm(
  overrides: Partial<DdmParameters> = {},
  settingsOverrides: Partial<SimulationSettings> = {},
) {
  const params = { ...DEFAULT_DDM_PARAMETERS, ...overrides } as DdmParameters;
  const settings: SimulationSettings = { ...DEFAULT_DDM_SETTINGS, ...settingsOverrides };
  const result = runDdmSimulation(params, settings);
  const summary: DdmRunSummary = summarizeDdmResult(result);
  return { params, settings, result, summary };
}

function liveStatus(summary: DdmRunSummary): RegExp {
  return new RegExp(
    `Multi-trial experiment complete: ${summary.trialCount} trials · upper ${summary.upperCount}, lower ${summary.lowerCount}, timeouts ${summary.timeoutCount} \\(${pct(summary.timeoutProportion)}\\)\\. Time statistics use the ${summary.completedCount} completed trials only\\.`,
  );
}

beforeEach(() => {
  useExperimentHistoryStore.setState({ entries: [], comparedIds: [] });
  localStorage.clear();
});

describe('COGNITION workspace · drift diffusion model', () => {
  it('shows the scientific overview, honest empty state, documented defaults, and verified references', async () => {
    await openCognition();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText(/COGNITION · Experiment C-01 · Model cognition-ddm v1\.0\.0/)).toBeInTheDocument();
    expect(screen.getByText('Available · M3')).toBeInTheDocument();
    expect(screen.getByText('Seeded Gaussian noise')).toBeInTheDocument();
    expect(screen.getByText('No result yet')).toBeInTheDocument();

    // Empty state distinguishes single trajectories, collections of trials, and summary statistics.
    const empty = screen.getByTestId('cognition-empty-state');
    expect(empty).toHaveTextContent('No evidence trajectory yet');
    expect(empty).toHaveTextContent('Single simulated trajectory in one trial');
    expect(empty).toHaveTextContent('Collection of independent simulated trials');
    expect(empty).toHaveTextContent('Choice proportions, decision time, reaction time');
    expect(empty).toHaveTextContent('Summary statistics and trial-level outcomes');
    expect(screen.queryByTestId('ddm-trajectory-plot')).toBeNull();
    expect(screen.queryByTestId('ddm-distribution-plot')).toBeNull();
    expect(screen.queryByTestId('ddm-multi-metrics')).toBeNull();
    expect(screen.queryByTestId('ddm-single-metrics')).toBeNull();
    expect(screen.queryByTestId('ddm-trial-table')).toBeNull();
    expect(document.querySelector('polyline')).toBeNull();
    expect(screen.getByText('No simulation yet', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.queryAllByTestId('history-entry')).toHaveLength(0);

    // Run actions: two explicit experiment types plus Reset.
    expect(screen.getByRole('button', { name: 'Run single trial' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Run N trials' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();

    // Defaults: v 1.2 ev/s, σ 1.5 ev/√s, a 1.2 ev, z 0.5, ter 250 ms, N 100, seed 42, Δt 1 ms, max 2000 ms.
    expect(spinbutton('Drift rate').value).toBe('1.2');
    expect(spinbutton('Noise magnitude').value).toBe('1.5');
    expect(spinbutton('Boundary separation').value).toBe('1.2');
    expect(spinbutton('Starting point').value).toBe('0.5');
    expect(spinbutton('Non-decision time').value).toBe('250');
    expect(spinbutton('Trials').value).toBe('100');
    expect(spinbutton('Random seed').value).toBe('42');
    expect(spinbutton('Timestep').value).toBe('1');
    expect(spinbutton('Maximum duration').value).toBe('2000');
    expect(screen.queryByText(/validation error/)).toBeNull();

    // Scientific notes: equations, single/multi/statistics distinction, parameter expectations, limitations, references.
    expect(screen.getByRole('heading', { level: 3, name: 'Evidence accumulation and the drift diffusion model' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Single trial, trial collection, and statistics' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Parameter exploration · qualitative expectations' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Verification and assumptions' })).toBeInTheDocument();
    expect(screen.getByText(/It is a simplified computational model of two-choice decision making, not a complete model of human cognition\./)).toBeInTheDocument();
    expect(screen.getByText(/No parameter maps uniquely to a real psychological trait or to the activity of one brain region/)).toBeInTheDocument();
    expect(screen.getByText(/These are qualitative expectations from the model equations\./)).toBeInTheDocument();
    expect(screen.getByText('Interpretation caution', { selector: 'p' })).toBeInTheDocument();
    const doiLinks = within(screen.getByRole('main'))
      .getAllByRole('link')
      .filter((link) => (link.getAttribute('href') ?? '').startsWith('https://doi.org/'));
    expect(doiLinks.length).toBeGreaterThanOrEqual(ddmModel.references.length);
  });

  it('runs a single trial, distinguishes it from multi-trial statistics, and models the non-decision time', async () => {
    await openCognition();
    const single = expectedDdm({ trialCount: 1 });
    const trial = single.result.data.trials[0]!;
    expect(single.summary.trialCount).toBe(1);
    expect(trial.choice).toBe('upper');
    expect(trial.decisionTimeMs).toBe(1256);
    expect(trial.reactionTimeMs).toBe(1506);

    fireEvent.click(screen.getByRole('button', { name: 'Run single trial' }));
    const metrics = await screen.findByTestId('ddm-single-metrics');

    expect(
      screen.getByText(
        `Single trial complete: ${trial.choice} decision at ${fmt(trial.decisionTimeMs ?? 0, 0)} ms decision time; reaction time ${fmt(trial.reactionTimeMs ?? 0, 0)} ms (non-decision time 250 ms). No other trial was simulated.`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Single-trial result', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.queryByTestId('cognition-empty-state')).toBeNull();
    expect(screen.queryByTestId('ddm-multi-metrics')).toBeNull();
    expect(screen.queryByTestId('ddm-time-stats')).toBeNull();
    expect(screen.queryByTestId('ddm-distribution-plot')).toBeNull();
    expect(screen.queryByTestId('ddm-trial-table')).toBeNull();
    expect(screen.queryByTestId('ddm-trial-table')).toBeNull();

    expect(metrics).toHaveTextContent('Trial 1 choiceUpper');
    expect(metrics).toHaveTextContent(`Decision time${fmt(trial.decisionTimeMs ?? 0, 0)} ms`);
    expect(metrics).toHaveTextContent('Non-decision time250 ms');
    expect(metrics).toHaveTextContent(`Reaction time${fmt(trial.reactionTimeMs ?? 0, 0)} ms`);
    expect(metrics).toHaveTextContent('Step time k·Δt of the first boundary crossing; timeouts have none');
    expect(screen.getByText('one simulated trial', { selector: 'span' }).closest('p')).toHaveTextContent(
      'This is one simulated trial (trial 1), not a summary over a population. Its trajectory is shown in Fig. C-01.',
    );

    // Fig. C-01: single-trial trajectory with boundaries, starting point, decision-time marker.
    const trajectory = screen.getByTestId('ddm-trajectory-plot');
    expect(trajectory).toHaveAttribute('role', 'img');
    expect(trajectory.getAttribute('aria-label')).toBe(
      `Single-trial evidence trajectory from starting evidence 0 reaching the upper boundary at ${fmt(trial.decisionTimeMs ?? 0, 0)} milliseconds decision time. With non-decision time 250 milliseconds, total reaction time is ${fmt(trial.reactionTimeMs ?? 0, 0)} milliseconds.`,
    );
    expect(trajectory).toHaveTextContent('DT 1256 ms · non-decision 250 ms → RT 1506 ms');

    // Run record side panel.
    expect(screen.getByRole('heading', { level: 2, name: /Run record/ })).toBeInTheDocument();
    expect(screen.getByText('Run type').closest('div')).toHaveTextContent('Single trial (trial 1)');
    expect(screen.getByText('Seed field').closest('div')).toHaveTextContent('Seed field42');
    expect(screen.getByText('Randomness mode').closest('div')).toHaveTextContent(
      'Seeded · mulberry32 + Box–Muller, seed 42 (2 draws per step per trial)',
    );
    expect(screen.getByText('Initial evidence').closest('div')).toHaveTextContent(
      'x(0) = (2z − 1)·a = 0 ev · boundaries ±1.2 ev',
    );
    expect(screen.getByText('Settings').closest('div')).toHaveTextContent(
      'Δt 1 ms · max duration 2000 ms · 2000 steps per trial',
    );
    expect(screen.getByText('Outcome').closest('div')).toHaveTextContent(
      `Upper · DT ${fmt(trial.decisionTimeMs ?? 0, 0)} ms · RT ${fmt(trial.reactionTimeMs ?? 0, 0)} ms`,
    );
    expect(screen.getByText('Attached').closest('div')).toHaveTextContent(
      `${ddmModel.references.length} references · ${ddmModel.limitations.length} limitations`,
    );

    // History: one single-trial record, per-model retention wording.
    expect(screen.getByText('1 run stored locally · newest first · up to 12 kept per model · 36 total')).toBeInTheDocument();
    const entries = screen.getAllByTestId('history-entry');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toHaveTextContent('Single trial · v +1.2 · a 1.2 · z 0.5');
    expect(entries[0]).toHaveTextContent('Upper · RT 1506 ms');
    expect(entries[0]).toHaveTextContent(
      'Single trial · v +1.2 ev/s · σ 1.5 · a 1.2 · z 0.5 · ter 250 ms',
    );
    expect(entries[0]).toHaveTextContent(
      'x(0) = 0 · Δt 1 ms · max 2000 ms · seed 42 (mulberry32 + Box–Muller) · schema v1',
    );

    let stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(1);
    const entry = stored[0]!;
    if (!isDdmHistoryEntry(entry)) throw new Error('Expected DDM history entry');
    expect(entry.modelId).toBe('cognition-ddm');
    expect(entry.laboratoryId).toBe('cognition');
    expect(entry.record.modelVersion).toBe('1.0.0');
    expect(entry.record.experimentId).toBe('cognition-c01-drift-diffusion');
    expect(entry.record.parameters).toEqual({ ...DEFAULT_DDM_PARAMETERS, trialCount: 1 });
    expect(entry.record.initialConditions).toEqual({ startingEvidence: 0, startingPoint: 0.5 });
    expect(entry.record.settings).toEqual({ dt: 1, duration: 2000, unit: 'ms' });
    expect(entry.record.seed).toBe(42);
    expect(entry.record.randomness).toBe('seeded');
    expect(entry.record.results?.output).toEqual(single.summary);
    expect(entry.record.references).toEqual(ddmModel.references);
    expect(entry.record.limitations).toEqual(ddmModel.limitations);

    // Changing non-decision time marks the single-trial result outdated (reaction time would shift).
    typeNumber('Non-decision time', '400');
    expect(screen.getByText('Previous simulation', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getAllByText('Outdated').length).toBeGreaterThan(0);
    expect(
      screen.getByText(
        'Outdated plots: these figures were computed with the previous configuration (v +1.2, σ 1.5, a 1.2, z 0.5). Run again to recompute for the current controls.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Configuration changed\. The displayed trajectory, statistics, and distributions belong to the previous configuration/),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(1);

    // With the same value restored, the single-trial display is current again even if the trial count changes:
    // a single trial does not depend on the N-trials control.
    typeNumber('Non-decision time', '250');
    typeNumber('Trials', '20');
    expect(screen.getByText('Single-trial result', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.queryByText('Previous simulation')).toBeNull();
    expect(screen.getByTestId('ddm-single-metrics')).toBeInTheDocument();

    // Keeping ter = 250 ms, run 20 trials: the first trial is identical (same seed stream), and the table has 20 rows.
    const expected20 = expectedDdm({ trialCount: 20 });
    expect(expected20.summary.firstTrialDecisionTimeMs).toBe(trial.decisionTimeMs);
    fireEvent.click(screen.getByRole('button', { name: 'Run N trials' }));
    await screen.findByTestId('ddm-multi-metrics');
    expect(screen.getByText('Multi-trial results', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText(liveStatus(expected20.summary))).toBeInTheDocument();
    expect(screen.getByTestId('ddm-time-stats')).toHaveTextContent(timeText(expected20.summary.meanDecisionTimeMs));
    expect(screen.getByTestId('ddm-trial-table')).toHaveTextContent('20');
    expect(within(screen.getByTestId('ddm-trial-table')).getAllByRole('row')).toHaveLength(21);
    expect(screen.getAllByTestId('history-entry')).toHaveLength(2);
    stored = useExperimentHistoryStore.getState().entries;
    expect(stored.map((item) => item.record.parameters)).toEqual([
      { ...DEFAULT_DDM_PARAMETERS, trialCount: 20 },
      { ...DEFAULT_DDM_PARAMETERS, trialCount: 1 },
    ]);

    // Reopen the single-trial record (oldest): controls, figure, and single-trial presentation are reconstructed.
    const historyEntries = screen.getAllByTestId('history-entry');
    fireEvent.click(within(historyEntries[1]!).getByRole('button', { name: /^Reopen run/ }));
    expect(await screen.findByText('Reopened single-trial run', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('Reopened · matches record')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Reopened run from \d{2}:\d{2}:\d{2}: recomputation with seed 42 matches the stored record \(single trial\)\./,
      ),
    ).toBeInTheDocument();
    expect(spinbutton('Trials').value).toBe('1');
    expect(spinbutton('Non-decision time').value).toBe('250');
    expect(screen.getByTestId('ddm-single-metrics')).toHaveTextContent('Trial 1 choiceUpper');
    expect(screen.getByTestId('ddm-trajectory-plot')).toBeInTheDocument();
    expect(screen.queryByTestId('ddm-trial-table')).toBeNull();
    expect(screen.getByText('Recomputed from stored record')).toBeInTheDocument();
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(2);
  });

  it('runs the default multi-trial experiment, excludes timeouts from time statistics, compares drift runs, and reopens', async () => {
    await openCognition();
    const expected = expectedDdm();
    const stats = expected.summary;
    expect(stats.trialCount).toBe(100);
    expect(stats.upperCount).toBe(81);
    expect(stats.lowerCount).toBe(17);
    expect(stats.timeoutCount).toBe(2);
    expect(stats.completedCount).toBe(98);
    expect(stats.meanDecisionTimeMs).toBeCloseTo(553.1122448979592, 9);
    expect(stats.medianDecisionTimeMs).toBe(455);
    expect(stats.meanReactionTimeMs).toBeCloseTo(803.1122448979592, 9);
    expect(stats.medianReactionTimeMs).toBe(705);

    fireEvent.click(screen.getByRole('button', { name: 'Run N trials' }));
    const metrics = await screen.findByTestId('ddm-multi-metrics');
    expect(screen.getByText(liveStatus(stats))).toBeInTheDocument();
    expect(screen.getByText('Multi-trial results', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.queryByTestId('ddm-single-metrics')).toBeNull();
    expect(screen.getByText('Available · M3')).toBeInTheDocument();
    expect(screen.getByText('Multi-trial output')).toBeInTheDocument();

    // Choice proportions and timeout proportion use all 100 trials as denominator.
    expect(metrics).toHaveTextContent(`Upper choices${stats.upperCount}${pct(stats.upperProportion)}`);
    expect(metrics).toHaveTextContent(`Lower choices${stats.lowerCount}${pct(stats.lowerProportion)}`);
    expect(metrics).toHaveTextContent(`Timeouts${stats.timeoutCount}${pct(stats.timeoutProportion)}`);
    expect(metrics).toHaveTextContent(`Completed trials${stats.completedCount}of 100`);
    expect(metrics).toHaveTextContent('Proportion of all 100 trials');
    expect(metrics).toHaveTextContent('Neither boundary reached by maximum duration; excluded from time statistics');
    expect(metrics).toHaveTextContent(`Upper share of completed: ${pct(stats.upperProportionOfCompleted)}`);

    // Time statistics over completed trials only (n = 98 of 100).
    const timeStats = screen.getByTestId('ddm-time-stats');
    expect(
      screen.getByText(`population: ${stats.completedCount} of ${stats.trialCount} trials reaching a boundary`),
    ).toBeInTheDocument();
    expect(within(timeStats).getByText('Mean decision time').closest('div')).toHaveTextContent(
      `Mean decision time${timeText(stats.meanDecisionTimeMs)}`,
    );
    expect(within(timeStats).getByText('Median decision time').closest('div')).toHaveTextContent(
      `Median decision time${timeText(stats.medianDecisionTimeMs)}`,
    );
    expect(within(timeStats).getByText('Mean reaction time').closest('div')).toHaveTextContent(
      `Mean reaction time${timeText(stats.meanReactionTimeMs)}`,
    );
    expect(within(timeStats).getByText('Median reaction time').closest('div')).toHaveTextContent(
      `Median reaction time${timeText(stats.medianReactionTimeMs)}`,
    );
    expect(
      screen.getByText(
        `Reaction time = decision time + 250 ms non-decision time. Timeouts (2) are never included in these means or medians; they are counted in the timeout proportion only. When no trial completes, time statistics are reported as “—”, not as zero.`,
      ),
    ).toBeInTheDocument();

    // Fig. C-01 trajectory and Fig. C-02 distributions (reaction time and decision time, ms, completed trials only).
    const trajectory = screen.getByTestId('ddm-trajectory-plot');
    expect(trajectory).toHaveAttribute('role', 'img');
    expect(trajectory.getAttribute('aria-label')).toContain('reaching the upper boundary at 1256 milliseconds decision time');
    const distribution = screen.getByTestId('ddm-distribution-plot');
    expect(distribution).toHaveAttribute('role', 'img');
    expect(distribution).toHaveTextContent('Reaction time · completed trials only (n = 98)');
    expect(distribution).toHaveTextContent('Decision time · completed trials only (n = 98)');
    expect(distribution).toHaveTextContent('ms');
    expect(distribution.getAttribute('aria-label')).toMatch(
      /^Histograms of reaction time and decision time for the 98 completed trials only; 2 timeout trials are excluded\./,
    );

    // Trial-level table: every trial is listed; timed-out trials show an explicit Timeout and no decision/reaction time.
    const table = screen.getByTestId('ddm-trial-table');
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(101);
    const bodyRows = rows.slice(1);
    const timeoutRows = bodyRows.filter((row) => within(row).queryByText('Timeout'));
    expect(timeoutRows).toHaveLength(2);
    for (const row of timeoutRows) {
      const cells = within(row).getAllByRole('cell').map((cell) => cell.textContent);
      expect(cells[2]).toBe('—');
      expect(cells[3]).toBe('—');
      expect(cells[4]).toBe('—');
    }
    const firstTrial = expected.result.data.trials[0]!;
    const firstCells = within(bodyRows[0]!).getAllByRole('cell').map((cell) => cell.textContent);
    expect(firstCells).toEqual([
      '1',
      'Upper',
      fmt(firstTrial.decisionTimeMs ?? 0, 0),
      '250',
      fmt(firstTrial.reactionTimeMs ?? 0, 0),
      fmt(firstTrial.finalEvidence, 3),
    ]);
    // The final trial in the table is the 100th trial of the engine output.
    const lastTrial = expected.result.data.trials[99]!;
    const lastCells = within(bodyRows[99]!).getAllByRole('cell').map((cell) => cell.textContent);
    expect(lastCells[0]).toBe('100');
    expect(lastCells[1]).toBe(
      lastTrial.choice === 'upper' ? 'Upper' : lastTrial.choice === 'lower' ? 'Lower' : 'Timeout',
    );

    // Side panel record facts and history entry.
    expect(screen.getByText('Run type').closest('div')).toHaveTextContent('100 independent trials');
    expect(screen.getByText('Outcome').closest('div')).toHaveTextContent(
      `98 completed · 2 timeouts · upper 81 / lower 17`,
    );
    expect(screen.getByText('Seed field').closest('div')).toHaveTextContent('Seed field42');
    expect(screen.getByText('1 run stored locally · newest first · up to 12 kept per model · 36 total')).toBeInTheDocument();
    const historyEntries = screen.getAllByTestId('history-entry');
    expect(historyEntries).toHaveLength(1);
    expect(historyEntries[0]).toHaveTextContent(
      `upper ${pct(stats.upperProportion)} · timeout ${pct(stats.timeoutProportion)} · mean RT ${timeText(stats.meanReactionTimeMs)}`,
    );
    expect(historyEntries[0]).toHaveTextContent(
      '100 trials · v +1.2 ev/s · σ 1.5 · a 1.2 · z 0.5 · ter 250 ms',
    );
    expect(historyEntries[0]).toHaveTextContent(
      'x(0) = 0 · Δt 1 ms · max 2000 ms · seed 42 (mulberry32 + Box–Muller) · schema v1',
    );

    let stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(1);
    const defaultEntry = stored[0]!;
    if (!isDdmHistoryEntry(defaultEntry)) throw new Error('Expected DDM history entry');
    expect(defaultEntry.record.parameters).toEqual(DEFAULT_DDM_PARAMETERS);
    expect(defaultEntry.record.initialConditions).toEqual({ startingEvidence: 0, startingPoint: 0.5 });
    expect(defaultEntry.record.seed).toBe(42);
    expect(defaultEntry.record.randomness).toBe('seeded');
    expect(defaultEntry.record.results?.output).toEqual(stats);
    expect(defaultEntry.summary).toEqual(stats);

    // Reopen the default run: recomputation from the stored record reproduces the same summary.
    fireEvent.click(within(historyEntries[0]!).getByRole('button', { name: /^Reopen run/ }));
    expect(await screen.findByText('Reopened multi-trial run', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('Reopened · matches record')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Reopened run from \d{2}:\d{2}:\d{2}: recomputation with seed 42 matches the stored record \(100 trials\)\./,
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId('ddm-multi-metrics')).toHaveTextContent(`Upper choices${stats.upperCount}`);
    expect(screen.getByText('Recomputed from stored record')).toBeInTheDocument();
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(1);

    // Parameter exploration: negative drift reverses the choice bias.
    typeNumber('Drift rate', '-1.2');
    expect(screen.getByText('Previous simulation', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getAllByText('Outdated').length).toBeGreaterThan(0);
    const expectedNegative = expectedDdm({ driftRate: -1.2 });
    expect(expectedNegative.summary.upperCount).toBeLessThan(expectedNegative.summary.lowerCount);
    expect(expectedNegative.summary.lowerCount).toBeGreaterThanOrEqual(70);
    fireEvent.click(screen.getByRole('button', { name: 'Run N trials' }));
    await screen.findByText('Multi-trial results', { selector: 'h3' });
    expect(screen.getByText(liveStatus(expectedNegative.summary))).toBeInTheDocument();
    expect(screen.getByTestId('ddm-multi-metrics')).toHaveTextContent(
      `Lower choices${expectedNegative.summary.lowerCount}${pct(expectedNegative.summary.lowerProportion)}`,
    );
    expect(screen.getByTestId('ddm-multi-metrics')).toHaveTextContent(
      `Upper choices${expectedNegative.summary.upperCount}${pct(expectedNegative.summary.upperProportion)}`,
    );
    expect(screen.getAllByTestId('history-entry')).toHaveLength(2);

    // Compare positive and negative drift: parameters and outcome metrics differ.
    const entriesAfter = screen.getAllByTestId('history-entry');
    fireEvent.click(within(entriesAfter[0]!).getByRole('button', { name: 'Compare' }));
    fireEvent.click(within(entriesAfter[1]!).getByRole('button', { name: 'Compare' }));
    const comparison = screen.getByTestId('history-comparison');
    expect(comparison).toHaveTextContent('Compare two runs');
    expect(within(comparison).getByRole('rowheader', { name: 'Drift rate v (ev/s)' }).closest('tr')).toHaveTextContent('-1.21.2');
    expect(within(comparison).getByRole('rowheader', { name: 'Upper choices' }).closest('tr')).toHaveTextContent(
      `${expectedNegative.summary.upperCount} · ${pct(expectedNegative.summary.upperProportion)}81 · ${pct(stats.upperProportion)}`,
    );
    expect(within(comparison).getByRole('rowheader', { name: 'Trials' }).closest('tr')).toHaveTextContent('100100');

    // Reopen the original default run (oldest): positive drift is restored and the stored records are untouched.
    fireEvent.click(within(entriesAfter[1]!).getByRole('button', { name: /^Reopen run/ }));
    expect(await screen.findByText('Reopened multi-trial run', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('Reopened · matches record')).toBeInTheDocument();
    expect(spinbutton('Drift rate').value).toBe('1.2');
    stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(2);
    expect(stored[1]?.record.parameters.driftRate).toBe(1.2);
    expect(stored[1]?.summary).toEqual(stats);
    expect(stored[0]?.record.parameters.driftRate).toBe(-1.2);
  });

  it('handles zero-noise deterministic runs, non-decision-time shifts, all-timeout runs, and invalid parameters', async () => {
    await openCognition();

    // σ = 0, v = 1.2 ev/s, a = 1.2 ev → deterministic ramp reaching +a at exactly 1000 ms.
    typeNumber('Noise magnitude', '0');
    typeNumber('Trials', '10');
    expect(screen.getByText('Deterministic · σ = 0')).toBeInTheDocument();
    const deterministic = expectedDdm({ noiseSigma: 0, trialCount: 10 });
    expect(deterministic.summary.randomness).toBe('none');
    expect(deterministic.summary.seedUsed).toBeNull();
    expect(deterministic.summary.upperCount).toBe(10);
    expect(deterministic.summary.meanDecisionTimeMs).toBe(1000);
    expect(deterministic.summary.medianDecisionTimeMs).toBe(1000);
    expect(deterministic.summary.meanReactionTimeMs).toBe(1250);
    expect(deterministic.summary.medianReactionTimeMs).toBe(1250);

    fireEvent.click(screen.getByRole('button', { name: 'Run N trials' }));
    await screen.findByTestId('ddm-multi-metrics');
    expect(screen.getByText(liveStatus(deterministic.summary))).toBeInTheDocument();
    expect(screen.getByTestId('ddm-multi-metrics')).toHaveTextContent('Upper choices10100%');
    expect(screen.getByTestId('ddm-multi-metrics')).toHaveTextContent('Timeouts00%');
    const statsBlock = screen.getByTestId('ddm-time-stats');
    expect(within(statsBlock).getByText('Mean decision time').closest('div')).toHaveTextContent('Mean decision time1000 ms');
    expect(within(statsBlock).getByText('Median decision time').closest('div')).toHaveTextContent('Median decision time1000 ms');
    expect(within(statsBlock).getByText('Mean reaction time').closest('div')).toHaveTextContent('Mean reaction time1250 ms');
    expect(within(statsBlock).getByText('Median reaction time').closest('div')).toHaveTextContent('Median reaction time1250 ms');
    const deterministicPlot = screen.getByTestId('ddm-trajectory-plot');
    expect(deterministicPlot.getAttribute('aria-label')).toBe(
      'Single-trial evidence trajectory from starting evidence 0 reaching the upper boundary at 1000 milliseconds decision time. With non-decision time 250 milliseconds, total reaction time is 1250 milliseconds.',
    );

    // Deterministic record: seed field unused, randomness deterministic, record seed 0.
    expect(screen.getByText('Seed field').closest('div')).toHaveTextContent('Seed field0');
    expect(screen.getByText('Randomness mode').closest('div')).toHaveTextContent('Deterministic · σ = 0, seed unused');
    expect(
      screen.getByText(/Simulated drift-diffusion behavior from Euler–Maruyama integration, not human data\. Seed and parameters are reproducibility controls; σ = 0, so no random numbers were drawn and the seed was unused\./),
    ).toBeInTheDocument();
    let stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(1);
    let entry = stored[0]!;
    if (!isDdmHistoryEntry(entry)) throw new Error('Expected DDM history entry');
    expect(entry.record.randomness).toBe('deterministic');
    expect(entry.record.seed).toBe(0);
    expect(entry.summary.seedUsed).toBeNull();
    expect(entry.summary.randomness).toBe('none');
    expect(entry.record.parameters.seed).toBe(42);
    expect(entry.record.results?.output).toEqual(deterministic.summary);

    // Non-decision time shifts every reaction time by exactly ter without changing choices or decision times.
    typeNumber('Non-decision time', '400');
    const shifted = expectedDdm({ noiseSigma: 0, trialCount: 10, nonDecisionTimeMs: 400 });
    expect(shifted.summary.upperCount).toBe(10);
    expect(shifted.summary.meanDecisionTimeMs).toBe(1000);
    expect(shifted.summary.meanReactionTimeMs).toBe(1400);
    fireEvent.click(screen.getByRole('button', { name: 'Run N trials' }));
    await screen.findByText('Multi-trial results', { selector: 'h3' });
    expect(screen.getByText(liveStatus(shifted.summary))).toBeInTheDocument();
    expect(within(screen.getByTestId('ddm-time-stats')).getByText('Mean reaction time').closest('div')).toHaveTextContent(
      'Mean reaction time1400 ms',
    );
    expect(within(screen.getByTestId('ddm-time-stats')).getByText('Mean decision time').closest('div')).toHaveTextContent(
      'Mean decision time1000 ms',
    );
    expect(screen.getAllByTestId('history-entry')).toHaveLength(2);

    // σ = 0 and v = 0: no boundary is reached → every trial times out; no decision or reaction time is reported.
    typeNumber('Drift rate', '0');
    typeNumber('Trials', '5');
    typeNumber('Maximum duration', '500');
    const allTimeout = expectedDdm(
      { noiseSigma: 0, driftRate: 0, trialCount: 5, nonDecisionTimeMs: 400 },
      { duration: 500 },
    );
    expect(allTimeout.summary.maxDurationMs).toBe(500);
    expect(allTimeout.summary.completedCount).toBe(0);
    expect(allTimeout.summary.timeoutCount).toBe(5);
    expect(allTimeout.summary.upperProportionOfCompleted).toBeNull();
    expect(allTimeout.summary.meanDecisionTimeMs).toBeNull();
    expect(allTimeout.summary.medianDecisionTimeMs).toBeNull();
    expect(allTimeout.summary.meanReactionTimeMs).toBeNull();
    expect(allTimeout.summary.medianReactionTimeMs).toBeNull();
    expect(allTimeout.summary.firstTrialChoice).toBe('timeout');
    expect(allTimeout.summary.firstTrialDecisionTimeMs).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Run N trials' }));
    await screen.findByText('Multi-trial results', { selector: 'h3' });
    expect(
      screen.getByText(
        'Multi-trial experiment complete: 5 trials · upper 0, lower 0, timeouts 5 (100%). Time statistics use the 0 completed trials only.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId('ddm-multi-metrics')).toHaveTextContent('Timeouts5100%');
    expect(screen.getByTestId('ddm-multi-metrics')).toHaveTextContent('Completed trials0of 5');
    const emptyStats = screen.getByTestId('ddm-time-stats');
    for (const term of ['Mean decision time', 'Median decision time', 'Mean reaction time', 'Median reaction time']) {
      expect(within(emptyStats).getByText(term).closest('div')).toHaveTextContent(`${term}—`);
    }
    expect(
      screen.getByText(/When no trial completes, time statistics are reported as “—”, not as zero\./),
    ).toBeInTheDocument();
    expect(screen.getByTestId('ddm-trajectory-plot').getAttribute('aria-label')).toContain(
      'timed out at 500 milliseconds without reaching either boundary',
    );
    const timeoutTable = screen.getByTestId('ddm-trial-table');
    expect(within(timeoutTable).getAllByRole('row')).toHaveLength(6);
    expect(within(timeoutTable).getAllByText('Timeout')).toHaveLength(5);
    expect(within(timeoutTable).getAllByText('—').length).toBeGreaterThanOrEqual(15);
    const distribution = screen.getByTestId('ddm-distribution-plot');
    expect(distribution).toHaveTextContent('No completed trials · timeouts are not included');
    expect(distribution.getAttribute('aria-label')).toContain('No trial completed, so no distribution is plotted.');

    stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(3);
    entry = stored[0]!;
    if (!isDdmHistoryEntry(entry)) throw new Error('Expected DDM history entry');
    expect(entry.summary).toEqual(allTimeout.summary);
    expect(entry.summary.completedCount).toBe(0);
    expect(entry.record.randomness).toBe('deterministic');
    expect(entry.record.seed).toBe(0);
    const historyEntries = screen.getAllByTestId('history-entry');
    expect(historyEntries[0]).toHaveTextContent('upper 0% · timeout 100% · mean RT —');
    expect(historyEntries[0]).toHaveTextContent('5 trials · v 0 ev/s · σ 0 · a 1.2 · z 0.5 · ter 400 ms');
    expect(historyEntries[0]).toHaveTextContent('x(0) = 0 · Δt 1 ms · max 500 ms · deterministic · σ = 0, seed unused · schema v1');

    // Reopen the all-timeout record: recomputation matches and the displayed result remains an honest timeout run.
    fireEvent.click(within(historyEntries[0]!).getByRole('button', { name: /^Reopen run/ }));
    expect(await screen.findByText('Reopened multi-trial run', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('Reopened · matches record')).toBeInTheDocument();
        expect(screen.getByText(/Reopened run from \d{2}:\d{2}:\d{2}: recomputation matches the stored record \(5 trials\)\./),
    ).toBeInTheDocument();
    expect(screen.getByTestId('ddm-multi-metrics')).toHaveTextContent('Completed trials0of 5');

    // Invalid parameters: starting point outside (0.05, 0.95), trial count out of range, boundary out of range.
    typeNumber('Starting point', '0.96');
    expect(
      screen.getByText('Starting point must lie between 0.05 and 0.95 so it stays strictly inside the boundaries.'),
    ).toBeInTheDocument();
    expect(spinbutton('Starting point')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('1 validation error — fix the highlighted fields to enable Run.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run single trial' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Run N trials' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));
    expect(spinbutton('Starting point').value).toBe('0.5');
    expect(spinbutton('Noise magnitude').value).toBe('1.5');
    expect(screen.getByRole('button', { name: 'Run N trials' })).toBeEnabled();

    typeNumber('Trials', '501');
    expect(screen.getByText('Trial count must be an integer from 1 to 500.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run N trials' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));

    typeNumber('Boundary separation', '6');
    expect(screen.getByText('Boundary separation must lie between 0.1 and 5.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run single trial' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));

    // Responsiveness guard: trials × steps per trial must not exceed 2,000,000.
    typeNumber('Trials', '500');
    typeNumber('Maximum duration', '5000');
    expect(
      screen.getByText(
        'Trials × steps per trial must not exceed 2,000,000 for responsive runs. Reduce trials, shorten duration, or increase dt.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run N trials' })).toBeDisabled();
    typeNumber('Trials', '100');
    expect(screen.queryByText(/must not exceed 2,000,000/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Run N trials' })).toBeEnabled();

    // Timestep and duration must give an integer number of steps.
    typeNumber('Timestep', '1.3');
    expect(screen.getByText('Maximum duration must be an integer number of timesteps.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run N trials' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));
    // Defaults restored in the controls; the displayed record is still the reopened all-timeout run (seed field 0).
    expect(spinbutton('Random seed').value).toBe('42');
    expect(screen.getByText('Seed field').closest('div')).toHaveTextContent('Seed field0');
    expect(screen.getByText('Previous simulation', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.queryByText(/validation error/)).toBeNull();
  });
});
