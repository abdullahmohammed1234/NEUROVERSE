import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WAVES_PARAMETERS,
  runWavesSimulation,
  summarizeWavesResult,
  wavesModel,
  type WavesParameters,
} from '@/engine';
import { useExperimentHistoryStore } from '@/stores/experimentHistoryStore';
import { renderApp } from '../support/renderApp';

function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function defaultParams(overrides: Partial<WavesParameters> = {}): WavesParameters {
  return {
    ...DEFAULT_WAVES_PARAMETERS,
    frequenciesHz: [...(overrides.frequenciesHz ?? DEFAULT_WAVES_PARAMETERS.frequenciesHz)],
    amplitudesMv: [...(overrides.amplitudesMv ?? DEFAULT_WAVES_PARAMETERS.amplitudesMv)],
    phasesRad: [...(overrides.phasesRad ?? DEFAULT_WAVES_PARAMETERS.phasesRad)],
    ...overrides,
  };
}

async function openWaves() {
  renderApp(['/labs/waves']);
  await screen.findByRole('heading', { level: 1, name: 'Synthetic Neural Signals & Spectral Analysis' });
}

function spinbutton(name: string): HTMLInputElement {
  return screen.getByRole('spinbutton', { name }) as HTMLInputElement;
}

function changeNumber(name: string, value: string) {
  fireEvent.change(spinbutton(name), { target: { value } });
}

function select(name: string): HTMLSelectElement {
  return screen.getByRole('combobox', { name }) as HTMLSelectElement;
}

function changeSelect(name: string, value: string) {
  fireEvent.change(select(name), { target: { value } });
}

function clickButton(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
}

function label(): HTMLElement {
  return screen.getByTestId('waves-synthetic-label');
}

describe('WAVES workspace', () => {
  it('shows the persistent synthetic label, honest empty state, default controls, and scientific notes', async () => {
    await openWaves();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(label()).toHaveTextContent('Synthetic signal · Educational model · Not clinical EEG');
    expect(label().textContent).toBe('Synthetic signal · Educational model · Not clinical EEG');
    expect(screen.getByText(/WAVES · Experiment W-01 · Model waves-synthetic-spectrum v1\.0\.0/)).toBeInTheDocument();
    expect(screen.getByText('Available · M2')).toBeInTheDocument();
    expect(screen.getByText('Synthetic only')).toBeInTheDocument();
    expect(screen.getByText('Seeded noise')).toBeInTheDocument();
    expect(screen.getByText('No signal yet')).toBeInTheDocument();

    // Honest empty state: nothing is generated or plotted before Run.
    const empty = screen.getByTestId('waves-empty-state');
    expect(empty).toHaveTextContent('No synthetic signal yet');
    expect(empty).toHaveTextContent(/Nothing is generated or plotted until you run the model: no placeholder waveform and no invented spectrum\./);
    expect(empty).toHaveTextContent('Synthetic signal · Educational model · Not clinical EEG');
    expect(screen.queryByTestId('waves-time-plot')).toBeNull();
    expect(screen.queryByTestId('waves-spectrum-plot')).toBeNull();
    expect(screen.queryByTestId('waves-spectrogram-canvas')).toBeNull();
    expect(screen.queryByTestId('waves-spectrogram-fallback')).toBeNull();
    expect(document.querySelector('polyline')).toBeNull();
    expect(screen.queryByTestId('waves-metrics')).toBeNull();
    expect(screen.getByText('No computed results yet', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText(/No run recorded yet/)).toBeInTheDocument();
    expect(screen.getByText(/No saved WAVES analyses yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();

    // Default controls: 512 Hz, 2 s, three sinusoids (6, 10, 25 Hz), σ = 0.15 mV, seed 7, Hann, no filter.
    expect(select('Sample rate').value).toBe('512');
    expect(select('Duration').value).toBe('2');
    expect(screen.getByText('Sinusoidal components · 3 of 4')).toBeInTheDocument();
    expect(spinbutton('Component 1 frequency').value).toBe('6');
    expect(spinbutton('Component 1 amplitude').value).toBe('0.7');
    expect(spinbutton('Component 1 phase').value).toBe('0');
    expect(spinbutton('Component 2 frequency').value).toBe('10');
    expect(spinbutton('Component 2 amplitude').value).toBe('1');
    expect(spinbutton('Component 2 phase').value).toBe('0.4');
    expect(spinbutton('Component 3 frequency').value).toBe('25');
    expect(spinbutton('Component 3 amplitude').value).toBe('0.4');
    expect(spinbutton('Component 3 phase').value).toBe('1.1');
    expect(spinbutton('Noise level σ').value).toBe('0.15');
    expect(spinbutton('Noise seed').value).toBe('7');
    expect(screen.getByText('N = 1024 samples · Δf = fs / N = 0.5 Hz · Nyquist = 256 Hz')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hann' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Rect' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'None' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('spinbutton', { name: 'Lower cutoff' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Remove component 1' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Add sinusoidal component' })).toBeEnabled();
    expect(screen.queryByText(/configuration issue/)).toBeNull();

    // Scientific notes: synthetic data statement, method, honest leakage/limits, references, future proposal.
    expect(screen.getByRole('heading', { name: 'How the signal and spectrum are computed' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Windowing, leakage, and peaks' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Noise, statistics, filter, and spectrogram' })).toBeInTheDocument();
    expect(screen.getByText('Synthetic data statement')).toBeInTheDocument();
    expect(screen.getByText(/Nothing here is a patient recording, clinical EEG, or diagnostic/)).toBeInTheDocument();
    expect(screen.getByText(/does not identify an emotion, mental/)).toBeInTheDocument();
    expect(screen.getByText('Proposed future direction · not implemented')).toBeInTheDocument();
    expect(screen.getByText(/WAVES contains only the synthetic sinusoidal generator/)).toBeInTheDocument();
    const doiLinks = within(screen.getByRole('main')).getAllByRole('link').filter((link) =>
      (link.getAttribute('href') ?? '').startsWith('https://doi.org/'),
    );
    expect(doiLinks.length).toBeGreaterThanOrEqual(wavesModel.references.length);
  });

  it('generates the default synthetic signal, draws computed plots, reports peaks and bands, records history, and updates on control changes', async () => {
    await openWaves();
    const expectedResult = runWavesSimulation(defaultParams());
    const expected = expectedResult.data;
    const expectedSummary = summarizeWavesResult(expectedResult);
    expect(expected.peakFrequencyHz).toBe(10);
    expect(expected.peaks.map((peak) => peak.frequencyHz)).toEqual([6, 10, 25]);
    expect(expected.spectrogram.frameCount).toBe(13);

    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    const metrics = await screen.findByTestId('waves-metrics');

    // Persistent synthetic label is still visible after generation.
    expect(label()).toBeVisible();
    expect(label().textContent).toBe('Synthetic signal · Educational model · Not clinical EEG');

    // Honest status message from the run.
    expect(
      screen.getByText(
        `Synthetic signal generated: 1024 samples at 512 Hz over 2 s. Dominant peak 10 Hz (${fmt(expected.peakAmplitudeMv, 3)} mV); 3 peaks detected.`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Spectral analysis results', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getAllByText('Current configuration').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Synthetic output').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('waves-empty-state')).toBeNull();

    // Metrics come from the computed analysis.
    const metricCell = (name: string) => within(metrics).getByText(name).closest('div') as HTMLElement;
    expect(metricCell('Dominant peak')).toHaveTextContent(`Dominant peak${fmt(expected.peakFrequencyHz, 3)}Hz`);
    expect(metricCell('Dominant peak')).toHaveTextContent('Bin centre · ±0.5 Hz spacing · DC excluded');
    expect(metricCell('Peak amplitude')).toHaveTextContent(`${fmt(expected.peakAmplitudeMv, 3)}mV`);
    expect(metricCell('RMS amplitude')).toHaveTextContent(`${fmt(expected.rmsMv, 3)}mV`);
    expect(metricCell('Peak-to-peak')).toHaveTextContent(`${fmt(expected.peakToPeakMv, 3)}mV`);
    // The secondary definition list carries sampling, window, filter, noise, and spectrogram facts.
    let details = screen.getByText('Δf / Nyquist').closest('dl') as HTMLElement;
    expect(details).toHaveTextContent(`Mean${fmt(expected.meanMv, 4)} mV`);
    expect(details).toHaveTextContent('Samples1024 · fs 512 Hz · 2 s');
    expect(details).toHaveTextContent('Δf / Nyquist0.5 Hz / 256 Hz');
    expect(details).toHaveTextContent('WindowHann · CG 0.5');
    expect(details).toHaveTextContent('FilterNone (generated signal analysed)');
    expect(details).toHaveTextContent('Noiseσ 0.15 mV · seed 7 (mulberry32)');
    expect(details).toHaveTextContent('Spectrogram13 frames · Δf 2 Hz');
    expect(details).toHaveTextContent('Peaks detected3');

    // Fig. W-01 time-domain plot: drawn from the generated samples, with zoom presets.
    const timePlot = screen.getByTestId('waves-time-plot');
    expect(timePlot).toHaveAttribute('role', 'img');
    expect(timePlot.getAttribute('aria-label')).toMatch(
      /^Synthetic time-domain signal from 0 to 2 seconds, sampled at 512 hertz\. Signal amplitude ranges from -?[\d.]+ to -?[\d.]+ millivolts\.$/,
    );
    expect(timePlot).toHaveAttribute('data-zoom-s', '2');
    expect(timePlot.querySelector('polyline')?.getAttribute('points')?.length ?? 0).toBeGreaterThan(500);
    const zoomGroup = screen.getByRole('group', { name: 'Time-axis zoom' });
    expect(within(zoomGroup).getByRole('button', { name: 'Full' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(zoomGroup).getByRole('button', { name: '0.5 s' }));
    expect(screen.getByTestId('waves-time-plot')).toHaveAttribute('data-zoom-s', '0.5');
    expect(screen.getByTestId('waves-time-plot').getAttribute('aria-label')).toMatch(
      /^Synthetic time-domain signal from 0 to 0\.5 seconds, sampled at 512 hertz\./,
    );
    expect(screen.getByText(/Shown window: 0–0\.5 s\./)).toBeInTheDocument();
    fireEvent.click(within(zoomGroup).getByRole('button', { name: 'Full' }));
    expect(screen.getByTestId('waves-time-plot')).toHaveAttribute('data-zoom-s', '2');

    // Fig. W-02 spectrum: single-sided amplitude spectrum with peak markers, Nyquist, and band shading.
    const spectrum = screen.getByTestId('waves-spectrum-plot');
    expect(spectrum).toHaveAttribute('data-mode', 'amplitude');
    expect(spectrum).toHaveAttribute('data-peak-frequency-hz', '10');
    expect(spectrum.getAttribute('aria-label')).toContain('Single-sided amplitude spectrum in millivolts over 0 to 256 hertz, hann window');
    expect(spectrum.getAttribute('aria-label')).toContain('frequency resolution 0.5 hertz. Dominant peak at 10 hertz (bin centre)');
    expect(spectrum.getAttribute('aria-label')).toContain('3 detected peaks: 6 hertz, 10 hertz, 25 hertz.');
    expect(spectrum.getAttribute('aria-label')).toContain('Nyquist frequency 256 hertz.');
    expect(spectrum.querySelector('polyline')?.getAttribute('points')?.length ?? 0).toBeGreaterThan(500);
    // Toggle to PSD: the same computed PSD array is drawn, clearly labelled in mV²/Hz.
    const quantityGroup = screen.getByRole('group', { name: 'Spectrum quantity' });
    expect(within(quantityGroup).getByRole('button', { name: 'Amplitude (mV)' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(quantityGroup).getByRole('button', { name: 'PSD (mV²/Hz)' }));
    const psdPlot = screen.getByTestId('waves-spectrum-plot');
    expect(psdPlot).toHaveAttribute('data-mode', 'psd');
    expect(psdPlot.getAttribute('aria-label')).toContain('Single-sided power spectral density in millivolts squared per hertz over 0 to 256 hertz');
    expect(within(quantityGroup).getByRole('button', { name: 'PSD (mV²/Hz)' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(quantityGroup).getByRole('button', { name: 'Amplitude (mV)' }));
    expect(screen.getByTestId('waves-spectrum-plot')).toHaveAttribute('data-mode', 'amplitude');

    // Detected peaks list: 6, 10 (dominant), 25 Hz.
    const peaks = screen.getByTestId('waves-peaks');
    const peakItems = within(peaks).getAllByRole('listitem');
    expect(peakItems).toHaveLength(3);
    expect(peakItems[0]).toHaveTextContent(`6 Hz · ${fmt(expected.peaks[0]!.amplitudeMv, 3)} mV`);
    expect(peakItems[1]).toHaveTextContent(`10 Hz · ${fmt(expected.peakAmplitudeMv, 3)} mV · dominant`);
    expect(peakItems[2]).toHaveTextContent(`25 Hz · ${fmt(expected.peaks[2]!.amplitudeMv, 3)} mV`);
    expect(peakItems[0]).not.toHaveTextContent('dominant');

    // Band table: computed power shares sum to 100% including unassigned bins.
    const bandTable = screen.getByTestId('waves-band-table');
    const bandRows = within(bandTable).getAllByRole('row');
    expect(bandRows).toHaveLength(8); // header + 5 bands + unassigned + total
    const alphaBand = expected.bands.find((band) => band.band === 'alpha')!;
    expect(within(bandTable).getByRole('rowheader', { name: 'Alpha' }).closest('tr')).toHaveTextContent(
      `${fmt(alphaBand.relativePower * 100, 1)}%`,
    );
    for (const band of expected.bands) {
      const row = within(bandTable).getByRole('rowheader', { name: band.label }).closest('tr');
      expect(row).toHaveTextContent(`${fmt(band.relativePower * 100, 1)}%`);
      expect(within(bandTable).getByRole('rowheader', { name: band.label })).toBeInTheDocument();
    }
    expect(bandTable).toHaveTextContent('Unassigned · DC–0.5 & ≥100 Hz');
    expect(bandTable).toHaveTextContent('Total · 0–Nyquist');
    expect(bandTable).toHaveTextContent('0–256');
    expect(bandTable).toHaveTextContent('100%');

    // Fig. W-03 spectrogram: jsdom has no canvas context, so the honest fallback reports the computed STFT.
    const spectrogram = await screen.findByTestId('waves-spectrogram-fallback');
    expect(spectrogram.getAttribute('role')).toBe('img');
    expect(spectrogram.getAttribute('aria-label')).toContain('13 frames');
    expect(spectrogram).toHaveTextContent('Spectrogram rendering needs a canvas-capable browser.');
    expect(spectrogram).toHaveTextContent('13 frames × 129 frequency bins (spacing 2 Hz, window 0.5 s, hop 0.125 s)');
    expect(screen.getByText(/Only full frames are used: 13 frames with centres 0\.25–1\.75 s/)).toBeInTheDocument();

    // Reproducibility record side panel.
    expect(screen.getAllByText('waves-synthetic-spectrum · v1.0.0').length).toBeGreaterThan(0);
    expect(screen.getByText('σ 0.15 mV · seed 7 · mulberry32 + Box–Muller (2 draws/sample)')).toBeInTheDocument();
    expect(screen.getByText('Seeded')).toBeInTheDocument();
    expect(screen.getByText('None · generated signal analysed as-is')).toBeInTheDocument();
    expect(screen.getByText('Hann (periodic) · full 1024-sample record · no zero-padding')).toBeInTheDocument();
    expect(screen.getByText('fs 512 Hz · T 2 s · 1024 samples · Δf 0.5 Hz · Nyquist 256 Hz')).toBeInTheDocument();
    expect(screen.getByText(`${wavesModel.references.length} references · ${wavesModel.limitations.length} limitations`)).toBeInTheDocument();
    const seedRow = screen.getByText('Seed field').closest('div') as HTMLElement;
    expect(seedRow).toHaveTextContent('Seed field7');
    expect(screen.getByText(/dt 0\.001953 s \(1\/fs\) · duration 2 s/)).toBeInTheDocument();

    // History entry and stored record.
    let historyEntries = screen.getAllByTestId('history-entry');
    expect(historyEntries).toHaveLength(1);
    expect(historyEntries[0]).toHaveTextContent(`peak 10 Hz · ${fmt(expected.rmsMv, 3)} mV RMS`);
    expect(historyEntries[0]).toHaveTextContent(
      '6 Hz · 0.7 mV · φ 0 rad + 10 Hz · 1 mV · φ 0.4 rad + 25 Hz · 0.4 mV · φ 1.1 rad → no filter · dominant peak 10 Hz',
    );
    expect(historyEntries[0]).toHaveTextContent(`${expected.peaks.length} peaks detected`);
    expect(historyEntries[0]).toHaveTextContent(
      'fs 512 Hz · T 2 s (1024 samples, Δf 0.5 Hz) · Hann window · σ 0.15 mV · seed 7 (mulberry32) · schema v1',
    );
    let stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(1);
    let entry = stored[0]!;
    expect(entry.modelId).toBe('waves-synthetic-spectrum');
    if (entry.modelId !== 'waves-synthetic-spectrum') throw new Error('unexpected entry model');
    expect(entry.record.modelVersion).toBe('1.0.0');
    expect(entry.record.experimentId).toBe('waves-n01-synthetic-spectrum');
    expect(entry.modelId).toBe('waves-synthetic-spectrum');
    expect(entry.record.randomness).toBe('seeded');
    expect(entry.record.seed).toBe(7);
    expect(entry.summary.seedUsed).toBe(7);
    expect(entry.record.initialConditions).toEqual({ startTimeS: 0 });
    expect(entry.record.parameters.frequenciesHz).toEqual([6, 10, 25]);
    expect(entry.record.parameters.noiseLevelMv).toBe(0.15);
    expect(entry.record.parameters.windowFunction).toBe('hann');
    expect(entry.record.results).not.toBeNull();
    expect(entry.record.results?.output).toEqual(entry.summary);
    expect(entry.record.references).toEqual(wavesModel.references);
    expect(entry.record.limitations).toEqual(wavesModel.limitations);
    expect(expectedSummary.peakFrequencyHz).toBe(10);

    // Change the sample rate: sampling summary updates, plots are marked outdated, history is untouched.
    changeSelect('Sample rate', '256');
    expect(screen.getByText('N = 512 samples · Δf = fs / N = 0.5 Hz · Nyquist = 128 Hz')).toBeInTheDocument();
    expect(screen.getByText(/Outdated plots: these figures were computed with the previous configuration \(fs\s*512 Hz, Hann window\)/)).toBeInTheDocument();
    expect(screen.getByText(/Outdated result: these numbers, peaks, band powers, and plots were computed with the/)).toBeInTheDocument();
    expect(screen.getByText('Previous signal analysis', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText(/Configuration changed\. The displayed signal and analysis belong to the previous configuration/)).toBeInTheDocument();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(1);
    // The displayed spectrum still belongs to the previous 512 Hz run.
    expect(screen.getByTestId('waves-spectrum-plot').getAttribute('aria-label')).toContain('over 0 to 256 hertz');

    // Run at 256 Hz: correct new Δf, Nyquist, sample count, bins, and peaks.
    const expected256 = runWavesSimulation(defaultParams({ sampleRateHz: 256 })).data;
    expect(expected256.sampleCount).toBe(512);
    expect(expected256.frequencyResolutionHz).toBe(0.5);
    expect(expected256.nyquistHz).toBe(128);
    expect(expected256.peakFrequencyHz).toBe(10);
    expect(expected256.spectrogram.frameCount).toBe(13);
    expect(expected256.spectrogram.frequenciesHz).toHaveLength(65);
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    const metrics256 = screen.getByTestId('waves-metrics');
    details = screen.getByText('Δf / Nyquist').closest('dl') as HTMLElement;
    expect(details).toHaveTextContent('Samples512 · fs 256 Hz · 2 s');
    expect(details).toHaveTextContent('Δf / Nyquist0.5 Hz / 128 Hz');
    expect(details).toHaveTextContent('Spectrogram13 frames · Δf 2 Hz');
    expect(metrics256).toHaveTextContent('Dominant peak10Hz');
    expect(
      screen.getByText(`Synthetic signal generated: 512 samples at 256 Hz over 2 s. Dominant peak 10 Hz (${fmt(expected256.peakAmplitudeMv, 3)} mV); 3 peaks detected.`),
    ).toBeInTheDocument();
    const spectrum256 = screen.getByTestId('waves-spectrum-plot');
    expect(spectrum256.getAttribute('aria-label')).toContain('over 0 to 128 hertz');
    expect(spectrum256.getAttribute('aria-label')).toContain('Nyquist frequency 128 hertz.');
    const fallback256 = await screen.findByTestId('waves-spectrogram-fallback');
    expect(fallback256).toHaveTextContent('13 frames × 65 frequency bins');
    historyEntries = screen.getAllByTestId('history-entry');
    expect(historyEntries).toHaveLength(2);
    expect(historyEntries[0]).toHaveTextContent('fs 256 Hz · T 2 s (512 samples, Δf 0.5 Hz)');
    expect(historyEntries[1]).toHaveTextContent('fs 512 Hz · T 2 s (1024 samples, Δf 0.5 Hz)');

    // Restore defaults then change a component: the live spectrum updates after Run.
    clickButton('Restore defaults');
    expect(select('Sample rate').value).toBe('512');
    expect(spinbutton('Component 2 frequency').value).toBe('10');
    changeNumber('Component 2 frequency', '20');
    const expected20 = runWavesSimulation(defaultParams({ frequenciesHz: [6, 20, 25] })).data;
    expect(expected20.peakFrequencyHz).toBe(20);
    expect(expected20.peaks.map((peak) => peak.frequencyHz)).toEqual([6, 20, 25]);
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(screen.getByTestId('waves-metrics')).toHaveTextContent('Dominant peak20Hz');
    const spectrum20 = screen.getByTestId('waves-spectrum-plot');
    expect(spectrum20).toHaveAttribute('data-peak-frequency-hz', '20');
    expect(spectrum20.getAttribute('aria-label')).toContain('3 detected peaks: 6 hertz, 20 hertz, 25 hertz.');
    const peakItems20 = within(screen.getByTestId('waves-peaks')).getAllByRole('listitem');
    expect(peakItems20[1]).toHaveTextContent('20 Hz');
    expect(within(screen.getByTestId('waves-peaks')).queryByText(/10 Hz/)).toBeNull();
    historyEntries = screen.getAllByTestId('history-entry');
    expect(historyEntries).toHaveLength(3);
    expect(historyEntries[0]).toHaveTextContent(/6 Hz · 0\.7 mV · φ 0 rad \+ 20 Hz · 1 mV · φ 0\.4 rad \+ 25 Hz · 0\.4 mV · φ 1\.1 rad/);
    stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(3);

    // Reopen the oldest run (default config at 512 Hz): controls and seeded results are reconstructed.
    fireEvent.click(within(historyEntries[2]!).getByRole('button', { name: /^Reopen run/ }));
    expect(select('Sample rate').value).toBe('512');
    expect(spinbutton('Component 2 frequency').value).toBe('10');
    expect(spinbutton('Noise level σ').value).toBe('0.15');
    expect(spinbutton('Noise seed').value).toBe('7');
    expect(screen.getByText('Reopened signal analysis', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('Reopened · matches record')).toBeInTheDocument();
    expect(screen.getByText(/recomputation with seed 7 matches the stored record\./)).toBeInTheDocument();
    expect(screen.getByTestId('waves-metrics')).toHaveTextContent('Dominant peak10Hz');
    expect(screen.getByTestId('waves-spectrum-plot')).toHaveAttribute('data-peak-frequency-hz', '10');
    expect(screen.getAllByTestId('history-entry')).toHaveLength(3);
    expect(screen.getByText('Recomputed from stored record')).toBeInTheDocument();
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(3);
    // Stored record for the reopened default run still matches the original engine output.
    entry = useExperimentHistoryStore.getState().entries[2]!;
    expect(entry.modelId).toBe('waves-synthetic-spectrum');
    if (entry.modelId !== 'waves-synthetic-spectrum') throw new Error('unexpected entry model');
    expect(entry.record.parameters.sampleRateHz).toBe(512);
    expect(entry.summary.peakFrequencyHz).toBe(10);
    expect(entry.summary.rmsMv).toBeCloseTo(expected.rmsMv, 9);
    expect(entry.record.results).not.toBeNull();
    expect(entry.record.results?.output).toEqual(entry.summary);
  });

  it('blocks invalid configurations and keeps the sampling summary honest when the sample rate changes', async () => {
    await openWaves();
    const run = () => screen.getByRole('button', { name: 'Run' });

    // A component at or above Nyquist is rejected at 512 Hz (Nyquist 256 Hz) and accepted at 1024 Hz.
    changeNumber('Component 1 frequency', '300');
    expect(
      screen.getByText(
        'Component 1 frequency must be below the Nyquist frequency (256 Hz). Lower the frequency or raise the sample rate.',
      ),
    ).toBeInTheDocument();
    expect(spinbutton('Component 1 frequency')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('1 configuration issue must be fixed before a run.')).toBeInTheDocument();
    expect(run()).toBeDisabled();
    changeSelect('Sample rate', '1024');
    expect(
      screen.queryByText(/Component 1 frequency must be below the Nyquist frequency/),
    ).toBeNull();
    expect(spinbutton('Component 1 frequency')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByText('N = 2048 samples · Δf = fs / N = 0.5 Hz · Nyquist = 512 Hz')).toBeInTheDocument();
    expect(run()).toBeEnabled();
    clickButton('Restore defaults');
    expect(spinbutton('Component 1 frequency').value).toBe('6');
    expect(select('Sample rate').value).toBe('512');

    // Zero amplitude is rejected.
    changeNumber('Component 1 amplitude', '0');
    expect(screen.getByText('Component 1 amplitude must be greater than 0 mV.')).toBeInTheDocument();
    expect(run()).toBeDisabled();
    clickButton('Restore defaults');
    expect(run()).toBeEnabled();

    // Above Nyquist at the current sample rate is rejected.
    changeNumber('Component 2 frequency', '256');
    expect(
      screen.getByText(
        'Component 2 frequency must be below the Nyquist frequency (256 Hz). Lower the frequency or raise the sample rate.',
      ),
    ).toBeInTheDocument();
    expect(run()).toBeDisabled();
    clickButton('Restore defaults');

    // Empty (non-finite) component input is rejected.
    fireEvent.change(spinbutton('Component 1 frequency'), { target: { value: '' } });
    expect(screen.getByText('Component frequencies must be a list of finite numbers in Hz.')).toBeInTheDocument();
    expect(run()).toBeDisabled();
    clickButton('Restore defaults');
    expect(run()).toBeEnabled();

    // Noise level and seed are validated.
    changeNumber('Noise level σ', '11');
    expect(screen.getByText('Noise level must lie between 0 and 10 mV.')).toBeInTheDocument();
    expect(run()).toBeDisabled();
    clickButton('Restore defaults');
    changeNumber('Noise seed', '2.5');
    expect(screen.getByText('Noise seed must be an integer between 0 and 4294967295.')).toBeInTheDocument();
    expect(run()).toBeDisabled();
    clickButton('Restore defaults');

    // Filter cutoffs: cutoffs appear only when a filter is active, and invalid bands block Run.
    expect(screen.queryByRole('spinbutton', { name: 'Lower cutoff' })).toBeNull();
    clickButton('Band-pass');
    expect(screen.getByRole('button', { name: 'Band-pass' })).toHaveAttribute('aria-pressed', 'true');
    expect(spinbutton('Lower cutoff').value).toBe('8');
    expect(spinbutton('Upper cutoff').value).toBe('13');
    changeNumber('Upper cutoff', '8');
    expect(screen.getByText('Upper cutoff must be greater than the lower cutoff.')).toBeInTheDocument();
    expect(run()).toBeDisabled();
    changeNumber('Upper cutoff', '9');
    expect(
      screen.getByText('Filter band must be at least 2 Hz wide because each edge has a 1 Hz raised-cosine transition.'),
    ).toBeInTheDocument();
    expect(run()).toBeDisabled();
    changeNumber('Upper cutoff', '256');
    expect(screen.getByText('Upper cutoff must be below the Nyquist frequency (256 Hz).')).toBeInTheDocument();
    expect(run()).toBeDisabled();
    changeNumber('Lower cutoff', '10');
    changeNumber('Upper cutoff', '13');
    expect(run()).toBeEnabled();
    clickButton('Band-stop');
    expect(screen.getByRole('button', { name: 'Band-stop' })).toHaveAttribute('aria-pressed', 'true');
    expect(run()).toBeEnabled();
    clickButton('None');
    expect(screen.queryByRole('spinbutton', { name: 'Lower cutoff' })).toBeNull();
    expect(run()).toBeEnabled();

    // Component count: add a fourth, then the Add control disables at the maximum; removing restores three.
    clickButton('Add sinusoidal component');
    expect(screen.getByText('Sinusoidal components · 4 of 4')).toBeInTheDocument();
    expect(spinbutton('Component 4 frequency').value).toBe('15');
    expect(spinbutton('Component 4 amplitude').value).toBe('0.3');
    expect(screen.getByRole('button', { name: 'Add sinusoidal component' })).toBeDisabled();
    clickButton('Remove component 4');
    expect(screen.getByText('Sinusoidal components · 3 of 4')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add sinusoidal component' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Remove component 1' })).toBeEnabled();

    // Restore defaults returns every control to the documented starting point; nothing was recorded.
    clickButton('Restore defaults');
    expect(select('Sample rate').value).toBe('512');
    expect(select('Duration').value).toBe('2');
    expect(spinbutton('Component 1 frequency').value).toBe('6');
    expect(spinbutton('Component 2 frequency').value).toBe('10');
    expect(spinbutton('Component 3 frequency').value).toBe('25');
    expect(spinbutton('Noise level σ').value).toBe('0.15');
    expect(spinbutton('Noise seed').value).toBe('7');
    expect(screen.getByRole('button', { name: 'Hann' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'None' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Defaults restored: three sinusoids at 6, 10, and 25 Hz with seeded noise.')).toBeInTheDocument();
    expect(screen.queryByText(/configuration issue/)).toBeNull();
    expect(screen.getByTestId('waves-empty-state')).toBeInTheDocument();
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);
    expect(run()).toBeEnabled();
  });

  it('filters the analysed signal, changes windows, handles σ = 0 deterministically, and reopens seeded runs', async () => {
    await openWaves();
    const user = () => screen.getByRole('button', { name: 'Run' });

    // Band-pass 8–13 Hz on the default mixture removes the 6 Hz and 25 Hz components from the analysis.
    clickButton('Band-pass');
    const bandpassParams = defaultParams({ filterMode: 'bandpass', filterLowHz: 8, filterHighHz: 13 });
    const bandpassResult = runWavesSimulation(bandpassParams);
    const bandpass = bandpassResult.data;
    expect(bandpass.filtered).toBe(true);
    expect(bandpass.filter).toMatchObject({ mode: 'bandpass', lowHz: 8, highHz: 13 });
    expect(bandpass.peakFrequencyHz).toBe(10);
    expect(bandpass.peaks.map((peak) => peak.frequencyHz)).toEqual([10]);
    expect(bandpass.bands.find((band) => band.band === 'alpha')!.relativePower).toBeGreaterThan(0.95);
    const unfiltered = runWavesSimulation(defaultParams()).data;
    expect(bandpass.rmsMv).toBeLessThan(unfiltered.rmsMv);

    fireEvent.click(user());
    const metrics = await screen.findByTestId('waves-metrics');
    const details = screen.getByText('Δf / Nyquist').closest('dl') as HTMLElement;
    expect(details).toHaveTextContent('FilterBand-pass 8–13 Hz · zero-phase');
    expect(metrics).toHaveTextContent('Dominant peak10Hz');
    expect(metrics).toHaveTextContent(`RMS amplitude${fmt(bandpass.rmsMv, 3)}mV`);
    expect(details).toHaveTextContent(`Peaks detected${bandpass.peaks.length}`);

    const timePlot = screen.getByTestId('waves-time-plot');
    expect(timePlot.getAttribute('aria-label')).toContain('Analysed signal after filtering amplitude ranges from');
    expect(timePlot.getAttribute('aria-label')).toContain(
      'The faint trace is the raw generated signal; the strong trace is the analysed signal after the band-pass filter (8 to 13 hertz).',
    );
    expect(timePlot.querySelectorAll('polyline')).toHaveLength(2);
    const spectrum = screen.getByTestId('waves-spectrum-plot');
    expect(spectrum.getAttribute('aria-label')).toContain('1 detected peak: 10 hertz.');
    const peakItems = within(screen.getByTestId('waves-peaks')).getAllByRole('listitem');
    expect(peakItems).toHaveLength(1);
    expect(peakItems[0]).toHaveTextContent('10 Hz');
    expect(peakItems[0]).toHaveTextContent('dominant');
    expect(within(screen.getByTestId('waves-band-table')).getByRole('rowheader', { name: 'Alpha' }).closest('tr')).toHaveTextContent(
      `${fmt(bandpass.bands.find((band) => band.band === 'alpha')!.relativePower * 100, 1)}%`,
    );
    expect(screen.getByText('Band-pass 8–13 Hz · zero-phase raised-cosine edges (1 Hz half-width) · circular')).toBeInTheDocument();
    expect(screen.getByText(/band-pass 8–13 Hz · dominant peak 10 Hz at .* mV · 1 peak detected/)).toBeInTheDocument();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(1);

    // Change to a band-stop over the alpha band: the 6 Hz component now dominates and alpha power drops.
    clickButton('Band-stop');
    const bandstopParams = defaultParams({ filterMode: 'bandstop', filterLowHz: 8, filterHighHz: 13 });
    const bandstop = runWavesSimulation(bandstopParams).data;
    expect(bandstop.peakFrequencyHz).toBe(6);
    expect(bandstop.bands.find((band) => band.band === 'alpha')!.relativePower).toBeLessThan(0.05);
    expect(bandstop.peaks.map((peak) => peak.frequencyHz)).toEqual([6, 25]);
    fireEvent.click(user());
    expect(screen.getByText('Δf / Nyquist').closest('dl')).toHaveTextContent('FilterBand-stop 8–13 Hz · zero-phase');
    expect(screen.getByTestId('waves-metrics')).toHaveTextContent('Dominant peak6Hz');
    expect(screen.getByTestId('waves-spectrum-plot').getAttribute('aria-label')).toContain('2 detected peaks: 6 hertz, 25 hertz.');
    expect(screen.getByText('Band-stop 8–13 Hz · zero-phase raised-cosine edges (1 Hz half-width) · circular')).toBeInTheDocument();
    expect(screen.getByText(/band-stop 8–13 Hz · dominant peak 6 Hz/)).toBeInTheDocument();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(2);

    // Restore defaults, switch to the rectangular window, and remove noise: seeded noise is replaced by deterministic mean-zero analysis.
    clickButton('Restore defaults');
    clickButton('Rect');
    expect(screen.getByRole('button', { name: 'Rect' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Rectangular window \(periodic\), applied to all 1024 samples/)).toBeInTheDocument();
    changeNumber('Noise level σ', '0');
    expect(screen.getByText('Deterministic · σ = 0')).toBeInTheDocument();
    const deterministicParams = defaultParams({ windowFunction: 'rectangular', noiseLevelMv: 0 });
    const deterministicResult = runWavesSimulation(deterministicParams);
    const deterministic = deterministicResult.data;
    expect(deterministic.randomness).toBe('none');
    expect(deterministic.seedUsed).toBeNull();
    expect(deterministic.windowFunction).toBe('rectangular');
    expect(deterministic.windowCoherentGain).toBe(1);
    // Pure sinusoids at bin centres: amplitude peak is exactly 1 mV at 10 Hz, and 6/25 Hz are exact too.
    expect(deterministic.peakFrequencyHz).toBe(10);
    expect(deterministic.peakAmplitudeMv).toBeCloseTo(1, 9);
    expect(deterministic.peaks.map((peak) => peak.frequencyHz)).toEqual([6, 10, 25]);
    expect(deterministic.peaks[0]!.amplitudeMv).toBeCloseTo(0.7, 9);
    expect(deterministic.peaks[2]!.amplitudeMv).toBeCloseTo(0.4, 9);
    expect(deterministic.meanMv).toBeCloseTo(0, 9);

    fireEvent.click(user());
    const detMetrics = screen.getByTestId('waves-metrics');
    const detDetails = screen.getByText('Δf / Nyquist').closest('dl') as HTMLElement;
    expect(detDetails).toHaveTextContent('WindowRectangular · CG 1');
    expect(detDetails).toHaveTextContent('NoiseNone (σ = 0) · deterministic, seed unused');
    expect(detMetrics).toHaveTextContent('Dominant peak10Hz');
    expect(detDetails).toHaveTextContent(`Mean${fmt(deterministic.meanMv, 4)} mV`);
    expect(detMetrics).toHaveTextContent('Peak amplitude1mV');
    expect(screen.getByText('σ 0 · deterministic · no random numbers drawn')).toBeInTheDocument();
    expect(screen.getByText('Deterministic')).toBeInTheDocument();
    const seedRow = screen.getByText('Seed field').closest('div') as HTMLElement;
    expect(seedRow).toHaveTextContent('Seed field0');
    expect(screen.getByText('Rectangular (periodic) · full 1024-sample record · no zero-padding')).toBeInTheDocument();
    let historyEntries = screen.getAllByTestId('history-entry');
    expect(historyEntries).toHaveLength(3);
    expect(historyEntries[0]).toHaveTextContent('Rectangular window · σ 0 mV · deterministic, seed unused · schema v1');
    let stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(3);
    let detEntry = stored[0]!;
    expect(detEntry.modelId).toBe('waves-synthetic-spectrum');
    if (detEntry.modelId !== 'waves-synthetic-spectrum') throw new Error('unexpected entry model');
    expect(detEntry.record.randomness).toBe('deterministic');
    expect(detEntry.record.seed).toBe(0);
    expect(detEntry.summary.randomness).toBe('none');
    expect(detEntry.summary.seedUsed).toBeNull();
    expect(detEntry.record.parameters.noiseLevelMv).toBe(0);
    expect(detEntry.record.parameters.windowFunction).toBe('rectangular');
    expect(detEntry.summary.peakAmplitudeMv).toBeCloseTo(1, 9);
    expect(detEntry.summary.meanMv).toBeCloseTo(0, 9);

    // Reopen the deterministic run (newest): recomputation matches without a seed.
    fireEvent.click(within(historyEntries[0]!).getByRole('button', { name: /^Reopen run/ }));
    expect(screen.getByText('Reopened · matches record')).toBeInTheDocument();
    expect(screen.getByText(/recomputation matches the stored record\./)).toBeInTheDocument();
    expect(spinbutton('Noise level σ').value).toBe('0');
    expect(screen.getByRole('button', { name: 'Rect' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'None' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Δf / Nyquist').closest('dl')).toHaveTextContent('NoiseNone (σ = 0) · deterministic, seed unused');
    expect(screen.getAllByTestId('history-entry')).toHaveLength(3);

    // Reopen the older seeded band-stop run: window, filter, noise, seed, and results are restored identically.
    historyEntries = screen.getAllByTestId('history-entry');
    expect(historyEntries).toHaveLength(3);
    fireEvent.click(within(historyEntries[1]!).getByRole('button', { name: /^Reopen run/ }));
    expect(spinbutton('Noise level σ').value).toBe('0.15');
    expect(spinbutton('Noise seed').value).toBe('7');
    expect(screen.getByRole('button', { name: 'Hann' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Band-stop' })).toHaveAttribute('aria-pressed', 'true');
    expect(spinbutton('Lower cutoff').value).toBe('8');
    expect(spinbutton('Upper cutoff').value).toBe('13');
    expect(screen.getByText(/recomputation with seed 7 matches the stored record\./)).toBeInTheDocument();
    const bandstopDetails = screen.getByText('Δf / Nyquist').closest('dl') as HTMLElement;
    expect(bandstopDetails).toHaveTextContent('FilterBand-stop 8–13 Hz · zero-phase');
    expect(screen.getByTestId('waves-metrics')).toHaveTextContent('Dominant peak6Hz');
    expect(screen.getByTestId('waves-metrics')).toHaveTextContent(`RMS amplitude${fmt(bandstop.rmsMv, 3)}mV`);
    expect(bandstopDetails).toHaveTextContent(`Mean${fmt(bandstop.meanMv, 4)} mV`);
    expect(screen.getByTestId('waves-spectrum-plot').getAttribute('aria-label')).toContain(
      `Dominant peak at 6 hertz (bin centre), ${fmt(bandstop.peakAmplitudeMv, 3)} millivolts.`,
    );
    expect(screen.getByText('Band-stop 8–13 Hz · zero-phase raised-cosine edges (1 Hz half-width) · circular')).toBeInTheDocument();
    expect(screen.getAllByTestId('history-entry')).toHaveLength(3);

    // Reset clears the on-screen analysis but preserves controls and history.
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByTestId('waves-empty-state')).toBeInTheDocument();
    expect(screen.getByText(/Signal and analysis cleared\. Configuration is unchanged/)).toBeInTheDocument();
    expect(select('Sample rate').value).toBe('512');
    expect(spinbutton('Noise seed').value).toBe('7');
    expect(screen.getAllByTestId('history-entry')).toHaveLength(3);

    // Reopening the seeded band-pass run after reset restores its filter, seed, and computed values.
    historyEntries = screen.getAllByTestId('history-entry');
    fireEvent.click(within(historyEntries[2]!).getByRole('button', { name: /^Reopen run/ }));
    expect(screen.getByText('Reopened signal analysis', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText(/recomputation with seed 7 matches the stored record\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Band-pass' })).toHaveAttribute('aria-pressed', 'true');
    expect(spinbutton('Lower cutoff').value).toBe('8');
    expect(spinbutton('Upper cutoff').value).toBe('13');
    expect(screen.getByText(/σ 0\.15 mV · seed 7 · mulberry32 \+ Box–Muller/)).toBeInTheDocument();
    expect(screen.getByTestId('waves-metrics')).toHaveTextContent(`RMS amplitude${fmt(bandpass.rmsMv, 3)}mV`);
    expect(screen.getByText('Δf / Nyquist').closest('dl')).toHaveTextContent(`Mean${fmt(bandpass.meanMv, 4)} mV`);
    expect(screen.getByText('Δf / Nyquist').closest('dl')).toHaveTextContent('FilterBand-pass 8–13 Hz · zero-phase');
    expect(screen.getByTestId('waves-spectrum-plot').getAttribute('data-peak-frequency-hz')).toBe('10');
    expect(screen.getAllByTestId('history-entry')).toHaveLength(3);
    stored = useExperimentHistoryStore.getState().entries;
    expect(stored).toHaveLength(3);
    detEntry = stored[2]!;
    expect(detEntry.modelId).toBe('waves-synthetic-spectrum');
    if (detEntry.modelId !== 'waves-synthetic-spectrum') throw new Error('unexpected entry model');
    expect(detEntry.record.randomness).toBe('seeded');
    expect(detEntry.record.seed).toBe(7);
    expect(detEntry.summary.rmsMv).toBeCloseTo(bandpass.rmsMv, 9);
    expect(detEntry.summary.peakFrequencyHz).toBe(10);
    // The persistent synthetic label remains visible through every state.
    expect(label().textContent).toBe('Synthetic signal · Educational model · Not clinical EEG');
  });
});
