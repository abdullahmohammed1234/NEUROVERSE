import { useMemo, useState } from 'react';
import { ExperimentWorkspace } from '@/components/scientific/ExperimentWorkspace';
import { LabHistoryPanel, type LabHistoryAdapter } from '@/components/scientific/LabHistoryPanel';
import { ReferenceList } from '@/components/scientific/ReferenceList';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import {
  SinglePairTimeline,
  StdpLearningWindowPlot,
  StdpProtocolPlot,
} from '@/components/visualization/StdpPlots';
import { APP_VERSION } from '@/config/app';
import {
  createReproducibilityRecord,
  type ReproducibilityRecord,
  type SimulationSettings,
} from '@/engine/core';
import { modelRegistry } from '@/engine/registry';
import {
  DEFAULT_STDP_PARAMETERS,
  DEFAULT_STDP_SETTINGS,
  STDP_EXPERIMENT_ID,
  evaluateStdpPair,
  runStdpSimulation,
  stdpModel,
  summarizeStdpResult,
  validateStdpConfiguration,
  type StdpParameters,
  type StdpRunSummary,
  type StdpSimulationResult,
} from '@/engine/synapses/stdp';
import {
  STDP_PARAMETER_LABELS,
  createStdpConfigKey,
  describeStdpRule,
  formatDecimal,
  formatRecordTime,
  formatSigned,
  formatStdpParameter,
  isStdpRuleSane,
  stdpSummariesMatch,
} from './format';
import { StdpControls } from './StdpControls';
import {
  isStdpHistoryEntry,
  useExperimentHistoryStore,
  type HistoryExecution,
  type StdpHistoryEntry,
} from '@/stores/experimentHistoryStore';

const PROTOCOL_SETTINGS: SimulationSettings = { ...DEFAULT_STDP_SETTINGS };

const STDP_DIFF_KEYS: readonly (keyof StdpParameters)[] = [
  'aPlus',
  'aMinus',
  'tauPlusMs',
  'tauMinusMs',
  'initialWeight',
  'minWeight',
  'maxWeight',
  'preSpikeMs',
  'postSpikeMs',
  'preTrainMs',
  'postTrainMs',
];

function defaultParameters(): StdpParameters {
  return {
    ...DEFAULT_STDP_PARAMETERS,
    preTrainMs: [...DEFAULT_STDP_PARAMETERS.preTrainMs],
    postTrainMs: [...DEFAULT_STDP_PARAMETERS.postTrainMs],
  };
}

function copyParameters(params: StdpParameters): StdpParameters {
  return {
    ...params,
    preTrainMs: [...params.preTrainMs],
    postTrainMs: [...params.postTrainMs],
  };
}

function sameStdpValue(key: keyof StdpParameters, a: StdpParameters, b: StdpParameters): boolean {
  if (key === 'preTrainMs' || key === 'postTrainMs') {
    return a[key].join('|') === b[key].join('|');
  }
  return a[key] === b[key];
}

interface CompletedRun {
  readonly result: StdpSimulationResult;
  readonly record: ReproducibilityRecord<StdpParameters>;
  readonly summary: StdpRunSummary;
  readonly execution: HistoryExecution;
  readonly configKey: string;
  readonly historyId: string | null;
  readonly reopened: boolean;
  readonly reopenedMatchesRecord: boolean | null;
}

const stdpHistoryAdapter: LabHistoryAdapter<StdpHistoryEntry> = {
  filter: isStdpHistoryEntry,
  summaryLine: (entry) =>
    `Δt ${formatSigned(entry.summary.deltaTMs, 1)} ms · w ${formatDecimal(entry.summary.protocolWeightBefore, 3)} → ${formatDecimal(entry.summary.protocolWeightAfter, 3)}`,
  detailPrimary: (entry) =>
    `All-to-all protocol: ${entry.summary.pairCount} ${entry.summary.pairCount === 1 ? 'pair' : 'pairs'} (${entry.summary.potentiationPairs} pot · ${entry.summary.depressionPairs} dep · ${entry.summary.zeroPairs} zero · ${entry.summary.clippedPairs} clipped) · observed Δw ${formatSigned(entry.summary.protocolWeightChange, 4)}`,
  detailSecondary: (entry) =>
    `${describeStdpRule(entry.record.parameters)} · pre [${entry.record.parameters.preTrainMs.join(', ')}] ms · post [${entry.record.parameters.postTrainMs.join(', ')}] ms · deterministic · schema v${entry.record.schemaVersion}`,
  emptyMessage: (
    <>
      No saved STDP runs yet. Select <span className="font-medium text-ink">Run</span> to apply the
      all-to-all protocol. Each run stores its parameters, initial weight, results, references, and
      limitations in this browser; Reopen recomputes the run from the stored record.
    </>
  ),
  comparisonBadge: 'Same model version · deterministic',
  comparisonCaption: 'Comparison of two recorded STDP protocol runs',
  differencesCaption: 'STDP parameters that differ between the two runs',
  metrics: [
    {
      label: 'Single-pair Δt',
      value: (entry) => `${formatSigned(entry.summary.deltaTMs, 2)} ms (${entry.summary.classification})`,
    },
    { label: 'Single-pair Δw', value: (entry) => formatSigned(entry.summary.pairDeltaWeight, 4) },
    {
      label: 'Pairs applied',
      value: (entry) =>
        `${entry.summary.pairCount} (${entry.summary.potentiationPairs} pot, ${entry.summary.depressionPairs} dep, ${entry.summary.zeroPairs} zero)`,
    },
    { label: 'Clipped pairs', value: (entry) => String(entry.summary.clippedPairs) },
    {
      label: 'Weight before → after',
      value: (entry) =>
        `${formatDecimal(entry.summary.protocolWeightBefore, 4)} → ${formatDecimal(entry.summary.protocolWeightAfter, 4)}`,
    },
    {
      label: 'Observed weight change',
      value: (entry) => formatSigned(entry.summary.protocolWeightChange, 4),
    },
  ],
  differences: (a, b) => {
    const rows: { label: string; valueA: string; valueB: string }[] = [];
    for (const key of STDP_DIFF_KEYS) {
      if (sameStdpValue(key, a.record.parameters, b.record.parameters)) continue;
      rows.push({
        label: STDP_PARAMETER_LABELS[key],
        valueA: formatStdpParameter(key, a.record.parameters),
        valueB: formatStdpParameter(key, b.record.parameters),
      });
    }
    return rows;
  },
  noDifferencesMessage:
    'Both runs use identical parameters and settings. The model is deterministic, so identical configurations produce identical results.',
};

function StdpRunRecord({ run, isStale }: { run: CompletedRun | null; isStale: boolean }) {
  if (!run) {
    return (
      <div className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
        <p className="text-sm leading-relaxed text-ink-soft">
          No protocol run recorded yet. Each completed run stores a frozen reproducibility record
          with the model ID and version, rule parameters, initial weight, spike trains, pairing
          convention, settings, results, references, and limitations. History stays in this browser
          only.
        </p>
      </div>
    );
  }
  const { record, execution, summary } = run;
  const params = record.parameters;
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
          ['Learning rule', describeStdpRule(params)],
          [
            'Single pair (recorded)',
            `Δt ${formatSigned(summary.deltaTMs, 2)} ms · Δw ${formatSigned(summary.pairDeltaWeight, 4)} (${summary.classification})`,
          ],
          ['Pre train', `[${params.preTrainMs.join(', ')}] ms`],
          ['Post train', `[${params.postTrainMs.join(', ')}] ms`],
          ['Pairing', 'All-to-all · applied at later spike · clipped after each pair'],
          ['Window', `0–${formatDecimal(record.settings.duration, 0)} ms · dt ${formatDecimal(record.settings.dt, 2)} ms (results dt-independent)`],
          ['Randomness', 'Deterministic · no random seed used'],
          ['Seed field', '0 (unused; schema requires a number)'],
          [
            'Computation',
            run.reopened
              ? 'Recomputed from stored record'
              : `${formatDecimal(execution.computeTimeMs, 2)} ms in this browser`,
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

function classificationBadge(classification: 'potentiation' | 'depression' | 'none') {
  if (classification === 'potentiation') return <Badge tone="orange">Potentiation</Badge>;
  if (classification === 'depression') return <Badge tone="info">Depression</Badge>;
  return <Badge tone="neutral">No change</Badge>;
}

function classificationText(classification: 'potentiation' | 'depression' | 'none'): string {
  if (classification === 'potentiation') return 'Potentiation';
  if (classification === 'depression') return 'Depression';
  return 'No change';
}

/** MEMORA · Synaptic Plasticity Studio: live pair rule + all-to-all multi-pair protocol. */
export function StdpStudio() {
  const [params, setParams] = useState<StdpParameters>(() => defaultParameters());
  const [run, setRun] = useState<CompletedRun | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    'Ready. The learning window and single-pair calculation update live; select Run to record the all-to-all multi-pair protocol.',
  );
  const addRun = useExperimentHistoryStore((state) => state.addRun);

  const validation = useMemo(
    () => validateStdpConfiguration(params, PROTOCOL_SETTINGS),
    [params],
  );
  const configKey = useMemo(() => createStdpConfigKey(params), [params]);
  const registration = modelRegistry.get(stdpModel.id);
  const modelRegistered =
    registration !== undefined &&
    registration.laboratoryId === 'memora' &&
    registration.model.version === stdpModel.version;

  const isStale = run !== null && run.configKey !== configKey;
  const canRun = modelRegistered && validation.valid;

  const liveEvaluation = useMemo(() => {
    if (!isStdpRuleSane(params)) return null;
    try {
      return evaluateStdpPair(params);
    } catch {
      return null;
    }
  }, [params]);

  const liveDeltaT = liveEvaluation ? liveEvaluation.deltaTMs : null;

  const handleConfigChange = (message?: string) => {
    if (run) {
      setStatusMessage(
        message ??
          'Configuration changed. The recorded protocol result belongs to the previous configuration and is marked outdated; the live pair calculation already uses the new values.',
      );
    } else if (message) {
      setStatusMessage(message);
    }
  };

  const handleChangeParam = (key: keyof StdpParameters & string, value: number | readonly number[]) => {
    setParams((previous) => {
      const next = { ...previous, [key]: Array.isArray(value) ? [...value] : value };
      return next as StdpParameters;
    });
    handleConfigChange();
  };

  const handleRestoreDefaults = () => {
    setParams(defaultParameters());
    handleConfigChange(
      run
        ? 'Defaults restored. The recorded protocol result is outdated — select Run to record again.'
        : 'Defaults restored.',
    );
  };

  const handleRun = () => {
    if (!canRun) return;
    const paramsSnapshot = copyParameters(params);
    const settings: SimulationSettings = { ...PROTOCOL_SETTINGS };
    const startedAt = performance.now();
    const result = runStdpSimulation(paramsSnapshot, settings, { seed: 0 });
    const computeTimeMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const summary = summarizeStdpResult(result);
    const record = createReproducibilityRecord<StdpParameters>({
      experimentId: STDP_EXPERIMENT_ID,
      laboratoryId: 'memora',
      modelId: stdpModel.id,
      modelVersion: stdpModel.version,
      appVersion: APP_VERSION,
      parameters: paramsSnapshot,
      initialConditions: { initialWeight: paramsSnapshot.initialWeight },
      seed: 0,
      randomness: 'deterministic',
      settings,
      results: { completed: result.completed, output: summary },
      references: stdpModel.references,
      limitations: stdpModel.limitations,
    });
    const execution: HistoryExecution = {
      computeTimeMs,
      stepCount: Math.round(settings.duration / settings.dt),
    };
    const historyEntry = addRun({ record, summary, execution });
    setRun({
      result,
      record,
      summary,
      execution,
      configKey: createStdpConfigKey(paramsSnapshot),
      historyId: historyEntry.id,
      reopened: false,
      reopenedMatchesRecord: null,
    });
    setStatusMessage(
      `Protocol recorded: ${result.data.pairCount} all-to-all pairs applied; weight ${formatDecimal(result.data.protocolWeightBefore, 4)} → ${formatDecimal(result.data.protocolWeightAfter, 4)} (${formatSigned(result.data.protocolWeightChange, 4)}).`,
    );
  };

  const handleReset = () => {
    setRun(null);
    setStatusMessage(
      'Protocol result cleared. Parameters are unchanged and the live pair calculation keeps updating. Select Run to record again.',
    );
  };

  const handleReopen = (entry: StdpHistoryEntry) => {
    const nextParams = copyParameters(entry.record.parameters);
    const nextSettings: SimulationSettings = { ...entry.record.settings };
    const check = validateStdpConfiguration(nextParams, nextSettings);
    if (!check.valid) {
      setStatusMessage('This history entry cannot be reopened because its configuration is no longer valid.');
      return;
    }
    const result = runStdpSimulation(nextParams, nextSettings, { seed: entry.record.seed });
    const summary = summarizeStdpResult(result);
    const matches = stdpSummariesMatch(summary, entry.summary);
    setParams(nextParams);
    setRun({
      result,
      record: entry.record,
      summary,
      execution: entry.execution,
      configKey: createStdpConfigKey(nextParams),
      historyId: entry.id,
      reopened: true,
      reopenedMatchesRecord: matches,
    });
    setStatusMessage(
      matches
        ? `Reopened run from ${formatRecordTime(entry.recordedAt)}: deterministic recomputation matches the stored record.`
        : `Reopened run from ${formatRecordTime(entry.recordedAt)}, but recomputation differs from the stored record. Check the model version.`,
    );
  };

  /* ---------------------------------------------------------- visualization */

  const liveCard =
    liveEvaluation === null ? (
      <div data-testid="stdp-live-pair" className="flex h-full flex-col rounded-sm border border-line bg-raised">
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          <p className="label-mono text-muted">Live single-pair calculation</p>
          <Badge tone="neutral">From rule · not recorded</Badge>
        </div>
        <p className="px-4 py-4 text-sm leading-relaxed text-ink-soft">
          The live pair calculation is unavailable. Set A+, A−, τ+, and τ− to values greater than
          zero and keep w_max &gt; w_min ≥ 0 to calculate Δw from the rule.
        </p>
      </div>
    ) : (
      (() => {
        const deltaT = liveEvaluation.deltaTMs;
        const formula =
          deltaT > 0
            ? `Δw = +A+ · exp(−Δt / τ+) = ${formatDecimal(params.aPlus, 3)} · exp(−${formatDecimal(deltaT, 2)} / ${formatDecimal(params.tauPlusMs, 1)}) = ${formatSigned(liveEvaluation.deltaWeight, 4)}`
            : deltaT < 0
              ? `Δw = −A− · exp(Δt / τ−) = −${formatDecimal(params.aMinus, 3)} · exp(${formatDecimal(deltaT, 2)} / ${formatDecimal(params.tauMinusMs, 1)}) = ${formatSigned(liveEvaluation.deltaWeight, 4)}`
              : 'Δw = 0 (Δt = 0: simultaneous spikes give no change under this convention)';
        return (
          <div data-testid="stdp-live-pair" className="flex h-full flex-col rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
              <p className="label-mono text-muted">Live single-pair calculation</p>
              <Badge tone="neutral">From rule · not recorded</Badge>
            </div>
            <dl className="flex-1 space-y-3 px-4 py-3.5 text-sm">
              <div className="grid grid-cols-[6.75rem_1fr] items-baseline gap-3">
                <dt className="label-mono text-[10px] text-muted">Timing Δt</dt>
                <dd className="min-w-0">
                  <span data-testid="stdp-live-delta-t" className="font-mono text-[15px] text-ink">
                    {formatSigned(deltaT, 2)} ms
                  </span>
                  <span className="mt-0.5 block font-mono text-[10.5px] text-muted">
                    t_post {formatDecimal(params.postSpikeMs, 2)} − t_pre {formatDecimal(params.preSpikeMs, 2)} ms
                  </span>
                </dd>
              </div>
              <div className="grid grid-cols-[6.75rem_1fr] items-baseline gap-3">
                <dt className="label-mono text-[10px] text-muted">Classification</dt>
                <dd>
                  <span data-testid="stdp-live-classification">{classificationBadge(liveEvaluation.classification)}</span>
                </dd>
              </div>
              <div className="grid grid-cols-[6.75rem_1fr] items-baseline gap-3">
                <dt className="label-mono text-[10px] text-muted">Weight change</dt>
                <dd className="min-w-0">
                  <span data-testid="stdp-live-delta-w" className="font-mono text-[15px] text-ink">
                    {formatSigned(liveEvaluation.deltaWeight, 4)}
                  </span>
                  <span className="mt-1 block break-words font-mono text-[10.5px] leading-relaxed text-muted">
                    {formula}
                  </span>
                </dd>
              </div>
              <div className="grid grid-cols-[6.75rem_1fr] items-baseline gap-3">
                <dt className="label-mono text-[10px] text-muted">Synaptic weight</dt>
                <dd className="min-w-0">
                  <span data-testid="stdp-live-weight" className="font-mono text-[15px] text-ink">
                    {formatDecimal(liveEvaluation.weightBefore, 4)} →{' '}
                    <span data-testid="stdp-live-weight-after">{formatDecimal(liveEvaluation.weightAfter, 4)}</span>
                  </span>
                  <span className="mt-1 block break-words font-mono text-[10.5px] leading-relaxed text-muted">
                    {liveEvaluation.clipped
                      ? `clip(${formatDecimal(liveEvaluation.weightBefore, 4)} + ${formatSigned(liveEvaluation.deltaWeight, 4)}) = ${formatDecimal(liveEvaluation.weightAfter, 4)} · clipped to [${formatDecimal(params.minWeight, 3)}, ${formatDecimal(params.maxWeight, 3)}]`
                      : `clip(w + Δw, w_min, w_max) = clip(${formatDecimal(liveEvaluation.rawWeight, 4)}, ${formatDecimal(params.minWeight, 3)}, ${formatDecimal(params.maxWeight, 3)}) = ${formatDecimal(liveEvaluation.weightAfter, 4)} (within bounds)`}
                  </span>
                </dd>
              </div>
            </dl>
            <p className="border-t border-line px-4 py-2.5 text-[11px] leading-relaxed text-muted">
              Calculated from the current rule and spike times. This live value is not recorded;
              select Run to record the multi-pair protocol.
            </p>
          </div>
        );
      })()
    );

  const protocolCaption = !run
    ? 'No protocol trace yet. After Run this plate shows weight w(t) across the 0–100 ms window, read from the recorded weight trace.'
    : isStale
      ? 'Outdated protocol trace computed with the previous configuration. Select Run to recompute for the current controls.'
      : `All-to-all pairing: every presynaptic spike × every postsynaptic spike contributes once, applied at the later spike's time with clipping after each pair. Deterministic output of ${stdpModel.id} v${stdpModel.version}.`;

  const protocolBadge = !run ? (
    <Badge tone="neutral">No protocol run</Badge>
  ) : isStale ? (
    <Badge tone="warning">Outdated</Badge>
  ) : (
    <Badge tone="info" dot>
      Recorded protocol
    </Badge>
  );

  const visualization = (
    <div className="space-y-4">
      <FigureFrame
        figureId="Fig. M-01"
        title="STDP learning window Δw(Δt)"
        aside={<Badge tone="info" dot>Live · computed from rule</Badge>}
        caption={`Δw is generated from the current parameters: Δt = t_post − t_pre; Δt > 0 gives potentiation +A+·exp(−Δt/τ+); Δt < 0 gives depression −A−·exp(Δt/τ−); Δt = 0 gives zero. The dot marks the current single-pair evaluation. The curve is illustrative for these parameters, not a universal plasticity law.`}
      >
        <StdpLearningWindowPlot params={params} deltaTMs={liveDeltaT} />
      </FigureFrame>

      <div className="grid gap-4 lg:grid-cols-5">
        <FigureFrame
          figureId="Fig. M-02"
          title="Single pair: spike timing"
          aside={<Badge tone="neutral">Live</Badge>}
          caption="Orange marker: presynaptic spike; jade marker: postsynaptic spike. The bracket marks Δt = t_post − t_pre. Marker positions come from the current spike times."
          className="min-w-0 lg:col-span-3"
        >
          <SinglePairTimeline params={params} />
        </FigureFrame>
        <div className="min-w-0 lg:col-span-2">{liveCard}</div>
      </div>

      <FigureFrame
        figureId="Fig. M-03"
        title="Protocol weight w(t) · all-to-all"
        aside={protocolBadge}
        caption={protocolCaption}
      >
        <div className={isStale ? 'opacity-70' : undefined}>
          <StdpProtocolPlot result={run?.result ?? null} />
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

      {run ? (
        <>
          <div className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-display text-2xl leading-tight text-ink">
                  {isStale ? 'Previous protocol run' : run.reopened ? 'Reopened protocol run' : 'Recorded protocol results'}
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
                {stdpModel.id} · v{stdpModel.version}
              </span>
            </div>
            {isStale ? (
              <p className="border-b border-line bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning sm:px-5">
                Outdated result: these numbers and the pair table were computed with the previous
                configuration. The live cards above already use the new controls. Select Run to
                record the current configuration.
              </p>
            ) : null}

            <dl data-testid="stdp-metrics" className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
              {[
                {
                  label: 'Pairs applied',
                  value: String(run.result.data.pairCount),
                  unit: run.result.data.pairCount === 1 ? 'pair' : 'pairs',
                  note: `${run.result.data.potentiationPairs} pot · ${run.result.data.depressionPairs} dep · ${run.result.data.zeroPairs} zero`,
                },
                {
                  label: 'Weight before',
                  value: formatDecimal(run.result.data.protocolWeightBefore, 4),
                  unit: '',
                  note: 'Initial weight w',
                },
                {
                  label: 'Weight after',
                  value: formatDecimal(run.result.data.protocolWeightAfter, 4),
                  unit: '',
                  note: `${run.result.data.clippedPairs} ${run.result.data.clippedPairs === 1 ? 'pair' : 'pairs'} clipped at bounds`,
                },
                {
                  label: 'Observed change',
                  value: formatSigned(run.result.data.protocolWeightChange, 4),
                  unit: '',
                  note: `raw window sum ${formatSigned(run.result.data.netPairDeltaWeight, 4)} before clipping`,
                },
              ].map((metric) => (
                <div key={metric.label} className="bg-raised px-4 py-3.5 sm:px-5">
                  <dt className="label-mono text-muted">{metric.label}</dt>
                  <dd className="mt-2 flex flex-wrap items-baseline gap-x-1.5 font-mono text-[1.6rem] leading-none text-ink">
                    {metric.value}
                    {metric.unit ? <span className="text-xs text-muted">{metric.unit}</span> : null}
                  </dd>
                  <dd className="mt-1.5 text-[11px] leading-snug text-muted">{metric.note}</dd>
                </div>
              ))}
            </dl>

            <div className="border-t border-line px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="label-mono text-muted">Pair-by-pair application order · all-to-all</h4>
                <span className="font-mono text-[10.5px] text-muted">
                  sorted by later spike time, then pre, then post · clipped after each pair
                </span>
              </div>
              <div className="mt-2.5 hidden max-h-80 overflow-auto rounded-sm border border-line md:block">
                <table data-testid="stdp-pair-table" className="w-full min-w-[600px] border-collapse text-left text-xs">
                  <caption className="sr-only">
                    Every presynaptic × postsynaptic spike pair in application order with its timing
                    difference, classification, weight change, and resulting weight
                  </caption>
                  <thead className="sticky top-0 bg-raised">
                    <tr className="border-b border-line-strong">
                      {['#', 'Pre (ms)', 'Post (ms)', 'Δt (ms)', 'Type', 'Δw', 'Weight before → after'].map((heading) => (
                        <th key={heading} scope="col" className="label-mono whitespace-nowrap px-3 py-2 text-muted">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {run.result.data.pairs.map((pair, index) => (
                      <tr key={`${pair.preTimeMs}-${pair.postTimeMs}-${index}`}>
                        <td className="px-3 py-1.5 font-mono text-muted">{index + 1}</td>
                        <td className="px-3 py-1.5 font-mono text-ink">{formatDecimal(pair.preTimeMs, 2)}</td>
                        <td className="px-3 py-1.5 font-mono text-ink">{formatDecimal(pair.postTimeMs, 2)}</td>
                        <td className="px-3 py-1.5 font-mono text-ink">{formatSigned(pair.deltaTMs, 2)}</td>
                        <td
                          className={`px-3 py-1.5 text-xs ${
                            pair.classification === 'potentiation'
                              ? 'text-orange-text'
                              : pair.classification === 'depression'
                                ? 'text-jade-text'
                                : 'text-muted'
                          }`}
                        >
                          {classificationText(pair.classification)}
                        </td>
                        <td className="px-3 py-1.5 font-mono text-ink">{formatSigned(pair.deltaWeight, 4)}</td>
                        <td className="px-3 py-1.5 font-mono text-ink">
                          {formatDecimal(pair.weightBefore, 4)} → {formatDecimal(pair.weightAfter, 4)}
                          {pair.clipped ? <span className="ml-1.5 text-orange-text">clipped</span> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul
                data-testid="stdp-pair-list"
                aria-label="Pair-by-pair STDP updates"
                className="mt-2.5 max-h-96 space-y-2 overflow-auto rounded-sm border border-line bg-paper p-2 md:hidden"
              >
                {run.result.data.pairs.map((pair, index) => (
                  <li
                    key={`${pair.preTimeMs}-${pair.postTimeMs}-${index}`}
                    data-testid="stdp-pair-item"
                    className="rounded-xs border border-line bg-raised px-3 py-2.5"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <span className="font-mono text-[11px] text-muted">
                        Pair {index + 1} of {run.result.data.pairs.length}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          pair.classification === 'potentiation'
                            ? 'text-orange-text'
                            : pair.classification === 'depression'
                              ? 'text-jade-text'
                              : 'text-muted'
                        }`}
                      >
                        {classificationText(pair.classification)}
                      </span>
                    </div>
                    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                      <div className="min-w-0">
                        <dt className="label-mono text-[10px] text-muted">Pre → Post (ms)</dt>
                        <dd className="mt-0.5 font-mono text-ink">
                          {formatDecimal(pair.preTimeMs, 2)} → {formatDecimal(pair.postTimeMs, 2)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="label-mono text-[10px] text-muted">Δt (ms)</dt>
                        <dd className="mt-0.5 font-mono text-ink">{formatSigned(pair.deltaTMs, 2)}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="label-mono text-[10px] text-muted">Δw</dt>
                        <dd className="mt-0.5 font-mono text-ink">{formatSigned(pair.deltaWeight, 4)}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="label-mono text-[10px] text-muted">Weight before → after</dt>
                        <dd className="mt-0.5 break-words font-mono text-ink">
                          {formatDecimal(pair.weightBefore, 4)} → {formatDecimal(pair.weightAfter, 4)}
                          {pair.clipped ? (
                            <span className="ml-1.5 text-orange-text">clipped</span>
                          ) : null}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            </div>

            <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted sm:px-5">
              Simulated plasticity rule output, not a recording from a biological synapse. Single-pair
              values are evaluated from the rule at the recorded spike times; the protocol applies
              every pair once in the order shown. Weight is clipped to [w_min, w_max] after each pair.
            </p>
          </div>
          <LabHistoryPanel adapter={stdpHistoryAdapter} onReopen={handleReopen} />
        </>
      ) : (
        <>
          <div className="rounded-sm border border-line bg-raised px-5 py-6">
            <h3 className="font-display text-2xl leading-tight text-ink">No protocol run yet</h3>
            <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-ink-soft">
              The learning window and single-pair calculation are live. Select{' '}
              <span className="font-medium text-ink">Run</span> to apply explicit pre- and
              postsynaptic spike trains with all-to-all pairing, record every pair update, and store
              a reproducibility record with the pair table and weight trace.
            </p>
          </div>
          <LabHistoryPanel adapter={stdpHistoryAdapter} onReopen={handleReopen} />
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
            How pair-based STDP works
          </h3>
          <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            Spike-timing-dependent plasticity (STDP) is a family of activity-dependent rules in which
            the order and spacing of presynaptic and postsynaptic spikes change synaptic strength.
            Experiments in hippocampal and cortical preparations showed that pre-before-post pairing
            tends to potentiate a synapse, while post-before-pre pairing tends to depress it [1, 2],
            and that the size of the change decays with the time difference [3, 4]. This studio uses
            the standard exponential pair-based rule [5] as a phenomenological summary of many
            biological mechanisms, not as a universal description of synaptic plasticity.
          </p>

          <div tabIndex={0} role="region" aria-label="Scrollable equations" className="mt-5 overflow-x-auto rounded-sm border border-line bg-paper px-4 py-4 font-mono text-[13px] leading-7 text-ink">
            <p className="whitespace-nowrap">
              <span className="text-jade-text">Δt</span> = t_post − t_pre
            </p>
            <p className="whitespace-nowrap">
              Δw = <span className="text-orange-text">+A+</span> · exp(−Δt / <span className="text-orange-text">τ+</span>) · for Δt &gt; 0 (pre before post)
            </p>
            <p className="whitespace-nowrap">
              Δw = <span className="text-jade-text">−A−</span> · exp(Δt / <span className="text-jade-text">τ−</span>) · for Δt &lt; 0 (post before pre)
            </p>
            <p className="whitespace-nowrap">Δw = 0 · for Δt = 0</p>
            <p className="whitespace-nowrap">
              w_new = clip(w + Δw, <span className="text-jade-text">w_min</span>, <span className="text-jade-text">w_max</span>)
            </p>
          </div>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-muted">
            Units: t_pre, t_post, τ+, τ− in ms; w, A+, A−, w_min, w_max, Δw dimensionless. Defaults
            (A+ = A− = 0.05, τ+ = τ− = 20 ms, w = 0.5, bounds [0, 1]) are illustrative teaching values.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">Pairing convention</h3>
          <p className="mt-3 max-w-[66ch] text-[15px] leading-relaxed text-ink-soft">
            The multi-pair protocol is <span className="font-medium text-ink">all-to-all</span>: every
            presynaptic spike is paired with every postsynaptic spike, each pair contributes once, and
            pairs are applied in order of the later spike time (ties ordered by pre time, then post
            time). After each pair the weight is clipped to [w_min, w_max], so the observed change can
            differ from the raw sum of window values when a bound is hit. Because the pair list depends
            only on the spike times, results do not depend on the protocol timestep. Nearest-neighbor,
            triplet, and symmetric all-to-all variants are not used here and would give different
            results; the single-pair evaluation is live and separate from the recorded protocol.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">What each parameter changes</h3>
          <dl className="mt-3 divide-y divide-line border-t border-line">
            {[
              ['A+', 'Potentiation amplitude', 'Maximum weight increase for a pre-before-post pair at Δt → 0+.'],
              ['A−', 'Depression amplitude', 'Maximum weight decrease for a post-before-pre pair at Δt → 0−.'],
              ['τ+', 'Potentiation time constant', 'How fast potentiation decays as the pre → post interval grows.'],
              ['τ−', 'Depression time constant', 'How fast depression decays as the post → pre interval grows.'],
              ['w, w_min, w_max', 'Weight and bounds', 'Starting weight and hard limits applied by clipping after every pair.'],
              ['t_pre, t_post', 'Single-pair timing', 'Live spike times; their difference Δt sets the sign and size of Δw.'],
              ['Spike trains', 'Protocol', 'Explicit presynaptic and postsynaptic spike lists (1–8 each, 0–100 ms, strictly increasing).'],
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
              'Unit tests check the sign convention, analytical potentiation and depression values, zero change at Δt = 0, clipping at both bounds, invalid-parameter rejection, spike ordering, all-to-all pair ordering, and independence from dt.',
              'The rule is phenomenological: it does not model calcium dynamics, receptor saturation, triplet interactions, or neuromodulation. Weight bounds are imposed by hand.',
              'One synapse is modelled in isolation. Neighbouring synapses, dendrites, and cell types are not represented, and no claim is made that this rule alone explains learning or memory in the brain.',
            ].map((note) => (
              <li key={note} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {note}
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0 lg:col-span-5">
          <h3 className="label-mono text-muted">Assumptions &amp; limitations</h3>
          <ul className="mt-3 space-y-2.5">
            {stdpModel.limitations.map((limitation) => (
              <li key={limitation} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {limitation}
              </li>
            ))}
          </ul>

          <h3 className="label-mono mt-7 text-muted">References</h3>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Sources for spike-timing-dependent plasticity, its timing dependence, and the textbook
            formulation of the pair-based rule. Bibliographic details were checked against publisher
            and DOI records.
          </p>
          <ReferenceList referenceIds={stdpModel.references} className="mt-3" />

          <div className="mt-7 rounded-sm border border-line bg-paper px-4 py-3.5">
            <p className="label-mono text-muted">Where this fits in MEMORA</p>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              This studio changes one synapse at a time. The{' '}
              <span className="font-medium text-ink">Associative memory</span> tab builds a network
              from many Hebbian connections and tests pattern recall;{' '}
              <span className="font-medium text-ink">Memory research notes</span> compares the two
              models and explains what neither one claims about human memory.
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  /* ------------------------------------------------------------ shell wiring */

  const controlsNote = !modelRegistered
    ? 'The STDP model is not registered, so runs are disabled.'
    : !validation.valid
      ? 'Fix the highlighted configuration issues to enable Run.'
      : isStale
        ? 'Controls changed. The recorded protocol result is outdated — select Run to record again.'
        : 'Deterministic and computed in this browser. The single pair is live; Run records the all-to-all protocol.';

  const headerStatus = (
    <>
      <Badge tone="positive" dot>
        Available · M2
      </Badge>
      <Badge tone="neutral">Deterministic model</Badge>
      {!run ? (
        <Badge tone="neutral">Pair rule live · protocol not run</Badge>
      ) : isStale ? (
        <Badge tone="warning">Outdated</Badge>
      ) : (
        <Badge tone="info" dot>
          Protocol recorded
        </Badge>
      )}
    </>
  );

  return (
    <ExperimentWorkspace
      eyebrow={`MEMORA · Experiment M-01 · Model ${stdpModel.id} v${stdpModel.version}`}
      title="Spike-Timing-Dependent Plasticity"
      description="Move a presynaptic and a postsynaptic spike, change the rule, and watch the learning window and the weight update respond immediately. Then run a multi-pair protocol with explicit spike trains and all-to-all pairing. This is a simulated phenomenological rule, not a recording from a synapse."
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
        <StdpControls
          params={params}
          validation={validation}
          onChangeParam={handleChangeParam}
          onRestoreDefaults={handleRestoreDefaults}
        />
      }
      results={results}
      sidePanel={<StdpRunRecord run={run} isStale={isStale} />}
      sidePanelTitle="Run record"
      explanation={explanation}
    />
  );
}

