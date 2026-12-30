import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SignalLab } from '@/laboratories/waves/SignalLab';
import { defaultSignalLabConfig } from '@/engine/signals/waves/signalLab';
import { exportSignalLabJson } from '@/engine/signals/waves/signalLabExport';
import { useResearchPackageStore } from '@/stores/researchPackageStore';

function renderSignalLab() {
  return render(<SignalLab />);
}

function select(name: string): HTMLSelectElement {
  return screen.getByRole('combobox', { name }) as HTMLSelectElement;
}

function spinbutton(name: string): HTMLInputElement {
  return screen.getByRole('spinbutton', { name }) as HTMLInputElement;
}

describe('Signal Lab integration', () => {
  it('shows an honest empty state, runs a two-channel analysis, and exposes computed plots and tables', async () => {
    renderSignalLab();
    expect(screen.getByRole('heading', { level: 2, name: 'Multi-channel synthetic signal analysis' })).toBeInTheDocument();
    expect(screen.getByTestId('signal-lab-synthetic-label')).toHaveTextContent(
      'Synthetic signal · Educational model · Not clinical EEG',
    );
    const empty = screen.getByTestId('signal-lab-empty');
    expect(empty).toHaveTextContent('No computed signal analysis yet');
    expect(empty).toHaveTextContent('No waveform, spectrum, or spectrogram is shown before a run.');
    expect(screen.queryByTestId('signal-lab-waveform-plot')).toBeNull();
    expect(screen.queryByTestId('signal-lab-spectrum-plot')).toBeNull();
    expect(screen.queryByTestId('signal-lab-event-plot')).toBeNull();
    expect(select('Sample rate').value).toBe('512');
    expect(select('Duration').value).toBe('2');
    expect(select('Analysis window').value).toBe('hann');
    expect(select('Filter mode').value).toBe('none');
    expect(screen.getByTestId('signal-lab-sampling-summary')).toHaveTextContent('N = 1024 samples · fs = 512 Hz');
    expect(screen.getByRole('button', { name: 'Run analysis' })).toBeEnabled();
    expect(screen.queryByText(/configuration issues? must be fixed/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Run analysis' }));
    const results = await screen.findByTestId('signal-lab-results');
    expect(screen.getByTestId('signal-lab-synthetic-label')).toHaveTextContent(
      'Synthetic signal · Educational model · Not clinical EEG',
    );
    expect(screen.getByTestId('signal-lab-status')).toHaveTextContent(
      'Analysis complete: 2 synthetic channels · 1024 samples at 512 Hz over 2 s',
    );
    expect(screen.queryByTestId('signal-lab-empty')).toBeNull();
    expect(within(results).getByText('Analysis summary')).toBeInTheDocument();

    // Multi-channel waveform contains one polyline per visible channel.
    const waveform = screen.getByTestId('signal-lab-waveform-plot');
    expect(waveform).toHaveAttribute('role', 'img');
    expect(waveform.getAttribute('aria-label')).toMatch(
      /^Synthetic multi-channel waveform from 0 to 2 seconds, sampled at 512 hertz\. 2 plotted series:/,
    );
    expect(screen.getByTestId('signal-lab-wave-channel-1')).toBeInTheDocument();
    expect(screen.getByTestId('signal-lab-wave-channel-2')).toBeInTheDocument();
    expect(screen.queryByTestId('signal-lab-wave-mix')).toBeNull();

    // Spectrum defaults to amplitude and switches to PSD without recomputing.
    const spectrum = screen.getByTestId('signal-lab-spectrum-plot');
    expect(spectrum).toHaveAttribute('data-mode', 'amplitude');
    expect(spectrum.getAttribute('aria-label')).toContain('single-sided amplitude spectrum in millivolts');
    expect(spectrum.getAttribute('aria-label')).toContain('Nyquist frequency 256 hertz');
    expect(spectrum.getAttribute('aria-label')).toContain('Channel 2 · alpha + beta, dominant bin 22 hertz');
    const quantityGroup = screen.getByRole('group', { name: 'Spectrum quantity' });
    fireEvent.click(within(quantityGroup).getByRole('button', { name: 'PSD (mV²/Hz)' }));
    expect(screen.getByTestId('signal-lab-spectrum-plot')).toHaveAttribute('data-mode', 'psd');
    fireEvent.click(within(quantityGroup).getByRole('button', { name: 'Amplitude (mV)' }));

    // Comparison, channel, band, decomposition, and noise tables come from computed results.
    const comparisonTable = screen.getByTestId('signal-lab-comparison-table');
    expect(within(comparisonTable).getAllByRole('row')).toHaveLength(2);
    expect(comparisonTable).toHaveTextContent('Channel 1 · theta + alpha ↔ Channel 2 · alpha + beta');
    const channelTable = screen.getByTestId('signal-lab-channel-table');
    expect(channelTable).toHaveTextContent('Channel 1 · theta + alpha');
    expect(channelTable).toHaveTextContent('Channel 2 · alpha + beta');
    expect(channelTable).toHaveTextContent('Weighted mix');
    expect(channelTable).toHaveTextContent('σ 0.1 mV · seed 7 (mulberry32)');
    const bandTable = screen.getByTestId('signal-lab-band-table');
    expect(within(bandTable).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'Channel 1 · theta + alpha',
      'Channel 2 · alpha + beta',
      'Weighted mix',
    ]);
    expect(bandTable).toHaveTextContent('Unassigned');

    const decompositionTable = screen.getByTestId('signal-lab-decomposition-table');
    expect(decompositionTable).toHaveTextContent('10');
    expect(decompositionTable).toHaveTextContent('Alpha');
    expect(decompositionTable).toHaveTextContent('6');
    expect(within(decompositionTable).getAllByRole('row')).toHaveLength(3); // header + 2 peaks

    // Filter comparison plot shows original and analysed traces; no filter means they coincide.
    expect(screen.getByTestId('signal-lab-filter-plot')).toHaveAttribute('data-filter-active', 'false');
    expect(screen.getByTestId('signal-lab-filter-raw')).toBeInTheDocument();
    expect(screen.getByTestId('signal-lab-filter-analysed')).toBeInTheDocument();

    // Noise experiment has one row per configured level plus its header.
    const noiseTable = screen.getByTestId('signal-lab-noise-table');
    expect(within(noiseTable).getAllByRole('row')).toHaveLength(1 + 5);
    expect(within(noiseTable).getAllByRole('row')[1]).toHaveTextContent('040— (no error)');
    expect(noiseTable).toHaveTextContent('— (no error)');

    // Spectrogram comparison renders the honest canvas fallback in jsdom.
    expect(await screen.findByTestId('signal-lab-spectrogram-channel-1')).toBeInTheDocument();
    expect(await screen.findByTestId('signal-lab-spectrogram-channel-2')).toBeInTheDocument();
    expect(screen.getAllByTestId('waves-spectrogram-fallback')).toHaveLength(2);

    // Synthetic event-related demonstration, clearly labelled as not a real ERP.
    const eventPlot = screen.getByTestId('signal-lab-event-plot');
    expect(eventPlot).toHaveAttribute('role', 'img');
    expect(eventPlot.getAttribute('aria-label')).toContain('Synthetic event-related demonstration, not a real ERP.');
    expect(eventPlot.getAttribute('aria-label')).toContain('20 seeded noise trials are averaged');
    expect(screen.getByTestId('signal-lab-event-single')).toBeInTheDocument();
    expect(screen.getByTestId('signal-lab-event-average')).toBeInTheDocument();
    expect(screen.getByTestId('signal-lab-event-response-window')).toBeInTheDocument();
    expect(screen.getAllByText('Synthetic · not a real ERP').length).toBeGreaterThan(0);
    expect(within(results).getByText('Scientific scope')).toBeInTheDocument();
    expect(results).toHaveTextContent('not real event-related potentials');
  });

  it('controls channel visibility and mix display on plots and zooms the time window', async () => {
    renderSignalLab();
    fireEvent.click(screen.getByRole('button', { name: 'Run analysis' }));
    await screen.findByTestId('signal-lab-results');

    fireEvent.click(screen.getByRole('checkbox', { name: /Show Channel 2 · alpha \+ beta on plots/ }));
    expect(screen.getByTestId('signal-lab-wave-channel-1')).toBeInTheDocument();
    expect(screen.queryByTestId('signal-lab-wave-channel-2')).toBeNull();
    expect(screen.getByTestId('signal-lab-waveform-plot').getAttribute('aria-label')).toContain('1 plotted series');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Show weighted mix on plots' }));
    expect(screen.getByTestId('signal-lab-wave-mix')).toBeInTheDocument();
    expect(screen.getByTestId('signal-lab-spectrum-mix')).toBeInTheDocument();
    expect(await screen.findByTestId('signal-lab-spectrogram-mix')).toBeInTheDocument();

    const zoomGroup = screen.getByRole('group', { name: 'Time-axis zoom' });
    expect(within(zoomGroup).getByRole('button', { name: 'Full' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(zoomGroup).getByRole('button', { name: '0.5 s' }));
    expect(screen.getByTestId('signal-lab-waveform-plot')).toHaveAttribute('data-zoom-s', '0.5');
    expect(screen.getByTestId('signal-lab-waveform-plot').getAttribute('aria-label')).toContain('from 0 to 0.5 seconds');
    fireEvent.click(within(zoomGroup).getByRole('button', { name: 'Full' }));
    expect(screen.getByTestId('signal-lab-waveform-plot')).toHaveAttribute('data-zoom-s', '2');

    // Hide every channel and mix: the plot must say so instead of drawing stale data.
    fireEvent.click(screen.getByRole('checkbox', { name: /Show Channel 1 · theta \+ alpha on plots/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show weighted mix on plots' }));
    expect(screen.queryByTestId('signal-lab-waveform-plot')).toBeNull();
    expect(screen.getAllByText(/No channels are selected for display/)).toHaveLength(2);
    expect(screen.queryByTestId('signal-lab-spectrum-plot')).toBeNull();
  });

  it('re-runs after a band-pass filter, shows filtered vs original, and marks old results outdated on config changes', async () => {
    renderSignalLab();
    fireEvent.click(screen.getByRole('button', { name: 'Run analysis' }));
    await screen.findByTestId('signal-lab-results');

    fireEvent.change(select('Filter mode'), { target: { value: 'bandpass' } });
    expect(spinbutton('Lower cutoff').value).toBe('8');
    expect(spinbutton('Upper cutoff').value).toBe('13');
    expect(screen.getAllByText('Outdated').length).toBeGreaterThan(0);
    expect(screen.getByTestId('signal-lab-status')).toHaveTextContent(
      'Configuration changed. The displayed analysis belongs to the previous configuration and is marked outdated.',
    );
    // Old analysis still belongs to the unfiltered run until Run is pressed.
    expect(screen.getByTestId('signal-lab-filter-plot')).toHaveAttribute('data-filter-active', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Run analysis' }));
    const results = await screen.findByTestId('signal-lab-results');
    expect(results).toHaveTextContent('Band-pass 8–13 Hz · zero-phase');
    expect(screen.getByTestId('signal-lab-filter-plot')).toHaveAttribute('data-filter-active', 'true');
    expect(screen.getByTestId('signal-lab-filter-plot').getAttribute('aria-label')).toContain(
      'Band-pass zero-phase filter, 8 to 13 hertz with 1 hertz raised-cosine edges',
    );
    // Channel 1 after band-pass 8-13 Hz contains only its 10 Hz component; 6 Hz is removed.
    expect(screen.getByTestId('signal-lab-decomposition-table')).toHaveTextContent('10');
    expect(screen.getByTestId('signal-lab-decomposition-table')).not.toHaveTextContent('Theta');
    expect(screen.queryByText('Outdated')).toBeNull();

    // Filter comparison target can switch to Channel 2.
    fireEvent.change(select('Filter comparison target'), { target: { value: 'channel-2' } });
    expect(screen.getByTestId('signal-lab-filter-plot').getAttribute('aria-label')).toContain(
      'Channel 2 · alpha + beta',
    );

    // Changing the window marks the result outdated again.
    fireEvent.change(select('Analysis window'), { target: { value: 'rectangular' } });
    expect(screen.getAllByText('Outdated').length).toBeGreaterThan(0);
    expect(screen.getByTestId('signal-lab-status')).toHaveTextContent('marked outdated');
  });

  it('blocks invalid configurations with specific errors and allows adding and removing channels', async () => {
    renderSignalLab();
    const run = () => screen.getByRole('button', { name: 'Run analysis' });

    fireEvent.change(spinbutton('Channel 1 component 1 frequency'), { target: { value: '300' } });
    expect(screen.getByTestId('signal-lab-errors')).toHaveTextContent(
      'Channel 1 component 1 frequency must be below the Nyquist frequency (256 Hz).',
    );
    expect(spinbutton('Channel 1 component 1 frequency')).toHaveAttribute('aria-invalid', 'true');
    expect(run()).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));
    expect(spinbutton('Channel 1 component 1 frequency').value).toBe('6');
    expect(run()).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Add channel' }));
    expect(screen.getByRole('heading', { name: '2 · Synthetic channels (3 of 4)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Channel 3' })).toBeEnabled();
    fireEvent.click(run());
    await screen.findByTestId('signal-lab-results');
    expect(screen.getByTestId('signal-lab-status')).toHaveTextContent('Analysis complete: 3 synthetic channels');

    fireEvent.click(screen.getByRole('button', { name: 'Add channel' }));
    expect(screen.getByRole('button', { name: 'Add channel' })).toBeDisabled();
    expect(screen.getByRole('heading', { name: '2 · Synthetic channels (4 of 4)' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove Channel 2' }));
    expect(screen.getByRole('heading', { name: '2 · Synthetic channels (3 of 4)' })).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Channel 2 · alpha + beta')).toBeNull();

    // Removing channels down to the minimum of two stops further removal.
    fireEvent.click(screen.getByRole('button', { name: 'Remove Channel 1' }));
    expect(screen.getByRole('heading', { name: '2 · Synthetic channels (2 of 4)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Channel 1' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove Channel 2' })).toBeDisabled();

    // Event configuration outside the record is rejected.
    fireEvent.change(spinbutton('Event time'), { target: { value: '1.9' } });
    expect(screen.getByTestId('signal-lab-errors')).toHaveTextContent(
      'Event time + response latency + response duration must fit inside the record duration.',
    );
    expect(run()).toBeDisabled();

    // Mix with all-zero weights is rejected.
    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));
    fireEvent.change(spinbutton('Channel 1 mix weight'), { target: { value: '0' } });
    fireEvent.change(spinbutton('Channel 2 mix weight'), { target: { value: '0' } });
    expect(screen.getByTestId('signal-lab-errors')).toHaveTextContent('At least one mix weight must be non-zero.');
    expect(run()).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));
    expect(run()).toBeEnabled();
  });

  it('captures channel metadata, computes cross-correlations, validates imported JSON, and saves a research package', async () => {
    useResearchPackageStore.setState({ packages: [] });
    try {
      renderSignalLab();
      expect(screen.queryByTestId('signal-lab-cross-correlation-table')).toBeNull();

      // Per-channel metadata is accepted and shown in the computed results.
      fireEvent.change(screen.getByTestId('signal-lab-channel-1-metadata'), {
        target: { value: 'Synthetic proxy A · no clinical meaning' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Add channel' }));
      fireEvent.click(screen.getByRole('button', { name: 'Run analysis' }));
      const results = await screen.findByTestId('signal-lab-results');
      expect(results).toHaveTextContent('Synthetic proxy A · no clinical meaning');
      expect(screen.getByTestId('signal-lab-wave-channel-3')).toBeInTheDocument();

      // Cross-correlation table: three unordered channel pairs plus the header row.
      const xcorr = screen.getByTestId('signal-lab-cross-correlation-table');
      expect(within(xcorr).getAllByRole('row')).toHaveLength(1 + 3);
      expect(xcorr).toHaveTextContent('Channel pair (A → B)');
      expect(xcorr).toHaveTextContent('Best lag (samples)');
      expect(results).toHaveTextContent(/positive lag means channel B follows channel A/i);

      // Export controls are available with a current result.
      expect(screen.getByTestId('signal-export-json')).toBeEnabled();
      expect(screen.getByTestId('signal-export-csv')).toBeEnabled();

      // Importing a valid configuration file replaces the form and clears displayed results.
      const baseConfig = defaultSignalLabConfig();
      const importedConfig = {
        ...baseConfig,
        channels: [
          { ...baseConfig.channels[0]!, metadata: 'Imported proxy channel' },
          ...baseConfig.channels.slice(1),
        ],
      };
      const importText = exportSignalLabJson(importedConfig);
      const file = new File([importText], 'signal.json', { type: 'application/json' });
      Object.defineProperty(file, 'text', { value: () => Promise.resolve(importText) });
      fireEvent.change(screen.getByTestId('signal-import-file'), { target: { files: [file] } });
      await waitFor(() =>
        expect(screen.getByTestId('signal-lab-status')).toHaveTextContent(
          'Imported a Signal Lab JSON configuration',
        ),
      );
      expect((screen.getByTestId('signal-lab-channel-1-metadata') as HTMLInputElement).value).toBe(
        'Imported proxy channel',
      );
      expect(screen.queryByTestId('signal-lab-results')).toBeNull();
      expect(screen.getByTestId('signal-lab-empty')).toBeInTheDocument();

      // A malformed import is rejected and keeps the current configuration.
      const badText = '{"format":"wrong"}';
      const bad = new File([badText], 'bad.json', { type: 'application/json' });
      Object.defineProperty(bad, 'text', { value: () => Promise.resolve(badText) });
      fireEvent.change(screen.getByTestId('signal-import-file'), { target: { files: [bad] } });
      expect(await screen.findByTestId('signal-lab-transfer-errors')).toHaveTextContent(
        'Not a NEUROVERSE Signal Lab export',
      );
      expect((screen.getByTestId('signal-lab-channel-1-metadata') as HTMLInputElement).value).toBe(
        'Imported proxy channel',
      );

      // Saving a research package explicitly runs the generator and stores an original package.
      fireEvent.change(screen.getByTestId('signal-package-title'), { target: { value: 'Signal package' } });
      fireEvent.click(screen.getByTestId('signal-save-package'));
      await waitFor(() => expect(useResearchPackageStore.getState().packages).toHaveLength(1));
      const pkg = useResearchPackageStore.getState().packages[0]!;
      expect(pkg.subject.kind).toBe('signal-lab');
      expect(pkg.title).toBe('Signal package');
      expect(pkg.provenance.origin).toBe('original');
      expect(pkg.subject.kind === 'signal-lab' ? pkg.subject.output.summary.channels.length : 0).toBe(2);
      expect(screen.getByTestId('signal-lab-status')).toHaveTextContent(/Saved research package/);
      expect(screen.getByTestId('signal-lab-status')).toHaveTextContent(/explicitly ran the generator/);
    } finally {
      useResearchPackageStore.setState({ packages: [] });
    }
  }, 20000);
});
