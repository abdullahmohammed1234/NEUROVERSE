import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ExperimentWorkspace } from '@/components/scientific/ExperimentWorkspace';
import {
  LabHistoryPanel,
  type HistoryDifferenceRow,
  type LabHistoryAdapter,
} from '@/components/scientific/LabHistoryPanel';
import { ReferenceList } from '@/components/scientific/ReferenceList';
import { RunRecordCard } from '@/components/scientific/RunRecordCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import { NeurochemDecayPlot, NeurochemOverviewPlot } from '@/components/visualization/NeurochemPlots';
import { APP_VERSION } from '@/config/app';
import {
  createReproducibilityRecord,
  type ReproducibilityRecord,
  type SimulationSettings,
} from '@/engine/core';
import {
  DEFAULT_NEUROCHEM_PARAMETERS,
  DEFAULT_NEUROCHEM_SETTINGS,
  NEUROCHEM_EXPERIMENT_ID,
  NEUROCHEM_PRESETS,
  neurochemModel,
  releaseEndMs,
  runNeurochemSimulation,
  summarizeNeurochemResult,
  validateNeurochemConfiguration,
  type NeurochemParameterKey,
  type NeurochemParameters,
  type NeurochemPresetId,
  type NeurochemRunSummary,
  type NeurochemSimulationResult,
} from '@/engine/synapses/neurochem';
import { modelRegistry } from '@/engine/registry';
import {
  isNeurochemHistoryEntry,
  useExperimentHistoryStore,
  type HistoryExecution,
  type NeurochemHistoryEntry,
} from '@/stores/experimentHistoryStore';
import { formatDecimal, formatRecordTime, summariesMatch } from '@/utils/format';
import { cn } from '@/utils/cn';
import { NeurochemControls } from './NeurochemControls';
import { NeurochemProfilesSection, NeurochemReceptorsSection } from './NeurochemProfiles';
import { registerNeurochemModels } from './register';

registerNeurochemModels();

const PARAM_KEYS: readonly NeurochemParameterKey[] = [
  'releaseMagnitude',
  'releaseStartMs',
  'releaseDurationMs',
  'clearanceRatePerS',
  'receptorKd',
];

const DIFF_FIELDS: readonly (readonly [NeurochemParameterKey, string])[] = [
  ['releaseMagnitude', 'Release magnitude R (a.u./s)'],
  ['releaseStartMs', 'Release start t_on (ms)'],
  ['releaseDurationMs', 'Release duration T_p (ms)'],
  ['clearanceRatePerS', 'Clearance rate k_c (1/s)'],
  ['receptorKd', 'Receptor K_d (a.u.)'],
];

function percent(fraction: number): string {
  return `${formatDecimal(fraction * 100, 2)}%`;
}

function msText(value: number | null): string {
  return value === null ? '—' : `${formatDecimal(value, 1)} ms`;
}

function presetLabelFor(params: NeurochemParameters): string {
  const preset = NEUROCHEM_PRESETS.find((candidate) =>
    PARAM_KEYS.every((key) => candidate.parameters[key] === params[key]),
  );
  return preset ? preset.label : 'Custom configuration';
}

interface CompletedNeurochemRun {
  readonly result: NeurochemSimulationResult;
  readonly record: ReproducibilityRecord<NeurochemParameters>;
  readonly summary: NeurochemRunSummary;
  readonly execution: HistoryExecution;
  readonly configKey: string;
  readonly historyId: string | null;
  readonly reopened: boolean;
  readonly reopenedMatchesRecord: boolean | null;
  readonly presetLabel: string;
}

function copySettings(settings: SimulationSettings): SimulationSettings {
  return { dt: settings.dt, duration: settings.duration, unit: settings.unit };
}

function configKeyFor(params: NeurochemParameters, settings: SimulationSettings): string {
  return JSON.stringify({ params, settings });
}

const neurochemHistoryAdapter: LabHistoryAdapter<NeurochemHistoryEntry> = {
  filter: isNeurochemHistoryEntry,
  summaryLine: (entry) =>
    `peak ${formatDecimal(entry.summary.peakConcentration, 4)} a.u. · θmax ${percent(entry.summary.peakOccupancy)} · t_peak ${formatDecimal(entry.summary.timeToPeakMs, 0)} ms`,
  detailPrimary: (entry) =>
    `R ${formatDecimal(entry.summary.releaseMagnitude, 2)} a.u./s × ${formatDecimal(entry.summary.releaseDurationMs, 0)} ms from ${formatDecimal(entry.summary.releaseStartMs, 0)} ms · k_c ${formatDecimal(entry.summary.clearanceRatePerS, 2)} /s · K_d ${formatDecimal(entry.summary.receptorKd, 2)} a.u.`,
  detailSecondary: (entry) =>
    `deterministic · seed 0 · Δt ${formatDecimal(entry.summary.dtMs, 2)} ms · ${formatDecimal(entry.summary.durationMs, 0)} ms · ${entry.summary.stepCount} steps · half-recovery ${msText(entry.summary.halfRecoveryMs)} · schema v${entry.record.schemaVersion}`,
  emptyMessage: (
    <>
      No saved NEUROCHEM runs yet. Select <span className="font-medium text-ink">Run simulation</span>{' '}
      to compute the release–clearance–occupancy time course. Each run stores its parameters, zero initial
      concentration, settings, deterministic seed field, compact summary, references, and limitations in
      this browser. Reopen recomputes the run from the stored record; Compare places two runs side by side.
    </>
  ),
  comparisonBadge: 'Same model version · deterministic',
  comparisonCaption: 'Comparison of two recorded release–occupancy runs',
  differencesCaption: 'Parameters and settings that differ between the two runs',
  metrics: [
    { label: 'Peak concentration (a.u.)', value: (entry) => formatDecimal(entry.summary.peakConcentration, 5) },
    { label: 'Peak occupancy', value: (entry) => percent(entry.summary.peakOccupancy) },
    { label: 'Time to peak (ms)', value: (entry) => formatDecimal(entry.summary.timeToPeakMs, 1) },
    { label: 'Half-recovery (ms)', value: (entry) => msText(entry.summary.halfRecoveryMs) },
    { label: 'Final concentration (a.u.)', value: (entry) => formatDecimal(entry.summary.finalConcentration, 5) },
    { label: 'Final occupancy', value: (entry) => percent(entry.summary.finalOccupancy) },
  ],
  differences: (a, b): readonly HistoryDifferenceRow[] => {
    const rows: HistoryDifferenceRow[] = [];
    for (const [key, label] of DIFF_FIELDS) {
      if (a.record.parameters[key] !== b.record.parameters[key]) {
        rows.push({
          label,
          valueA: String(a.record.parameters[key]),
          valueB: String(b.record.parameters[key]),
        });
      }
    }
    if (a.record.settings.dt !== b.record.settings.dt) {
      rows.push({ label: 'Time resolution Δt (ms)', valueA: String(a.record.settings.dt), valueB: String(b.record.settings.dt) });
    }
    if (a.record.settings.duration !== b.record.settings.duration) {
      rows.push({ label: 'Duration (ms)', valueA: String(a.record.settings.duration), valueB: String(b.record.settings.duration) });
    }
    return rows;
  },
  noDifferencesMessage:
    'Both runs use the same configuration. Reopening either run recomputes it and compares the stored summary.',
};

type NeurochemSection = 'model' | 'profiles' | 'receptors';

const SECTIONS: readonly { readonly id: NeurochemSection; readonly label: string }[] = [
  { id: 'model', label: 'Transmission model' },
  { id: 'profiles', label: 'Neurotransmitter profiles' },
  { id: 'receptors', label: 'Receptors & signalling' },
];

/**
 * NEUROCHEM workspace: a release–clearance–occupancy model with comparison
 * and history, six educational neurotransmitter profiles, and a receptor-mode
 * reference section. Section navigation uses tab semantics and keyboard arrows.
 */
export function NeurochemWorkspace() {
  const [section, setSection] = useState<NeurochemSection>('model');
  const tabListRef = useRef<HTMLDivElement>(null);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const buttons = Array.from(tabListRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? []);
    const currentIndex = buttons.findIndex((button) => button === document.activeElement);
    if (currentIndex === -1) return;
    event.preventDefault();
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % buttons.length;
    if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = buttons.length - 1;
    buttons[nextIndex]?.focus();
    setSection(SECTIONS[nextIndex]?.id ?? 'model');
  };

  return (
    <div>
      <div className="mx-auto w-full max-w-[1440px] px-4 pt-6 sm:px-6 lg:pt-8">
        <div
          ref={tabListRef}
          role="tablist"
          aria-label="NEUROCHEM sections"
          onKeyDown={handleTabKeyDown}
          className="flex gap-1 overflow-x-auto border-b border-line pb-px"
        >
          {SECTIONS.map((item, index) => {
            const selected = item.id === section;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`nc-tab-${item.id}`}
                data-testid={`nc-section-${item.id}`}
                aria-selected={selected}
                aria-controls={`nc-panel-${item.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setSection(item.id)}
                className={cn(
                  'inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-t-sm border-b-2 px-3.5 text-sm transition-colors',
                  selected
                    ? 'border-orange bg-raised font-medium text-ink'
                    : 'border-transparent text-ink-soft hover:bg-raised hover:text-ink',
                )}
              >
                <span className="font-mono text-[10px] text-muted">{String(index + 1).padStart(2, '0')}</span>
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div role="tabpanel" id={`nc-panel-${section}`} aria-labelledby={`nc-tab-${section}`}>
        {section === 'model' ? <NeurochemModelSection /> : null}
        {section === 'profiles' ? (
          <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:py-10">
            <header className="border-b border-line pb-6">
              <p className="label-mono text-orange-text">NEUROCHEM · Educational profiles</p>
              <h1 className="mt-3 font-display text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.02] tracking-[-0.015em] text-ink">
                Neurotransmitter Profiles
              </h1>
              <p className="mt-3 max-w-[64ch] text-[0.9375rem] leading-relaxed text-ink-soft">
                Six transmitters compared across synthesis, clearance, physiology, receptor families,
                circuit associations, and scientific nuance. These are teaching summaries, not parameter
                sets for the transmission model.
              </p>
            </header>
            <div className="mt-6">
              <NeurochemProfilesSection />
            </div>
          </div>
        ) : null}
        {section === 'receptors' ? (
          <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:py-10">
            <header className="border-b border-line pb-6">
              <p className="label-mono text-orange-text">NEUROCHEM · Receptor reference</p>
              <h1 className="mt-3 font-display text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.02] tracking-[-0.015em] text-ink">
                Receptors &amp; Signalling
              </h1>
              <p className="mt-3 max-w-[64ch] text-[0.9375rem] leading-relaxed text-ink-soft">
                A concise comparison of ionotropic and metabotropic receptor modes. The transmission model
                does not simulate receptor signalling; this section explains what the occupancy equation
                does and does not represent.
              </p>
            </header>
            <div className="mt-6">
              <NeurochemReceptorsSection />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The computational experiment section: release pulse, clearance, receptor
 * affinity, time resolution, computed time courses, run record, and history.
 */
function NeurochemModelSection() {
  const [params, setParams] = useState<NeurochemParameters>(() => ({ ...DEFAULT_NEUROCHEM_PARAMETERS }));
  const [settings, setSettings] = useState<SimulationSettings>(() => copySettings(DEFAULT_NEUROCHEM_SETTINGS));
  const [run, setRun] = useState<CompletedNeurochemRun | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    'Ready. Configure the release pulse, clearance rate, and receptor K_d, then select Run simulation to compute the time course.',
  );
  const addRun = useExperimentHistoryStore((state) => state.addRun);

  const validation = useMemo(() => validateNeurochemConfiguration(params, settings), [params, settings]);
  const registration = modelRegistry.get(neurochemModel.id);
  const modelRegistered =
    registration !== undefined &&
    registration.laboratoryId === 'neurochem' &&
    registration.model.version === neurochemModel.version;

  const currentKey = useMemo(() => configKeyFor(params, settings), [params, settings]);
  const isStale = run !== null && run.configKey !== currentKey;
  const canRun = modelRegistered && validation.valid;

  const noteOutdated = () => {
    if (run) {
      setStatusMessage(
        'Configuration changed. The displayed curves and numbers belong to the previous configuration and are marked outdated. Run again to recompute.',
      );
    }
  };

  const handleChangeParam = (key: NeurochemParameterKey, value: number) => {
    setParams((previous) => ({ ...previous, [key]: value }) as NeurochemParameters);
    noteOutdated();
  };

  const handleChangeSettings = (next: SimulationSettings) => {
    setSettings(copySettings(next));
    noteOutdated();
  };

  const handleApplyPreset = (presetId: NeurochemPresetId) => {
    const preset = NEUROCHEM_PRESETS.find((candidate) => candidate.id === presetId);
    if (!preset) return;
    setParams({ ...preset.parameters });
    let durationNote = '';
    if (releaseEndMs(preset.parameters) > settings.duration + 1e-9) {
      const nextDuration = Math.min(5000, Math.max(1000, Math.ceil(releaseEndMs(preset.parameters) / 100) * 100));
      setSettings({ ...settings, duration: nextDuration });
      durationNote = ` Duration was extended to ${nextDuration} ms so the preset pulse fits inside the simulated window.`;
    }
    setStatusMessage(
      run
        ? `Preset applied: ${preset.label}.${durationNote} The displayed result is outdated — run again to compute the preset configuration.`
        : `Preset applied: ${preset.label}.${durationNote} Select Run simulation to compute it.`,
    );
  };

  const handleRestoreDefaults = () => {
    setParams({ ...DEFAULT_NEUROCHEM_PARAMETERS });
    setSettings(copySettings(DEFAULT_NEUROCHEM_SETTINGS));
    setStatusMessage(
      run
        ? 'Defaults restored. The displayed result is outdated — run again to recompute.'
        : 'Defaults restored: R = 2 a.u./s, release 100–150 ms, k_c = 2 /s, K_d = 0.5 a.u., Δt 1 ms over 2000 ms.',
    );
  };

  const handleReset = () => {
    setRun(null);
    setStatusMessage('Result cleared. Configuration is unchanged. Select Run simulation to compute again.');
  };

  const runExperiment = () => {
    if (!canRun) return;
    const paramsSnapshot: NeurochemParameters = { ...params };
    const settingsSnapshot = copySettings(settings);
    const startedAt = performance.now();
    const result = runNeurochemSimulation(paramsSnapshot, settingsSnapshot);
    const computeTimeMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const summary = summarizeNeurochemResult(result);
    const record = createReproducibilityRecord<NeurochemParameters>({
      experimentId: NEUROCHEM_EXPERIMENT_ID,
      laboratoryId: 'neurochem',
      modelId: neurochemModel.id,
      modelVersion: neurochemModel.version,
      appVersion: APP_VERSION,
      parameters: paramsSnapshot,
      initialConditions: { initialConcentration: 0 },
      seed: 0,
      randomness: 'deterministic',
      settings: { ...result.settings },
      results: { completed: result.completed, output: summary },
      references: neurochemModel.references,
      limitations: neurochemModel.limitations,
    });
    const execution: HistoryExecution = { computeTimeMs, stepCount: result.data.stepCount };
    const historyEntry = addRun({ record, summary, execution });
    const presetLabel = presetLabelFor(paramsSnapshot);
    setRun({
      result,
      record,
      summary,
      execution,
      configKey: configKeyFor(paramsSnapshot, settingsSnapshot),
      historyId: historyEntry.id,
      reopened: false,
      reopenedMatchesRecord: null,
      presetLabel,
    });
    setStatusMessage(
      `Simulation complete (${presetLabel}): peak concentration ${formatDecimal(summary.peakConcentration, 5)} a.u. at ${formatDecimal(summary.timeToPeakMs, 0)} ms, peak occupancy ${percent(summary.peakOccupancy)}, half-recovery ${msText(summary.halfRecoveryMs)}. Deterministic run, ${result.data.stepCount} steps recorded to local history.`,
    );
  };

  const handleReopen = (entry: NeurochemHistoryEntry) => {
    const nextParams: NeurochemParameters = { ...entry.record.parameters };
    const nextSettings = copySettings(entry.record.settings);
    const check = validateNeurochemConfiguration(nextParams, nextSettings);
    if (!check.valid) {
      setStatusMessage('This history entry cannot be reopened because its configuration is no longer valid.');
      return;
    }
    const result = runNeurochemSimulation(nextParams, nextSettings);
    const summary = summarizeNeurochemResult(result);
    const matches = summariesMatch(summary, entry.summary);
    setParams(nextParams);
    setSettings(nextSettings);
    setRun({
      result,
      record: entry.record,
      summary,
      execution: entry.execution,
      configKey: configKeyFor(nextParams, nextSettings),
      historyId: entry.id,
      reopened: true,
      reopenedMatchesRecord: matches,
      presetLabel: presetLabelFor(nextParams),
    });
    setStatusMessage(
      matches
        ? `Reopened run from ${formatRecordTime(entry.recordedAt)}: recomputation matches the stored record (deterministic, ${entry.summary.stepCount} steps).`
        : `Reopened run from ${formatRecordTime(entry.recordedAt)}, but recomputation differs from the stored record. Check the model version or runtime.`,
    );
  };

  const runData = run ? run.result.data : null;

  const visualization =
    !run || !runData ? (
      <div data-testid="neurochem-empty-state" className="rounded-sm border border-dashed border-line-strong bg-raised px-5 py-10 sm:px-8">
        <p className="label-mono text-orange-text">Awaiting simulation</p>
        <h2 className="mt-2 font-display text-2xl leading-tight text-ink">No transmission time course yet</h2>
        <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-ink-soft">
          Configure the release pulse, clearance rate, and receptor affinity, or apply a preset, then select{' '}
          <span className="font-medium text-ink">Run simulation</span>. Nothing is integrated or plotted
          until you run the model.
        </p>
        <ul className="mt-4 grid gap-2 text-sm leading-relaxed text-ink-soft sm:grid-cols-2">
          <li className="border-l-2 border-line-strong pl-3">Release input R(t) over time</li>
          <li className="border-l-2 border-line-strong pl-3">Modelled concentration C(t) and receptor occupancy θ(t)</li>
          <li className="border-l-2 border-line-strong pl-3">Peak concentration, time to peak, and recovery</li>
          <li className="border-l-2 border-line-strong pl-3">Deterministic record, reopening, and comparison</li>
        </ul>
      </div>
    ) : (
      <div className="space-y-4">
        {isStale ? (
          <p className="rounded-sm border border-warning/40 bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning">
            Outdated plots: these figures were computed with the previous configuration (R{' '}
            {formatDecimal(runData.parameters.releaseMagnitude, 2)} a.u./s, release {formatDecimal(runData.releaseStartMs, 0)}–
            {formatDecimal(runData.releaseEndMs, 0)} ms, k_c {formatDecimal(runData.parameters.clearanceRatePerS, 2)} /s, K_d{' '}
            {formatDecimal(runData.parameters.receptorKd, 2)} a.u.). Run again to recompute for the current controls.
          </p>
        ) : null}
        <FigureFrame
          figureId="Fig. NC-01"
          title="Release input, concentration, and receptor occupancy"
          aside={
            isStale ? (
              <Badge tone="warning">Outdated</Badge>
            ) : (
              <Badge tone="info" dot>
                3 aligned panels
              </Badge>
            )
          }
          caption={`Top: release input R(t) in model units per second, on over [${formatDecimal(runData.releaseStartMs, 0)}, ${formatDecimal(runData.releaseEndMs, 0)}) ms (dashed vertical guides). Middle: modelled concentration C(t) from dC/dt = R(t) − k_c·C with C(0) = 0, k_c = ${formatDecimal(runData.parameters.clearanceRatePerS, 2)} /s; exact per-step update, steps split at pulse edges, Δt = ${formatDecimal(runData.dtMs, 2)} ms. Bottom: receptor occupancy θ(t) = C/(K_d + C) with K_d = ${formatDecimal(runData.parameters.receptorKd, 2)} a.u.; the dashed line marks θ = 0.5, reached at C = K_d. All concentration values are in arbitrary model units (a.u.), not measured values.`}
        >
          <div className={isStale ? 'opacity-70' : undefined}>
            <NeurochemOverviewPlot result={run.result} />
          </div>
        </FigureFrame>

        <FigureFrame
          figureId="Fig. NC-02"
          title="Recovery after peak · normalised concentration"
          aside={
            isStale ? (
              <Badge tone="warning">Outdated</Badge>
            ) : (
              <Badge tone="info">
                {run.summary.halfRecoveryMs === null ? 'Half-recovery not reached' : `Half-recovery ${formatDecimal(run.summary.halfRecoveryMs, 0)} ms`}
              </Badge>
            )
          }
          caption={`Modelled concentration divided by its peak value (${formatDecimal(runData.peakConcentration, 5)} a.u. at ${formatDecimal(runData.timeToPeakMs, 0)} ms), plotted over the whole simulated duration. After the release pulse ends, C(t) decays exponentially with rate constant k_c, so the half-recovery time from the peak depends on k_c and on how much clearance occurred during the pulse. Half-recovery is the first sample after the peak with C ≤ 0.5 × peak, resolved to the sampling grid Δt = ${formatDecimal(runData.dtMs, 2)} ms. Where the peak is zero (no release), no decay curve is defined.`}
        >
          <div className={isStale ? 'opacity-70' : undefined}>
            <NeurochemDecayPlot result={run.result} />
          </div>
        </FigureFrame>
      </div>
    );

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
                  {isStale ? 'Previous simulation' : run.reopened ? 'Reopened run' : 'Simulation results'}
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
                {neurochemModel.id} · v{neurochemModel.version} · {run.presetLabel}
              </span>
            </div>
            {isStale ? (
              <p className="border-b border-line bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning sm:px-5">
                Outdated result: these numbers and the plots were computed with the previous configuration.
                Run again to recompute.
              </p>
            ) : null}

            <dl data-testid="neurochem-summary-metrics" className="grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
              {[
                {
                  label: 'Peak concentration',
                  value: formatDecimal(runData.peakConcentration, 5),
                  unit: 'a.u.',
                  note: `R = ${formatDecimal(runData.parameters.releaseMagnitude, 2)} a.u./s over ${formatDecimal(runData.parameters.releaseDurationMs, 0)} ms · k_c = ${formatDecimal(runData.parameters.clearanceRatePerS, 2)} /s`,
                },
                {
                  label: 'Peak occupancy',
                  value: formatDecimal(runData.peakOccupancy * 100, 2),
                  unit: '%',
                  note: `θ = C/(K_d + C) at the peak with K_d = ${formatDecimal(runData.parameters.receptorKd, 2)} a.u.`,
                },
                {
                  label: 'Time to peak',
                  value: formatDecimal(runData.timeToPeakMs, 0),
                  unit: 'ms',
                  note: 'First sample at which the maximum concentration occurs',
                },
                {
                  label: 'Half-recovery',
                  value: runData.halfRecoveryMs === null ? '—' : formatDecimal(runData.halfRecoveryMs, 0),
                  unit: runData.halfRecoveryMs === null ? '' : 'ms',
                  note:
                    runData.halfRecoveryMs === null
                      ? runData.peakConcentration === 0
                        ? 'No release: concentration stays zero'
                        : `Concentration did not fall to 50% of peak by ${formatDecimal(runData.durationMs, 0)} ms`
                      : 'First sample after the peak with C ≤ 0.5 × peak concentration',
                },
              ].map((metric) => (
                <div key={metric.label} className="min-w-0 bg-raised px-4 py-3.5">
                  <dt className="label-mono text-muted">{metric.label}</dt>
                  <dd className="mt-2 flex flex-wrap items-baseline gap-x-1.5 font-mono text-[1.5rem] leading-none text-ink">
                    {metric.value}
                    {metric.unit ? <span className="text-xs text-muted">{metric.unit}</span> : null}
                  </dd>
                  <dd className="mt-1.5 text-[11px] leading-snug text-muted">{metric.note}</dd>
                </div>
              ))}
            </dl>

            <div className="border-t border-line px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="label-mono text-muted">Derived quantities</h4>
                <span className="font-mono text-[10.5px] text-muted">
                  C(0) = 0 · {run.summary.stepCount} steps · t = {formatDecimal(runData.durationMs, 0)} ms
                </span>
              </div>
              <dl data-testid="neurochem-derived" className="mt-2.5 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
                {[
                  ['Release window', `${formatDecimal(runData.releaseStartMs, 1)}–${formatDecimal(runData.releaseEndMs, 1)} ms (width ${formatDecimal(runData.parameters.releaseDurationMs, 1)} ms)`],
                  ['Integrated release input R · T_p', `${formatDecimal((runData.parameters.releaseMagnitude * runData.parameters.releaseDurationMs) / 1000, 5)} a.u.`],
                  ['Clearance time constant 1/k_c', `${formatDecimal(1000 / runData.parameters.clearanceRatePerS, 1)} ms`],
                  ['Receptor K_d', `${formatDecimal(runData.parameters.receptorKd, 2)} a.u. (occupancy 0.5 at C = K_d)`],
                  ['Final concentration', `${formatDecimal(runData.finalConcentration, 5)} a.u.`],
                  ['Final occupancy', percent(runData.finalOccupancy)],
                  ['Integration', 'Exact per step, split at release-pulse edges; no discretisation error in C(t)'],
                  ['Time resolution', `Δt = ${formatDecimal(runData.dtMs, 2)} ms · peak and recovery times resolved to the sample grid`],
                ].map(([term, detail]) => (
                  <div key={term} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 border-b border-line/70 py-1">
                    <dt className="label-mono text-[10px] text-muted">{term}</dt>
                    <dd className="min-w-0 text-right font-mono text-xs text-ink">{detail}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                All concentrations, dissociation constants, and integrated release values use arbitrary model
                units (a.u.). They are not measured concentrations and must not be compared across
                neurotransmitters or interpreted as physiological values.
              </p>
            </div>

            <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted sm:px-5">
              Deterministic release–clearance–occupancy computation, not clinical or experimental data. Seed
              field 0; no random numbers are drawn.{' '}
              {run.reopened
                ? 'Recomputed from the stored history record.'
                : 'Parameters, initial conditions, settings, summary, references, and limitations are stored in local history.'}
            </p>
          </div>
          <LabHistoryPanel adapter={neurochemHistoryAdapter} onReopen={handleReopen} />
        </>
      ) : (
        <>
          <div className="rounded-sm border border-line bg-raised px-5 py-6">
            <h3 className="font-display text-2xl leading-tight text-ink">No simulation yet</h3>
            <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-ink-soft">
              The configuration is validated live, including the rule that the release pulse must finish
              within the simulated duration. Select{' '}
              <span className="font-medium text-ink">Run simulation</span> to compute the release,
              concentration, and occupancy time course and store a reproducibility record in local history.
            </p>
          </div>
          <LabHistoryPanel adapter={neurochemHistoryAdapter} onReopen={handleReopen} />
        </>
      )}
    </div>
  );

  const sidePanel = (
    <RunRecordCard
      empty={!run || !runData}
      isStale={isStale}
      reopened={run?.reopened ?? false}
      staleNote="This record belongs to the previous configuration. Run again to record the current one."
      rows={
        run && runData
          ? [
              ['Model', `${run.record.modelId} · v${run.record.modelVersion}`],
              ['Experiment', run.record.experimentId],
              ['Recorded', `${formatRecordTime(run.record.recordedAt)} · schema v${run.record.schemaVersion}`],
              ['Preset', run.presetLabel],
              [
                'Parameters',
                `R ${formatDecimal(runData.parameters.releaseMagnitude, 2)} a.u./s · pulse ${formatDecimal(runData.releaseStartMs, 0)}–${formatDecimal(runData.releaseEndMs, 0)} ms · k_c ${formatDecimal(runData.parameters.clearanceRatePerS, 2)} /s · K_d ${formatDecimal(runData.parameters.receptorKd, 2)} a.u.`,
              ],
              ['Initial condition', 'C(0) = 0 a.u. (initialConcentration = 0)'],
              [
                'Settings',
                `Δt ${formatDecimal(runData.dtMs, 2)} ms · duration ${formatDecimal(runData.durationMs, 0)} ms · ${runData.stepCount} steps`,
              ],
              ['Seed field', '0'],
              ['Randomness mode', 'Deterministic · no random numbers drawn, seed unused'],
              [
                'Outcome',
                `peak ${formatDecimal(runData.peakConcentration, 5)} a.u. at ${formatDecimal(runData.timeToPeakMs, 0)} ms · θmax ${percent(runData.peakOccupancy)} · half-recovery ${msText(runData.halfRecoveryMs)}`,
              ],
              [
                'Computation',
                run.reopened
                  ? `Recomputed from stored record · ${runData.stepCount} steps`
                  : `${formatDecimal(run.execution.computeTimeMs, 2)} ms in this browser · ${run.execution.stepCount} steps`,
              ],
              ['Attached', `${run.record.references.length} references · ${run.record.limitations.length} limitations`],
            ]
          : []
      }
    />
  );

  const explanation = (
    <div className="rounded-sm border border-line bg-raised">
      <div className="grid grid-cols-1 gap-8 p-5 sm:p-6 lg:grid-cols-12 lg:gap-10">
        <div className="min-w-0 lg:col-span-7">
          <h3 className="font-display text-2xl leading-tight text-ink">
            A simplified release–clearance–occupancy model
          </h3>
          <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            Synaptic transmission involves synthesis, packaging, release, transport, receptor interaction,
            and clearance [1–3]. This laboratory reduces that sequence to two transparent steps: a
            rectangular release pulse drives a modelled extracellular concentration, and a single-site
            equilibrium equation converts concentration into fractional receptor occupancy.
          </p>
          <div tabIndex={0} role="region" aria-label="Scrollable equations" className="mt-5 overflow-x-auto rounded-sm border border-line bg-paper px-4 py-4 font-mono text-[13px] leading-7 text-ink">
            <p className="whitespace-nowrap">dC/dt = R(t) − k_c · C, &nbsp; C(0) = 0</p>
            <p className="whitespace-nowrap">R(t) = R for t ∈ [t_on, t_on + T_p), &nbsp; 0 otherwise</p>
            <p className="whitespace-nowrap">Exact step: C ← C·e^(−k_c Δ) + (R/k_c)·(1 − e^(−k_c Δ))</p>
            <p className="whitespace-nowrap">θ = C / (K_d + C)</p>
          </div>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-muted">
            Units: time and pulse timing in ms; release magnitude R in a.u./s; clearance rate k_c in 1/s
            (time constant 1/k_c seconds); concentration C and dissociation constant K_d in arbitrary model
            units (a.u.); occupancy θ is a dimensionless fraction in [0, 1). Steps that contain a pulse edge
            are split at the edge, so sampled concentrations are exact solutions of the piecewise-constant
            input and do not depend on grid alignment. Ranges: R ∈ [0, 10] a.u./s; T_p ∈ [5, 500] ms;
            k_c ∈ [0.1, 20] /s; K_d ∈ [0.05, 5] a.u.; Δt ∈ [0.1, 2] ms; duration ∈ [100, 5000] ms; at most
            25,000 steps; release start ≥ 0 and release start + release duration ≤ duration.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">How to read the model</h3>
          <ul className="mt-3 space-y-2.5">
            {[
              'Release is a single rectangular pulse. During the pulse, concentration rises while R > k_c·C and approaches the steady level R/k_c if the pulse lasts long enough. After the pulse ends, C(t) decays exponentially with rate constant k_c (time constant 1/k_c).',
              'Peak concentration is the maximum over the recorded samples. Time to peak is the first sample where that maximum occurs; it is resolved to the sampling grid Δt. Half-recovery is the first sample after the peak with C ≤ 0.5 × peak, or “—” when that never happens within the simulated duration.',
              'Receptor occupancy θ = C/(K_d + C) is an equilibrium single-site binding approximation for a fixed K_d. It increases monotonically with C, is 0 when C = 0, approaches 1 as C grows, and equals 0.5 exactly when C = K_d.',
              'Changing the time resolution Δt changes only how finely the curves and event times are sampled, not the concentration values at shared sample times. Finer Δt can shift the reported time to peak and half-recovery by up to one sample step.',
              'Comparison: record two runs with different parameters, then select Compare on both entries in Experiment history to see their metrics side by side and the parameters that differ.',
            ].map((note) => (
              <li key={note} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {note}
              </li>
            ))}
          </ul>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">
            Parameter exploration · qualitative expectations
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            These expectations follow from the model equations and are checked by numerical tests. Every
            displayed number and curve comes from the run you compute; use the controls and presets to test
            each expectation yourself.
          </p>
          <dl className="mt-3 divide-y divide-line border-t border-line">
            {[
              ['R ↑', 'Release magnitude', 'A larger release rate over the same pulse raises concentration at every time and therefore raises peak concentration and occupancy.'],
              ['T_p ↑', 'Release duration', 'A longer pulse releases for longer. When clearance is significant during the pulse, a longer pulse gives a higher peak because clearance begins to balance release later.'],
              ['k_c ↑', 'Clearance rate', 'Faster clearance removes concentration sooner: peak concentration and occupancy fall, the decay after the pulse is faster, and half-recovery occurs earlier. At k_c low enough, the concentration may not fall to 50% of its peak within the duration.'],
              ['K_d ↑', 'Lower receptor affinity', 'The concentration curve does not change. At every concentration, a larger K_d gives lower occupancy, so peak occupancy falls. K_d does not affect the concentration time course.'],
              ['t_on ↑', 'Release timing', 'The whole response shifts later in time without changing its shape, provided the pulse still fits within the simulated duration.'],
              ['R = 0', 'Zero release', 'No transmitter is released: C(t) = 0 and θ(t) = 0 throughout. Peak concentration is 0 and half-recovery is undefined (“—”).'],
            ].map(([symbol, name, effect]) => (
              <div key={symbol} className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[7rem_1fr]">
                <dt>
                  <span className="block font-mono text-[13px] text-jade-text">{symbol}</span>
                  <span className="mt-0.5 block text-xs text-muted">{name}</span>
                </dt>
                <dd className="text-sm leading-relaxed text-ink-soft">{effect}</dd>
              </div>
            ))}
          </dl>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">Verification and assumptions</h3>
          <ul className="mt-3 space-y-2.5">
            {[
              'Numerical tests check that C(t) stays finite and nonnegative across the supported parameter ranges, that zero release gives zero concentration and occupancy, that the exact step matches the analytic exponential solution for constant release and for pure clearance, that steps split at fractional pulse edges agree with the analytic solution, and that occupancy stays in [0, 1), increases monotonically with concentration for fixed K_d, and decreases with K_d for fixed concentration.',
              'Tests also check parameter validation (including the release window fitting inside the duration), maximal-step limits, deterministic reproducibility, and experiment history reopening.',
              'The same concentration and occupancy equations are used for every neurotransmitter. Profiles in the Neurotransmitter profiles section are educational summaries, not parameter sets or calibrated models.',
            ].map((note) => (
              <li key={note} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {note}
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0 lg:col-span-5">
          <div className="rounded-sm border border-orange/40 bg-orange-wash px-4 py-3.5">
            <p className="label-mono text-orange-text">Interpretation caution</p>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              This is a simplified educational model of release, clearance, and single-site receptor
              occupancy. It does not model diffusion, uptake transporters, enzymatic degradation,
              receptor binding kinetics, desensitisation, second messengers, or downstream cellular
              responses. Occupancy is not a postsynaptic current, a change in firing, or a mood or
              behaviour. Model units are arbitrary (a.u.) and are not measured concentrations. Nothing here
              is medical or therapeutic information.
            </p>
          </div>

          <h3 className="label-mono mt-7 text-muted">Assumptions &amp; limitations</h3>
          <ul className="mt-3 space-y-2.5">
            {neurochemModel.limitations.map((limitation) => (
              <li key={limitation} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {limitation}
              </li>
            ))}
          </ul>

          <h3 className="label-mono mt-7 text-muted">References</h3>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Sources for synaptic transmission, neurotransmitter systems, and kinetic modelling of synapses.
            Bibliographic details and DOIs were checked against publisher and DOI records.
          </p>
          <ReferenceList referenceIds={neurochemModel.references} className="mt-3" />
          <p className="mt-4 text-xs leading-relaxed text-muted">
            Full model notes: <span className="font-mono">docs/science/neurotransmission-model.md</span>.
            Neurotransmitter and receptor summaries are in the profile and receptor sections above.
          </p>
        </div>
      </div>
    </div>
  );

  const controlsNote = !modelRegistered
    ? 'The release–occupancy model is not registered, so runs are disabled.'
    : !validation.valid
      ? 'Fix the highlighted configuration issues to enable runs.'
      : isStale
        ? 'Controls changed. The displayed result is outdated — run again to recompute.'
        : 'Every run integrates from C(0) = 0 and adds a deterministic record to local history.';

  const headerStatus = (
    <>
      <Badge tone="positive" dot>
        Available · M4
      </Badge>
      <Badge tone="neutral">Deterministic model</Badge>
      {!run ? (
        <Badge tone="neutral">No result yet</Badge>
      ) : isStale ? (
        <Badge tone="warning">Outdated</Badge>
      ) : (
        <Badge tone="info" dot>
          Release · clearance · occupancy
        </Badge>
      )}
    </>
  );

  return (
    <ExperimentWorkspace
      eyebrow={`NEUROCHEM · Experiment NC-01 · Model ${neurochemModel.id} v${neurochemModel.version}`}
      title="Synaptic Release & Receptor Occupancy"
      description="Explore a simplified model of neurotransmission: a release pulse drives a modelled extracellular concentration that is cleared at a first-order rate, and concentration determines equilibrium receptor occupancy. Adjust release, clearance, and affinity, compare runs, and inspect how peak and recovery behaviour change."
      status={headerStatus}
      controls={
        <>
          <Button variant="primary" size="sm" onClick={runExperiment} disabled={!canRun}>
            <Icon name="play" className="h-4 w-4" />
            Run simulation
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
        <NeurochemControls
          params={params}
          settings={settings}
          validation={validation}
          onChangeParam={handleChangeParam}
          onChangeSettings={handleChangeSettings}
          onApplyPreset={handleApplyPreset}
          onRestoreDefaults={handleRestoreDefaults}
        />
      }
      results={results}
      sidePanel={sidePanel}
      sidePanelTitle="Run record"
      explanation={explanation}
    />
  );
}
