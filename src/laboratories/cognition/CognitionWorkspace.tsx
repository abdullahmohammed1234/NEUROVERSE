import { useMemo, useState } from 'react';
import { ExperimentWorkspace } from '@/components/scientific/ExperimentWorkspace';
import { LabHistoryPanel, type LabHistoryAdapter, type HistoryDifferenceRow } from '@/components/scientific/LabHistoryPanel';
import { ReferenceList } from '@/components/scientific/ReferenceList';
import { RunRecordCard } from '@/components/scientific/RunRecordCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import { DdmDistributionsPlot, EvidenceTrajectoryPlot } from '@/components/visualization/CognitionPlots';
import { APP_VERSION } from '@/config/app';
import {
  createReproducibilityRecord,
  type ReproducibilityRecord,
  type SimulationSettings,
} from '@/engine/core';
import {
  DDM_EXPERIMENT_ID,
  DEFAULT_DDM_PARAMETERS,
  DEFAULT_DDM_SETTINGS,
  ddmModel,
  runDdmSimulation,
  summarizeDdmResult,
  validateDdmConfiguration,
  type DdmChoice,
  type DdmParameters,
  type DdmRunSummary,
  type DdmSimulationResult,
} from '@/engine/cognition/ddm';
import { modelRegistry } from '@/engine/registry';
import {
  isDdmHistoryEntry,
  useExperimentHistoryStore,
  type HistoryExecution,
  type DdmHistoryEntry,
} from '@/stores/experimentHistoryStore';
import { formatDecimal, formatRecordTime, formatSigned, summariesMatch } from '@/laboratories/neurosynth/format';
import { CognitionControls } from './CognitionControls';
import { registerCognitionModels } from './register';

registerCognitionModels();

const CHOICE_LABELS: Record<DdmChoice, string> = {
  upper: 'Upper',
  lower: 'Lower',
  timeout: 'Timeout',
};

function choiceText(choice: DdmChoice): string {
  return CHOICE_LABELS[choice];
}

interface CompletedDdmRun {
  readonly result: DdmSimulationResult;
  readonly record: ReproducibilityRecord<DdmParameters>;
  readonly summary: DdmRunSummary;
  readonly execution: HistoryExecution;
  readonly configKey: string;
  readonly historyId: string | null;
  readonly reopened: boolean;
  readonly reopenedMatchesRecord: boolean | null;
  readonly mode: 'single' | 'multi';
}

function copySettings(settings: SimulationSettings): SimulationSettings {
  return { dt: settings.dt, duration: settings.duration, unit: settings.unit };
}

function configKeyFor(params: DdmParameters, settings: SimulationSettings): string {
  return JSON.stringify({ params, settings });
}

const DDM_DIFF_FIELDS: readonly (readonly [keyof DdmParameters, string])[] = [
  ['driftRate', 'Drift rate v (ev/s)'],
  ['noiseSigma', 'Noise magnitude σ (ev/√s)'],
  ['boundarySeparation', 'Boundary separation a (ev)'],
  ['startingPoint', 'Starting point z (fraction)'],
  ['nonDecisionTimeMs', 'Non-decision time ter (ms)'],
  ['trialCount', 'Trials'],
  ['seed', 'Random seed'],
];

function proportionPercent(value: number | null): string {
  if (value === null) return '—';
  return `${formatDecimal(value * 100, 1)}%`;
}

function timeText(value: number | null): string {
  return value === null ? '—' : `${formatDecimal(value, 1)} ms`;
}

const ddmHistoryAdapter: LabHistoryAdapter<DdmHistoryEntry> = {
  filter: isDdmHistoryEntry,
  summaryLine: (entry) =>
    entry.summary.trialCount === 1
      ? `${choiceText(entry.summary.firstTrialChoice)}${entry.summary.firstTrialReactionTimeMs === null ? '' : ` · RT ${formatDecimal(entry.summary.firstTrialReactionTimeMs, 1)} ms`}`
      : `upper ${proportionPercent(entry.summary.upperProportion)} · timeout ${proportionPercent(entry.summary.timeoutProportion)} · mean RT ${timeText(entry.summary.meanReactionTimeMs)}`,
  detailPrimary: (entry) =>
    `${entry.summary.trialCount === 1 ? 'Single trial' : `${entry.summary.trialCount} trials`} · v ${formatSigned(entry.summary.driftRate, 2)} ev/s · σ ${formatDecimal(entry.summary.noiseSigma, 2)} · a ${formatDecimal(entry.summary.boundarySeparation, 2)} · z ${formatDecimal(entry.summary.startingPoint, 2)} · ter ${formatDecimal(entry.summary.nonDecisionTimeMs, 0)} ms`,
  detailSecondary: (entry) =>
    `x(0) = ${formatDecimal(entry.summary.startingEvidence, 3)} · Δt ${formatDecimal(entry.summary.dtMs, 2)} ms · max ${formatDecimal(entry.summary.maxDurationMs, 0)} ms · ${entry.summary.randomness === 'seeded' ? `seed ${entry.summary.seedUsed} (mulberry32 + Box–Muller)` : 'deterministic · σ = 0, seed unused'} · schema v${entry.record.schemaVersion}`,
  emptyMessage: (
    <>
      No saved COGNITION runs yet. Select <span className="font-medium text-ink">Run single trial</span>{' '}
      or <span className="font-medium text-ink">Run N trials</span> to simulate evidence
      accumulation. Each run stores its parameters, starting evidence, settings, seed, compact
      summary, references, and limitations in this browser; Reopen recomputes the run from the
      stored record.
    </>
  ),
  comparisonBadge: 'Same model version · same seed reproduces seeded runs',
  comparisonCaption: 'Comparison of two recorded drift-diffusion runs',
  differencesCaption: 'Parameters and settings that differ between the two runs',
  metrics: [
    { label: 'Trials', value: (entry) => String(entry.summary.trialCount) },
    { label: 'Upper choices', value: (entry) => `${entry.summary.upperCount} · ${proportionPercent(entry.summary.upperProportion)}` },
    { label: 'Lower choices', value: (entry) => `${entry.summary.lowerCount} · ${proportionPercent(entry.summary.lowerProportion)}` },
    { label: 'Timeouts', value: (entry) => `${entry.summary.timeoutCount} · ${proportionPercent(entry.summary.timeoutProportion)}` },
    { label: 'Mean decision time', value: (entry) => timeText(entry.summary.meanDecisionTimeMs) },
    { label: 'Median decision time', value: (entry) => timeText(entry.summary.medianDecisionTimeMs) },
    { label: 'Mean reaction time', value: (entry) => timeText(entry.summary.meanReactionTimeMs) },
    { label: 'Median reaction time', value: (entry) => timeText(entry.summary.medianReactionTimeMs) },
  ],
  differences: (a, b): readonly HistoryDifferenceRow[] => {
    const rows: HistoryDifferenceRow[] = [];
    for (const [key, label] of DDM_DIFF_FIELDS) {
      if (a.record.parameters[key] !== b.record.parameters[key]) {
        rows.push({ label, valueA: String(a.record.parameters[key]), valueB: String(b.record.parameters[key]) });
      }
    }
    if (a.record.settings.dt !== b.record.settings.dt) {
      rows.push({ label: 'Timestep Δt (ms)', valueA: String(a.record.settings.dt), valueB: String(b.record.settings.dt) });
    }
    if (a.record.settings.duration !== b.record.settings.duration) {
      rows.push({ label: 'Maximum duration (ms)', valueA: String(a.record.settings.duration), valueB: String(b.record.settings.duration) });
    }
    return rows;
  },
  noDifferencesMessage: 'Both runs use the same configuration. Reopening either run recomputes it and compares the stored summary.',
};

/**
 * COGNITION workspace: Drift Diffusion Model controls, single-trial evidence
 * trajectory, multi-trial experiment with choice and time statistics, trial
 * table, time distributions, and local experiment history.
 */
export function CognitionWorkspace() {
  const [params, setParams] = useState<DdmParameters>(() => ({ ...DEFAULT_DDM_PARAMETERS }));
  const [settings, setSettings] = useState<SimulationSettings>(() => copySettings(DEFAULT_DDM_SETTINGS));
  const [run, setRun] = useState<CompletedDdmRun | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    'Ready. Configure the drift diffusion model, then select Run single trial or Run N trials to simulate evidence accumulation.',
  );
  const addRun = useExperimentHistoryStore((state) => state.addRun);

  const validation = useMemo(() => validateDdmConfiguration(params, settings), [params, settings]);
  const registration = modelRegistry.get(ddmModel.id);
  const modelRegistered =
    registration !== undefined &&
    registration.laboratoryId === 'cognition' &&
    registration.model.version === ddmModel.version;

  const currentKey = useMemo(() => {
    if (run?.mode === 'single') {
      return configKeyFor({ ...params, trialCount: 1 }, settings);
    }
    return configKeyFor(params, settings);
  }, [params, settings, run?.mode]);
  const isStale = run !== null && run.configKey !== currentKey;
  const canRun = modelRegistered && validation.valid;
  const seeded = params.noiseSigma > 0;

  const noteOutdated = () => {
    if (run) {
      setStatusMessage(
        'Configuration changed. The displayed trajectory, statistics, and distributions belong to the previous configuration and are marked outdated. Run again to recompute.',
      );
    }
  };

  const handleChangeParam = (key: keyof DdmParameters, value: number) => {
    setParams((previous) => ({ ...previous, [key]: value }) as DdmParameters);
    noteOutdated();
  };

  const handleChangeSettings = (next: SimulationSettings) => {
    setSettings(copySettings(next));
    noteOutdated();
  };

  const handleRestoreDefaults = () => {
    setParams({ ...DEFAULT_DDM_PARAMETERS });
    setSettings(copySettings(DEFAULT_DDM_SETTINGS));
    setStatusMessage(
      run
        ? 'Defaults restored. The displayed result is outdated — run again to recompute.'
        : 'Defaults restored: v = 1.2 ev/s, σ = 1.5 ev/√s, a = 1.2 ev, z = 0.5, ter = 250 ms, 100 trials, seed 42, Δt 1 ms over 2000 ms.',
    );
  };

  const handleReset = () => {
    setRun(null);
    setStatusMessage('Result cleared. Configuration is unchanged. Run a single trial or N trials to compute again.');
  };

  const runExperiment = (mode: 'single' | 'multi') => {
    if (!canRun) return;
    const effectiveParams: DdmParameters =
      mode === 'single' ? { ...params, trialCount: 1 } : { ...params };
    const settingsSnapshot = copySettings(settings);
    const startedAt = performance.now();
    const result = runDdmSimulation(effectiveParams, settingsSnapshot);
    const computeTimeMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const summary = summarizeDdmResult(result);
    const seededRun = summary.randomness === 'seeded';
    const record = createReproducibilityRecord<DdmParameters>({
      experimentId: DDM_EXPERIMENT_ID,
      laboratoryId: 'cognition',
      modelId: ddmModel.id,
      modelVersion: ddmModel.version,
      appVersion: APP_VERSION,
      parameters: effectiveParams,
      initialConditions: {
        startingEvidence: result.data.startingEvidence,
        startingPoint: effectiveParams.startingPoint,
      },
      seed: summary.seedUsed ?? 0,
      randomness: seededRun ? 'seeded' : 'deterministic',
      settings: { ...result.settings },
      results: { completed: result.completed, output: summary },
      references: ddmModel.references,
      limitations: ddmModel.limitations,
    });
    const stepCount = result.data.trials.reduce((sum, trial) => sum + trial.steps, 0);
    const execution: HistoryExecution = { computeTimeMs, stepCount };
    const historyEntry = addRun({ record, summary, execution });
    setRun({
      result,
      record,
      summary,
      execution,
      configKey: configKeyFor(effectiveParams, settingsSnapshot),
      historyId: historyEntry.id,
      reopened: false,
      reopenedMatchesRecord: null,
      mode,
    });
    if (mode === 'single') {
      const trial = result.data.trials[0];
      setStatusMessage(
        trial && trial.choice !== 'timeout'
          ? `Single trial complete: ${trial.choice} decision at ${formatDecimal(trial.decisionTimeMs ?? 0, 0)} ms decision time; reaction time ${formatDecimal(trial.reactionTimeMs ?? 0, 0)} ms (non-decision time ${formatDecimal(effectiveParams.nonDecisionTimeMs, 0)} ms). No other trial was simulated.`
          : `Single trial timed out at ${formatDecimal(settingsSnapshot.duration, 0)} ms without reaching a boundary. No decision time or reaction time is reported.`,
      );
    } else {
      setStatusMessage(
        `Multi-trial experiment complete: ${summary.trialCount} trials · upper ${summary.upperCount}, lower ${summary.lowerCount}, timeouts ${summary.timeoutCount} (${proportionPercent(summary.timeoutProportion)}). Time statistics use the ${summary.completedCount} completed ${summary.completedCount === 1 ? 'trial' : 'trials'} only.`,
      );
    }
  };

  const handleReopen = (entry: DdmHistoryEntry) => {
    const nextParams: DdmParameters = { ...entry.record.parameters };
    const nextSettings = copySettings(entry.record.settings);
    const check = validateDdmConfiguration(nextParams, nextSettings);
    if (!check.valid) {
      setStatusMessage('This history entry cannot be reopened because its configuration is no longer valid.');
      return;
    }
    const result = runDdmSimulation(nextParams, nextSettings);
    const summary = summarizeDdmResult(result);
    const matches = summariesMatch(summary, entry.summary);
    setParams(nextParams);
    setSettings(nextSettings);
    const mode: 'single' | 'multi' = nextParams.trialCount === 1 ? 'single' : 'multi';
    setRun({
      result,
      record: entry.record,
      summary,
      execution: entry.execution,
      configKey: configKeyFor(nextParams, nextSettings),
      historyId: entry.id,
      reopened: true,
      reopenedMatchesRecord: matches,
      mode,
    });
    setStatusMessage(
      matches
        ? `Reopened run from ${formatRecordTime(entry.recordedAt)}: recomputation ${summary.randomness === 'seeded' ? `with seed ${summary.seedUsed} ` : ''}matches the stored record (${summary.trialCount === 1 ? 'single trial' : `${summary.trialCount} trials`}).`
        : `Reopened run from ${formatRecordTime(entry.recordedAt)}, but recomputation differs from the stored record. Check the model version or runtime.`,
    );
  };

  const runData = run ? run.result.data : null;
  const isMulti = run !== null && run.mode === 'multi';

  const visualization =
    !run || !runData ? (
      <div data-testid="cognition-empty-state" className="rounded-sm border border-dashed border-line-strong bg-raised px-5 py-10 sm:px-8">
        <p className="label-mono text-orange-text">Awaiting simulation</p>
        <h2 className="mt-2 font-display text-2xl leading-tight text-ink">No evidence trajectory yet</h2>
        <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-ink-soft">
          Configure the drift diffusion model, then select either{' '}
          <span className="font-medium text-ink">Run single trial</span> for one trajectory or{' '}
          <span className="font-medium text-ink">Run N trials</span> for a multi-trial distribution.
          Nothing is simulated or plotted until you run the model.
        </p>
        <ul className="mt-4 grid gap-2 text-sm leading-relaxed text-ink-soft sm:grid-cols-2">
          <li className="border-l-2 border-line-strong pl-3">Single simulated trajectory in one trial</li>
          <li className="border-l-2 border-line-strong pl-3">Collection of independent simulated trials</li>
          <li className="border-l-2 border-line-strong pl-3">Choice proportions, decision time, reaction time</li>
          <li className="border-l-2 border-line-strong pl-3">Summary statistics and trial-level outcomes</li>
        </ul>
      </div>
    ) : (
      <div className="space-y-4">
        {isStale ? (
          <p className="rounded-sm border border-warning/40 bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning">
            Outdated plots: these figures were computed with the previous configuration (v{' '}
            {formatSigned(runData.driftRate, 2)}, σ {formatDecimal(runData.noiseSigma, 2)}, a{' '}
            {formatDecimal(runData.boundaryUpper, 2)}, z {formatDecimal(runData.startingPoint, 2)}).
            Run again to recompute for the current controls.
          </p>
        ) : null}
        <FigureFrame
          figureId="Fig. C-01"
          title="Single-trial evidence trajectory · trial 1"
          aside={isStale ? <Badge tone="warning">Outdated</Badge> : <Badge tone="info" dot>{isMulti ? 'Trial 1 of this run' : 'Single trial'}</Badge>}
          caption={`Evidence x(t) of trial 1 simulated with Euler–Maruyama: x ← x + v·Δt + σ·√Δt·ε, starting at x(0) = (2z − 1)·a = ${formatDecimal(runData.startingEvidence, 3)}. Boundaries: upper +a = ${formatDecimal(runData.boundaryUpper, 2)}, lower −a = ${formatDecimal(runData.boundaryLower, 2)}. Δt = ${formatDecimal(runData.dtMs, 2)} ms, maximum duration ${formatDecimal(runData.maxDurationMs, 0)} ms, non-decision time ${formatDecimal(runData.nonDecisionTimeMs, 0)} ms. The bar above the plot shows decision time (jade) plus non-decision time (orange) for a completed trial. Axes: time in milliseconds, evidence in model units.${isMulti && runData.trials[0]?.choice === 'timeout' ? ' Trial 1 timed out; it is excluded from time statistics.' : ''}`}
        >
          <div className={isStale ? 'opacity-70' : undefined}>
            <EvidenceTrajectoryPlot result={run.result} />
          </div>
        </FigureFrame>
        {isMulti ? (
          <FigureFrame
            figureId="Fig. C-02"
            title="Time distributions · completed trials only"
            aside={isStale ? <Badge tone="warning">Outdated</Badge> : <Badge tone="info">n = {runData.stats.completedCount} completed</Badge>}
            caption={`Histograms over the ${runData.stats.completedCount} completed trials of this ${runData.trialCount}-trial run. Top: reaction time (decision time + non-decision time, ms). Bottom: decision time (ms). Both panels use the same x quantity in milliseconds; bin width is shown in each panel. The ${runData.stats.timeoutCount} timed-out ${runData.stats.timeoutCount === 1 ? 'trial is' : 'trials are'} excluded from both distributions and from all time statistics.`}
          >
            <div className={isStale ? 'opacity-70' : undefined}>
              <DdmDistributionsPlot result={run.result} />
            </div>
          </FigureFrame>
        ) : null}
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
                  {isStale
                    ? 'Previous simulation'
                    : run.reopened
                      ? run.mode === 'single'
                        ? 'Reopened single-trial run'
                        : 'Reopened multi-trial run'
                      : run.mode === 'single'
                        ? 'Single-trial result'
                        : 'Multi-trial results'}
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
                  <Badge tone="info" dot>Current configuration</Badge>
                )}
              </div>
              <span className="font-mono text-[11px] text-muted">
                {ddmModel.id} · v{ddmModel.version} · {run.mode === 'single' ? 'single simulated trial' : `${runData.trialCount} simulated trials, trial 1 trajectory shown`}
              </span>
            </div>
            {isStale ? (
              <p className="border-b border-line bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning sm:px-5">
                Outdated result: these numbers, distributions, and the trajectory were computed with
                the previous configuration. Run again to recompute.
              </p>
            ) : null}

            {run.mode === 'single' ? (
              <>
                <dl data-testid="ddm-single-metrics" className="grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
                  {[
                    {
                      label: 'Trial 1 choice',
                      value: choiceText(runData.trials[0]?.choice ?? 'timeout'),
                      unit: '',
                      note: runData.trials[0]?.choice === 'timeout' ? 'Neither boundary reached before the maximum duration' : `Boundaries ±${formatDecimal(runData.boundaryUpper, 2)} · starting evidence ${formatDecimal(runData.startingEvidence, 3)}`,
                    },
                    {
                      label: 'Decision time',
                      value: timeText(runData.trials[0]?.decisionTimeMs ?? null),
                      unit: '',
                      note: 'Step time k·Δt of the first boundary crossing; timeouts have none',
                    },
                    {
                      label: 'Non-decision time',
                      value: `${formatDecimal(runData.nonDecisionTimeMs, 0)} ms`,
                      unit: '',
                      note: 'Added to completed reaction times only; does not change choice',
                    },
                    {
                      label: 'Reaction time',
                      value: timeText(runData.trials[0]?.reactionTimeMs ?? null),
                      unit: '',
                      note: 'Reaction time = decision time + non-decision time',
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
                <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-ink-soft sm:px-5">
                  This is <span className="font-medium text-ink">one simulated trial</span> (trial 1), not a
                  summary over a population. Its trajectory is shown in Fig. C-01. Select{' '}
                  <span className="font-medium text-ink">Run N trials</span> to simulate a collection
                  of independent trials and compute choice proportions and time statistics.
                </p>
              </>
            ) : (
              <>
                <dl data-testid="ddm-multi-metrics" className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
                  {[
                    {
                      label: 'Upper choices',
                      value: String(runData.stats.upperCount),
                      unit: `${proportionPercent(runData.stats.upperProportion)}`,
                      note: `Proportion of all ${runData.trialCount} trials`,
                    },
                    {
                      label: 'Lower choices',
                      value: String(runData.stats.lowerCount),
                      unit: `${proportionPercent(runData.stats.lowerProportion)}`,
                      note: `Proportion of all ${runData.trialCount} trials`,
                    },
                    {
                      label: 'Timeouts',
                      value: String(runData.stats.timeoutCount),
                      unit: `${proportionPercent(runData.stats.timeoutProportion)}`,
                      note: 'Neither boundary reached by maximum duration; excluded from time statistics',
                    },
                    {
                      label: 'Completed trials',
                      value: String(runData.stats.completedCount),
                      unit: `of ${runData.trialCount}`,
                      note: `Upper share of completed: ${proportionPercent(runData.stats.upperProportionOfCompleted)}`,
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

                <div className="border-t border-line px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="label-mono text-muted">Summary statistics · completed trials only</h4>
                    <span className="font-mono text-[10.5px] text-muted">
                      population: {runData.stats.completedCount} of {runData.trialCount} trials reaching a boundary
                    </span>
                  </div>
                  <dl data-testid="ddm-time-stats" className="mt-2.5 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
                    {[
                      ['Mean decision time', timeText(runData.stats.meanDecisionTimeMs)],
                      ['Median decision time', timeText(runData.stats.medianDecisionTimeMs)],
                      ['Mean reaction time', timeText(runData.stats.meanReactionTimeMs)],
                      ['Median reaction time', timeText(runData.stats.medianReactionTimeMs)],
                    ].map(([term, detail]) => (
                      <div key={term} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 border-b border-line/70 py-1">
                        <dt className="label-mono text-[10px] text-muted">{term}</dt>
                        <dd className="font-mono text-xs text-ink">{detail}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    Reaction time = decision time + {formatDecimal(runData.nonDecisionTimeMs, 0)} ms
                    non-decision time. Timeouts ({runData.stats.timeoutCount}) are never included in
                    these means or medians; they are counted in the timeout proportion only. When no
                    trial completes, time statistics are reported as “—”, not as zero.
                  </p>
                </div>

                <div className="border-t border-line px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="label-mono text-muted">Trial-level outcomes</h4>
                    <span className="font-mono text-[10.5px] text-muted">
                      trial 1 trajectory shown in Fig. C-01 · {runData.trialCount} independent trials
                    </span>
                  </div>
                  <div className="mt-2.5 max-h-96 overflow-auto rounded-sm border border-line">
                    <table data-testid="ddm-trial-table" className="w-full min-w-[560px] border-collapse text-left text-xs">
                      <caption className="sr-only">
                        Trial-level outcomes for every simulated trial: choice, decision time, non-decision time, reaction time, and final evidence. Timeouts have no decision or reaction time.
                      </caption>
                      <thead className="sticky top-0 bg-raised">
                        <tr className="border-b border-line-strong">
                          {['Trial', 'Choice', 'Decision time (ms)', 'Non-decision (ms)', 'Reaction time (ms)', 'Final evidence'].map((heading) => (
                            <th key={heading} scope="col" className="label-mono whitespace-nowrap px-3 py-2 text-muted">
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {runData.trials.map((trial) => (
                          <tr key={trial.trial}>
                            <td className="px-3 py-1.5 font-mono text-muted">{trial.trial}</td>
                            <td
                              className={`px-3 py-1.5 text-xs font-medium ${
                                trial.choice === 'upper'
                                  ? 'text-orange-text'
                                  : trial.choice === 'lower'
                                    ? 'text-jade-text'
                                    : 'text-muted'
                              }`}
                            >
                              {choiceText(trial.choice)}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-ink">
                              {trial.decisionTimeMs === null ? '—' : formatDecimal(trial.decisionTimeMs, 0)}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-ink">
                              {trial.choice === 'timeout' ? '—' : formatDecimal(runData.nonDecisionTimeMs, 0)}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-ink">
                              {trial.reactionTimeMs === null ? '—' : formatDecimal(trial.reactionTimeMs, 0)}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-ink">{formatDecimal(trial.finalEvidence, 3)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted sm:px-5">
              Simulated drift-diffusion behavior from Euler–Maruyama integration, not human data.
              Seed and parameters are reproducibility controls; {runData.randomness === 'seeded' ? `this run used mulberry32 seed ${runData.seedUsed} with two uniform draws per Box–Muller step.` : 'σ = 0, so no random numbers were drawn and the seed was unused.'}
            </p>
          </div>
          <LabHistoryPanel adapter={ddmHistoryAdapter} onReopen={handleReopen} />
        </>
      ) : (
        <>
          <div className="rounded-sm border border-line bg-raised px-5 py-6">
            <h3 className="font-display text-2xl leading-tight text-ink">No simulation yet</h3>
            <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-ink-soft">
              The configuration is validated live. Select{' '}
              <span className="font-medium text-ink">Run single trial</span> for one trajectory, or{' '}
              <span className="font-medium text-ink">Run N trials</span> for choice proportions,
              reaction- and decision-time statistics, distributions, and a trial table.
            </p>
          </div>
          <LabHistoryPanel adapter={ddmHistoryAdapter} onReopen={handleReopen} />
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
              ['Run type', run.mode === 'single' ? 'Single trial (trial 1)' : `${runData.trialCount} independent trials`],
              ['Parameters', `v ${formatSigned(runData.driftRate, 2)} ev/s · σ ${formatDecimal(runData.noiseSigma, 2)} ev/√s · a ${formatDecimal(runData.boundaryUpper, 2)} ev · z ${formatDecimal(runData.startingPoint, 2)} · ter ${formatDecimal(runData.nonDecisionTimeMs, 0)} ms`],
              ['Initial evidence', `x(0) = (2z − 1)·a = ${formatDecimal(runData.startingEvidence, 3)} ev · boundaries ±${formatDecimal(runData.boundaryUpper, 2)} ev`],
              ['Settings', `Δt ${formatDecimal(runData.dtMs, 2)} ms · max duration ${formatDecimal(runData.maxDurationMs, 0)} ms · ${runData.stepsPerTrial} steps per trial`],
              ['Seed field', String(run.record.seed)],
              ['Randomness mode', runData.randomness === 'seeded' ? `Seeded · mulberry32 + Box–Muller, seed ${runData.seedUsed} (2 draws per step per trial)` : 'Deterministic · σ = 0, seed unused'],
              ['Outcome', run.mode === 'single' ? `${choiceText(runData.trials[0]?.choice ?? 'timeout')} · DT ${timeText(runData.trials[0]?.decisionTimeMs ?? null)} · RT ${timeText(runData.trials[0]?.reactionTimeMs ?? null)}` : `${runData.stats.completedCount} completed · ${runData.stats.timeoutCount} timeouts · upper ${runData.stats.upperCount} / lower ${runData.stats.lowerCount}`],
              ['Computation', run.reopened ? 'Recomputed from stored record' : `${formatDecimal(run.execution.computeTimeMs, 2)} ms in this browser · ${run.execution.stepCount} total steps`],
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
          <h3 className="font-display text-2xl leading-tight text-ink">Evidence accumulation and the drift diffusion model</h3>
          <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            The drift diffusion model describes a two-choice decision as a noisy evidence variable
            that accumulates until it reaches one of two boundaries [1, 2]. It is a simplified
            computational model of two-choice decision making, not a complete model of human
            cognition. The <span className="font-medium text-ink">drift rate</span> sets the average
            direction and speed of accumulation; the <span className="font-medium text-ink">noise
            magnitude</span> sets how much the trajectory wanders; the <span className="font-medium text-ink">boundaries</span>{' '}
            set how much evidence is needed; the <span className="font-medium text-ink">starting point</span>{' '}
            biases the starting position; and the <span className="font-medium text-ink">non-decision
            time</span> accounts for encoding and response processes outside the decision itself [3, 4].
          </p>
          <div tabIndex={0} role="region" aria-label="Scrollable equations" className="mt-5 overflow-x-auto rounded-sm border border-line bg-paper px-4 py-4 font-mono text-[13px] leading-7 text-ink">
            <p className="whitespace-nowrap">dx = v dt + σ dWₜ, &nbsp; boundaries ±a, &nbsp; x(0) = (2z − 1)·a</p>
            <p className="whitespace-nowrap">Euler–Maruyama: xₜ₊Δₜ = xₜ + v·Δt + σ·√Δt·εₜ, &nbsp; εₜ ~ N(0, 1)</p>
            <p className="whitespace-nowrap">Reaction time = decision time + non-decision time (ter)</p>
          </div>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-muted">
            Units: v in evidence per second, σ in evidence per √second, a in evidence units, z as a
            fraction of boundary separation (0.05–0.95; 0.5 centred), ter and all times in ms. The
            update converts Δt from ms to seconds (Δt/1000) for v·Δt and σ·√Δt. Gaussian draws use
            Box–Muller with two successive mulberry32(seed) uniforms per step and trial: u₁ = 1 − draw,
            u₂ = draw, ε = √(−2 ln u₁)·cos(2πu₂). When σ = 0 no draw is made and the seed is unused.
            The random seed is a reproducibility control, not a scientific parameter.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">Single trial, trial collection, and statistics</h3>
          <ul className="mt-3 space-y-2.5">
            {[
              'A single simulated trajectory is one trial: the evidence path starts at x(0) and stops when it first reaches +a (upper) or −a (lower). The decision time is the step time k·Δt of that crossing; the reaction time adds the non-decision time. If neither boundary is reached by the maximum duration, the trial is a timeout: it is not forced to a boundary, and no decision or reaction time is reported.',
              'A collection of simulated trials runs N independent trials from the same parameters, consuming the seeded random stream in trial order. Trial 1 keeps its full trajectory for Fig. C-01; every trial keeps its outcome in the trial table.',
              'Summary statistics are computed from that collection. Choice proportions (upper, lower, timeout) use all N trials as the denominator. Mean and median decision time and reaction time use completed trials only; timeouts are excluded and counted in the timeout proportion. If no trial completes, those statistics are reported as “—” rather than zero.',
              'With σ = 0 the process is a deterministic ramp x(t) = x(0) + v·t: positive drift reaches the upper boundary at (a − x0)/v, negative drift reaches the lower boundary at (−a − x0)/|v|, and zero drift never decides (timeout).',
            ].map((note) => (
              <li key={note} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {note}
              </li>
            ))}
          </ul>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">Parameter exploration · qualitative expectations</h3>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            These are qualitative expectations from the model equations. Every displayed number,
            trajectory, and distribution comes from the simulation you run; use the controls to test
            each expectation yourself.
          </p>
          <dl className="mt-3 divide-y divide-line border-t border-line">
            {[
              ['v > 0 vs v < 0', 'Positive drift', 'Positive drift favours the upper boundary and shortens decisions on average; negative drift favours the lower boundary. |v| larger means faster, more one-sided choices.'],
              ['σ', 'Increasing noise', 'More diffusion lowers the share of choices in the drift direction, widens reaction-time distributions, and can add timeouts when the signal is weak.'],
              ['a', 'Increasing boundary separation', 'Wider boundaries require more evidence: decisions are slower and more accurate, and timeouts can increase. Narrow boundaries trade accuracy for speed.'],
              ['z', 'Starting-point bias', 'z above 0.5 starts nearer the upper boundary: upper choices become faster and more frequent; z below 0.5 does the opposite. The effect is strongest when drift is weak.'],
              ['ter', 'Non-decision time', 'Shifts every completed reaction time by exactly ter, leaving choices, trajectories, and decision times unchanged.'],
            ].map(([symbol, name, effect]) => (
              <div key={symbol} className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[8rem_1fr]">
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
              'Numerical tests replay the seeded trial-1 trajectory against the documented Euler–Maruyama equation and Box–Muller draw order, check the Gaussian generator statistically, verify deterministic ramps and analytic decision times, check boundary detection and starting-point limits, show drift, noise, boundary, starting-point, and non-decision-time effects, and test timeout exclusion with hand-computed statistics.',
              'Euler–Maruyama is a discrete approximation; decision times are recorded at step boundaries with no within-step crossing interpolation. Seeded runs reproduce on the same runtime, but bit-for-bit identity across platforms or JavaScript engines is not claimed.',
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
              A drift diffusion model is a simplified model of two-choice decisions. No parameter
              maps uniquely to a real psychological trait or to the activity of one brain region,
              and a good fit to one task does not prove that the brain uses this algorithm. The
              simulated trials are not data from participants.
            </p>
          </div>

          <h3 className="label-mono mt-7 text-muted">Assumptions &amp; limitations</h3>
          <ul className="mt-3 space-y-2.5">
            {ddmModel.limitations.map((limitation) => (
              <li key={limitation} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {limitation}
              </li>
            ))}
          </ul>

          <h3 className="label-mono mt-7 text-muted">References</h3>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Primary sources for the diffusion decision model, its review, optimality analysis, and
            the neural basis of decision making. Bibliographic details and DOIs were checked
            against publisher and DOI records.
          </p>
          <ReferenceList referenceIds={ddmModel.references} className="mt-3" />
        </div>
      </div>
    </div>
  );

  const controlsNote = !modelRegistered
    ? 'The drift-diffusion model is not registered, so runs are disabled.'
    : !validation.valid
      ? 'Fix the highlighted configuration issues to enable runs.'
      : isStale
        ? 'Controls changed. The displayed result is outdated — run again to recompute.'
        : 'Single trial simulates trial 1 only; N trials simulates the configured trial count. Every run adds a record to local history.';

  const headerStatus = (
    <>
      <Badge tone="positive" dot>Available · M3</Badge>
      <Badge tone="neutral">{seeded ? 'Seeded Gaussian noise' : 'Deterministic · σ = 0'}</Badge>
      {!run ? (
        <Badge tone="neutral">No result yet</Badge>
      ) : isStale ? (
        <Badge tone="warning">Outdated</Badge>
      ) : (
        <Badge tone="info" dot>{run.mode === 'single' ? 'Single trial' : 'Multi-trial output'}</Badge>
      )}
    </>
  );

  return (
    <ExperimentWorkspace
      eyebrow={`COGNITION · Experiment C-01 · Model ${ddmModel.id} v${ddmModel.version}`}
      title="Drift Diffusion Decision Model"
      description="Accumulate noisy evidence between two symmetric boundaries. Run a single simulated trajectory to see how one decision unfolds, or run a multi-trial experiment to inspect choice proportions, decision times, reaction times, timeouts, and the full trial-level outcomes."
      status={headerStatus}
      controls={
        <>
          <Button variant="primary" size="sm" onClick={() => runExperiment('single')} disabled={!canRun}>
            <Icon name="play" className="h-4 w-4" />
            Run single trial
          </Button>
          <Button variant="secondary" size="sm" onClick={() => runExperiment('multi')} disabled={!canRun}>
            <Icon name="play" className="h-4 w-4" />
            Run N trials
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
        <CognitionControls
          params={params}
          settings={settings}
          validation={validation}
          onChangeParam={handleChangeParam}
          onChangeSettings={handleChangeSettings}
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
