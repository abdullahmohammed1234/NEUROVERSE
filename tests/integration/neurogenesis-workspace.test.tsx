import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { modelRegistry, runLifSimulation } from '@/engine';
import { DEFAULT_LIF_PARAMETERS, DEFAULT_LIF_SETTINGS } from '@/engine/neurons/lif';
import { REDUCED_MOTION_QUERY } from '@/services/theme';
import { useExperimentHistoryStore } from '@/stores/experimentHistoryStore';
import { setMediaQueryMatches } from '../support/browserMocks';
import { renderApp } from '../support/renderApp';

async function openWorkspace() {
  renderApp(['/labs/neurogenesis']);
  await screen.findByRole('heading', { level: 1, name: 'Leaky Integrate-and-Fire Neuron' });
}

function spinbutton(name: string): HTMLInputElement {
  return screen.getByRole('spinbutton', { name }) as HTMLInputElement;
}

function changeNumber(name: string, value: string) {
  fireEvent.change(spinbutton(name), { target: { value } });
}

function useReducedMotionForTests() {
  setMediaQueryMatches(REDUCED_MOTION_QUERY, true);
}

describe('NEUROGENESIS LIF workspace', () => {
  beforeEach(() => {
    useReducedMotionForTests();
  });

  it('shows the registered model, default parameters, and honest initial control states', async () => {
    await openWorkspace();

    const registration = modelRegistry.get('neurogenesis-lif');
    expect(registration?.laboratoryId).toBe('neurogenesis');
    expect(registration?.model.version).toBe('1.0.0');

    expect(screen.getByText('Available · M1')).toBeInTheDocument();
    expect(screen.getByText('Deterministic model')).toBeInTheDocument();
    expect(screen.getByText('No results yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();

    // Regions and side panel
    for (const region of [/01\s*Visualization/, /02\s*Parameters/, /03\s*Results/, /04\s*Scientific notes/]) {
      expect(screen.getByRole('heading', { level: 2, name: region })).toBeInTheDocument();
    }
    expect(screen.getByRole('heading', { level: 2, name: /Run record/ })).toBeInTheDocument();

    // Empty states use real labels and never fabricated curves
    expect(screen.getByRole('img', { name: /Membrane potential axes from 0 to 500 milliseconds\. No simulation has run yet/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Injected current axes from 0 to 500 milliseconds\. No simulation has run yet/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Spike activity axes from 0 to 500 milliseconds\. No simulation has run yet/ })).toBeInTheDocument();
    expect(screen.getByText('No computed results yet')).toBeInTheDocument();
    expect(screen.getByText('No simulation yet')).toBeInTheDocument();
    expect(document.querySelector('polyline')).toBeNull();

    // Defaults follow the documented illustrative parameter set
    expect(spinbutton('Resting potential').value).toBe('-70');
    expect(spinbutton('Spike threshold').value).toBe('-55');
    expect(spinbutton('Reset potential').value).toBe('-75');
    expect(spinbutton('Membrane resistance').value).toBe('10');
    expect(spinbutton('Membrane time constant').value).toBe('20');
    expect(spinbutton('Refractory period').value).toBe('2');
    expect(spinbutton('Current amplitude').value).toBe('2');
    expect(spinbutton('Step onset').value).toBe('50');
    expect(spinbutton('Step duration').value).toBe('300');
    expect(spinbutton('Simulation duration').value).toBe('500');
    expect(spinbutton('Timestep').value).toBe('0.1');
    expect(screen.getByRole('button', { name: 'Step' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Constant' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Pulse' })).toHaveAttribute('aria-pressed', 'false');

    // Scientific notes explain model, method, limits, and cite references
    expect(screen.getByRole('heading', { name: 'How the LIF model works' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Numerical method' })).toBeInTheDocument();
    expect(screen.getByText(/simplified, phenomenological model/)).toBeInTheDocument();
    expect(screen.getByText(/cannot reproduce the full physiology/)).toBeInTheDocument();
    expect(screen.getByText(/A point neuron: no dendrites/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /10\.1017\/CBO9781107447615/ })).toBeInTheDocument();
  });

  it('runs a real simulation and displays computed plots, metrics, record, and history', async () => {
    const user = userEvent.setup();
    await openWorkspace();
    await user.click(screen.getByRole('button', { name: 'Run' }));

    const expected = runLifSimulation({ ...DEFAULT_LIF_PARAMETERS }, { ...DEFAULT_LIF_SETTINGS });
    expect(expected.data.spikeCount).toBeGreaterThan(0);

    expect(screen.getByText(/Simulation complete:/)).toBeInTheDocument();
    expect(screen.getByText(/Simulated results/)).toBeInTheDocument();
    expect(screen.getAllByText('Simulated output').length).toBeGreaterThan(0);

    // Computed plots exist and expose the computed values in their descriptions
    expect(
      screen.getByRole('img', { name: new RegExp(`Simulated membrane potential.*${expected.data.spikeCount} spikes`) }),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Simulated injected current/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Spike times from the simulated leaky integrate-and-fire neuron/ })).toBeInTheDocument();
    expect(document.querySelector('polyline')?.getAttribute('points')?.length).toBeGreaterThan(100);

    // Metrics: spike count, rate, mean ISI, duration
    const spikeMetric = screen.getByText('Spike count').closest('div') as HTMLElement;
    expect(spikeMetric).toHaveTextContent(new RegExp(`${expected.data.spikeCount}\\s*spikes`));
    const rateMetric = screen.getByText('Mean firing rate').closest('div') as HTMLElement;
    expect(rateMetric).toHaveTextContent(/Hz/);
    const metricsGrid = screen.getByTestId('lif-metrics');
    const isiMetric = within(metricsGrid).getByText('Mean ISI').closest('div') as HTMLElement;
    expect(isiMetric).toHaveTextContent(/ms/);
    const durationMetric = within(metricsGrid).getByText('Simulation duration').closest('div') as HTMLElement;
    expect(durationMetric).toHaveTextContent(/500\s*ms/);

    // Record side panel
    expect(screen.getAllByText('neurogenesis-lif · v1.0.0').length).toBeGreaterThan(0);
    expect(screen.getByText('Deterministic · no random seed used')).toBeInTheDocument();
    expect(screen.getByText(/seed field/i)).toBeInTheDocument();
    expect(screen.getByText('4 references · 5 limitations')).toBeInTheDocument();

    // History got exactly one entry with the same configuration
    const historyEntries = screen.getAllByTestId('history-entry');
    expect(historyEntries).toHaveLength(1);
    expect(within(historyEntries[0] as HTMLElement).getByText('Step · 2 nA · 500 ms')).toBeInTheDocument();
    expect(within(historyEntries[0] as HTMLElement).getByText(/spikes · .* Hz/)).toBeInTheDocument();

    // Playback is skipped under reduced motion; Reset becomes available.
    expect(screen.getByRole('button', { name: 'Pause' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeEnabled();
    expect(screen.getByText(/Reduced motion is on/)).toBeInTheDocument();
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(1);
  });

  it('marks results outdated when controls change and recomputes on the next run', async () => {
    const user = userEvent.setup();
    await openWorkspace();
    await user.click(screen.getByRole('button', { name: 'Run' }));
    expect(screen.queryByText(/Outdated result/)).toBeNull();

    changeNumber('Spike threshold', '-50');

    expect(screen.getByText(/Outdated result: these numbers and plots/)).toBeInTheDocument();
    expect(screen.getAllByText('Outdated').length).toBeGreaterThan(0);
    expect(screen.getByText('Previous run')).toBeInTheDocument();
    expect(screen.getByText(/This record belongs to the previous configuration/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeDisabled();
    // The old run is still marked as such; it is not passed off as current.
    expect(screen.queryByText('Current configuration')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Run' }));

    expect(screen.queryByText(/Outdated result/)).toBeNull();
    expect(screen.queryByText('Outdated')).toBeNull();
    expect(screen.getByText('Current configuration')).toBeInTheDocument();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(2);
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(2);

    // The threshold change alters the computed output.
    const expected = runLifSimulation(
      { ...DEFAULT_LIF_PARAMETERS, threshold: -50 },
      { ...DEFAULT_LIF_SETTINGS },
    );
    expect(
      screen.getByRole('img', { name: new RegExp(`Simulated membrane potential.*${expected.data.spikeCount} spikes`) }),
    ).toBeInTheDocument();
  });

  it('blocks runs with invalid parameters and explains each issue', async () => {
    const user = userEvent.setup();
    await openWorkspace();

    changeNumber('Membrane time constant', '0');
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    expect(screen.getByText('Membrane time constant must be greater than zero.')).toBeInTheDocument();
    expect(spinbutton('Membrane time constant')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('1 configuration issue must be fixed before a run.')).toBeInTheDocument();
    expect(screen.getByText(/Fix the highlighted configuration issues/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Restore defaults' }));
    expect(spinbutton('Membrane time constant').value).toBe('20');
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
    expect(screen.queryByText('Membrane time constant must be greater than zero.')).toBeNull();

    changeNumber('Spike threshold', '-80');
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    expect(screen.getByText(/Threshold must be greater than the reset potential/)).toBeInTheDocument();

    changeNumber('Simulation duration', '0');
    expect(screen.getByText('Simulation duration must be greater than zero.')).toBeInTheDocument();

    changeNumber('Timestep', '0');
    expect(screen.getByText('Timestep must be greater than zero.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Restore defaults' }));
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
  });

  it('runs real constant, step, and pulse protocols and shows protocol-specific controls', async () => {
    const user = userEvent.setup();
    await openWorkspace();

    // Step shows baseline and step timing controls.
    expect(spinbutton('Baseline current')).toBeInTheDocument();
    expect(spinbutton('Step onset')).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: 'Pulse onset' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Pulse' }));
    expect(screen.getByRole('button', { name: 'Pulse' })).toHaveAttribute('aria-pressed', 'true');
    expect(spinbutton('Pulse onset')).toBeInTheDocument();
    expect(spinbutton('Pulse duration')).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: 'Baseline current' })).toBeNull();
    expect(screen.getByText(/A single rectangular pulse/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Run' }));
    const expectedPulse = runLifSimulation(
      { ...DEFAULT_LIF_PARAMETERS, inputProtocol: 'pulse' },
      { ...DEFAULT_LIF_SETTINGS },
    );
    expect(expectedPulse.data.spikeCount).toBe(3);
    expect(
      screen.getByRole('img', { name: new RegExp(`Simulated membrane potential.*${expectedPulse.data.spikeCount} spikes`) }),
    ).toBeInTheDocument();
    expect(
      within(screen.getAllByTestId('history-entry')[0] as HTMLElement).getByText('Pulse · 2 nA · 500 ms'),
    ).toBeInTheDocument();
    expect(screen.getByText(/A single rectangular pulse/)).toBeInTheDocument();

    // Constant protocol with zero current: zero spikes and no invented ISI.
    await user.click(screen.getByRole('button', { name: 'Constant' }));
    expect(screen.queryByRole('spinbutton', { name: 'Baseline current' })).toBeNull();
    expect(screen.queryByRole('spinbutton', { name: 'Step onset' })).toBeNull();
    changeNumber('Current amplitude', '0');
    await user.click(screen.getByRole('button', { name: 'Run' }));

    expect(screen.getByText(/Simulation complete: 0 spikes, mean firing rate 0 Hz/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Simulated membrane potential.*0 spikes/ })).toBeInTheDocument();
    expect(screen.getByText(/No spikes in this window: the membrane potential stayed below threshold/)).toBeInTheDocument();
    const isiMetric = screen.getByText('Mean ISI').closest('div') as HTMLElement;
    expect(isiMetric).toHaveTextContent('—');
    expect(within(isiMetric).getByText(/Needs at least two spikes/)).toBeInTheDocument();
    expect(within(screen.getAllByTestId('history-entry')[0] as HTMLElement).getByText('Constant · 0 nA · 500 ms')).toBeInTheDocument();
  });

  it('resets results without clearing parameters or history', async () => {
    const user = userEvent.setup();
    await openWorkspace();
    await user.click(screen.getByRole('button', { name: 'Run' }));
    changeNumber('Current amplitude', '1.5');
    await user.click(screen.getByRole('button', { name: 'Reset' }));

    expect(screen.getByText('No computed results yet')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Membrane potential axes from 0 to 500 milliseconds\. No simulation has run yet/ })).toBeInTheDocument();
    expect(spinbutton('Current amplitude').value).toBe('1.5');
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(1);
    expect(screen.getByText('No run recorded yet', { exact: false })).toBeInTheDocument();
  });

  it('compares two runs and reopens a previous run deterministically', async () => {
    const user = userEvent.setup();
    await openWorkspace();

    await user.click(screen.getByRole('button', { name: 'Run' }));
    changeNumber('Current amplitude', '1');
    await user.click(screen.getByRole('button', { name: 'Run' }));

    const entries = screen.getAllByTestId('history-entry');
    expect(entries).toHaveLength(2);
    expect(screen.getByText(/Simulation complete: 0 spikes/)).toBeInTheDocument();

    // The newer entry is the 1 nA subthreshold run; the older one is the 2 nA step run.
    expect(within(entries[0] as HTMLElement).getByText('Step · 1 nA · 500 ms')).toBeInTheDocument();
    expect(within(entries[1] as HTMLElement).getByText('Step · 2 nA · 500 ms')).toBeInTheDocument();

    await user.click(within(entries[0] as HTMLElement).getByRole('button', { name: 'Compare' }));
    await user.click(within(entries[1] as HTMLElement).getByRole('button', { name: 'Compare' }));

    const comparison = screen.getByTestId('history-comparison');
    expect(within(comparison).getByRole('heading', { name: 'Compare two runs' })).toBeInTheDocument();
    const table = within(comparison).getAllByRole('table')[0] as HTMLElement;
    expect(within(table).getByText('Spike count')).toBeInTheDocument();
    expect(within(table).getByText('Mean firing rate')).toBeInTheDocument();
    const diffTable = within(comparison).getAllByRole('table')[1] as HTMLElement;
    expect(within(diffTable).getByText('Current amplitude')).toBeInTheDocument();
    expect(within(diffTable).getByText('2 nA')).toBeInTheDocument();
    expect(within(diffTable).getByText('1 nA')).toBeInTheDocument();

    // Clear comparison and reopen the older 2 nA run.
    await user.click(screen.getByRole('button', { name: 'Clear comparison' }));
    expect(screen.queryByTestId('history-comparison')).toBeNull();

    const olderEntry = screen.getAllByTestId('history-entry')[1] as HTMLElement;
    await user.click(within(olderEntry).getByRole('button', { name: /Reopen run/ }));

    expect(spinbutton('Current amplitude').value).toBe('2');
    expect(screen.getAllByText(/recomputation matches the stored record/i).length).toBeGreaterThan(0);
    expect(screen.getByText('Reopened')).toBeInTheDocument();
    expect(screen.queryByText(/Outdated result/)).toBeNull();
    expect(screen.getByText('Current configuration')).toBeInTheDocument();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(2);
    const expected = runLifSimulation({ ...DEFAULT_LIF_PARAMETERS }, { ...DEFAULT_LIF_SETTINGS });
    expect(
      screen.getByRole('img', { name: new RegExp(`Simulated membrane potential.*${expected.data.spikeCount} spikes`) }),
    ).toBeInTheDocument();
  });

  it('pauses and resumes trace playback without changing computed results', async () => {
    // Do not reduce motion: keep requestAnimationFrame pending so playback stays active.
    setMediaQueryMatches(REDUCED_MOTION_QUERY, false);
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 7);
    const caf = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    const user = userEvent.setup();
    await openWorkspace();

    await user.click(screen.getByRole('button', { name: 'Run' }));
    const pauseButton = screen.getByRole('button', { name: 'Pause' });
    expect(pauseButton).toBeEnabled();
    expect(screen.getAllByText(/Playback reveals the computed trace/).length).toBeGreaterThan(0);

    await user.click(pauseButton);
    expect(screen.getByRole('button', { name: 'Resume' })).toBeEnabled();
    expect(screen.getByText(/Playback paused at 0 ms\. Computed results are unchanged\./)).toBeInTheDocument();
    expect(screen.getAllByText('Playback paused').length).toBeGreaterThan(0);

    // Computed results survive pausing.
    const expected = runLifSimulation({ ...DEFAULT_LIF_PARAMETERS }, { ...DEFAULT_LIF_SETTINGS });
    const spikeMetric = screen.getByText('Spike count').closest('div') as HTMLElement;
    expect(spikeMetric).toHaveTextContent(new RegExp(`${expected.data.spikeCount}\\s*spikes`));

    await user.click(screen.getByRole('button', { name: 'Resume' }));
    expect(screen.getByRole('button', { name: 'Pause' })).toBeEnabled();
    expect(screen.getByText(/Playback resumed\. Computed results are unchanged\./)).toBeInTheDocument();
    expect(raf).toHaveBeenCalled();
    expect(caf).toHaveBeenCalled();
  });
});
