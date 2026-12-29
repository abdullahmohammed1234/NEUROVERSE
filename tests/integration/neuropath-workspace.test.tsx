import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  BASAL_GANGLIA_CONNECTIONS,
  BASAL_GANGLIA_POPULATION_BY_ID,
  BASAL_GANGLIA_POPULATION_IDS,
  BASAL_GANGLIA_PRESETS,
  DEFAULT_BASAL_GANGLIA_PARAMETERS,
  DEFAULT_BASAL_GANGLIA_SETTINGS,
  getBasalGangliaPreset,
  runBasalGangliaSimulation,
  summarizeBasalGangliaResult,
  type BasalGangliaParameters,
  type BasalGangliaRunSummary,
  type SimulationSettings,
} from '@/engine';
import { formatDecimal } from '@/laboratories/neurosynth/format';
import {
  isBasalGangliaHistoryEntry,
  useExperimentHistoryStore,
  type BasalGangliaHistoryEntry,
} from '@/stores/experimentHistoryStore';
import { renderApp } from '../support/renderApp';

function summarize(params: BasalGangliaParameters, settings: SimulationSettings): BasalGangliaRunSummary {
  return summarizeBasalGangliaResult(runBasalGangliaSimulation(params, settings));
}

function withParams(overrides: Partial<BasalGangliaParameters>): BasalGangliaParameters {
  return {
    corticalInput: overrides.corticalInput ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.corticalInput,
    directPathwayGain: overrides.directPathwayGain ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.directPathwayGain,
    indirectPathwayGain: overrides.indirectPathwayGain ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.indirectPathwayGain,
    subthalamicDrive: overrides.subthalamicDrive ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.subthalamicDrive,
    dopamineModulation: overrides.dopamineModulation ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.dopamineModulation,
  };
}

async function openNeuropath() {
  renderApp(['/labs/neuropath']);
  await screen.findByRole('heading', { level: 1, name: 'Basal Ganglia Circuit' });
}

function spinbutton(name: string): HTMLInputElement {
  return screen.getByRole('spinbutton', { name }) as HTMLInputElement;
}

function clickButton(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
}

function runSimulation() {
  clickButton(/^Run simulation$/);
}

function historyEntries(): HTMLElement[] {
  return screen.queryAllByTestId('history-entry');
}

function finalOf(summary: BasalGangliaRunSummary, id: (typeof BASAL_GANGLIA_POPULATION_IDS)[number]): number {
  return summary.finalActivities[BASAL_GANGLIA_POPULATION_IDS.indexOf(id)]!;
}

describe('NEUROPATH workspace', () => {
  it('shows an honest empty state, presets, cautious framing, and scientific notes', async () => {
    await openNeuropath();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      screen.getByText(/NEUROPATH · Experiment P-01 · Model neuropath-basal-ganglia v1\.0\.0/),
    ).toBeInTheDocument();
    expect(screen.getByText('Available · M4')).toBeInTheDocument();
    expect(screen.getByText('Deterministic rate model')).toBeInTheDocument();
    expect(screen.getByText('No result yet')).toBeInTheDocument();

    // Nothing is integrated, plotted, or invented before Run.
    const empty = screen.getByTestId('neuropath-empty-state');
    expect(empty).toHaveTextContent('No circuit activity yet');
    expect(empty).toHaveTextContent(/Nothing is integrated or plotted until you run the model/);
    expect(empty).toHaveTextContent('Seven coupled populations integrated from r(0) = 0');
    expect(screen.queryByTestId('bg-activity-plot')).toBeNull();
    expect(screen.queryByTestId('bg-circuit-diagram')).toBeNull();
    expect(screen.queryByTestId('bg-selected-plot')).toBeNull();
    expect(screen.queryByTestId('neuropath-summary-metrics')).toBeNull();
    expect(screen.queryByTestId('neuropath-population-table')).toBeNull();
    expect(document.querySelector('polyline')).toBeNull();
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
    expect(screen.getByText('No computed results yet')).toBeInTheDocument();
    expect(screen.getByText('No simulation yet')).toBeInTheDocument();
    expect(historyEntries()).toHaveLength(0);
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);

    // Five educational presets, baseline active by default.
    for (const preset of BASAL_GANGLIA_PRESETS) {
      const button = screen.getByTestId(`bg-preset-${preset.id}`);
      expect(button).toHaveTextContent(preset.label);
      expect(button).toHaveAttribute('aria-pressed', preset.id === 'baseline' ? 'true' : 'false');
    }
    expect(screen.getByTestId('bg-preset-description')).toHaveTextContent(
      getBasalGangliaPreset('baseline').description,
    );

    // Default controls.
    expect(spinbutton('Cortical input').value).toBe('1');
    expect(spinbutton('Effective dopamine modulation').value).toBe('1');
    expect(spinbutton('Direct-pathway gain').value).toBe('1');
    expect(spinbutton('Indirect-pathway gain').value).toBe('1');
    expect(spinbutton('STN drive').value).toBe('1');
    expect(spinbutton('Timestep').value).toBe('1');
    expect(spinbutton('Duration').value).toBe('1000');
    expect(screen.getByTestId('bg-dopamine-factors')).toHaveTextContent(
      'Pathway factors at d = 1: direct ×1 · indirect ×1',
    );
    const select = screen.getByRole('combobox', { name: 'Selected population' }) as HTMLSelectElement;
    expect(select.value).toBe('output');
    expect(Array.from(select.options).map((option) => option.value)).toEqual([...BASAL_GANGLIA_POPULATION_IDS]);

    // Cautious framing and references.
    expect(
      screen.getByText(/This is a reduced educational firing-rate circuit, not a model of Parkinson's disease/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Nothing here reproduces a patient's physiology, predicts/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /A reduced basal ganglia–thalamocortical rate circuit/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Modeled pathway effects' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Explicit connection table' })).toBeInTheDocument();
    expect(screen.getByText(/docs\/science\/basal-ganglia-rate-model\.md/)).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: 'References' }).length).toBeGreaterThanOrEqual(1);
  });

  it('runs the baseline circuit, plots all seven populations, and records a deterministic history entry', async () => {
    await openNeuropath();
    runSimulation();

    const expected = summarize({ ...DEFAULT_BASAL_GANGLIA_PARAMETERS }, { ...DEFAULT_BASAL_GANGLIA_SETTINGS });
    expect(screen.getByText(/Simulation complete \(Baseline\)/)).toBeInTheDocument();
    expect(
      screen.getByText(
        new RegExp(
          `at 1000 ms, GPi/SNr output is ${formatDecimal(finalOf(expected, 'output'), 3)} a\\.u\\. and thalamus is ${formatDecimal(finalOf(expected, 'thalamus'), 3)} a\\.u\\. Deterministic run, 1000 Euler steps recorded to local history\\.`,
        ),
      ),
    ).toBeInTheDocument();

    expect(screen.getByText('Simulation results')).toBeInTheDocument();
    expect(screen.queryByTestId('neuropath-empty-state')).toBeNull();
    expect(screen.getAllByText('Current configuration').length).toBeGreaterThan(0);

    // Summary metrics and population table reflect the computed run.
    const metrics = screen.getByTestId('neuropath-summary-metrics');
    expect(metrics).toHaveTextContent('GPi / SNr output');
    expect(metrics.textContent).toContain(formatDecimal(finalOf(expected, 'output'), 3));
    expect(metrics.textContent).toContain(formatDecimal(finalOf(expected, 'thalamus'), 3));
    const table = screen.getByTestId('neuropath-population-table');
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(8); // header + seven populations
    for (const id of BASAL_GANGLIA_POPULATION_IDS) {
      expect(table.textContent).toContain(BASAL_GANGLIA_POPULATION_BY_ID[id].name);
    }
    // Final GPi/SNr row matches the summary value.
    const outputRow = rows.find((row) => row.textContent?.includes(BASAL_GANGLIA_POPULATION_BY_ID.output.name));
    expect(outputRow?.textContent).toContain(formatDecimal(finalOf(expected, 'output'), 3));

    // Three figures: population activity, effective-weight circuit, selected population.
    const activity = screen.getByTestId('bg-activity-plot');
    expect(activity).toHaveAttribute('role', 'img');
    expect(activity.getAttribute('aria-label')).toMatch(/^Population activity over time for seven basal ganglia populations from 0 to 1000 milliseconds/);
    expect(screen.getAllByTestId(/^bg-series-/)).toHaveLength(7);
    const diagram = screen.getByTestId('bg-circuit-diagram');
    expect(within(diagram).getAllByTestId(/^bg-node-/)).toHaveLength(7);
    expect(within(diagram).getAllByTestId(/^bg-edge-/)).toHaveLength(BASAL_GANGLIA_CONNECTIONS.length);
    const selectedPlot = screen.getByTestId('bg-selected-plot');
    expect(selectedPlot.getAttribute('aria-label')).toMatch(/^GPi \/ SNr activity over time\./);
    expect(screen.getAllByTestId(/^bg-legend-/)).toHaveLength(7);
    expect(screen.getByTestId('bg-legend-output')).toHaveAttribute('aria-pressed', 'true');

    // Select another population from the legend: plots, diagram, and selector stay in sync.
    fireEvent.click(screen.getByTestId('bg-legend-thalamus'));
    expect((screen.getByRole('combobox', { name: 'Selected population' }) as HTMLSelectElement).value).toBe('thalamus');
    expect(screen.getByTestId('bg-legend-thalamus')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('bg-legend-output')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('bg-selected-plot').getAttribute('aria-label')).toMatch(
      /^Thalamus activity over time\./,
    );
    expect(
      screen.getByText(`Highlighted: ${BASAL_GANGLIA_POPULATION_BY_ID.thalamus.shortName}`),
    ).toBeInTheDocument();
    expect(screen.getByTestId('bg-selected-plot').getAttribute('aria-label')).toMatch(
      new RegExp(`^${BASAL_GANGLIA_POPULATION_BY_ID.thalamus.name} activity over time\\.`),
    );

    // Run record side panel.
    expect(screen.getAllByText(/neuropath-basal-ganglia · v1\.0\.0/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Deterministic · no random numbers drawn, seed unused')).toBeInTheDocument();

    // History entry: exact stored record.
    const entries = useExperimentHistoryStore.getState().entries;
    expect(entries).toHaveLength(1);
    expect(historyEntries()).toHaveLength(1);
    const entry = entries[0] as BasalGangliaHistoryEntry;
    expect(isBasalGangliaHistoryEntry(entry)).toBe(true);
    expect(entry.label).toContain('BG circuit');
    expect(entry.record.randomness).toBe('deterministic');
    expect(entry.record.seed).toBe(0);
    expect(entry.record.initialConditions).toEqual({ restingActivity: 0 });
    expect(entry.record.laboratoryId).toBe('neuropath');
    expect(entry.record.experimentId).toBe('neuropath-n01-basal-ganglia');
    expect(entry.record.appVersion).toBe('1.0.0');
    expect(entry.record.parameters).toEqual(DEFAULT_BASAL_GANGLIA_PARAMETERS);
    expect(entry.record.settings).toEqual(DEFAULT_BASAL_GANGLIA_SETTINGS);
    expect(entry.summary).toEqual(expected);
    expect(historyEntries()[0]).toHaveTextContent('BG circuit');
    expect(historyEntries()[0]).toHaveTextContent(
      `GPi/SNr ${formatDecimal(finalOf(expected, 'output'), 2)} · thalamus ${formatDecimal(finalOf(expected, 'thalamus'), 2)} a.u.`,
    );

    // Reset clears the displayed result but keeps the recorded history.
    clickButton('Reset');
    expect(screen.getByTestId('neuropath-empty-state')).toBeInTheDocument();
    expect(screen.queryByTestId('bg-activity-plot')).toBeNull();
    expect(historyEntries()).toHaveLength(1);
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(1);
  });

  it('marks changed controls as outdated, re-runs presets, and updates the computed output', async () => {
    await openNeuropath();
    runSimulation();

    const reducedPreset = getBasalGangliaPreset('reduced-dopamine');
    fireEvent.click(screen.getByTestId('bg-preset-reduced-dopamine'));
    expect(screen.getByTestId('bg-preset-reduced-dopamine')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('bg-dopamine-factors')).toHaveTextContent(
      'Pathway factors at d = 0.35: direct ×0.35 · indirect ×1.325',
    );
    expect(
      screen.getByText(
        new RegExp(`Preset applied: ${reducedPreset.label}\\. The displayed result is outdated — run again`),
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Outdated').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('heading', { name: 'Previous simulation' })).toBeInTheDocument();
    // The previous plots stay visible (dimmed) until the run is repeated.
    expect(screen.getByTestId('bg-activity-plot')).toBeInTheDocument();
    expect(historyEntries()).toHaveLength(1);

    runSimulation();
    const reducedExpected = summarize(
      withParams({ dopamineModulation: 0.35 }),
      { ...DEFAULT_BASAL_GANGLIA_SETTINGS },
    );
    const baselineExpected = summarize(
      { ...DEFAULT_BASAL_GANGLIA_PARAMETERS },
      { ...DEFAULT_BASAL_GANGLIA_SETTINGS },
    );
    // The reduced-dopamine preset raises GPi/SNr output and lowers thalamus in this reduced model.
    expect(finalOf(reducedExpected, 'output')).toBeGreaterThan(finalOf(baselineExpected, 'output'));
    expect(finalOf(reducedExpected, 'thalamus')).toBeLessThan(finalOf(baselineExpected, 'thalamus'));
    expect(screen.getByText(new RegExp(`Simulation complete \\(${reducedPreset.label}\\)`))).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Simulation results' })).toBeInTheDocument();
    expect(screen.getByTestId('neuropath-summary-metrics').textContent).toContain(
      formatDecimal(finalOf(reducedExpected, 'output'), 3),
    );
    expect(historyEntries()).toHaveLength(2);
    expect(historyEntries()[0]).toHaveTextContent('d 0.35');
    expect(historyEntries()[0]).toHaveTextContent(
      `GPi/SNr ${formatDecimal(finalOf(reducedExpected, 'output'), 2)} · thalamus ${formatDecimal(finalOf(reducedExpected, 'thalamus'), 2)} a.u.`,
    );

    // Editing a number marks the run outdated again; re-running uses the new value.
    fireEvent.change(spinbutton('STN drive'), { target: { value: '1.6' } });
    expect(screen.getAllByText('Outdated').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('bg-preset-description')).toHaveTextContent('Custom configuration');
    for (const preset of BASAL_GANGLIA_PRESETS) {
      expect(screen.getByTestId(`bg-preset-${preset.id}`)).toHaveAttribute('aria-pressed', 'false');
    }
    runSimulation();
    const customExpected = summarize(
      withParams({ dopamineModulation: 0.35, subthalamicDrive: 1.6 }),
      { ...DEFAULT_BASAL_GANGLIA_SETTINGS },
    );
    expect(historyEntries()).toHaveLength(3);
    expect(historyEntries()[0]).toHaveTextContent('u 1 · d 0.35 · gD1 1× · gD2 1×');
    expect(historyEntries()[0]).toHaveTextContent('gSTN 1.6× · d 0.35');
    expect(screen.getByTestId('neuropath-summary-metrics').textContent).toContain(
      formatDecimal(finalOf(customExpected, 'output'), 3),
    );

    // Restoring defaults resets controls and marks the result outdated.
    clickButton(/^Restore defaults$/);
    expect(spinbutton('Cortical input').value).toBe('1');
    expect(spinbutton('Effective dopamine modulation').value).toBe('1');
    expect(spinbutton('STN drive').value).toBe('1');
    expect(screen.getByTestId('bg-preset-baseline')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByText('Outdated').length).toBeGreaterThanOrEqual(1);
  });

  it('reopens recorded runs by recomputation and compares two runs side by side', async () => {
    await openNeuropath();
    runSimulation();
    fireEvent.click(screen.getByTestId('bg-preset-reduced-dopamine'));
    runSimulation();
    expect(historyEntries()).toHaveLength(2);

    // Reopen the older baseline run: parameters and result are restored from the stored record.
    fireEvent.click(within(historyEntries()[1]!).getByRole('button', { name: /^Reopen run/ }));
    expect(
      screen.getByText(
        /Reopened run from \d{2}:\d{2}:\d{2}: recomputation matches the stored record \(deterministic, 1000 steps\)\./,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Reopened run' })).toBeInTheDocument();
    expect(screen.getByText('Reopened · matches record')).toBeInTheDocument();
    expect(spinbutton('Effective dopamine modulation').value).toBe('1');
    expect(screen.getByTestId('bg-dopamine-factors')).toHaveTextContent('direct ×1 · indirect ×1');
    const baselineExpected = summarize(
      { ...DEFAULT_BASAL_GANGLIA_PARAMETERS },
      { ...DEFAULT_BASAL_GANGLIA_SETTINGS },
    );
    expect(screen.getByTestId('neuropath-summary-metrics').textContent).toContain(
      formatDecimal(finalOf(baselineExpected, 'output'), 3),
    );
    expect(historyEntries()).toHaveLength(2);

    // Compare newest (reduced dopamine) with oldest (baseline).
    fireEvent.click(within(historyEntries()[0]!).getByRole('button', { name: 'Compare' }));
    expect(within(historyEntries()[0]!).getByRole('button', { name: 'Selected' })).toBeInTheDocument();
    fireEvent.click(within(historyEntries()[1]!).getByRole('button', { name: 'Compare' }));
    const comparison = screen.getByTestId('history-comparison');
    expect(comparison).toHaveTextContent('Compare two runs');
    expect(comparison).toHaveTextContent('GPi/SNr output final (a.u.)');
    expect(comparison).toHaveTextContent('Thalamus final (a.u.)');
    const differenceRow = within(comparison).getByText('Effective dopamine modulation d').closest('tr');
    expect(differenceRow).toHaveTextContent('0.35');
    expect(differenceRow).toHaveTextContent('1');
    // Only the dopamine parameter differs.
    expect(within(comparison).queryAllByText('Cortical input u (a.u.)')).toHaveLength(0);
  });

  it('validates inputs and timestep, disabling Run until the configuration is valid again', async () => {
    await openNeuropath();
    fireEvent.change(spinbutton('Cortical input'), { target: { value: '2.5' } });
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeDisabled();
    expect(screen.getAllByText('Fix the highlighted configuration issues to enable runs.').length).toBeGreaterThan(0);
    expect(spinbutton('Cortical input')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/1 validation error — fix the highlighted fields to enable Run/)).toBeInTheDocument();

    fireEvent.change(spinbutton('Cortical input'), { target: { value: '1.5' } });
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeEnabled();
    expect(screen.getByTestId('bg-dopamine-factors')).toBeInTheDocument();

    // Duration / timestep must be an integer number of steps: 1000 / 0.3 is not an integer.
    fireEvent.change(spinbutton('Timestep'), { target: { value: '0.3' } });
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeDisabled();
    expect(spinbutton('Duration')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/Duration must be an integer number of timesteps\./)).toBeInTheDocument();
    expect(screen.queryByTestId('neuropath-empty-state')).toBeInTheDocument();

    clickButton(/^Restore defaults$/);
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeEnabled();
    expect(spinbutton('Timestep').value).toBe('1');
    expect(spinbutton('Duration').value).toBe('1000');
    expect(screen.queryByText(/validation error/)).toBeNull();
  });
});
