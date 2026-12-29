import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_NEUROCHEM_PARAMETERS,
  DEFAULT_NEUROCHEM_SETTINGS,
  NEUROCHEM_PRESETS,
  getNeurochemPreset,
  runNeurochemSimulation,
  summarizeNeurochemResult,
  type NeurochemParameters,
  type NeurochemRunSummary,
  type SimulationSettings,
} from '@/engine';
import { formatDecimal } from '@/laboratories/neurosynth/format';
import { NEUROTRANSMITTER_PROFILES } from '@/research';
import {
  isNeurochemHistoryEntry,
  useExperimentHistoryStore,
  type NeurochemHistoryEntry,
} from '@/stores/experimentHistoryStore';
import { renderApp } from '../support/renderApp';

function summarize(params: NeurochemParameters, settings: SimulationSettings): NeurochemRunSummary {
  return summarizeNeurochemResult(runNeurochemSimulation(params, settings));
}

function withParams(overrides: Partial<NeurochemParameters>): NeurochemParameters {
  return {
    releaseMagnitude: overrides.releaseMagnitude ?? DEFAULT_NEUROCHEM_PARAMETERS.releaseMagnitude,
    releaseStartMs: overrides.releaseStartMs ?? DEFAULT_NEUROCHEM_PARAMETERS.releaseStartMs,
    releaseDurationMs: overrides.releaseDurationMs ?? DEFAULT_NEUROCHEM_PARAMETERS.releaseDurationMs,
    clearanceRatePerS: overrides.clearanceRatePerS ?? DEFAULT_NEUROCHEM_PARAMETERS.clearanceRatePerS,
    receptorKd: overrides.receptorKd ?? DEFAULT_NEUROCHEM_PARAMETERS.receptorKd,
  };
}

const SIGNALING_WITH_SYMBOLS: SimulationSettings = { ...DEFAULT_NEUROCHEM_SETTINGS };

async function openNeurochem() {
  renderApp(['/labs/neurochem']);
  await screen.findByRole('heading', { level: 1, name: 'Synaptic Release & Receptor Occupancy' });
}

function spinbutton(name: string): HTMLInputElement {
  return screen.getByRole('spinbutton', { name }) as HTMLInputElement;
}

function percent(fraction: number): string {
  return `${formatDecimal(fraction * 100, 2)}%`;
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

describe('NEUROCHEM workspace', () => {
  it('shows an honest empty state, default controls, units, three sections, and cautious framing', async () => {
    await openNeurochem();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      screen.getByText(/NEUROCHEM · Experiment NC-01 · Model neurochem-release-occupancy v1\.0\.0/),
    ).toBeInTheDocument();
    expect(screen.getByText('Available · M4')).toBeInTheDocument();
    expect(screen.getByText('Deterministic model')).toBeInTheDocument();
    expect(screen.getByText('No result yet')).toBeInTheDocument();

    // Tabs: transmission model (default), neurotransmitter profiles, receptors & signalling.
    const tablist = screen.getByRole('tablist', { name: 'NEUROCHEM sections' });
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs).toHaveLength(3);
    expect(tabs.map((tab) => tab.getAttribute('data-testid'))).toEqual([
      'nc-section-model',
      'nc-section-profiles',
      'nc-section-receptors',
    ]);
    expect(screen.getByTestId('nc-section-model')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('nc-section-model')).toHaveTextContent('Transmission model');

    // Nothing is integrated or plotted before Run.
    const empty = screen.getByTestId('neurochem-empty-state');
    expect(empty).toHaveTextContent('No transmission time course yet');
    expect(empty).toHaveTextContent(/Nothing is integrated or plotted until you run the model/);
    expect(screen.queryByTestId('nc-overview-plot')).toBeNull();
    expect(screen.queryByTestId('nc-decay-plot')).toBeNull();
    expect(screen.queryByTestId('neurochem-summary-metrics')).toBeNull();
    expect(screen.queryByTestId('neurochem-derived')).toBeNull();
    expect(document.querySelector('polyline')).toBeNull();
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
    expect(screen.getByText('No computed results yet')).toBeInTheDocument();
    expect(screen.getByText('No simulation yet')).toBeInTheDocument();
    expect(historyEntries()).toHaveLength(0);
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);

    // Five presets, baseline active by default.
    for (const preset of NEUROCHEM_PRESETS) {
      const button = screen.getByTestId(`nc-preset-${preset.id}`);
      expect(button).toHaveTextContent(preset.label);
      expect(button).toHaveAttribute('aria-pressed', preset.id === 'baseline' ? 'true' : 'false');
    }
    expect(screen.getByTestId('nc-preset-description')).toHaveTextContent(
      getNeurochemPreset('baseline').description,
    );

    // Default controls (model units a.u.).
    expect(spinbutton('Release magnitude').value).toBe('2');
    expect(spinbutton('Release start').value).toBe('100');
    expect(spinbutton('Release duration').value).toBe('50');
    expect(spinbutton('Clearance rate').value).toBe('2');
    expect(spinbutton('Receptor K_d').value).toBe('0.5');
    expect(spinbutton('Time resolution').value).toBe('1');
    expect(spinbutton('Duration').value).toBe('2000');

    // Equations, arbitrary units, and interpretation caution.
    expect(screen.getByText('A simplified release–clearance–occupancy model')).toBeInTheDocument();
    expect(screen.getByText(/dC\/dt = R\(t\) − k_c · C/)).toBeInTheDocument();
    expect(screen.getByText(/θ = C \/ \(K_d \+ C\)/)).toBeInTheDocument();
    expect(screen.getByText(/concentration C and dissociation constant K_d in arbitrary model units/)).toBeInTheDocument();
    expect(screen.getByText(/arbitrary model units \(a\.u\.\)/)).toBeInTheDocument();
    expect(
      screen.getByText(/This is a simplified educational model of release, clearance, and single-site receptor/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Occupancy is not a postsynaptic current, a change in firing, or a mood or/)).toBeInTheDocument();
    expect(screen.getByText(/docs\/science\/neurotransmission-model\.md/)).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: 'References' }).length).toBeGreaterThanOrEqual(1);
  });

  it('runs the baseline model, shows release, concentration, occupancy, derived quantities, and records history', async () => {
    await openNeurochem();
    runSimulation();

    const expected = summarize({ ...DEFAULT_NEUROCHEM_PARAMETERS }, SIGNALING_WITH_SYMBOLS);
    expect(expected.peakConcentration).toBeCloseTo(0.09516258, 7);
    expect(expected.timeToPeakMs).toBe(150);
    expect(expected.halfRecoveryMs).toBe(497);

    expect(screen.getByText(/Simulation complete \(Baseline\): peak concentration/)).toBeInTheDocument();
    expect(
      screen.getByText(
        new RegExp(
          `peak concentration ${formatDecimal(expected.peakConcentration, 5)} a\\.u\\. at 150 ms, peak occupancy ${percent(expected.peakOccupancy)}, half-recovery 497 ms\\. Deterministic run, 2000 steps recorded to local history\\.`,
        ),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Simulation results')).toBeInTheDocument();
    expect(screen.getAllByText('Current configuration').length).toBeGreaterThan(0);

    // Summary metrics.
    const metrics = screen.getByTestId('neurochem-summary-metrics');
    expect(metrics).toHaveTextContent('Peak concentration');
    expect(metrics).toHaveTextContent('Peak occupancy');
    expect(metrics).toHaveTextContent('Time to peak');
    expect(metrics).toHaveTextContent('Half-recovery');
    expect(metrics.textContent).toContain(formatDecimal(expected.peakConcentration, 5));
    expect(metrics.textContent).toContain(percent(expected.peakOccupancy));
    expect(metrics.textContent).toContain('497');
    expect(metrics.textContent).toContain('a.u.');

    // Derived quantities: release window, integrated release, clearance time constant, exact integration note.
    const derived = screen.getByTestId('neurochem-derived');
    expect(derived).toHaveTextContent('Release window');
    expect(derived).toHaveTextContent('100–150 ms (width 50 ms)');
    expect(derived).toHaveTextContent('Clearance time constant 1/k_c');
    expect(derived).toHaveTextContent('500 ms');
    expect(derived).toHaveTextContent('Exact per step, split at release-pulse edges; no discretisation error in C(t)');
    expect(derived.textContent).toContain(formatDecimal(expected.finalConcentration, 5));

    // Three-panel overview and normalised recovery figure.
    const overview = screen.getByTestId('nc-overview-plot');
    expect(overview).toHaveAttribute('role', 'img');
    expect(overview.getAttribute('aria-label')).toContain('Release pulse 2 model units per second from 100 to 150 milliseconds');
    expect(overview.getAttribute('aria-label')).toContain('Peak concentration 0.0952 arbitrary units at 150 milliseconds');
    expect(overview.getAttribute('aria-label')).toContain('Concentration first fell to half of its peak at 497 milliseconds.');
    expect(within(overview).getByTestId('nc-release-panel')).toBeInTheDocument();
    expect(within(overview).getByTestId('nc-concentration-panel')).toBeInTheDocument();
    expect(within(overview).getByTestId('nc-occupancy-panel')).toBeInTheDocument();
    const decay = screen.getByTestId('nc-decay-plot');
    expect(decay).toHaveAttribute('role', 'img');
    expect(decay.getAttribute('aria-label')).toContain('first reaches 50 percent of the peak at 497 milliseconds');
    expect(screen.getByText('Half-recovery 497 ms')).toBeInTheDocument();

    // Run record and deterministic footer.
    expect(screen.getAllByText(/neurochem-release-occupancy · v1\.0\.0/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Deterministic · no random numbers drawn, seed unused')).toBeInTheDocument();
    expect(screen.getByText(/Deterministic release–clearance–occupancy computation, not clinical or experimental data\. Seed/)).toBeInTheDocument();

    // History entry: exact stored record and summary.
    const entries = useExperimentHistoryStore.getState().entries;
    expect(entries).toHaveLength(1);
    expect(historyEntries()).toHaveLength(1);
    const entry = entries[0] as NeurochemHistoryEntry;
    expect(isNeurochemHistoryEntry(entry)).toBe(true);
    expect(entry.record.randomness).toBe('deterministic');
    expect(entry.record.seed).toBe(0);
    expect(entry.record.initialConditions).toEqual({ initialConcentration: 0 });
    expect(entry.record.laboratoryId).toBe('neurochem');
    expect(entry.record.experimentId).toBe('neurochem-n01-release-occupancy');
    expect(entry.record.appVersion).toBe('1.0.0');
    expect(entry.record.parameters).toEqual(DEFAULT_NEUROCHEM_PARAMETERS);
    expect(entry.record.settings).toEqual(DEFAULT_NEUROCHEM_SETTINGS);
    expect(entry.summary).toEqual(expected);
    expect(historyEntries()[0]).toHaveTextContent(
      `peak ${formatDecimal(expected.peakConcentration, 4)} a.u. · θmax ${percent(expected.peakOccupancy)} · t_peak 150 ms`,
    );

    // Reset clears the displayed result but keeps history.
    clickButton('Reset');
    expect(screen.getByTestId('neurochem-empty-state')).toBeInTheDocument();
    expect(screen.queryByTestId('nc-overview-plot')).toBeNull();
    expect(historyEntries()).toHaveLength(1);
  });

  it('applies presets, marks stale results, and recomputes half-recovery, occupancy, and zero-release cases', async () => {
    await openNeurochem();
    runSimulation();

    // Fast clearance: lower peak, earlier half-recovery; result is marked outdated until re-run.
    const fast = getNeurochemPreset('fast-clearance');
    fireEvent.click(screen.getByTestId('nc-preset-fast-clearance'));
    expect(screen.getByTestId('nc-preset-fast-clearance')).toHaveAttribute('aria-pressed', 'true');
    expect(spinbutton('Clearance rate').value).toBe('6');
    expect(
      screen.getByText(
        new RegExp(`Preset applied: ${fast.label}\\. The displayed result is outdated — run again`),
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Outdated').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('heading', { name: 'Previous simulation' })).toBeInTheDocument();
    expect(screen.getByTestId('nc-overview-plot')).toBeInTheDocument();
    expect(historyEntries()).toHaveLength(1);

    runSimulation();
    const fastExpected = summarize(withParams({ clearanceRatePerS: 6 }), SIGNALING_WITH_SYMBOLS);
    const baselineExpected = summarize({ ...DEFAULT_NEUROCHEM_PARAMETERS }, SIGNALING_WITH_SYMBOLS);
    expect(fastExpected.peakConcentration).toBeLessThan(baselineExpected.peakConcentration);
    expect(fastExpected.halfRecoveryMs!).toBeLessThan(baselineExpected.halfRecoveryMs!);
    expect(screen.getByText(new RegExp(`Simulation complete \\(${fast.label}\\)`))).toBeInTheDocument();
    expect(screen.getByText(`Half-recovery ${formatDecimal(fastExpected.halfRecoveryMs!, 0)} ms`)).toBeInTheDocument();
    expect(screen.getByTestId('neurochem-summary-metrics').textContent).toContain(
      formatDecimal(fastExpected.halfRecoveryMs!, 0),
    );
    expect(historyEntries()).toHaveLength(2);
    expect(historyEntries()[0]).toHaveTextContent('k 6/s');
    expect(historyEntries()[0]).toHaveTextContent(`peak ${formatDecimal(fastExpected.peakConcentration, 4)} a.u.`);

    // Brief pulse preset sets R = 4 a.u./s over 20 ms.
    fireEvent.click(screen.getByTestId('nc-preset-brief-pulse'));
    expect(spinbutton('Release magnitude').value).toBe('4');
    expect(spinbutton('Release duration').value).toBe('20');
    runSimulation();
    expect(historyEntries()).toHaveLength(3);

    // Lower affinity (K_d = 2): concentration is unchanged, occupancy falls.
    fireEvent.click(screen.getByTestId('nc-preset-lower-affinity'));
    expect(spinbutton('Receptor K_d').value).toBe('2');
    runSimulation();
    const lowerAffinity = summarize(withParams({ receptorKd: 2 }), SIGNALING_WITH_SYMBOLS);
    expect(lowerAffinity.peakConcentration).toBeCloseTo(baselineExpected.peakConcentration, 12);
    expect(lowerAffinity.peakOccupancy).toBeLessThan(baselineExpected.peakOccupancy);
    expect(screen.getByTestId('neurochem-summary-metrics').textContent).toContain(
      formatDecimal(lowerAffinity.peakConcentration, 5),
    );
    expect(screen.getByTestId('neurochem-summary-metrics').textContent).toContain(
      percent(lowerAffinity.peakOccupancy),
    );

    // Zero release: concentration and occupancy stay at zero; half-recovery is undefined.
    fireEvent.change(spinbutton('Release magnitude'), { target: { value: '0' } });
    expect(screen.getByTestId('nc-preset-description')).toHaveTextContent('Custom configuration');
    runSimulation();
    const zeroExpected = summarize(withParams({ receptorKd: 2, releaseMagnitude: 0 }), SIGNALING_WITH_SYMBOLS);
    expect(zeroExpected.peakConcentration).toBe(0);
    expect(zeroExpected.halfRecoveryMs).toBeNull();
    const zeroMetrics = screen.getByTestId('neurochem-summary-metrics');
    expect(zeroMetrics).toHaveTextContent('No release: concentration stays zero');
    expect(screen.getByText('Half-recovery not reached')).toBeInTheDocument();
    expect(screen.getByTestId('nc-decay-plot').getAttribute('aria-label')).toBe(
      'Concentration is zero throughout because release magnitude is zero. No decay curve is defined.',
    );
    expect(screen.getByTestId('nc-overview-plot').getAttribute('aria-label')).toContain(
      'Concentration did not fall to half of its peak within the simulated duration.',
    );
    expect(historyEntries()).toHaveLength(5);
    expect(historyEntries()[0]).toHaveTextContent('half-recovery —');
  });

  it('reopens recorded runs by recomputation, compares them side by side, and validates the release window', async () => {
    await openNeurochem();
    runSimulation();
    fireEvent.click(screen.getByTestId('nc-preset-fast-clearance'));
    runSimulation();
    expect(historyEntries()).toHaveLength(2);

    // Reopen the older baseline run.
    fireEvent.click(within(historyEntries()[1]!).getByRole('button', { name: /^Reopen run/ }));
    expect(
      screen.getByText(
        /Reopened run from \d{2}:\d{2}:\d{2}: recomputation matches the stored record \(deterministic, 2000 steps\)\./,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Reopened run' })).toBeInTheDocument();
    expect(screen.getByText('Reopened · matches record')).toBeInTheDocument();
    expect(spinbutton('Clearance rate').value).toBe('2');
    expect(spinbutton('Receptor K_d').value).toBe('0.5');
    expect(screen.getByTestId('nc-preset-baseline')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Half-recovery 497 ms')).toBeInTheDocument();
    expect(historyEntries()).toHaveLength(2);

    // Compare newest (fast clearance) with oldest (baseline).
    fireEvent.click(within(historyEntries()[0]!).getByRole('button', { name: 'Compare' }));
    expect(within(historyEntries()[0]!).getByRole('button', { name: 'Selected' })).toBeInTheDocument();
    fireEvent.click(within(historyEntries()[1]!).getByRole('button', { name: 'Compare' }));
    const comparison = screen.getByTestId('history-comparison');
    expect(comparison).toHaveTextContent('Compare two runs');
    expect(comparison).toHaveTextContent('Peak concentration (a.u.)');
    expect(comparison).toHaveTextContent('Peak occupancy');
    expect(comparison).toHaveTextContent('Half-recovery (ms)');
    const differenceRow = within(comparison).getByText('Clearance rate k_c (1/s)').closest('tr');
    expect(differenceRow).toHaveTextContent('6');
    expect(differenceRow).toHaveTextContent('2');
    expect(within(comparison).queryByText('Receptor K_d (a.u.)')).toBeNull();

    // Validation: the release pulse must finish inside the simulated duration.
    fireEvent.change(spinbutton('Release start'), { target: { value: '1950' } });
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeEnabled();
    fireEvent.change(spinbutton('Release duration'), { target: { value: '500' } });
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeDisabled();
    // The release-window issue is attached to the release start control.
    expect(spinbutton('Release start')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getAllByText('Fix the highlighted configuration issues to enable runs.').length).toBeGreaterThan(0);
    expect(screen.queryByText('Reopened run')).toBeNull();

    // Restoring defaults fixes the configuration and marks the previous result outdated.
    clickButton(/^Restore defaults$/);
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeEnabled();
    expect(spinbutton('Release start').value).toBe('100');
    expect(spinbutton('Release duration').value).toBe('50');
    expect(screen.getByTestId('nc-preset-baseline')).toHaveAttribute('aria-pressed', 'true');
  });

  it('switches sections by click and keyboard, and shows referenced profiles and receptor modes', async () => {
    await openNeurochem();

    // Keyboard arrow navigation on the tablist moves selection and focus.
    const modelTab = screen.getByTestId('nc-section-model');
    modelTab.focus();
    fireEvent.keyDown(modelTab, { key: 'ArrowRight' });
    expect(screen.getByTestId('nc-section-profiles')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('nc-section-model')).toHaveAttribute('aria-selected', 'false');
    expect(document.activeElement).toBe(screen.getByTestId('nc-section-profiles'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Neurotransmitter Profiles' })).toBeInTheDocument();

    // Six profiles; default selection is dopamine.
    const profileTabs = NEUROTRANSMITTER_PROFILES.map((profile) => screen.getByTestId(`nc-profile-tab-${profile.id}`));
    expect(profileTabs).toHaveLength(6);
    expect(screen.getByTestId('nc-profile-tab-dopamine')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('nc-profile-name')).toHaveTextContent('Dopamine');
    const dopaminePanel = screen.getByTestId('nc-profile-panel');
    expect(dopaminePanel).toHaveTextContent('Synthesis');
    expect(dopaminePanel).toHaveTextContent('Clearance');
    expect(dopaminePanel).toHaveTextContent('Receptor families');
    expect(dopaminePanel).toHaveTextContent('Scientific nuance');
    expect(dopaminePanel).toHaveTextContent(/not simply a "pleasure chemical"/i);

    // Switch to GABA: ionotropic GABAA and metabotropic GABAB, with developmental nuance.
    fireEvent.click(screen.getByTestId('nc-profile-tab-gaba'));
    expect(screen.getByTestId('nc-profile-tab-gaba')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('nc-profile-name')).toHaveTextContent('GABA');
    const gabaPanel = screen.getByTestId('nc-profile-panel');
    expect(gabaPanel).toHaveTextContent('GABAA');
    expect(gabaPanel).toHaveTextContent('GABAB');
    expect(gabaPanel).toHaveTextContent(/developing/i);
    expect(gabaPanel).toHaveTextContent('ionotropic');
    expect(gabaPanel).toHaveTextContent('metabotropic');
    expect(gabaPanel).toHaveTextContent('References');
    expect(gabaPanel).toHaveTextContent(/depolarise/i);

    // Serotonin profile: one ionotropic receptor (5-HT3) and the happiness-chemical caveat.
    fireEvent.click(screen.getByTestId('nc-profile-tab-serotonin'));
    expect(screen.getByTestId('nc-profile-name')).toHaveTextContent('Serotonin');
    expect(screen.getByTestId('nc-profile-panel')).toHaveTextContent('5-HT3');
    expect(screen.getByTestId('nc-profile-panel')).toHaveTextContent(/not simply a "happiness chemical"/i);

    // Norepinephrine: all metabotropic adrenergic receptors.
    fireEvent.click(screen.getByTestId('nc-profile-tab-norepinephrine'));
    expect(screen.getByTestId('nc-profile-name')).toHaveTextContent('Norepinephrine');
    expect(screen.getByTestId('nc-profile-panel')).toHaveTextContent(/no ionotropic norepinephrine receptors/i);

    // Receptors & signalling section.
    fireEvent.click(screen.getByTestId('nc-section-receptors'));
    expect(screen.getByTestId('nc-section-receptors')).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('heading', { level: 1, name: 'Receptors & Signalling' })).toBeInTheDocument();
    const ionotropic = screen.getByTestId('nc-receptor-mode-ionotropic');
    const metabotropic = screen.getByTestId('nc-receptor-mode-metabotropic');
    expect(ionotropic).toHaveTextContent('Ionotropic receptors');
    expect(ionotropic).toHaveTextContent(/ligand-gated ion channel/i);
    expect(ionotropic).toHaveTextContent(/Nicotinic/);
    expect(metabotropic).toHaveTextContent('Metabotropic receptors');
    expect(metabotropic).toHaveTextContent(/G-protein-coupled receptor/i);
    expect(metabotropic).toHaveTextContent(/Dopamine/);
    const schematic = screen.getByTestId('nc-receptor-schematic');
    expect(schematic).toHaveAttribute('role', 'img');
    expect(schematic.getAttribute('aria-label')).toMatch(
      /ionotropic receptor and a metabotropic receptor in a cell membrane/,
    );
    expect(schematic.getAttribute('aria-label')).toMatch(/Intermediate steps are omitted/);
    expect(schemaContainsText(schematic, 'Ionotropic receptor')).toBe(true);

    // Back to the transmission model section; exploration in profiles never records history.
    fireEvent.click(screen.getByTestId('nc-section-model'));
    expect(await screen.findByRole('button', { name: 'Run simulation' })).toBeEnabled();
    expect(screen.queryByTestId('nc-overview-plot')).toBeNull();
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);
  });
});

function schemaContainsText(element: HTMLElement, text: string): boolean {
  return (element.textContent ?? '').includes(text);
}
