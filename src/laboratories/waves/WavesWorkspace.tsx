import { useMemo, useState } from 'react';
import { registerWavesModels } from './register';
import { ExperimentWorkspace } from '@/components/scientific/ExperimentWorkspace';
import { LabHistoryPanel, type LabHistoryAdapter } from '@/components/scientific/LabHistoryPanel';
import { ReferenceList } from '@/components/scientific/ReferenceList';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import {
  SignalTimePlot,
  SpectrogramCanvas,
  SpectrumPlot,
  type SpectrumMode,
} from '@/components/visualization/WavesPlots';
import { APP_VERSION } from '@/config/app';
import {
  createReproducibilityRecord,
  type ReproducibilityRecord,
  type SimulationSettings,
} from '@/engine/core';
import { modelRegistry } from '@/engine/registry';
import {
  DEFAULT_WAVES_PARAMETERS,
  NEURAL_BANDS,
  WAVES_EXPERIMENT_ID,
  runWavesSimulation,
  summarizeWavesResult,
  validateWavesConfiguration,
  wavesModel,
  wavesSettingsFor,
  type WavesParameterKey,
  type WavesParameters,
  type WavesRunSummary,
  type WavesSimulationResult,
} from '@/engine/signals/waves';
import { cn } from '@/utils/cn';
import {
  WAVES_PARAMETER_LABELS,
  createWavesConfigKey,
  describeComponents,
  filterLabel,
  formatDecimal,
  formatSci,
  formatWavesParameter,
  formatRecordTime,
  wavesParametersDiffer,
  wavesSummariesMatch,
  windowLabel,
} from './format';
import { WavesControls } from './WavesControls';
import { SignalLab } from './SignalLab';
import {
  isWavesHistoryEntry,
  useExperimentHistoryStore,
  type HistoryExecution,
  type WavesHistoryEntry,
} from '@/stores/experimentHistoryStore';

function copyWavesParameters(params: WavesParameters): WavesParameters {
  return {
    ...params,
    frequenciesHz: [...params.frequenciesHz],
    amplitudesMv: [...params.amplitudesMv],
    phasesRad: [...params.phasesRad],
  };
}

function defaultParameters(): WavesParameters {
  return copyWavesParameters({ ...DEFAULT_WAVES_PARAMETERS });
}

const ZOOM_OPTIONS: readonly { readonly label: string; readonly seconds: number | null }[] = [
  { label: 'Full', seconds: null },
  { label: '1 s', seconds: 1 },
  { label: '0.5 s', seconds: 0.5 },
  { label: '0.25 s', seconds: 0.25 },
];

const WAVES_DIFF_KEYS: readonly (keyof WavesParameters)[] = [
  'frequenciesHz',
  'amplitudesMv',
  'phasesRad',
  'noiseLevelMv',
  'seed',
  'durationS',
  'sampleRateHz',
  'windowFunction',
  'filterMode',
  'filterLowHz',
  'filterHighHz',
];

interface CompletedWavesRun {
  readonly result: WavesSimulationResult;
  readonly record: ReproducibilityRecord<WavesParameters>;
  readonly summary: WavesRunSummary;
  readonly execution: HistoryExecution;
  readonly configKey: string;
  readonly historyId: string | null;
  readonly reopened: boolean;
  readonly reopenedMatchesRecord: boolean | null;
}

const wavesHistoryAdapter: LabHistoryAdapter<WavesHistoryEntry> = {
  filter: isWavesHistoryEntry,
  summaryLine: (entry) =>
    `peak ${formatDecimal(entry.summary.peakFrequencyHz, 2)} Hz · ${formatDecimal(entry.summary.rmsMv, 3)} mV RMS`,
  detailPrimary: (entry) =>
    `${describeComponents(entry.record.parameters)} → ${filterLabel(entry.record.parameters)} · dominant peak ${formatDecimal(entry.summary.peakFrequencyHz, 2)} Hz at ${formatDecimal(entry.summary.peakAmplitudeMv, 3)} mV · ${entry.summary.peakCount} ${entry.summary.peakCount === 1 ? 'peak' : 'peaks'} detected`,
  detailSecondary: (entry) =>
    `fs ${entry.summary.sampleRateHz} Hz · T ${entry.summary.durationS} s (${entry.summary.sampleCount} samples, Δf ${formatDecimal(entry.summary.frequencyResolutionHz, 3)} Hz) · ${windowLabel(entry.summary.windowFunction)} window · σ ${formatDecimal(entry.summary.noiseLevelMv, 2)} mV · ${entry.summary.randomness === 'seeded' ? `seed ${entry.summary.seedUsed} (mulberry32)` : 'deterministic, seed unused'} · schema v${entry.record.schemaVersion}`,
  emptyMessage: (
    <>
      No saved WAVES analyses yet. Select <span className="font-medium text-ink">Run</span> to
      generate the synthetic signal and compute its spectrum. Each run stores its components,
      sampling, window, noise, filter, seed, results, references, and limitations in this browser;
      Reopen regenerates and recomputes the run from the stored record.
    </>
  ),
  comparisonBadge: 'Same model version · same seed reproduces the signal',
  comparisonCaption: 'Comparison of two recorded WAVES synthetic signal analyses',
  differencesCaption: 'WAVES parameters that differ between the two runs',
  metrics: [
    { label: 'Dominant peak', value: (entry) => `${formatDecimal(entry.summary.peakFrequencyHz, 3)} Hz` },
    { label: 'Peak amplitude', value: (entry) => `${formatDecimal(entry.summary.peakAmplitudeMv, 3)} mV` },
    { label: 'Detected peaks', value: (entry) => String(entry.summary.peakCount) },
    { label: 'RMS amplitude', value: (entry) => `${formatDecimal(entry.summary.rmsMv, 3)} mV` },
    { label: 'Peak-to-peak', value: (entry) => `${formatDecimal(entry.summary.peakToPeakMv, 3)} mV` },
    { label: 'Mean', value: (entry) => `${formatDecimal(entry.summary.meanMv, 4)} mV` },
    {
      label: 'Frequency resolution',
      value: (entry) => `${formatDecimal(entry.summary.frequencyResolutionHz, 3)} Hz`,
    },
    { label: 'Window', value: (entry) => `${windowLabel(entry.summary.windowFunction)} window` },
    {
      label: 'Filter',
      value: (entry) =>
        entry.summary.filterMode === 'none'
          ? 'None'
          : `${entry.summary.filterMode === 'bandpass' ? 'Band-pass' : 'Band-stop'} ${formatDecimal(entry.record.parameters.filterLowHz, 2)}–${formatDecimal(entry.record.parameters.filterHighHz, 2)} Hz`,
    },
    {
      label: 'Noise / seed',
      value: (entry) =>
        `σ ${formatDecimal(entry.summary.noiseLevelMv, 2)} mV · ${entry.summary.randomness === 'seeded' ? `seed ${entry.summary.seedUsed} (mulberry32)` : 'deterministic (seed unused)'}`,
    },
    { label: 'Spectrogram frames', value: (entry) => String(entry.summary.spectrogramFrames) },
  ],
  differences: (a, b) => {
    const rows: { label: string; valueA: string; valueB: string }[] = [];
    for (const key of WAVES_DIFF_KEYS) {
      if (
        (key === 'filterLowHz' || key === 'filterHighHz') &&
        a.record.parameters.filterMode === 'none' &&
        b.record.parameters.filterMode === 'none'
      ) {
        continue;
      }
      if (!wavesParametersDiffer(key, a.record.parameters, b.record.parameters)) continue;
      rows.push({
        label: WAVES_PARAMETER_LABELS[key],
        valueA: formatWavesParameter(key, a.record.parameters),
        valueB: formatWavesParameter(key, b.record.parameters),
      });
    }
    return rows;
  },
  noDifferencesMessage:
    'Both runs use identical signal, sampling, window, filter, and noise settings. With the same seed the synthetic signal and analysis repeat exactly; without noise (σ = 0) the run is deterministic and the seed is unused.',
};

function WavesRunRecord({ run, isStale }: { run: CompletedWavesRun | null; isStale: boolean }) {
  if (!run) {
    return (
      <div className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
        <p className="text-sm leading-relaxed text-ink-soft">
          No run recorded yet. Each completed run stores a frozen reproducibility record with the
          model ID and version, signal components, sampling, window, filter, noise level and seed
          (only when noise is used), randomness mode, settings, results, references, and
          limitations. History stays in this browser only.
        </p>
      </div>
    );
  }
  const { record, summary, execution } = run;
  const params = record.parameters;
  const seeded = summary.randomness === 'seeded';
  const filterSummary =
    params.filterMode === 'none'
      ? 'None · generated signal analysed as-is'
      : `${params.filterMode === 'bandpass' ? 'Band-pass' : 'Band-stop'} ${formatDecimal(params.filterLowHz, 2)}–${formatDecimal(params.filterHighHz, 2)} Hz · zero-phase raised-cosine edges (1 Hz half-width) · circular`;
  return (
    <div className="rounded-sm border border-line bg-raised">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <p className="label-mono text-muted">Reproducibility record</p>
        {isStale ? (
          <Badge tone="warning">Outdated</Badge>
        ) : run.reopened ? (
          <Badge tone="info">Reopened</Badge>
        ) : (
          <Badge tone="positive" dot>
            Current
          </Badge>
        )}
      </div>
      {isStale ? (
        <p className="border-b border-line bg-warning-wash px-4 py-2 text-xs leading-relaxed text-warning">
          This record belongs to the previous configuration. Run again to record the current one.
        </p>
      ) : null}
      <dl className="divide-y divide-line px-4 text-sm">
        {[
          ['Model', `${record.modelId} · v${record.modelVersion}`],
          ['Experiment', record.experimentId],
          ['Recorded', `${formatRecordTime(record.recordedAt)} · schema v${record.schemaVersion}`],
          ['Signal', describeComponents(params)],
          [
            'Sampling',
            `fs ${summary.sampleRateHz} Hz · T ${summary.durationS} s · ${summary.sampleCount} samples · Δf ${formatDecimal(summary.frequencyResolutionHz, 3)} Hz · Nyquist ${formatDecimal(summary.nyquistHz, 1)} Hz`,
          ],
          ['Window', `${windowLabel(params.windowFunction)} (periodic) · full ${summary.sampleCount}-sample record · no zero-padding`],
          ['Filter', filterSummary],
          [
            'Noise',
            seeded
              ? `σ ${formatDecimal(params.noiseLevelMv, 3)} mV · seed ${summary.seedUsed} · mulberry32 + Box–Muller (2 draws/sample)`
              : 'σ 0 · deterministic · no random numbers drawn',
          ],
          ['Seed field', String(record.seed)],
          ['Randomness mode', seeded ? 'Seeded' : 'Deterministic'],
          [
            'Settings',
            `dt ${formatDecimal(record.settings.dt, 6)} s (1/fs) · duration ${formatDecimal(record.settings.duration, 2)} s`,
          ],
          [
            'Computation',
            run.reopened
              ? 'Recomputed from stored record'
              : `${formatDecimal(execution.computeTimeMs, 2)} ms in this browser · batch analysis`,
          ],
          ['Attached', `${record.references.length} references · ${record.limitations.length} limitations`],
        ].map(([term, detail]) => (
          <div key={term} className="grid grid-cols-[6.75rem_1fr] gap-3 py-2">
            <dt className="label-mono pt-1 text-[10px] text-muted">{term}</dt>
            <dd className="min-w-0 text-xs leading-relaxed text-ink-soft [overflow-wrap:anywhere]">
              {detail}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * WAVES workspace: synthetic signal generator, time plot, windowed FFT
 * amplitude/PSD spectrum, band analysis, STFT spectrogram, filter, history.
 * All signals are synthetic; not clinical EEG.
 */
registerWavesModels();

function WavesWorkbench() {
  const [params, setParams] = useState<WavesParameters>(() => defaultParameters());
  const [zoom, setZoom] = useState<number | null>(null);
  const [spectrumMode, setSpectrumMode] = useState<SpectrumMode>('amplitude');
  const [run, setRun] = useState<CompletedWavesRun | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    'Ready. Configure the synthetic mixture and select Run to generate the signal and compute the FFT, spectrum, band powers, and spectrogram.',
  );
  const addRun = useExperimentHistoryStore((state) => state.addRun);

  const settings = useMemo(() => wavesSettingsFor(params), [params]);
  const validation = useMemo(
    () => validateWavesConfiguration(params, settings),
    [params, settings],
  );
  const configKey = useMemo(() => createWavesConfigKey(params), [params]);
  const registration = modelRegistry.get(wavesModel.id);
  const modelRegistered =
    registration !== undefined &&
    registration.laboratoryId === 'waves' &&
    registration.model.version === wavesModel.version;

  const isStale = run !== null && run.configKey !== configKey;
  const canRun = modelRegistered && validation.valid;

  const handleConfigChange = () => {
    if (run) {
      setStatusMessage(
        'Configuration changed. The displayed signal and analysis belong to the previous configuration and are marked outdated. Select Run to regenerate.',
      );
    }
  };

  const handleChangeParam = (key: WavesParameterKey, value: number | string | readonly number[]) => {
    setParams((previous) => {
      const next = { ...previous, [key]: Array.isArray(value) ? [...value] : value };
      return next as WavesParameters;
    });
    handleConfigChange();
  };

  const handleRestoreDefaults = () => {
    setParams(defaultParameters());
    setStatusMessage(
      run
        ? 'Defaults restored. The displayed analysis is outdated — select Run to regenerate.'
        : 'Defaults restored: three sinusoids at 6, 10, and 25 Hz with seeded noise.',
    );
  };

  const handleRun = () => {
    if (!canRun) return;
    const paramsSnapshot = copyWavesParameters(params);
    const startedAt = performance.now();
    const result = runWavesSimulation(paramsSnapshot);
    const computeTimeMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const summary = summarizeWavesResult(result);
    const seeded = summary.randomness === 'seeded';
    const record = createReproducibilityRecord<WavesParameters>({
      experimentId: WAVES_EXPERIMENT_ID,
      laboratoryId: 'waves',
      modelId: wavesModel.id,
      modelVersion: wavesModel.version,
      appVersion: APP_VERSION,
      parameters: paramsSnapshot,
      initialConditions: { startTimeS: 0 },
      seed: summary.seedUsed ?? 0,
      randomness: seeded ? 'seeded' : 'deterministic',
      settings: { ...result.settings },
      results: { completed: result.completed, output: summary },
      references: wavesModel.references,
      limitations: wavesModel.limitations,
    });
    const execution: HistoryExecution = { computeTimeMs, stepCount: 0 };
    const historyEntry = addRun({ record, summary, execution });
    setRun({
      result,
      record,
      summary,
      execution,
      configKey: createWavesConfigKey(paramsSnapshot),
      historyId: historyEntry.id,
      reopened: false,
      reopenedMatchesRecord: null,
    });
    const data = result.data;
    setStatusMessage(
      `Synthetic signal generated: ${data.sampleCount} samples at ${data.sampleRateHz} Hz over ${data.durationS} s. Dominant peak ${formatDecimal(data.peakFrequencyHz, 3)} Hz (${formatDecimal(data.peakAmplitudeMv, 3)} mV); ${data.peaks.length} ${data.peaks.length === 1 ? 'peak' : 'peaks'} detected.`,
    );
  };

  const handleReset = () => {
    setRun(null);
    setStatusMessage(
      'Signal and analysis cleared. Configuration is unchanged. Select Run to generate a synthetic signal.',
    );
  };

  const handleReopen = (entry: WavesHistoryEntry) => {
    const nextParams = copyWavesParameters(entry.record.parameters);
    const nextSettings: SimulationSettings = { ...entry.record.settings };
    const check = validateWavesConfiguration(nextParams, nextSettings);
    if (!check.valid) {
      setStatusMessage('This history entry cannot be reopened because its configuration is no longer valid.');
      return;
    }
    const result = runWavesSimulation(nextParams, nextSettings);
    const summary = summarizeWavesResult(result);
    const matches = wavesSummariesMatch(summary, entry.summary);
    setParams(nextParams);
    setRun({
      result,
      record: entry.record,
      summary,
      execution: entry.execution,
      configKey: createWavesConfigKey(nextParams),
      historyId: entry.id,
      reopened: true,
      reopenedMatchesRecord: matches,
    });
    setStatusMessage(
      matches
        ? `Reopened run from ${formatRecordTime(entry.recordedAt)}: recomputation ${summary.randomness === 'seeded' ? `with seed ${summary.seedUsed} ` : ''}matches the stored record.`
        : `Reopened run from ${formatRecordTime(entry.recordedAt)}, but recomputation differs from the stored record. Check the model version.`,
    );
  };

  /* ---------------------------------------------------------- visualization */

  const runData = run ? run.result.data : null;

  const visualization = !run || !runData ? (
    <div
      data-testid="waves-empty-state"
      className="rounded-sm border border-dashed border-line-strong bg-raised px-5 py-10 sm:px-8"
    >
      <p className="label-mono text-orange-text">Awaiting signal generation</p>
      <h2 className="mt-2 font-display text-2xl leading-tight text-ink">No synthetic signal yet</h2>
      <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-ink-soft">
        Configure the sinusoidal mixture, sampling, window, and optional filter, then select{' '}
        <span className="font-medium text-ink">Run</span>. Nothing is generated or plotted until you
        run the model: no placeholder waveform and no invented spectrum.
      </p>
      <ul className="mt-4 grid gap-2 text-sm leading-relaxed text-ink-soft sm:grid-cols-2">
        <li className="border-l-2 border-line-strong pl-3">Time-domain waveform with zoom presets</li>
        <li className="border-l-2 border-line-strong pl-3">Windowed FFT amplitude spectrum and PSD</li>
        <li className="border-l-2 border-line-strong pl-3">Detected peaks, Δf, and Nyquist marker</li>
        <li className="border-l-2 border-line-strong pl-3">Band powers and STFT spectrogram</li>
      </ul>
      <p className="mt-5 border-l-2 border-orange pl-3 text-xs leading-relaxed text-ink-soft">
        Synthetic signal · Educational model · Not clinical EEG
      </p>
    </div>
  ) : (
    <div className="space-y-4">
      {isStale ? (
        <p className="rounded-sm border border-warning/40 bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning">
          Outdated plots: these figures were computed with the previous configuration (fs{' '}
          {runData.sampleRateHz} Hz, {windowLabel(runData.windowFunction)} window). Select Run to
          regenerate the synthetic signal and analysis for the current controls.
        </p>
      ) : null}

      <FigureFrame
        figureId="Fig. W-01"
        title="Synthetic signal x(t) · time domain"
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Time-axis zoom"
              className="flex flex-wrap gap-1 rounded-sm border border-line bg-paper p-1"
            >
              {ZOOM_OPTIONS.map((option) => {
                const selected = zoom === option.seconds;
                return (
                  <button
                    key={option.label}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setZoom(option.seconds)}
                    className={cn(
                      'min-h-7 rounded-xs px-2 font-mono text-[11px] transition-colors',
                      selected
                        ? 'bg-ink font-medium text-paper'
                        : 'text-ink-soft hover:bg-deep hover:text-ink',
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            {isStale ? <Badge tone="warning">Outdated</Badge> : <Badge tone="info" dot>Synthetic output</Badge>}
          </div>
        }
        caption={`Synthetic signal x(t) = Σ A_k sin(2π f_k t + φ_k) + ε(t), sampled at ${runData.sampleRateHz} Hz over ${runData.durationS} s (${runData.sampleCount} samples). Axes: time in seconds, amplitude in millivolts. ${
          runData.filtered
            ? `Faint trace: raw generated signal; strong trace: analysed signal after the zero-phase ${runData.filter?.mode === 'bandpass' ? 'band-pass' : 'band-stop'} filter (${formatDecimal(runData.filter?.lowHz ?? 0, 2)}–${formatDecimal(runData.filter?.highHz ?? 0, 2)} Hz).`
            : 'No filter applied: the analysed signal is the generated signal.'
        } Shown window: 0–${formatDecimal(zoom === null ? runData.durationS : Math.min(zoom, runData.durationS), 3)} s.`}
      >
        <div className={isStale ? 'opacity-70' : undefined}>
          <SignalTimePlot result={run.result} zoomS={zoom} />
        </div>
      </FigureFrame>

      <FigureFrame
        figureId="Fig. W-02"
        title="Frequency spectrum · single-sided"
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Spectrum quantity"
              className="flex flex-wrap gap-1 rounded-sm border border-line bg-paper p-1"
            >
              {(
                [
                  { value: 'amplitude', label: 'Amplitude (mV)' },
                  { value: 'psd', label: 'PSD (mV²/Hz)' },
                ] as const
              ).map((option) => {
                const selected = spectrumMode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSpectrumMode(option.value)}
                    className={cn(
                      'min-h-7 rounded-xs px-2 font-mono text-[11px] transition-colors',
                      selected
                        ? 'bg-ink font-medium text-paper'
                        : 'text-ink-soft hover:bg-deep hover:text-ink',
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            {isStale ? <Badge tone="warning">Outdated</Badge> : <Badge tone="info">Synthetic output</Badge>}
          </div>
        }
        caption={`Single-sided spectrum of the analysed signal with a ${windowLabel(runData.windowFunction)} window over all ${runData.sampleCount} samples. Δf = fs / N = ${formatDecimal(runData.frequencyResolutionHz, 3)} Hz; Nyquist = ${formatDecimal(runData.nyquistHz, 1)} Hz. Amplitude: A[k] = c_k·|X[k]| / (N·CG), c_k = 2 except DC and Nyquist (1), CG = mean window = ${formatDecimal(runData.windowCoherentGain, 4)}; a bin-centred sinusoid of amplitude A peaks at ≈ A. PSD: P[k] = c_k·|X[k]|² / (fs·Σw[n]²), in mV²/Hz. Peak frequencies are bin centres; Hann lobes span about four bins, so close components blur together. Currently showing ${spectrumMode === 'amplitude' ? 'amplitude spectrum (mV)' : 'power spectral density (mV²/Hz)'}.`}
      >
        <div className={isStale ? 'opacity-70' : undefined}>
          <SpectrumPlot result={run.result} mode={spectrumMode} />
        </div>
      </FigureFrame>

      <FigureFrame
        figureId="Fig. W-03"
        title="Spectrogram · STFT of the analysed signal"
        aside={
          isStale ? (
            <Badge tone="warning">Outdated</Badge>
          ) : (
            <Badge tone="info">Hann 0.5 s window · 0.125 s hop</Badge>
          )
        }
        caption={`Short-time Fourier transform of the analysed signal: periodic Hann window of ${runData.spectrogram.windowLength} samples (${formatDecimal(runData.spectrogram.windowDurationS, 3)} s), hop ${runData.spectrogram.hopLength} samples (${formatDecimal(runData.spectrogram.timeStepS, 3)} s), frequency spacing ${formatDecimal(runData.spectrogram.frequencyResolutionHz, 2)} Hz. Only full frames are used: ${runData.spectrogram.frameCount} frames with centres ${formatDecimal(runData.spectrogram.timesS[0] ?? 0, 3)}–${formatDecimal(runData.spectrogram.timesS[runData.spectrogram.timesS.length - 1] ?? 0, 3)} s, so no frame centre lies in the first or last 0.25 s (the edge frames still overlap those intervals). Cell values are coherent-gain-corrected amplitudes in mV, coloured as relative dB from −60 (surface) to 0 (orange).`}
      >
        <div className={isStale ? 'opacity-70' : undefined}>
          <SpectrogramCanvas
            spectrogram={runData.spectrogram}
            nyquistHz={runData.nyquistHz}
          />
        </div>
      </FigureFrame>
    </div>
  );

  /* ---------------------------------------------------------------- results */

  const results = (
    <div>
      <p role="status" aria-live="polite" className="mb-3 min-h-5 text-xs leading-relaxed text-muted">
        {statusMessage}
      </p>

      {run && runData ? (
        <>
          <div className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-display text-2xl leading-tight text-ink">
                  {isStale
                    ? 'Previous signal analysis'
                    : run.reopened
                      ? 'Reopened signal analysis'
                      : 'Spectral analysis results'}
                </h3>
                {isStale ? (
                  <Badge tone="warning">Outdated</Badge>
                ) : run.reopened ? (
                  run.reopenedMatchesRecord ? (
                    <Badge tone="info">Reopened · matches record</Badge>
                  ) : (
                    <Badge tone="warning">Reopened · differs from record</Badge>
                  )
                ) : (
                  <Badge tone="info" dot>
                    Current configuration
                  </Badge>
                )}
              </div>
              <span className="font-mono text-[11px] text-muted">
                {wavesModel.id} · v{wavesModel.version}
              </span>
            </div>
            {isStale ? (
              <p className="border-b border-line bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning sm:px-5">
                Outdated result: these numbers, peaks, band powers, and plots were computed with the
                previous configuration. Select Run to regenerate the synthetic signal and analysis.
              </p>
            ) : null}

            <dl data-testid="waves-metrics" className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
              {[
                {
                  label: 'Dominant peak',
                  value: formatDecimal(runData.peakFrequencyHz, 3),
                  unit: 'Hz',
                  note: `Bin centre · ±${formatDecimal(runData.frequencyResolutionHz, 3)} Hz spacing · DC excluded`,
                },
                {
                  label: 'Peak amplitude',
                  value: formatDecimal(runData.peakAmplitudeMv, 3),
                  unit: 'mV',
                  note: `Coherent-gain corrected (${windowLabel(runData.windowFunction)})`,
                },
                {
                  label: 'RMS amplitude',
                  value: formatDecimal(runData.rmsMv, 3),
                  unit: 'mV',
                  note: 'sqrt((1/N) Σ x[n]²) of the analysed signal',
                },
                {
                  label: 'Peak-to-peak',
                  value: formatDecimal(runData.peakToPeakMv, 3),
                  unit: 'mV',
                  note: `max − min over ${runData.sampleCount} samples`,
                },
              ].map((metric) => (
                <div key={metric.label} className="min-w-0 bg-raised px-4 py-3.5">
                  <dt className="label-mono text-muted">{metric.label}</dt>
                  <dd className="mt-2 flex flex-wrap items-baseline gap-x-1.5 font-mono text-[1.5rem] leading-none text-ink">
                    {metric.value}
                    <span className="text-xs text-muted">{metric.unit}</span>
                  </dd>
                  <dd className="mt-1.5 text-[11px] leading-snug text-muted">{metric.note}</dd>
                </div>
              ))}
            </dl>

            <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 border-t border-line px-4 py-3 text-xs sm:grid-cols-2 sm:px-5 lg:grid-cols-3">
              {[
                ['Mean', `${formatDecimal(runData.meanMv, 4)} mV`],
                ['Samples', `${runData.sampleCount} · fs ${runData.sampleRateHz} Hz · ${runData.durationS} s`],
                ['Δf / Nyquist', `${formatDecimal(runData.frequencyResolutionHz, 3)} Hz / ${formatDecimal(runData.nyquistHz, 1)} Hz`],
                ['Window', `${windowLabel(runData.windowFunction)} · CG ${formatDecimal(runData.windowCoherentGain, 4)}`],
                [
                  'Filter',
                  runData.filtered && runData.filter
                    ? `${runData.filter.mode === 'bandpass' ? 'Band-pass' : 'Band-stop'} ${formatDecimal(runData.filter.lowHz, 2)}–${formatDecimal(runData.filter.highHz, 2)} Hz · zero-phase`
                    : 'None (generated signal analysed)',
                ],
                [
                  'Noise',
                  runData.randomness === 'seeded'
                    ? `σ ${formatDecimal(runData.noiseLevelMv, 2)} mV · seed ${runData.seedUsed} (mulberry32)`
                    : 'None (σ = 0) · deterministic, seed unused',
                ],
                ['Spectrogram', `${runData.spectrogram.frameCount} frames · Δf ${formatDecimal(runData.spectrogram.frequencyResolutionHz, 1)} Hz`],
                ['Total PSD power', `${formatSci(runData.totalPowerMv2)} mV²`],
                ['Peaks detected', String(runData.peaks.length)],
              ].map(([term, detail]) => (
                <div key={term} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 border-b border-line/70 py-0.5">
                  <dt className="label-mono text-[10px] text-muted">{term}</dt>
                  <dd className="min-w-0 break-words text-right font-mono text-[11px] text-ink-soft">{detail}</dd>
                </div>
              ))}
            </dl>

            <div className="border-t border-line px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="label-mono text-muted">Detected spectral peaks</h4>
                <span className="font-mono text-[10.5px] text-muted">
                  dominant {formatDecimal(runData.peakFrequencyHz, 3)} Hz · bin centre, DC excluded
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Largest local maxima of the amplitude spectrum above 15% of the strongest non-DC
                bin, up to six, sorted by frequency. Peak frequencies are bin centres, so a true
                component can lie up to half a bin away (±{formatDecimal(runData.frequencyResolutionHz / 2, 3)} Hz).
              </p>
              {runData.peaks.length > 0 ? (
                <ol data-testid="waves-peaks" className="mt-2.5 flex flex-wrap gap-2">
                  {runData.peaks.map((peak) => {
                    const dominant =
                      peak.frequencyHz === runData.peakFrequencyHz &&
                      peak.amplitudeMv === runData.peakAmplitudeMv;
                    return (
                      <li
                        key={peak.frequencyHz}
                        className={cn(
                          'rounded-sm border px-2.5 py-1 font-mono text-xs',
                          dominant
                            ? 'border-orange/60 bg-orange-wash text-orange-text'
                            : 'border-line bg-paper text-ink-soft',
                        )}
                      >
                        {formatDecimal(peak.frequencyHz, 3)} Hz · {formatDecimal(peak.amplitudeMv, 3)} mV
                        {dominant ? ' · dominant' : ''}
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p data-testid="waves-peaks" className="mt-2.5 text-sm text-muted">
                  No local maximum exceeds 15% of the strongest non-DC bin.
                </p>
              )}
            </div>

            <div className="border-t border-line px-4 py-4 sm:px-5">
              <h4 className="label-mono text-muted">Band power · conventional ranges</h4>
              <div tabIndex={0} role="region" aria-label="Scrollable table" className="mt-2.5 overflow-x-auto rounded-sm border border-line">
                <table data-testid="waves-band-table" className="w-full min-w-[460px] border-collapse text-left text-xs">
                  <caption className="sr-only">
                    Power and share of total estimated power in five conventional frequency bands
                  </caption>
                  <thead>
                    <tr className="border-b border-line-strong bg-raised">
                      <th scope="col" className="label-mono px-3 py-2 text-muted">Band</th>
                      <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Range (Hz)</th>
                      <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Power (mV²)</th>
                      <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Share of total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {runData.bands.map((band) => (
                      <tr key={band.band}>
                        <th scope="row" className="px-3 py-1.5 font-medium text-ink">{band.label}</th>
                        <td className="px-3 py-1.5 text-right font-mono text-ink-soft">
                          {band.lowHz}–{band.highHz}
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono text-ink">{formatSci(band.powerMv2)}</td>
                        <td className="px-3 py-1.5 text-right font-mono text-ink">
                          {formatDecimal(band.relativePower * 100, 1)}%
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-paper">
                      <th scope="row" className="px-3 py-1.5 font-normal text-ink-soft">
                        Unassigned · DC–0.5 &amp; ≥100 Hz
                      </th>
                      <td className="px-3 py-1.5 text-right font-mono text-muted">—</td>
                      <td className="px-3 py-1.5 text-right font-mono text-ink-soft">
                        {formatSci(runData.unassignedPowerMv2)}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono text-ink-soft">
                        {formatDecimal(
                          runData.totalPowerMv2 > 0 ? (runData.unassignedPowerMv2 / runData.totalPowerMv2) * 100 : 0,
                          1,
                        )}
                        %
                      </td>
                    </tr>
                    <tr className="bg-paper">
                      <th scope="row" className="px-3 py-1.5 font-normal text-ink-soft">
                        Total · 0–Nyquist
                      </th>
                      <td className="px-3 py-1.5 text-right font-mono text-muted">0–{formatDecimal(runData.nyquistHz, 1)}</td>
                      <td className="px-3 py-1.5 text-right font-mono text-ink-soft">
                        {formatSci(runData.totalPowerMv2)}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono text-ink-soft">100%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
                Band power = Σ P[k]·Δf over bins with low ≤ f_k &lt; high (half-open; a bin on a
                boundary belongs to the upper band). Bands are conventional approximations and vary
                across references and analysis contexts; a band does not identify an emotion, mental
                state, or cognitive function. Total power integrates the single-sided PSD over all
                bins 0–Nyquist; unassigned bins (DC–0.5 Hz and ≥100 Hz) are shown separately.
              </p>
            </div>

            <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted sm:px-5">
              Synthetic signal · Educational model · Not clinical EEG. Frequencies are bin centres
              (Δf = {formatDecimal(runData.frequencyResolutionHz, 3)} Hz); windowing, leakage, and
              noise affect the estimates. Not a patient recording and not diagnostic evidence.
            </p>
          </div>
          <LabHistoryPanel adapter={wavesHistoryAdapter} onReopen={handleReopen} />
        </>
      ) : (
        <>
          <div className="rounded-sm border border-line bg-raised px-5 py-6">
            <h3 className="font-display text-2xl leading-tight text-ink">No computed results yet</h3>
            <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-ink-soft">
              Select <span className="font-medium text-ink">Run</span> to generate the synthetic
              signal and compute time-domain statistics, the windowed amplitude and PSD spectra,
              detected peaks, band powers, the STFT spectrogram, and a reproducibility record.
              Nothing is generated or analysed until you run the model.
            </p>
          </div>
          <LabHistoryPanel adapter={wavesHistoryAdapter} onReopen={handleReopen} />
        </>
      )}
    </div>
  );

  /* ------------------------------------------------------------ explanation */

  const explanation = (
    <div className="rounded-sm border border-line bg-raised">
      <div className="grid grid-cols-1 gap-8 p-5 sm:p-6 lg:grid-cols-12 lg:gap-10">
        <div className="min-w-0 lg:col-span-7">
          <h3 className="font-display text-2xl leading-tight text-ink">
            How the signal and spectrum are computed
          </h3>
          <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            WAVES generates a strictly synthetic signal: a sum of stationary sinusoids with optional
            seeded Gaussian noise. It is an educational model of rhythmic neural-like signals, not a
            cortical-column simulation, not volume-conducted EEG, and not a recording from any
            person. Background on EEG physics and cortical rhythms is provided by Nunez and
            Srinivasan [1] and Buzsáki and Draguhn [2]. The default demonstration mixes 6 Hz
            (0.7 mV), 10 Hz (1.0 mV), and 25 Hz (0.4 mV) with σ = 0.15 mV noise, so the expected
            peaks are known in advance and can be checked against the computed spectrum.
          </p>

          <div tabIndex={0} role="region" aria-label="Scrollable equations" className="mt-5 overflow-x-auto rounded-sm border border-line bg-paper px-4 py-4 font-mono text-[13px] leading-7 text-ink">
            <p className="whitespace-nowrap">
              {'x(t) = Σ_k A_k · sin(2π f_k t + φ_k) + ε(t),   t_n = n / fs,   N = fs · T,   Δf = fs / N'}
            </p>
            <p className="whitespace-nowrap">
              {'X[k] = Σ_(n=0..N−1) w[n] · x[n] · exp(−i 2π k n / N)   (radix-2 FFT, no zero-padding)'}
            </p>
            <p className="whitespace-nowrap">
              {'A[k] = c_k · |X[k]| / (N · CG),   CG = (1/N) Σ w[n],   c_k = 2 (DC, Nyquist: 1)'}
            </p>
            <p className="whitespace-nowrap">
              {'P[k] = c_k · |X[k]|² / (fs · Σ w[n]²)   [mV²/Hz]'}
            </p>
            <p className="whitespace-nowrap text-ink-soft">
              {'band power = Σ P[k] · Δf   over bins with low ≤ f_k < high,   f_k = k · fs / N'}
            </p>
          </div>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-muted">
            Units: time s, frequency Hz, amplitude mV, PSD mV²/Hz, band power mV², phase rad. The
            FFT is the iterative radix-2 Cooley–Tukey algorithm [3]; supported sample rates
            (256–2048 Hz) and durations (1–8 s) always give power-of-two N (256–16384).
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">
            Windowing, leakage, and peaks
          </h3>
          <p className="mt-3 max-w-[66ch] text-[15px] leading-relaxed text-ink-soft">
            The full signal is multiplied by a periodic window before the FFT: Hann
            w[n] = 0.5(1 − cos(2πn/N)), Hamming w[n] = 0.54 − 0.46 cos(2πn/N), or rectangular
            w[n] = 1 [4, 5]. Windowing trades spectral leakage for a wider main lobe. A bin-centred
            sinusoid of amplitude A produces a peak of ≈ A in the coherent-gain-corrected amplitude
            spectrum; the rectangular window has the narrowest main lobe (2 bins) but the highest
            sidelobes, while Hann (main lobe 4 bins) and Hamming suppress leakage. Peak frequencies
            are reported at bin centres k·fs/N, so the true frequency can lie up to half a bin away,
            and components closer than about four bins blur into one lobe. The PSD is a density in
            mV²/Hz, not a raw FFT magnitude: dividing by fs·Σw[n]² makes its integral approximate
            the window-weighted mean-square amplitude. DC (k = 0) and Nyquist (k = N/2) are counted
            once (c_k = 1); other bins are doubled (c_k = 2) to fold negative frequencies into the
            single-sided spectrum. DC is excluded from peak detection.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">
            Noise, statistics, filter, and spectrogram
          </h3>
          <p className="mt-3 max-w-[66ch] text-[15px] leading-relaxed text-ink-soft">
            Noise ε(t) is Gaussian with standard deviation σ: each sample consumes two mulberry32(seed)
            draws in the Box–Muller cosine form sqrt(−2 ln u1)·cos(2π u2). With σ = 0 no random number
            is drawn, the run declares deterministic execution, and the recorded seed field is unused.
            Time statistics use the analysed signal: mean (1/N)Σx[n], RMS sqrt((1/N)Σx[n]²) (not
            mean-removed), minimum, maximum, and peak-to-peak max − min. The optional filter is a
            zero-phase raised-cosine mask applied to the FFT bins of the full signal (edges 1 Hz
            either side of each cutoff, gain 0.5 at the cutoff, circular over the window). It adds
            no delay, but edge samples can show wrap-around, and components within the transition
            bands are attenuated rather than removed cleanly. The spectrogram uses the STFT: a
            periodic Hann window of fs/2 samples (0.5 s), hop fs/8 samples (0.125 s), full frames
            only, giving Δf = 2 Hz and frame centres (start + L/2)/fs; no frame centre lies in the first or last 0.25 s
            (the edge frames still overlap those intervals). Each cell is a coherent-gain-corrected frame amplitude (mV), displayed as
            relative dB from −60 to 0.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">
            Frequency bands are conventions
          </h3>
          <p className="mt-3 max-w-[66ch] text-[15px] leading-relaxed text-ink-soft">
            The five bands below are approximate, conventional ranges used in this lab; boundaries
            differ across references and analysis contexts. Band power is the PSD summed over
            half-open bins low ≤ f_k &lt; high, and the share divides by total single-sided power
            (including DC–0.5 Hz and ≥100 Hz, shown as unassigned). Oscillations in a band depend on
            recording conditions, brain region, task, and analysis method: a band does not correspond
            to one emotion, mental state, or cognitive function.
          </p>
          <div tabIndex={0} role="region" aria-label="Scrollable frequency band table" className="mt-4 overflow-x-auto rounded-sm border border-line">
            <table className="w-full min-w-[420px] border-collapse text-left text-sm">
              <caption className="sr-only">Conventional frequency band definitions used in WAVES</caption>
              <thead className="bg-raised">
                <tr className="border-b border-line-strong">
                  <th scope="col" className="label-mono px-3 py-2 text-muted">Band</th>
                  <th scope="col" className="label-mono px-3 py-2 text-muted">Range (Hz)</th>
                  <th scope="col" className="label-mono px-3 py-2 text-muted">Bin rule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {NEURAL_BANDS.map((band) => (
                  <tr key={band.id}>
                    <th scope="row" className="px-3 py-2 font-medium text-ink">{band.label}</th>
                    <td className="px-3 py-2 font-mono text-ink-soft">{band.lowHz}–{band.highHz}</td>
                    <td className="px-3 py-2 font-mono text-[11.5px] text-ink-soft">
                      {band.lowHz} ≤ f_k &lt; {band.highHz}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">Verification and assumptions</h3>
          <ul className="mt-3 space-y-2.5">
            {[
              'Numerical tests check the FFT against a naive DFT and closed-form signals: bin frequencies, amplitude normalization, DC and Nyquist handling, window gains, PSD against Parseval-type expectations, band sums, peak detection, seeded noise reproducibility, RMS and peak-to-peak, and filter frequency response.',
              'Signals are stationary sums of at most four sinusoids plus white Gaussian noise. Real neural signals change over time and are not generated by this formula.',
              'A filter cannot create information: overlapping components are attenuated according to the 2 Hz raised-cosine edges and are not perfectly separated.',
            ].map((note) => (
              <li key={note} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {note}
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0 lg:col-span-5">
          <div className="rounded-sm border border-orange/40 bg-orange-wash px-4 py-3.5">
            <p className="label-mono text-orange-text">Synthetic data statement</p>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Every signal, spectrum, band value, and spectrogram in WAVES is computed from a
              synthetic generator. Nothing here is a patient recording, clinical EEG, or diagnostic
              evidence, and the lab does not produce clinical-style reports or patient identifiers.
            </p>
          </div>

          <h3 className="label-mono mt-7 text-muted">Assumptions &amp; limitations</h3>
          <ul className="mt-3 space-y-2.5">
            {wavesModel.limitations.map((limitation) => (
              <li key={limitation} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {limitation}
              </li>
            ))}
          </ul>

          <h3 className="label-mono mt-7 text-muted">References</h3>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Sources for EEG physics and cortical oscillations, the Cooley–Tukey FFT algorithm, window
            analysis, and discrete-time signal processing. Bibliographic details were checked
            against publisher, IEEE, AMS, and DOI records.
          </p>
          <ReferenceList referenceIds={wavesModel.references} className="mt-3" />

          <div className="mt-7 rounded-sm border border-line bg-paper px-4 py-3.5">
            <p className="label-mono text-muted">Proposed future direction · not implemented</p>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Alpha rhythm from coupled cortical columns (Jansen–Rit model): this biophysical population
              model remains a future proposal. WAVES contains only the synthetic sinusoidal generator,
              spectral analysis workbench, and M8 synthetic Signal Lab described here.
            </p>
            <ReferenceList referenceIds={['jansen-rit-1995']} className="mt-3" />
          </div>
        </div>
      </div>
    </div>
  );

  /* ------------------------------------------------------------ shell wiring */

  const controlsNote = !modelRegistered
    ? 'The WAVES model is not registered, so runs are disabled.'
    : !validation.valid
      ? 'Fix the highlighted configuration issues to enable Run.'
      : isStale
        ? 'Controls changed. The displayed analysis is outdated — select Run to regenerate.'
        : 'Batch model: Run generates the synthetic signal and computes the full analysis atomically. Every Run adds a record to local history.';

  const headerStatus = (
    <>
      <Badge tone="positive" dot>
        Available · M2
      </Badge>
      <Badge tone="orange">Synthetic only</Badge>
      <Badge tone="neutral">
        {params.noiseLevelMv > 0 ? 'Seeded noise' : 'Deterministic · σ = 0'}
      </Badge>
      {!run ? (
        <Badge tone="neutral">No signal yet</Badge>
      ) : isStale ? (
        <Badge tone="warning">Outdated</Badge>
      ) : (
        <Badge tone="info" dot>
          Synthetic output
        </Badge>
      )}
    </>
  );

  return (
    <div>
      <div data-testid="waves-synthetic-label" className="border-b border-orange/40 bg-orange-wash">
        <p className="mx-auto w-full max-w-[1440px] px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-orange-text sm:px-6">Synthetic signal · Educational model · Not clinical EEG</p>
      </div>
      <ExperimentWorkspace
        eyebrow={`WAVES · Experiment W-01 · Model ${wavesModel.id} v${wavesModel.version}`}
        title="Synthetic Neural Signals & Spectral Analysis"
        description="Construct a synthetic neural-like signal from sinusoids and seeded noise, inspect it in time, and analyse its frequency content with a windowed FFT, band powers, and an STFT spectrogram. Every signal is synthetic: an educational model, not a patient recording and not clinical EEG."
        status={headerStatus}
        controls={
          <>
            <Button variant="primary" size="sm" onClick={handleRun} disabled={!canRun}>
              <Icon name="play" className="h-4 w-4" />
              Run
            </Button>
            <Button variant="secondary" size="sm" onClick={handleReset} disabled={!run}>
              <Icon name="reset" className="h-4 w-4" />
              Reset
            </Button>
          </>
        }
        controlsNote={controlsNote}
        visualization={visualization}
        parameters={
          <WavesControls
            params={params}
            validation={validation}
            onChangeParam={handleChangeParam}
            onRestoreDefaults={handleRestoreDefaults}
          />
        }
        results={results}
        sidePanel={<WavesRunRecord run={run} isStale={isStale} />}
        sidePanelTitle="Run record"
        explanation={explanation}
      />
    </div>
  );
}

/** WAVES shell: M2 spectral workbench and M8 multi-channel Signal Lab. */
export function WavesWorkspace() {
  const [mode, setMode] = useState<'workbench' | 'signal-lab'>('workbench');
  return (
    <div data-testid="waves-workspace">
      <div className="border-b border-line bg-raised print:hidden" data-print-hide>
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <p className="label-mono text-muted">WAVES · Synthetic neural signals · Spectral workbench and M8 Signal Lab</p>
          <nav aria-label="WAVES sections" className="flex flex-wrap gap-1 rounded-sm border border-line bg-paper p-1">
            {([
              { id: 'workbench', label: 'Spectral workbench' },
              { id: 'signal-lab', label: 'Signal Lab' },
            ] as const).map((item) => {
              const selected = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setMode(item.id)}
                  className={cn(
                    'min-h-9 rounded-xs px-3 text-sm transition-colors',
                    selected ? 'bg-ink font-medium text-paper' : 'text-ink-soft hover:bg-deep hover:text-ink',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </div>
      {mode === 'signal-lab' ? (
        <div>
          <h1 className="sr-only">WAVES Neural Signal Lab</h1>
          <SignalLab />
        </div>
      ) : (
        <WavesWorkbench />
      )}
    </div>
  );
}
