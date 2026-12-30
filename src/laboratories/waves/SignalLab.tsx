import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import {
  SignalLabEventPlot,
  SignalLabFilterPlot,
  SignalLabSpectrumPlot,
  SignalLabWaveformPlot,
  type SignalLabSpectrumMode,
} from '@/components/visualization/SignalLabPlots';
import { SpectrogramCanvas } from '@/components/visualization/WavesPlots';
import { cn } from '@/utils/cn';
import {
  SIGNAL_LAB_CHANNEL_MAX,
  SIGNAL_LAB_CHANNEL_MIN,
  SIGNAL_LAB_COMPONENTS_MAX,
  SIGNAL_LAB_COMPONENTS_MIN,
  SIGNAL_LAB_MAX_METADATA_LENGTH,
  SIGNAL_LAB_MAX_MIX_WEIGHT,
  SIGNAL_LAB_MAX_NAME_LENGTH,
  SIGNAL_LAB_MIN_MIX_WEIGHT,
  SIGNAL_LAB_NOISE_TRIALS,
  SIGNAL_LAB_SYNTHETIC_LABEL,
  cloneSignalLabConfig,
  decomposeSignalAnalysis,
  defaultSignalLabConfig,
  runSignalLab,
  validateSignalLabConfig,
  type EventRelatedConfig,
  type SignalChannelConfig,
  type SignalComponent,
  type SignalLabConfig,
  type SignalLabResult,
} from '@/engine/signals/waves/signalLab';
import {
  WAVES_DURATIONS_S,
  WAVES_SAMPLE_RATES_HZ,
  WAVES_WINDOW_OPTIONS,
  type WavesFilterMode,
  type WavesWindowFunction,
} from '@/engine/signals/waves/parameters';
import { NEURAL_BANDS } from '@/engine/signals/waves/parameters';
import {
  MAX_SIGNAL_LAB_IMPORT_CHARS,
  exportSignalLabJson,
  parseSignalLabImport,
  signalLabSamplesCsv,
} from '@/engine/signals/waves/signalLabExport';
import {
  createSignalLabResearchPackage,
  exportResearchPackageJson,
  researchPackageFilename,
} from '@/experiments/researchPackage';
import { useResearchPackageStore } from '@/stores/researchPackageStore';
import { collectValidationErrors } from '@/components/scientific/LabNumberField';

/**
 * M8 NEURAL SIGNAL LAB — interactive multi-channel synthetic signal analysis.
 * All computation is in `src/engine/signals/waves/signalLab.ts`, which reuses
 * the existing WAVES functions. This component only configures and displays.
 */

const SYNTHETIC_LABEL = SIGNAL_LAB_SYNTHETIC_LABEL;
const ZOOM_OPTIONS: readonly { readonly label: string; readonly seconds: number | null }[] = [
  { label: 'Full', seconds: null },
  { label: '1 s', seconds: 1 },
  { label: '0.5 s', seconds: 0.5 },
  { label: '0.25 s', seconds: 0.25 },
];

function downloadSignalText(filename: string, text: string, mime: string): boolean {
  try {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function windowLabel(value: WavesWindowFunction): string {
  if (value === 'hann') return 'Hann';
  if (value === 'hamming') return 'Hamming';
  return 'Rectangular';
}

function filterLabel(config: Pick<SignalLabConfig, 'filterMode' | 'filterLowHz' | 'filterHighHz'>): string {
  if (config.filterMode === 'none') return 'No filter';
  const name = config.filterMode === 'bandpass' ? 'Band-pass' : 'Band-stop';
  return `${name} ${fmt(config.filterLowHz, 2)}–${fmt(config.filterHighHz, 2)} Hz · zero-phase`;
}

interface NumberInputProps {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly onChange: (value: number) => void;
  readonly step?: number;
  readonly min?: number;
  readonly max?: number;
  readonly unit?: string;
  readonly error?: string;
  readonly className?: string;
}

function SignalNumberInput({
  id,
  label,
  value,
  onChange,
  step = 0.1,
  min,
  max,
  unit,
  error,
  className,
}: NumberInputProps) {
  const errorId = `${id}-error`;
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="block text-[11px] leading-snug text-ink-soft">
        {label}
        {unit ? <span className="ml-1 font-mono text-[10px] text-muted">({unit})</span> : null}
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        value={Number.isFinite(value) ? String(value) : ''}
        step={step}
        min={min}
        max={max}
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => {
          const raw = event.target.value;
          onChange(raw.trim() === '' ? Number.NaN : Number(raw));
        }}
        className={cn(
          'mt-1 h-8 w-full rounded-sm border bg-paper px-2 text-right font-mono text-[12.5px] text-ink',
          error ? 'border-danger' : 'border-line hover:border-line-strong',
        )}
      />
      {error ? (
        <p id={errorId} className="mt-1 text-[11px] leading-snug text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function SignalSelect({
  id,
  label,
  value,
  options,
  onChange,
  hint,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly onChange: (value: string) => void;
  readonly hint?: string;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-[11px] leading-snug text-ink-soft">
        {label}
      </label>
      <select
        id={id}
        value={value}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-8 w-full rounded-sm border border-line bg-paper px-2 text-sm text-ink hover:border-line-strong"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {hint ? <p className="mt-1 text-[10.5px] leading-snug text-muted">{hint}</p> : null}
    </div>
  );
}

function ChannelLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

function compactComponentsLabel(channel: { readonly components: readonly SignalComponent[] }): string {
  return channel.components
    .map(
      (component) =>
        `${fmt(component.frequencyHz, 1)} Hz · ${fmt(component.amplitudeMv, 2)} mV · φ ${fmt(component.phaseRad, 2)}`,
    )
    .join(' + ');
}

interface ResultTableProps {
  readonly headers: readonly string[];
  readonly rows: readonly (readonly ReactNode[])[];
  readonly caption: string;
  readonly testId?: string;
  readonly minWidth?: number;
}

function ResultTable({ headers, rows, caption, testId, minWidth = 560 }: ResultTableProps) {
  return (
    <div tabIndex={0} role="region" aria-label={`Scrollable table: ${caption}`} className="overflow-x-auto rounded-sm border border-line">
      <table
        data-testid={testId}
        className="w-full border-collapse text-left text-xs"
        style={{ minWidth }}
      >
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line-strong bg-raised">
            {headers.map((header) => (
              <th key={header} scope="col" className="label-mono px-3 py-2 text-muted">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) =>
                cellIndex === 0 ? (
                  <th
                    key={cellIndex}
                    scope="row"
                    className="px-3 py-1.5 text-left align-top font-medium leading-relaxed text-ink"
                  >
                    {cell}
                  </th>
                ) : (
                  <td
                    key={cellIndex}
                    className="px-3 py-1.5 align-top font-mono leading-relaxed text-ink-soft"
                  >
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export interface SignalLabProps {
  /** Optional initial configuration (cloned); defaults to two illustrative channels. */
  readonly initialConfig?: SignalLabConfig;
}

export function SignalLab({ initialConfig }: SignalLabProps = {}) {
  const [config, setConfig] = useState<SignalLabConfig>(() => {
    const base = defaultSignalLabConfig();
    return initialConfig ? cloneSignalLabConfig(initialConfig) : base;
  });
  const [result, setResult] = useState<SignalLabResult | null>(null);
  const [status, setStatus] = useState(
    'Configure two to four synthetic channels, then select Run analysis. Nothing is generated or plotted before a run.',
  );
  const [visibleIds, setVisibleIds] = useState<string[]>(() =>
    config.channels.map((channel) => channel.id),
  );
  const [showMix, setShowMix] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const [spectrumMode, setSpectrumMode] = useState<SignalLabSpectrumMode>('amplitude');
  const [filterTargetId, setFilterTargetId] = useState('mix');
  const [decompositionTargetId, setDecompositionTargetId] = useState(
    config.channels[0]?.id ?? 'mix',
  );
  const packages = useResearchPackageStore((state) => state.packages);
  const addResearchPackage = useResearchPackageStore((state) => state.addPackage);
  const [transferErrors, setTransferErrors] = useState<string[]>([]);
  const [transferWarnings, setTransferWarnings] = useState<string[]>([]);
  const [packageTitle, setPackageTitle] = useState('');
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const validation = useMemo(() => validateSignalLabConfig(config), [config]);
  const errors = useMemo(() => collectValidationErrors(validation), [validation]);
  const errorList = validation.issues.filter((issue) => issue.severity === 'error');
  const errorFor = (path: string): string | undefined => errors.get(path);
  const stale = result !== null && JSON.stringify(result.config) !== JSON.stringify(config);
  const canRun = validation.valid;

  const noteChange = () => {
    if (result) {
      setStatus(
        'Configuration changed. The displayed analysis belongs to the previous configuration and is marked outdated. Select Run analysis to recompute.',
      );
    }
  };

  const updateConfig = (patch: Partial<SignalLabConfig>) => {
    setConfig((previous) => ({ ...previous, ...patch }));
    noteChange();
  };

  const updateChannel = (channelId: string, updater: (channel: SignalChannelConfig) => SignalChannelConfig) => {
    setConfig((previous) => ({
      ...previous,
      channels: previous.channels.map((channel) => (channel.id === channelId ? updater(channel) : channel)),
    }));
    noteChange();
  };

  const updateComponent = (
    channelId: string,
    componentIndex: number,
    patch: Partial<SignalComponent>,
  ) => {
    updateChannel(channelId, (channel) => ({
      ...channel,
      components: channel.components.map((component, index) =>
        index === componentIndex ? { ...component, ...patch } : component,
      ),
    }));
  };

  const addComponent = (channelId: string) => {
    updateChannel(channelId, (channel) => {
      if (channel.components.length >= SIGNAL_LAB_COMPONENTS_MAX) return channel;
      return {
        ...channel,
        components: [...channel.components, { frequencyHz: 15, amplitudeMv: 0.3, phaseRad: 0 }],
      };
    });
  };

  const removeComponent = (channelId: string, componentIndex: number) => {
    updateChannel(channelId, (channel) => {
      if (channel.components.length <= SIGNAL_LAB_COMPONENTS_MIN) return channel;
      return {
        ...channel,
        components: channel.components.filter((_, index) => index !== componentIndex),
      };
    });
  };

  const addChannel = () => {
    if (config.channels.length >= SIGNAL_LAB_CHANNEL_MAX) return;
    const existing = new Set(config.channels.map((channel) => channel.id));
    let number = config.channels.length + 1;
    while (existing.has(`channel-${number}`)) number += 1;
    const id = `channel-${number}`;
    const channel: SignalChannelConfig = {
      id,
      name: `Channel ${ChannelLetter(config.channels.length)} · custom`,
      components: [{ frequencyHz: 12, amplitudeMv: 0.5, phaseRad: 0 }],
      noiseLevelMv: 0.1,
      seed: 31 + config.channels.length * 17,
    };
    setConfig((previous) => ({
      ...previous,
      channels: [...previous.channels, channel],
      mixWeights: [...previous.mixWeights, 1],
    }));
    setVisibleIds((previous) => [...previous, id]);
    noteChange();
  };

  const removeChannel = (channelId: string) => {
    if (config.channels.length <= SIGNAL_LAB_CHANNEL_MIN) return;
    const index = config.channels.findIndex((channel) => channel.id === channelId);
    if (index < 0) return;
    const remaining = config.channels.filter((channel) => channel.id !== channelId);
    setConfig((previous) => ({
      ...previous,
      channels: remaining,
      mixWeights: previous.mixWeights.filter((_, weightIndex) => weightIndex !== index),
    }));
    setVisibleIds((previous) => previous.filter((id) => id !== channelId));
    setFilterTargetId((previous) => (previous === channelId ? 'mix' : previous));
    setDecompositionTargetId((previous) =>
      previous === channelId ? (remaining[0]?.id ?? 'mix') : previous,
    );
    noteChange();
  };

  const updateMixWeight = (index: number, value: number) => {
    setConfig((previous) => ({
      ...previous,
      mixWeights: previous.mixWeights.map((weight, weightIndex) =>
        weightIndex === index ? value : weight,
      ),
    }));
    noteChange();
  };

  const updateEvent = (patch: Partial<EventRelatedConfig>) => {
    setConfig((previous) => ({ ...previous, event: { ...previous.event, ...patch } }));
    noteChange();
  };

  const handleRestoreDefaults = () => {
    const defaults = defaultSignalLabConfig();
    setConfig(defaults);
    setVisibleIds(defaults.channels.map((channel) => channel.id));
    setShowMix(false);
    setZoom(null);
    setSpectrumMode('amplitude');
    setFilterTargetId('mix');
    setDecompositionTargetId(defaults.channels[0]?.id ?? 'mix');
    setResult(null);
    setStatus('Defaults restored: two synthetic channels, 512 Hz, 2 s, Hann window, no filter. Select Run analysis.');
  };

  const handleReset = () => {
    setResult(null);
    setStatus('Displayed analysis cleared. Configuration is unchanged. Select Run analysis to recompute.');
  };

  const handleRun = () => {
    if (!validation.valid) return;
    try {
      const snapshot = cloneSignalLabConfig(config);
      const computed = runSignalLab(snapshot);
      setResult(computed);
      setStatus(
        `Analysis complete: ${computed.channels.length} synthetic channels · ${computed.sampleCount} samples at ${computed.sampleRateHz} Hz over ${computed.durationS} s · dominant peaks ${computed.channels
          .map((channel) => `${channel.name}: ${fmt(channel.analysis.dominantPeak.frequencyHz, 3)} Hz`)
          .join('; ')}.`,
      );
    } catch (error) {
      setResult(null);
      setStatus(error instanceof Error ? error.message : 'The Signal Lab analysis failed.');
    }
  };

  const handleExportJson = () => {
    try {
      const hasCurrentResult = result !== null && !stale;
      const text = exportSignalLabJson(config, hasCurrentResult && result ? { result } : {});
      if (downloadSignalText('signal-lab-config.json', text, 'application/json')) {
        setTransferErrors([]);
        setStatus(
          hasCurrentResult
            ? 'Exported the Signal Lab JSON file with configuration, provenance, assumptions, and the current actual analysis summary. Nothing was executed by the export.'
            : 'Exported the Signal Lab JSON file with configuration, provenance, and assumptions. No analysis summary was included because no current result is displayed.',
        );
      } else {
        setTransferErrors(['The JSON export was prepared, but this browser blocked the file download.']);
      }
    } catch (error) {
      setTransferErrors([error instanceof Error ? error.message : 'The Signal Lab JSON export failed.']);
    }
  };

  const handleExportCsv = () => {
    if (!result) return;
    if (downloadSignalText('signal-lab-samples.csv', signalLabSamplesCsv(result), 'text/csv;charset=utf-8')) {
      setTransferErrors([]);
      setStatus(
        `Downloaded CSV samples (${result.sampleCount} time points; time in s, analysed amplitudes in mV, one row per sample).`,
      );
    } else {
      setTransferErrors(['The CSV export was prepared, but this browser blocked the file download.']);
    }
  };

  const handleImportConfigFile = async (file: File | null | undefined) => {
    setTransferErrors([]);
    setTransferWarnings([]);
    if (!file) return;
    try {
      if (file.size > MAX_SIGNAL_LAB_IMPORT_CHARS * 4) {
        setTransferErrors([`The file is larger than the ${MAX_SIGNAL_LAB_IMPORT_CHARS.toLocaleString('en-US')} character import limit.`]);
        setStatus('Import failed: the selected file is too large.');
        return;
      }
      const text = await file.text();
      const parsed = parseSignalLabImport(text);
      if (!parsed.ok || !parsed.config) {
        setTransferErrors(parsed.errors.length > 0 ? [...parsed.errors] : ['The Signal Lab configuration could not be imported.']);
        setStatus('Import failed. No configuration was changed and nothing was executed.');
        return;
      }
      const imported = cloneSignalLabConfig(parsed.config);
      setConfig(imported);
      setVisibleIds(imported.channels.map((channel) => channel.id));
      setShowMix(false);
      setZoom(null);
      setFilterTargetId('mix');
      setDecompositionTargetId(imported.channels[0]?.id ?? 'mix');
      setResult(null);
      setTransferWarnings([...parsed.warnings]);
      setStatus(
        'Imported a Signal Lab JSON configuration. The file was validated as data only; nothing was executed. Select Run analysis to generate the synthetic signals.',
      );
    } catch {
      setTransferErrors(['The selected file could not be read.']);
      setStatus('Import failed: the selected file could not be read.');
    } finally {
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const handleSavePackage = () => {
    if (!validation.valid) return;
    try {
      const pkg = createSignalLabResearchPackage(config, {
        title: packageTitle.trim() === '' ? undefined : packageTitle.trim(),
        existing: packages,
      });
      const saved = addResearchPackage(pkg);
      if (!saved.ok) {
        setTransferErrors([saved.message]);
        setStatus(saved.message);
        return;
      }
      setTransferErrors([]);
      setStatus(
        `Saved research package “${pkg.title}” (${pkg.packageId}) to the local research package library. Saving explicitly ran the generator on the current configuration and stored the results, compact samples, provenance, and report. Open DISCOVERY → Research packages to inspect, export, or recompute it.`,
      );
    } catch (error) {
      setTransferErrors([error instanceof Error ? error.message : 'The research package could not be created.']);
      setStatus('The research package could not be created.');
    }
  };

  const handleDownloadCurrentPackage = () => {
    try {
      const pkg = createSignalLabResearchPackage(config, {
        title: packageTitle.trim() === '' ? undefined : packageTitle.trim(),
      });
      const text = exportResearchPackageJson(pkg);
      const filename = researchPackageFilename(pkg, 'json');
      if (downloadSignalText(filename, text, 'application/json')) {
        setTransferErrors([]);
        setStatus(
          `Prepared and downloaded research package ${pkg.packageId} (${filename}). The package was not added to the local package library.`,
        );
      } else {
        setTransferErrors(['The research package JSON was prepared, but this browser blocked the file download.']);
      }
    } catch (error) {
      setTransferErrors([error instanceof Error ? error.message : 'The research package could not be created.']);
    }
  };

  const toggleVisible = (id: string) => {
    setVisibleIds((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
    );
  };

  const decompositionSource =
    result === null
      ? null
      : decompositionTargetId === 'mix'
        ? { id: 'mix', label: result.mix.label, analysis: result.mix.analysis }
        : (() => {
            const channel =
              result.channels.find((item) => item.id === decompositionTargetId) ?? result.channels[0]!;
            return { id: channel.id, label: channel.name, analysis: channel.analysis };
          })();
  const decomposition = decompositionSource ? decomposeSignalAnalysis(decompositionSource.analysis) : [];

  const spectrogramSources =
    result === null
      ? []
      : [
          ...result.channels
            .filter((channel) => visibleIds.includes(channel.id))
            .map((channel) => ({
              id: channel.id,
              label: channel.name,
              spectrogram: channel.analysis.spectrogram,
              dominantHz: channel.analysis.dominantPeak.frequencyHz,
            })),
          ...(showMix
            ? [
                {
                  id: 'mix',
                  label: result.mix.label,
                  spectrogram: result.mix.analysis.spectrogram,
                  dominantHz: result.mix.analysis.dominantPeak.frequencyHz,
                },
              ]
            : []),
        ];

  return (
    <section
      aria-labelledby="signal-lab-heading"
      data-testid="signal-lab"
      className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 sm:py-8"
    >
      <div
        data-testid="signal-lab-synthetic-label"
        className="rounded-sm border border-orange/40 bg-orange-wash px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-orange-text"
      >
        {SYNTHETIC_LABEL}
      </div>

      <header className="border-b border-line pb-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[56rem]">
            <p className="label-mono text-orange-text">WAVES · NEURAL SIGNAL LAB · M8</p>
            <h2
              id="signal-lab-heading"
              className="mt-2 font-display text-[clamp(2rem,4.4vw,3rem)] leading-[1.03] tracking-[-0.01em] text-ink"
            >
              Multi-channel synthetic signal analysis
            </h2>
            <p className="mt-3 max-w-[74ch] text-sm leading-relaxed text-ink-soft">
              Configure two to four independently defined synthetic channels, mix them with explicit
              weights, and inspect their waveforms, spectra, PSD, bands, filtered signals, and
              spectrograms. Every channel uses the existing WAVES synthetic generator and FFT
              pipeline. Signals are synthetic teaching data, not clinical EEG.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="orange">Synthetic only</Badge>
            <Badge tone="neutral">2–4 channels</Badge>
            <Badge tone="neutral">Reuses WAVES FFT &amp; filter</Badge>
          </div>
        </div>
      </header>

      <div className="grid gap-x-8 gap-y-8 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <section aria-labelledby="signal-lab-sampling-heading" className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <h3 id="signal-lab-sampling-heading" className="font-display text-2xl leading-tight text-ink">
                1 · Sampling, window, and filter
              </h3>
              <Button variant="ghost" size="sm" onClick={handleRestoreDefaults}>
                Restore defaults
              </Button>
            </div>
            <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-4">
              <SignalSelect
                id="signal-lab-sample-rate"
                label="Sample rate"
                value={String(config.sampleRateHz)}
                options={WAVES_SAMPLE_RATES_HZ.map((rate) => ({
                  value: String(rate),
                  label: `${rate} Hz · Nyquist ${rate / 2} Hz`,
                }))}
                onChange={(value) => updateConfig({ sampleRateHz: Number(value) })}
              />
              <SignalSelect
                id="signal-lab-duration"
                label="Duration"
                value={String(config.durationS)}
                options={WAVES_DURATIONS_S.map((duration) => ({
                  value: String(duration),
                  label: `${duration} s`,
                }))}
                onChange={(value) => updateConfig({ durationS: Number(value) })}
              />
              <SignalSelect
                id="signal-lab-window"
                label="Analysis window"
                value={config.windowFunction}
                options={WAVES_WINDOW_OPTIONS.map((windowOption) => ({
                  value: windowOption,
                  label: windowLabel(windowOption),
                }))}
                onChange={(value) => updateConfig({ windowFunction: value as WavesWindowFunction })}
              />
              <SignalSelect
                id="signal-lab-filter-mode"
                label="Filter mode"
                value={config.filterMode}
                options={[
                  { value: 'none', label: 'None' },
                  { value: 'bandpass', label: 'Band-pass' },
                  { value: 'bandstop', label: 'Band-stop' },
                ]}
                onChange={(value) => updateConfig({ filterMode: value as WavesFilterMode })}
              />
            </div>
            {config.filterMode !== 'none' ? (
              <div className="grid gap-3 border-t border-line px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-4">
                <SignalNumberInput
                  id="signal-lab-filter-low"
                  label="Lower cutoff"
                  unit="Hz"
                  value={config.filterLowHz}
                  step={0.5}
                  min={1}
                  error={errorFor('filterLowHz')}
                  onChange={(value) => updateConfig({ filterLowHz: value })}
                />
                <SignalNumberInput
                  id="signal-lab-filter-high"
                  label="Upper cutoff"
                  unit="Hz"
                  value={config.filterHighHz}
                  step={0.5}
                  min={1}
                  error={errorFor('filterHighHz')}
                  onChange={(value) => updateConfig({ filterHighHz: value })}
                />
                <p className="sm:col-span-2 lg:col-span-2 self-end text-[11px] leading-relaxed text-muted">
                  Zero-phase raised-cosine edges (1 Hz half-width), applied to every channel and to
                  the weighted mix before analysis. Filtering is circular over the record.
                </p>
              </div>
            ) : null}
            <p
              className="border-t border-line px-4 py-2.5 text-[11px] leading-relaxed text-muted sm:px-5"
              data-testid="signal-lab-sampling-summary"
            >
              {validation.valid
                ? `N = ${Math.round(config.sampleRateHz * config.durationS)} samples · fs = ${config.sampleRateHz} Hz · Δf = fs / N = ${fmt(config.sampleRateHz / Math.round(config.sampleRateHz * config.durationS), 4)} Hz · Nyquist = ${fmt(config.sampleRateHz / 2, 1)} Hz · ${windowLabel(config.windowFunction)} window · ${filterLabel(config)}`
                : 'Fix the highlighted configuration issues to enable the analysis.'}
            </p>
          </section>

          <section aria-labelledby="signal-lab-channels-heading" className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <div>
                <h3 id="signal-lab-channels-heading" className="font-display text-2xl leading-tight text-ink">
                  2 · Synthetic channels ({config.channels.length} of {SIGNAL_LAB_CHANNEL_MAX})
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  Each component adds A·sin(2π f t + φ); optional noise is seeded Gaussian noise. All
                  channels share the sampling and filter settings above.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={addChannel}
                disabled={config.channels.length >= SIGNAL_LAB_CHANNEL_MAX}
              >
                Add channel
              </Button>
            </div>
            {errorFor('channels') ? (
              <p role="alert" className="border-b border-line px-4 py-2 text-xs text-danger sm:px-5">
                {errorFor('channels')}
              </p>
            ) : null}
            <div className="divide-y divide-line">
              {config.channels.map((channel, channelIndex) => {
                const prefix = `channels.${channelIndex}`;
                const canRemoveChannel = config.channels.length > SIGNAL_LAB_CHANNEL_MIN;
                return (
                  <div key={channel.id} className="space-y-3 px-4 py-4 sm:px-5" data-testid={`signal-lab-channel-config-${channelIndex + 1}`}>
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <label
                          htmlFor={`signal-lab-channel-${channelIndex + 1}-name`}
                          className="label-mono block text-[10px] text-muted"
                        >
                          Channel {channelIndex + 1} name
                        </label>
                        <input
                          id={`signal-lab-channel-${channelIndex + 1}-name`}
                          type="text"
                          value={channel.name}
                          maxLength={SIGNAL_LAB_MAX_NAME_LENGTH}
                          aria-label={`Channel ${channelIndex + 1} name`}
                          aria-invalid={errorFor(`${prefix}.name`) ? true : undefined}
                          onChange={(event) =>
                            updateChannel(channel.id, (current) => ({ ...current, name: event.target.value }))
                          }
                          className={cn(
                            'mt-1 h-9 w-full rounded-sm border bg-paper px-2.5 text-sm text-ink',
                            errorFor(`${prefix}.name`) ? 'border-danger' : 'border-line hover:border-line-strong',
                          )}
                        />
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeChannel(channel.id)}
                        disabled={!canRemoveChannel}
                        aria-label={`Remove Channel ${channelIndex + 1}`}
                      >
                        Remove channel
                      </Button>
                    </div>
                    {errorFor(`${prefix}.name`) ? (
                      <p className="text-xs text-danger">{errorFor(`${prefix}.name`)}</p>
                    ) : null}
                    <div>
                      <label
                        htmlFor={`signal-lab-channel-${channelIndex + 1}-metadata`}
                        className="label-mono block text-[10px] text-muted"
                      >
                        Channel {channelIndex + 1} metadata (optional)
                      </label>
                      <input
                        id={`signal-lab-channel-${channelIndex + 1}-metadata`}
                        data-testid={`signal-lab-channel-${channelIndex + 1}-metadata`}
                        type="text"
                        value={channel.metadata ?? ''}
                        maxLength={SIGNAL_LAB_MAX_METADATA_LENGTH}
                        placeholder="e.g. synthetic left-hemisphere proxy · no clinical meaning"
                        aria-label={`Channel ${channelIndex + 1} metadata`}
                        aria-invalid={errorFor(`${prefix}.metadata`) ? true : undefined}
                        onChange={(event) =>
                          updateChannel(channel.id, (current) => ({ ...current, metadata: event.target.value }))
                        }
                        className={cn(
                          'mt-1 h-9 w-full rounded-sm border bg-paper px-2.5 text-sm text-ink',
                          errorFor(`${prefix}.metadata`) ? 'border-danger' : 'border-line hover:border-line-strong',
                        )}
                      />
                      {errorFor(`${prefix}.metadata`) ? (
                        <p className="mt-1 text-xs text-danger">{errorFor(`${prefix}.metadata`)}</p>
                      ) : null}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <SignalNumberInput
                        id={`signal-lab-channel-${channelIndex + 1}-noise`}
                        label={`Channel ${channelIndex + 1} noise level σ`}
                        unit="mV"
                        value={channel.noiseLevelMv}
                        step={0.05}
                        min={0}
                        error={errorFor(`${prefix}.noiseLevelMv`)}
                        onChange={(value) => updateChannel(channel.id, (current) => ({ ...current, noiseLevelMv: value }))}
                      />
                      <SignalNumberInput
                        id={`signal-lab-channel-${channelIndex + 1}-seed`}
                        label={`Channel ${channelIndex + 1} seed`}
                        value={channel.seed}
                        step={1}
                        min={0}
                        error={errorFor(`${prefix}.seed`)}
                        onChange={(value) => updateChannel(channel.id, (current) => ({ ...current, seed: value }))}
                      />
                      <SignalNumberInput
                        id={`signal-lab-channel-${channelIndex + 1}-weight`}
                        label={`Channel ${channelIndex + 1} mix weight`}
                        value={config.mixWeights[channelIndex] ?? Number.NaN}
                        step={0.1}
                        min={SIGNAL_LAB_MIN_MIX_WEIGHT}
                        max={SIGNAL_LAB_MAX_MIX_WEIGHT}
                        error={errorFor(`mixWeights.${channelIndex}`)}
                        onChange={(value) => updateMixWeight(channelIndex, value)}
                      />
                    </div>
                    {errorFor('mixWeights') ? <p className="text-xs text-danger">{errorFor('mixWeights')}</p> : null}

                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="label-mono text-[10px] text-muted">
                          Sinusoidal components · {channel.components.length} of {SIGNAL_LAB_COMPONENTS_MAX}
                        </p>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => addComponent(channel.id)}
                          disabled={channel.components.length >= SIGNAL_LAB_COMPONENTS_MAX}
                          aria-label={`Add component to Channel ${channelIndex + 1}`}
                        >
                          Add component
                        </Button>
                      </div>
                      {errorFor(`${prefix}.components`) ? (
                        <p className="mt-1 text-xs text-danger">{errorFor(`${prefix}.components`)}</p>
                      ) : null}
                      <ul className="mt-2 space-y-2" aria-label={`Channel ${channelIndex + 1} components`}>
                        {channel.components.map((component, componentIndex) => {
                          const cPrefix = `${prefix}.components.${componentIndex}`;
                          const labelPrefix = `Channel ${channelIndex + 1} component ${componentIndex + 1}`;
                          return (
                            <li
                              key={componentIndex}
                              className="grid gap-2 rounded-sm border border-line bg-paper px-2.5 py-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
                            >
                              <SignalNumberInput
                                id={`signal-lab-channel-${channelIndex + 1}-component-${componentIndex + 1}-frequency`}
                                label={`${labelPrefix} frequency`}
                                unit="Hz"
                                value={component.frequencyHz}
                                step={0.5}
                                min={0}
                                error={errorFor(`${cPrefix}.frequencyHz`)}
                                onChange={(value) => updateComponent(channel.id, componentIndex, { frequencyHz: value })}
                              />
                              <SignalNumberInput
                                id={`signal-lab-channel-${channelIndex + 1}-component-${componentIndex + 1}-amplitude`}
                                label={`${labelPrefix} amplitude`}
                                unit="mV"
                                value={component.amplitudeMv}
                                step={0.05}
                                min={0}
                                error={errorFor(`${cPrefix}.amplitudeMv`)}
                                onChange={(value) => updateComponent(channel.id, componentIndex, { amplitudeMv: value })}
                              />
                              <SignalNumberInput
                                id={`signal-lab-channel-${channelIndex + 1}-component-${componentIndex + 1}-phase`}
                                label={`${labelPrefix} phase`}
                                unit="rad"
                                value={component.phaseRad}
                                step={0.1}
                                error={errorFor(`${cPrefix}.phaseRad`)}
                                onChange={(value) => updateComponent(channel.id, componentIndex, { phaseRad: value })}
                              />
                              <button
                                type="button"
                                onClick={() => removeComponent(channel.id, componentIndex)}
                                disabled={channel.components.length <= SIGNAL_LAB_COMPONENTS_MIN}
                                aria-label={`Remove component ${componentIndex + 1} from Channel ${channelIndex + 1}`}
                                className="min-h-8 self-end rounded-sm px-2 font-mono text-[10px] uppercase tracking-[0.06em] text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                Remove
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section aria-labelledby="signal-lab-event-heading" className="rounded-sm border border-line bg-raised">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h3 id="signal-lab-event-heading" className="font-display text-2xl leading-tight text-ink">
                3 · Synthetic event-related demonstration
              </h3>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                Adds a smooth synthetic response burst to Channel 1 background activity, repeats it
                with seeded noise, and averages trials. This is an educational averaging
                demonstration, not a real event-related potential (ERP).
              </p>
            </div>
            <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-3">
              <SignalNumberInput
                id="signal-lab-event-time"
                label="Event time"
                unit="s"
                value={config.event.eventTimeS}
                step={0.1}
                min={0.1}
                error={errorFor('event.eventTimeS')}
                onChange={(value) => updateEvent({ eventTimeS: value })}
              />
              <SignalNumberInput
                id="signal-lab-event-latency"
                label="Response latency"
                unit="s"
                value={config.event.responseLatencyS}
                step={0.05}
                min={0}
                error={errorFor('event.responseLatencyS')}
                onChange={(value) => updateEvent({ responseLatencyS: value })}
              />
              <SignalNumberInput
                id="signal-lab-event-response-duration"
                label="Response duration"
                unit="s"
                value={config.event.responseDurationS}
                step={0.05}
                min={0.01}
                error={errorFor('event.responseDurationS')}
                onChange={(value) => updateEvent({ responseDurationS: value })}
              />
              <SignalNumberInput
                id="signal-lab-event-response-frequency"
                label="Response frequency"
                unit="Hz"
                value={config.event.responseFrequencyHz}
                step={0.5}
                min={0}
                error={errorFor('event.responseFrequencyHz')}
                onChange={(value) => updateEvent({ responseFrequencyHz: value })}
              />
              <SignalNumberInput
                id="signal-lab-event-response-amplitude"
                label="Response amplitude"
                unit="mV"
                value={config.event.responseAmplitudeMv}
                step={0.1}
                min={0}
                error={errorFor('event.responseAmplitudeMv')}
                onChange={(value) => updateEvent({ responseAmplitudeMv: value })}
              />
              <SignalNumberInput
                id="signal-lab-event-trials"
                label="Trial count"
                value={config.event.trialCount}
                step={1}
                min={1}
                max={50}
                error={errorFor('event.trialCount')}
                onChange={(value) => updateEvent({ trialCount: value })}
              />
            </div>
          </section>
        </div>

        <aside className="min-w-0 space-y-5 lg:col-span-5">
          <section aria-labelledby="signal-lab-run-heading" className="rounded-sm border border-line bg-raised lg:sticky lg:top-4">
            <h3 id="signal-lab-run-heading" className="border-b border-line px-4 py-3 font-display text-2xl leading-tight text-ink">
              4 · Review &amp; run
            </h3>
            <div className="px-4 py-4">
              <dl className="space-y-2.5 text-sm">
                {[
                  ['Channels', `${config.channels.length} synthetic channel${config.channels.length === 1 ? '' : 's'} · weighted mix`],
                  ['Sampling', `${config.sampleRateHz} Hz · ${config.durationS} s · ${windowLabel(config.windowFunction)} window`],
                  ['Filter', filterLabel(config)],
                  ['Noise', 'Optional seeded Gaussian noise per channel (mulberry32 + Box–Muller)'],
                  ['Event demo', config.channels[0] && config.channels[0].noiseLevelMv > 0
                    ? `${config.event.trialCount} seeded trials, averaged`
                    : `${config.event.trialCount} identical trials averaged (Channel 1 σ = 0)`],
                  ['Scientific scope', 'Synthetic teaching signals · not clinical EEG · not real ERP'],
                ].map(([term, value]) => (
                  <div key={term} className="grid grid-cols-[7.5rem_1fr] gap-3 border-b border-line/70 pb-2 last:border-b-0 last:pb-0">
                    <dt className="label-mono pt-0.5 text-[10px] text-muted">{term}</dt>
                    <dd className="min-w-0 text-xs leading-relaxed text-ink-soft [overflow-wrap:anywhere]">{value}</dd>
                  </div>
                ))}
              </dl>

              {errorList.length > 0 ? (
                <div role="alert" data-testid="signal-lab-errors" className="mt-4 rounded-sm border border-danger/50 bg-danger-wash px-3 py-2.5">
                  <p className="text-xs font-medium text-danger">
                    {errorList.length === 1
                      ? '1 configuration issue must be fixed before a run:'
                      : `${errorList.length} configuration issues must be fixed before a run:`}
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[11px] leading-relaxed text-danger">
                    {errorList.slice(0, 8).map((issue, index) => (
                      <li key={`${issue.path}-${index}`}>{issue.message}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-4 border-l-2 border-positive pl-3 text-xs leading-relaxed text-positive">
                  Configuration is valid. Run analysis generates every channel, applies the selected
                  filter, mixes the channels, and computes all analyses from actual synthetic output.
                </p>
              )}

              <p role="status" aria-live="polite" data-testid="signal-lab-status" className="mt-3 min-h-5 text-xs leading-relaxed text-muted">
                {status}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button variant="primary" size="sm" onClick={handleRun} disabled={!canRun} data-testid="signal-lab-run">
                  Run analysis
                </Button>
                <Button variant="secondary" size="sm" onClick={handleReset} disabled={!result}>
                  Reset
                </Button>
                {stale ? <Badge tone="warning">Outdated</Badge> : result ? <Badge tone="info" dot>Current analysis</Badge> : null}
              </div>

              <p className="mt-3 text-[11px] leading-relaxed text-muted">
                Model: {SYNTHETIC_LABEL}. Noise uses the same seeded generator as WAVES; σ = 0 draws no
                random numbers. Seeded runs repeat on the same runtime, but bit-identical output
                across platforms is not promised.
              </p>

              <div className="mt-4 rounded-sm border border-line bg-paper px-3.5 py-3" data-testid="signal-lab-transfer">
                <p className="label-mono text-muted">Export, import, and research packages</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={handleExportJson} data-testid="signal-export-json">
                    Export JSON
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleExportCsv}
                    disabled={!result}
                    data-testid="signal-export-csv"
                  >
                    Download CSV samples
                  </Button>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                  JSON contains the configuration, provenance, assumptions, and the current actual analysis
                  summary when up to date. CSV contains analysed samples of the displayed result (time in s,
                  amplitudes in mV).
                </p>
                <div className="mt-3">
                  <label htmlFor="signal-import-file" className="text-xs font-medium text-ink">
                    Import Signal Lab JSON
                  </label>
                  <input
                    ref={importInputRef}
                    id="signal-import-file"
                    data-testid="signal-import-file"
                    type="file"
                    accept=".json,application/json"
                    onChange={(event) => void handleImportConfigFile(event.target.files?.[0])}
                    className="mt-1 block w-full max-w-full text-xs text-ink-soft file:mr-2 file:rounded-sm file:border file:border-line file:bg-raised file:px-2.5 file:py-1.5 file:text-xs file:text-ink"
                  />
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">
                    Imported files are validated as data only and never executed. Importing replaces the form,
                    clears displayed results, and requires an explicit Run analysis.
                  </p>
                </div>
                {transferErrors.length > 0 ? (
                  <div role="alert" data-testid="signal-lab-transfer-errors" className="mt-2 rounded-sm border border-danger/50 bg-danger-wash px-3 py-2 text-xs leading-relaxed text-danger">
                    <ul className="list-disc space-y-1 pl-4">
                      {transferErrors.map((message) => (
                        <li key={message}>{message}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {transferWarnings.length > 0 ? (
                  <div role="status" data-testid="signal-lab-transfer-warnings" className="mt-2 rounded-sm border border-info/40 bg-raised px-3 py-2 text-xs leading-relaxed text-ink-soft">
                    <ul className="list-disc space-y-1 pl-4">
                      {transferWarnings.map((message) => (
                        <li key={message}>{message}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <div className="mt-3 border-t border-line pt-3">
                  <label htmlFor="signal-package-title" className="text-xs font-medium text-ink">
                    Research package title <span className="font-normal text-muted">(optional)</span>
                  </label>
                  <input
                    id="signal-package-title"
                    data-testid="signal-package-title"
                    type="text"
                    value={packageTitle}
                    maxLength={300}
                    placeholder="Signal Lab · synthetic multichannel signal"
                    onChange={(event) => setPackageTitle(event.target.value)}
                    className="mt-1 h-9 w-full rounded-sm border border-line bg-bg px-2.5 text-sm text-ink"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleSavePackage}
                      disabled={!validation.valid}
                      data-testid="signal-save-package"
                    >
                      Save as research package
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleDownloadCurrentPackage}
                      disabled={!validation.valid}
                      data-testid="signal-download-package"
                    >
                      Download package JSON
                    </Button>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                    Research packages are stored in a separate local library ({packages.length} saved); nothing is
                    uploaded. Creating a package explicitly runs the generator on the current valid configuration,
                    stores the configuration hash and compact actual results, and never executes on import.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <div className="rounded-sm border border-line bg-raised px-4 py-4">
            <h3 className="font-display text-xl leading-tight text-ink">How to read this lab</h3>
            <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-ink-soft">
              <li className="border-l-2 border-line-strong pl-3">
                <strong className="font-medium text-ink">Time domain:</strong> the waveform plot shows
                the analysed signal of each visible channel (after filtering when active).
              </li>
              <li className="border-l-2 border-line-strong pl-3">
                <strong className="font-medium text-ink">Frequency domain:</strong> the spectrum and PSD
                are single-sided windowed FFT outputs. Peak frequencies are bin centres spaced by
                Δf = fs / N.
              </li>
              <li className="border-l-2 border-line-strong pl-3">
                <strong className="font-medium text-ink">Mixing and decomposition:</strong> the mix is a
                weighted sample-wise sum. FFT peak listing is a spectral decomposition, not a unique
                recovery of the generating components.
              </li>
              <li className="border-l-2 border-line-strong pl-3">
                <strong className="font-medium text-ink">Averaging:</strong> the event demonstration
                shows how averaging repeated trials suppresses independent noise when Channel 1 has
                noise (with σ = 0 every trial is identical); it is not
                evidence about any brain response.
              </li>
            </ul>
          </div>
        </aside>
      </div>

      {result === null ? (
        <div
          data-testid="signal-lab-empty"
          className="rounded-sm border border-dashed border-line-strong bg-raised px-5 py-10 sm:px-8"
        >
          <p className="label-mono text-orange-text">Awaiting analysis</p>
          <h3 className="mt-2 font-display text-2xl leading-tight text-ink">No computed signal analysis yet</h3>
          <p className="mt-2 max-w-[66ch] text-sm leading-relaxed text-ink-soft">
            Select Run analysis to generate the synthetic channels, compute their time-domain and
            frequency-domain views, compare channels, and run the noise and synthetic event
            demonstrations. No waveform, spectrum, or spectrogram is shown before a run.
          </p>
          <p className="mt-4 border-l-2 border-orange pl-3 text-xs leading-relaxed text-ink-soft">
            {SYNTHETIC_LABEL}
          </p>
        </div>
      ) : (
        <div className="space-y-6" data-testid="signal-lab-results">
          {stale ? (
            <p className="rounded-sm border border-warning/40 bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning">
              Outdated analysis: the plots and tables below were computed with the previous
              configuration. Select Run analysis to compute the current configuration.
            </p>
          ) : null}

          <section aria-labelledby="signal-lab-summary-heading" className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <h3 id="signal-lab-summary-heading" className="font-display text-2xl leading-tight text-ink">
                Analysis summary
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={stale ? 'warning' : 'info'} dot>
                  {stale ? 'Outdated' : 'Synthetic output'}
                </Badge>
                <Badge tone="neutral">Actual computed values</Badge>
              </div>
            </div>
            <dl data-testid="signal-lab-summary" className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
              {[
                ['Channels', String(result.channels.length)],
                ['Samples', `${result.sampleCount} · fs ${result.sampleRateHz} Hz · ${result.durationS} s`],
                ['Δf / Nyquist', `${fmt(result.frequencyResolutionHz, 4)} Hz / ${fmt(result.nyquistHz, 1)} Hz`],
                ['Window', `${windowLabel(result.windowFunction)} periodic`],
                ['Filter', filterLabel(result)],
                ['Randomness', result.channels.some((channel) => channel.randomness === 'seeded') ? 'Seeded noise on at least one channel' : 'Deterministic · all σ = 0'],
                ['Mix weights', result.mix.weights.map((weight) => fmt(weight, 2)).join(' · ')],
                ['Event trials', result.channels[0]?.randomness === 'seeded'
                  ? `${result.eventRelated.trialCount} seeded trials averaged`
                  : `${result.eventRelated.trialCount} identical trials averaged (Channel 1 σ = 0)`],
              ].map(([term, value]) => (
                <div key={term} className="min-w-0 bg-raised px-4 py-3">
                  <dt className="label-mono text-[10px] text-muted">{term}</dt>
                  <dd className="mt-1.5 break-words font-mono text-[12px] leading-snug text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="signal-lab-visibility-heading" className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
            <h3 id="signal-lab-visibility-heading" className="font-display text-xl leading-tight text-ink">
              Plot visibility &amp; display controls
            </h3>
            <fieldset className="mt-2">
              <legend className="sr-only">Choose visible synthetic channels</legend>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {result.channels.map((channel, index) => (
                  <label key={channel.id} className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={visibleIds.includes(channel.id)}
                      onChange={() => toggleVisible(channel.id)}
                      aria-label={`Show ${channel.name} on plots`}
                      className="h-4 w-4 accent-[var(--jade)]"
                    />
                    <span className="inline-block h-2.5 w-4 rounded-[1px]" aria-hidden="true" style={{ background: ['var(--viz-signal)', 'var(--viz-node-jade)', 'var(--viz-node)', 'var(--viz-node-inhib)'][index % 4] }} />
                    {channel.name}
                  </label>
                ))}
                <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={showMix}
                    onChange={(event) => setShowMix(event.target.checked)}
                    aria-label="Show weighted mix on plots"
                    className="h-4 w-4 accent-[var(--jade)]"
                  />
                  Show weighted mix
                </label>
              </div>
            </fieldset>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
              <div role="group" aria-label="Time-axis zoom" className="flex flex-wrap items-center gap-1 rounded-sm border border-line bg-paper p-1">
                <span className="px-2 font-mono text-[10px] uppercase tracking-[0.08em] text-muted">Window</span>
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
                        selected ? 'bg-ink font-medium text-paper' : 'text-ink-soft hover:bg-deep hover:text-ink',
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              <div role="group" aria-label="Spectrum quantity" className="flex flex-wrap items-center gap-1 rounded-sm border border-line bg-paper p-1">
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
                        selected ? 'bg-ink font-medium text-paper' : 'text-ink-soft hover:bg-deep hover:text-ink',
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <FigureFrame
            figureId="Fig. SL-01"
            title="Multi-channel synthetic waveforms · time domain"
            aside={
              <div className="flex flex-wrap items-center gap-2">
                {stale ? <Badge tone="warning">Outdated</Badge> : <Badge tone="info" dot>Analysed signals</Badge>}
                <span className="font-mono text-[10px] text-muted">
                  {zoom === null ? `0–${fmt(result.durationS, 2)} s` : `0–${fmt(Math.min(zoom, result.durationS), 2)} s`}
                </span>
              </div>
            }
            caption={`Analysed synthetic signals (after ${result.filtered ? `${result.filterMode} filtering, ${fmt(result.filterLowHz, 2)}–${fmt(result.filterHighHz, 2)} Hz` : 'no filtering'}) for visible channels. Axes: time in seconds, amplitude in millivolts. Channel visibility and the weighted mix are controlled above. The time window is selected with the Window controls; no interpolation or resampling is applied beyond drawing every Nth sample when needed.`}
          >
            <SignalLabWaveformPlot result={result} visibleIds={visibleIds} showMix={showMix} zoomS={zoom} />
          </FigureFrame>

          <FigureFrame
            figureId="Fig. SL-02"
            title={`Frequency domain · ${spectrumMode === 'amplitude' ? 'amplitude spectrum' : 'PSD'}`}
            aside={stale ? <Badge tone="warning">Outdated</Badge> : <Badge tone="info">Synthetic output</Badge>}
            caption={`Single-sided ${spectrumMode === 'amplitude' ? 'amplitude spectrum (mV)' : 'power spectral density (mV²/Hz)'} computed with the ${windowLabel(result.windowFunction)} window over all ${result.sampleCount} samples (no zero-padding). Δf = fs/N = ${fmt(result.frequencyResolutionHz, 4)} Hz; Nyquist = ${fmt(result.nyquistHz, 1)} Hz. Amplitude is coherent-gain corrected; PSD uses c_k·|X[k]|²/(fs·Σw²). Peak frequencies are bin centres, so a component can lie up to half a bin away and neighbouring components can merge within the window main lobe. Bands are conventional half-open ranges.`}
          >
            <SignalLabSpectrumPlot
              result={result}
              visibleIds={visibleIds}
              showMix={showMix}
              mode={spectrumMode}
            />
          </FigureFrame>

          <section aria-labelledby="signal-lab-comparison-heading" className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
            <h3 id="signal-lab-comparison-heading" className="font-display text-2xl leading-tight text-ink">
              Channel comparison &amp; summary table
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Comparison uses each channel’s analysed signal (after filtering when active). Pearson
              correlation is undefined when either signal has zero variance; RMS difference and
              maximum absolute difference are in mV. These are descriptive comparisons of synthetic
              signals.
            </p>
            <div className="mt-3 space-y-4">
              <ResultTable
                testId="signal-lab-comparison-table"
                caption="Pairwise comparison of analysed synthetic channels"
                headers={['Channel pair', 'Pearson r', 'RMS difference (mV)', 'Max |difference| (mV)']}
                rows={result.comparisons.map((comparison) => [
                  `${comparison.aName} ↔ ${comparison.bName}`,
                  comparison.correlation === null ? 'Undefined (zero variance)' : fmt(comparison.correlation, 3),
                  fmt(comparison.rmsDifferenceMv, 4),
                  fmt(comparison.maxAbsDifferenceMv, 4),
                ])}
              />
              <ResultTable
                testId="signal-lab-cross-correlation-table"
                caption="Mean-centred normalized cross-correlation between analysed synthetic channels at integer lags with at least 50% overlap; positive lag means channel B follows channel A"
                headers={['Channel pair (A → B)', 'Best lag (samples)', 'Best lag (s)', 'Coefficient at best lag', 'Zero-lag coefficient', 'Max |lag| (samples)']}
                rows={result.crossCorrelations.map((item) => [
                  `${item.aName} → ${item.bName}`,
                  String(item.bestLagSamples),
                  fmt(item.bestLagS, 5),
                  item.coefficientAtBestLag === null ? 'Undefined (zero variance)' : fmt(item.coefficientAtBestLag, 3),
                  item.zeroLagCoefficient === null ? 'Undefined (zero variance)' : fmt(item.zeroLagCoefficient, 3),
                  String(item.maxLagSamples),
                ])}
              />
              <p className="text-[11px] leading-relaxed text-muted">
                Cross-correlation is computed on mean-centred analysed signals at integer lags with at least 50%
                overlap (|lag| ≤ floor(N/2)). The best lag maximises |coefficient| with ties broken by smaller |lag|
                and then negative lag; a positive lag means the pattern of channel A appears later in channel B (B
                follows A). It is a descriptive similarity measure for these synthetic signals only, not evidence of
                anatomical or functional connectivity or of a real directional influence.
              </p>
              <ResultTable
                testId="signal-lab-channel-table"
                caption="Per-channel synthetic analysis summary"
                headers={['Channel', 'Components', 'Dominant peak (Hz)', 'Peak amplitude (mV)', 'RMS (mV)', 'Noise / seed']}
                rows={[
                  ...result.channels.map((channel) => [
                    channel.metadata.trim().length > 0
                      ? `${channel.name} · metadata: ${channel.metadata}`
                      : channel.name,
                    compactComponentsLabel(channel) || '—',
                    fmt(channel.analysis.dominantPeak.frequencyHz, 3),
                    fmt(channel.analysis.dominantPeak.amplitudeMv, 3),
                    fmt(channel.analysis.stats.rmsMv, 4),
                    channel.randomness === 'seeded'
                      ? `σ ${fmt(channel.noiseLevelMv, 2)} mV · seed ${channel.seedUsed} (mulberry32)`
                      : 'σ 0 · deterministic, seed unused',
                  ]),
                  [
                    result.mix.label,
                    `weights [${result.mix.weights.map((weight) => fmt(weight, 2)).join(', ')}]`,
                    fmt(result.mix.analysis.dominantPeak.frequencyHz, 3),
                    fmt(result.mix.analysis.dominantPeak.amplitudeMv, 3),
                    fmt(result.mix.analysis.stats.rmsMv, 4),
                    'Sample-wise weighted sum; filter applied after mixing',
                  ],
                ]}
              />
              <ResultTable
                testId="signal-lab-band-table"
                caption="Relative band power of synthetic channels and mix; values are percentages of total single-sided power"
                headers={['Signal', ...NEURAL_BANDS.map((band) => band.label), 'Unassigned']}
                rows={[
                  ...result.channels.map((channel) => [
                    channel.name,
                    ...channel.analysis.bands.map((band) => `${fmt(band.relativePower * 100, 1)}%`),
                    `${fmt(channel.analysis.totalPowerMv2 > 0 ? (channel.analysis.unassignedPowerMv2 / channel.analysis.totalPowerMv2) * 100 : 0, 1)}%`,
                  ]),
                  [
                    result.mix.label,
                    ...result.mix.analysis.bands.map((band) => `${fmt(band.relativePower * 100, 1)}%`),
                    `${fmt(result.mix.analysis.totalPowerMv2 > 0 ? (result.mix.analysis.unassignedPowerMv2 / result.mix.analysis.totalPowerMv2) * 100 : 0, 1)}%`,
                  ],
                ]}
              />
              <p className="text-[11px] leading-relaxed text-muted">
                Band power = Σ P[k]·Δf over half-open bins low ≤ f_k &lt; high. Bands are conventional
                approximations, not markers of mental states or functions. “Unassigned” covers bins
                outside Delta–Gamma (DC–0.5 Hz and ≥100 Hz).
              </p>
            </div>
          </section>

          <section aria-labelledby="signal-lab-decomposition-heading" className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 id="signal-lab-decomposition-heading" className="font-display text-2xl leading-tight text-ink">
                  Spectral decomposition · FFT peak listing
                </h3>
                <p className="mt-1 max-w-[70ch] text-xs leading-relaxed text-muted">
                  Local maxima of the amplitude spectrum above 15% of the strongest non-DC bin,
                  sorted by amplitude. This is a bin-centre spectral decomposition of the analysed
                  signal, not a parametric fit and not a guarantee that the generating components
                  have been recovered exactly.
                </p>
              </div>
              <SignalSelect
                id="signal-lab-decomposition-target"
                label="Decomposition target"
                value={decompositionTargetId}
                options={[
                  ...result.channels.map((channel) => ({ value: channel.id, label: channel.name })),
                  { value: 'mix', label: result.mix.label },
                ]}
                onChange={setDecompositionTargetId}
              />
            </div>
            <div className="mt-3">
              <ResultTable
                testId="signal-lab-decomposition-table"
                caption={`FFT peak listing for ${decompositionSource?.label ?? 'selected signal'}`}
                headers={['Rank', 'Peak frequency (Hz)', 'Amplitude (mV)', 'Nearest bin (Hz)', 'Conventional band']}
                rows={
                  decomposition.length > 0
                    ? decomposition.map((component) => [
                        String(component.rank),
                        fmt(component.frequencyHz, 3),
                        fmt(component.amplitudeMv, 3),
                        fmt(component.nearestBinHz, 3),
                        component.bandLabel ?? 'Unassigned',
                      ])
                    : [['—', 'No peak above 15% of strongest non-DC bin', '—', '—', '—']]
                }
              />
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                Decomposition of <span className="font-medium text-ink-soft">{decompositionSource?.label}</span>{' '}
                with Δf = {fmt(result.frequencyResolutionHz, 4)} Hz. Components closer than the window
                main lobe blur together; off-bin frequencies appear at the nearest bin with reduced
                amplitude and leakage.
              </p>
            </div>
          </section>

          <FigureFrame
            figureId="Fig. SL-03"
            title="Filtered versus original signal"
            aside={
              <>
                <SignalSelect
                  id="signal-lab-filter-target"
                  label="Filter comparison target"
                  value={filterTargetId}
                  options={[
                    { value: 'mix', label: result.mix.label },
                    ...result.channels.map((channel) => ({ value: channel.id, label: channel.name })),
                  ]}
                  onChange={setFilterTargetId}
                />
                {stale ? <Badge tone="warning">Outdated</Badge> : <Badge tone="info">{result.filtered ? 'Filter active' : 'No filter'}</Badge>}
              </>
            }
            caption={`Original generated synthetic signal (dashed) and analysed signal (solid) for the selected target. ${result.filtered ? `${filterLabel(result)}; gain 0.5 at each cutoff with 1 Hz raised-cosine edges, zero-phase and circular over the finite record.` : 'No filter is active, so the original and analysed signals are identical; this plot still shows both traces overlaid.'}`}
          >
            <SignalLabFilterPlot result={result} targetId={filterTargetId} />
          </FigureFrame>

          <section aria-labelledby="signal-lab-spectrogram-heading" className="rounded-sm border border-line bg-raised">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h3 id="signal-lab-spectrogram-heading" className="font-display text-2xl leading-tight text-ink">
                Spectrogram comparison · STFT
              </h3>
              <p className="mt-1 max-w-[78ch] text-xs leading-relaxed text-muted">
                STFT of each visible analysed signal (plus the weighted mix when enabled). The
                existing WAVES spectrogram uses a periodic Hann window of 0.5 s, hop 0.125 s, and
                2 Hz bin spacing; only full frames are used, so no frame centre lies in the first or last
                0.25 s (the edge frames still overlap those intervals). Colour is relative magnitude in dB from −60 (surface) to 0 (orange).
              </p>
            </div>
            {spectrogramSources.length === 0 ? (
              <p className="px-4 py-8 text-sm leading-relaxed text-ink-soft sm:px-5">
                No series is selected for display. Enable at least one channel or the mix above to
                compare spectrograms.
              </p>
            ) : (
              <div className="divide-y divide-line">
                {spectrogramSources.map((source) => (
                  <div key={source.id} data-testid={`signal-lab-spectrogram-${source.id}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5">
                      <p className="text-sm font-medium text-ink">{source.label}</p>
                      <p className="font-mono text-[10.5px] text-muted">
                        {source.spectrogram.frameCount} frames · {source.spectrogram.frequenciesHz.length} bins · Δf {fmt(source.spectrogram.frequencyResolutionHz, 1)} Hz · dominant peak {fmt(source.dominantHz, 3)} Hz
                      </p>
                    </div>
                    <SpectrogramCanvas spectrogram={source.spectrogram} nyquistHz={result.nyquistHz} />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="signal-lab-noise-heading" className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
            <h3 id="signal-lab-noise-heading" className="font-display text-2xl leading-tight text-ink">
              Seed noise experiment · {SIGNAL_LAB_NOISE_TRIALS} trials per level
            </h3>
            <p className="mt-1 max-w-[78ch] text-xs leading-relaxed text-muted">
              For Channel 1, each noise level is generated {SIGNAL_LAB_NOISE_TRIALS} times with
              deterministic trial seeds derived from the channel seed (the existing WAVES Gaussian
              generator). Error is RMS(noisy − noiseless) in mV; estimated SNR is
              20·log10(noiseless RMS / mean RMS error). This shows the effect of additive synthetic
              noise under this generator, not a noise figure of any real recording.
            </p>
            <div className="mt-3">
              <ResultTable
                testId="signal-lab-noise-table"
                caption="Synthetic noise experiment on Channel 1"
                headers={['Noise σ (mV)', 'Trials', 'Mean RMS error (mV)', 'Estimated SNR (dB)']}
                rows={result.noiseExperiment.map((row) => [
                  fmt(row.noiseLevelMv, 2),
                  String(row.trialCount),
                  fmt(row.meanRmsErrorMv, 4),
                  row.snrDb === null ? '— (no error)' : fmt(row.snrDb, 2),
                ])}
                minWidth={440}
              />
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              With σ = 0 no random numbers are drawn; the error is zero and SNR is undefined. Error
              grows with σ, while averaging many trials reduces the noise contribution to an average
              by roughly 1/√(number of trials) for independent noise.
            </p>
          </section>

          <FigureFrame
            figureId="Fig. SL-04"
            title="Synthetic event-related demonstration · single trial and trial average"
            aside={<Badge tone="orange">Synthetic · not a real ERP</Badge>}
            caption={`Channel 1 background activity receives a smooth synthetic burst starting ${fmt(result.eventRelated.responseLatencyS, 2)} s after the synthetic event at ${fmt(result.eventRelated.eventTimeS, 2)} s, lasting ${fmt(result.eventRelated.responseDurationS, 2)} s at ${fmt(result.eventRelated.responseFrequencyHz, 2)} Hz. ${result.channels[0]?.randomness === 'seeded'
              ? `${result.eventRelated.trialCount} seeded noise trials are averaged`
              : `${result.eventRelated.trialCount} identical trials are averaged (Channel 1 σ = 0; no random numbers are drawn)`}. Baseline window ${fmt(result.eventRelated.baselineWindowS[0], 2)}–${fmt(result.eventRelated.baselineWindowS[1], 2)} s; response window ${fmt(result.eventRelated.responseWindowS[0], 2)}–${fmt(result.eventRelated.responseWindowS[1], 2)} s. Averaging reduces independent zero-mean noise but does not create a biological signal; this is a teaching demonstration, not an ERP measurement.`}
          >
            <SignalLabEventPlot result={result} />
          </FigureFrame>

          <section aria-labelledby="signal-lab-notes-heading" className="rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
            <h3 id="signal-lab-notes-heading" className="font-display text-2xl leading-tight text-ink">
              Sampling, spectral estimation, filtering, and noise · notes and limits
            </h3>
            <div className="mt-3 grid gap-5 lg:grid-cols-2">
              <div className="space-y-3 text-sm leading-relaxed text-ink-soft">
                <p>
                  <strong className="font-medium text-ink">Sampling and Nyquist.</strong> Channels are
                  sampled at fs = {result.sampleRateHz} Hz, so the Nyquist frequency is fs/2 ={' '}
                  {fmt(result.nyquistHz, 1)} Hz. Components must lie strictly below Nyquist; a
                  component above it would alias into a lower apparent frequency, so it is rejected.
                  Supported rates and durations give N = {result.sampleCount} samples, a power of two
                  for the radix-2 FFT.
                </p>
                <p>
                  <strong className="font-medium text-ink">Resolution, windows, and leakage.</strong>{' '}
                  Frequency bin spacing is Δf = fs/N = {fmt(result.frequencyResolutionHz, 4)} Hz. The{' '}
                  {windowLabel(result.windowFunction)} window trades a wider main lobe for lower
                  spectral leakage; peak frequencies are bin centres, so a true component can lie up
                  to half a bin from the reported peak. Off-bin components spread energy across
                  neighbouring bins, and close components blur together. Amplitude spectra use
                  coherent-gain correction; PSD is a density in mV²/Hz.
                </p>
                <p>
                  <strong className="font-medium text-ink">Filtering.</strong> The optional filter is
                  zero-phase and circular over the finite record, with 1 Hz raised-cosine edges. It
                  cannot separate overlapping frequency components perfectly, edge samples can show
                  wrap-around, and it changes the analysed signal for statistics, spectra, bands,
                  decomposition, and spectrograms. The original generated signal is retained for the
                  filtered-versus-original plot.
                </p>
              </div>
              <div className="space-y-3 text-sm leading-relaxed text-ink-soft">
                <p>
                  <strong className="font-medium text-ink">Noise and averaging.</strong> Each channel
                  can add independent seeded Gaussian noise at standard deviation σ. Noise is
                  generated by mulberry32 + Box–Muller through the existing WAVES generator, two
                  draws per sample. σ = 0 draws no random numbers and is deterministic. The noise
                  experiment measures error against the same configuration at σ = 0; averaging across
                  independent noisy trials (when Channel 1 has noise) reduces zero-mean noise but
                  leaves correlated structure such as the deterministic background and synthetic
                  response; with σ = 0 every trial is identical.
                </p>
                <p>
                  <strong className="font-medium text-ink">Mixing and decomposition.</strong> The mix
                  is Σ w_i·x_i sample by sample, so weights can cancel components or amplify shared
                  frequencies; it is not a physical volume-conduction model. FFT peak listing
                  identifies local maxima above 15% of the strongest non-DC bin. Because of leakage,
                  noise, and finite resolution, the listed peaks do not prove the exact generating
                  mixture.
                </p>
                <div className="rounded-sm border border-orange/40 bg-orange-wash px-3.5 py-3">
                  <p className="label-mono text-orange-text">Scientific scope</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
                    All channels, mixes, spectra, band values, spectrograms, noise trials, and event
                    averages are synthetic. They are not patient recordings, not clinical EEG, and
                    not real event-related potentials. Frequency bands are conventions and do not
                    identify mental states or cognitive functions. Do not use these outputs for
                    clinical or diagnostic decisions.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
