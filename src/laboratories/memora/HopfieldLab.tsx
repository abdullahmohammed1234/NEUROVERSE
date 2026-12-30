import { useMemo, useState } from 'react';
import { ExperimentWorkspace } from '@/components/scientific/ExperimentWorkspace';
import { LabHistoryPanel, type LabHistoryAdapter } from '@/components/scientific/LabHistoryPanel';
import { ReferenceList } from '@/components/scientific/ReferenceList';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import { HopfieldEnergyTracePlot, PatternGrid } from '@/components/visualization/HopfieldGrid';
import { APP_VERSION } from '@/config/app';
import {
  createReproducibilityRecord,
  type ReproducibilityRecord,
  type SimulationSettings,
} from '@/engine/core';
import {
  DEFAULT_HOPFIELD_PARAMETERS,
  DEFAULT_HOPFIELD_SETTINGS,
  HOPFIELD_EXPERIMENT_ID,
  HOPFIELD_MAX_SEED,
  corruptPattern,
  decodeHopfieldPatterns,
  defaultHopfieldPatterns,
  encodeHopfieldPatterns,
  hopfieldModel,
  runHopfieldSimulation,
  summarizeHopfieldResult,
  validateHopfieldConfiguration,
  type HopfieldParameters,
  type HopfieldRunSummary,
  type HopfieldSimulationResult,
} from '@/engine/networks/hopfield';
import { modelRegistry } from '@/engine/registry';
import {
  HOPFIELD_PARAMETER_LABELS,
  createHopfieldConfigKey,
  formatDecimal,
  formatHopfieldParameter,
  formatPercent,
  formatRecordTime,
  formatSigned,
  hopfieldSummariesMatch,
} from './format';
import { HopfieldControls, type HopfieldScalarKey } from './HopfieldControls';
import {
  isHopfieldHistoryEntry,
  useExperimentHistoryStore,
  type HistoryExecution,
  type HopfieldHistoryEntry,
} from '@/stores/experimentHistoryStore';

function defaultParameters(): HopfieldParameters {
  return { ...DEFAULT_HOPFIELD_PARAMETERS };
}

function hopfieldSettings(iterationLimit: number): SimulationSettings {
  return { dt: 1, duration: iterationLimit, unit: 'steps' };
}

function initLabel(mode: HopfieldParameters['initMode']): string {
  return mode === 'cue' ? 'From corrupted cue' : 'From sign-inverted cue';
}

function updateLabel(mode: HopfieldParameters['updateMode']): string {
  return mode === 'asynchronous' ? 'Asynchronous (one neuron at a time)' : 'Synchronous (all at once)';
}

const HOPFIELD_DIFF_KEYS: readonly (keyof HopfieldParameters)[] = [
  'gridSize',
  'patternsEncoded',
  'targetIndex',
  'noiseProbability',
  'seed',
  'initMode',
  'updateMode',
];

interface CompletedRun {
  readonly result: HopfieldSimulationResult;
  readonly record: ReproducibilityRecord<HopfieldParameters>;
  readonly summary: HopfieldRunSummary;
  readonly execution: HistoryExecution;
  readonly configKey: string;
  readonly historyId: string | null;
  readonly reopened: boolean;
  readonly reopenedMatchesRecord: boolean | null;
}

const hopfieldHistoryAdapter: LabHistoryAdapter<HopfieldHistoryEntry> = {
  filter: isHopfieldHistoryEntry,
  summaryLine: (entry) =>
    `${formatPercent(entry.summary.retrievalAccuracy, 1)} accuracy · ${entry.summary.bitErrorsAfter} err · ${entry.summary.iterations} it${entry.summary.converged ? ' · converged' : ''}`,
  detailPrimary: (entry) =>
    `Target #${entry.summary.targetIndex + 1} of ${entry.summary.patternCount} · ${entry.summary.gridSize}×${entry.summary.gridSize} · cue ${entry.summary.cueBitErrors} bit ${entry.summary.cueBitErrors === 1 ? 'error' : 'errors'} → retrieved ${entry.summary.exactRecall ? 'matches the target exactly' : `differs from the target (${entry.summary.bitErrorsAfter} errors; not recalled)`}`,
  detailSecondary: (entry) =>
    `p ${formatDecimal(entry.summary.noiseProbability, 2)} · ${entry.summary.randomness === 'seeded' ? `seed ${entry.summary.seedUsed} (mulberry32)` : 'no randomness consumed (p = 0)'} · ${entry.summary.initMode} init · ${entry.summary.updateMode} · limit ${entry.summary.iterationLimit} · E ${formatDecimal(entry.summary.energyFinal, 4)} · schema v${entry.record.schemaVersion}`,
  emptyMessage: (
    <>
      No saved Hopfield runs yet. Select <span className="font-medium text-ink">Run</span> to
      retrieve the stored pattern from a seeded noisy cue. Each run stores its patterns, network
      settings, seed, metrics, references, and limitations in this browser; Reopen recomputes the
      run (and the same cue) from the stored record.
    </>
  ),
  comparisonBadge: 'Same model version · same seed reproduces the cue',
  comparisonCaption: 'Comparison of two recorded Hopfield retrieval runs',
  differencesCaption: 'Hopfield parameters and settings that differ between the two runs',
  metrics: [
    { label: 'Retrieval accuracy', value: (entry) => formatPercent(entry.summary.retrievalAccuracy, 1) },
    {
      label: 'Exact recall',
      value: (entry) => (entry.summary.exactRecall ? 'Yes — matches target' : 'No — differs from target'),
    },
    { label: 'Cue bit errors', value: (entry) => String(entry.summary.cueBitErrors) },
    { label: 'Bit errors after retrieval', value: (entry) => String(entry.summary.bitErrorsAfter) },
    {
      label: 'Iterations',
      value: (entry) => `${entry.summary.iterations} of limit ${entry.summary.iterationLimit}`,
    },
    { label: 'Convergence', value: (entry) => (entry.summary.converged ? 'Converged' : 'Not converged') },
    { label: 'Final energy', value: (entry) => formatDecimal(entry.summary.energyFinal, 4) },
    {
      label: 'Seed / randomness',
      value: (entry) =>
        entry.summary.randomness === 'seeded'
          ? `seed ${entry.summary.seedUsed} (seeded)`
          : 'none (deterministic)',
    },
  ],
  differences: (a, b) => {
    const rows: { label: string; valueA: string; valueB: string }[] = [];
    for (const key of HOPFIELD_DIFF_KEYS) {
      if (key === 'patternsEncoded') {
        if (a.record.parameters.patternsEncoded === b.record.parameters.patternsEncoded) continue;
      } else if (a.record.parameters[key] === b.record.parameters[key]) {
        continue;
      }
      rows.push({
        label: HOPFIELD_PARAMETER_LABELS[key],
        valueA: formatHopfieldParameter(key, a.record.parameters),
        valueB: formatHopfieldParameter(key, b.record.parameters),
      });
    }
    if (a.record.settings.duration !== b.record.settings.duration) {
      rows.push({
        label: 'Iteration limit',
        valueA: `${a.record.settings.duration} steps`,
        valueB: `${b.record.settings.duration} steps`,
      });
    }
    return rows;
  },
  noDifferencesMessage:
    'Both runs use identical parameters and settings. With the same seed, cue corruption and retrieval repeat exactly; with p = 0 the run is deterministic and the seed is unused.',
};

function HopfieldRunRecord({ run, isStale }: { run: CompletedRun | null; isStale: boolean }) {
  if (!run) {
    return (
      <div className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
        <p className="text-sm leading-relaxed text-ink-soft">
          No retrieval run recorded yet. Each completed run stores a frozen reproducibility record
          with the model ID and version, encoded patterns, target, flip probability, seed and
          randomness mode, update mode, iteration limit, convergence status, energy trace summary,
          references, and limitations. History stays in this browser only.
        </p>
      </div>
    );
  }
  const { record, execution, summary } = run;
  const seeded = summary.randomness === 'seeded';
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
          ['Network', `${summary.gridSize}×${summary.gridSize} · ${summary.neuronCount} neurons`],
          ['Memory', `${summary.patternCount} stored ${summary.patternCount === 1 ? 'pattern' : 'patterns'} · target #${summary.targetIndex + 1}`],
          ['Weights', 'w_ij = (1/N) Σ x_i x_j (i ≠ j) · symmetric · zero diagonal'],
          ['Initialization', initLabel(summary.initMode)],
          ['Update mode', updateLabel(summary.updateMode)],
          ['Iteration limit', `${summary.iterationLimit} steps`],
          [
            'Randomness',
            seeded
              ? `Seeded · mulberry32(seed = ${summary.seedUsed}) for cue corruption`
              : 'Deterministic · p = 0 consumes no random numbers',
          ],
          ['Seed field', String(record.seed)],
          ['Cue / retrieved', `${summary.cueBitErrors} cue bit errors → ${summary.bitErrorsAfter} after retrieval`],
          [
            'Computation',
            run.reopened
              ? 'Recomputed from stored record'
              : `${formatDecimal(execution.computeTimeMs, 2)} ms in this browser · ${execution.stepCount} ${execution.stepCount === 1 ? 'iteration' : 'iterations'}`,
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

/** MEMORA · Associative Memory Lab: Hebbian Hopfield-style pattern storage and retrieval. */
export function HopfieldLab() {
  const [params, setParams] = useState<HopfieldParameters>(() => defaultParameters());
  const [iterationLimit, setIterationLimit] = useState<number>(DEFAULT_HOPFIELD_SETTINGS.duration);
  const [editorPattern, setEditorPattern] = useState<number[]>(() =>
    [...(defaultHopfieldPatterns(DEFAULT_HOPFIELD_PARAMETERS.gridSize)[0] as number[])],
  );
  const [run, setRun] = useState<CompletedRun | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    'Ready. The cue preview updates live from the seeded corruption. Select Run to retrieve the stored pattern and record the experiment.',
  );
  const addRun = useExperimentHistoryStore((state) => state.addRun);

  const patterns = useMemo(
    () => decodeHopfieldPatterns(params.patternsEncoded, params.gridSize) ?? [],
    [params.patternsEncoded, params.gridSize],
  );
  const settings = useMemo(() => hopfieldSettings(iterationLimit), [iterationLimit]);
  const validation = useMemo(
    () => validateHopfieldConfiguration(params, settings),
    [params, settings],
  );
  const configKey = useMemo(
    () => createHopfieldConfigKey(params, iterationLimit),
    [params, iterationLimit],
  );
  const registration = modelRegistry.get(hopfieldModel.id);
  const modelRegistered =
    registration !== undefined &&
    registration.laboratoryId === 'memora' &&
    registration.model.version === hopfieldModel.version;

  const isStale = run !== null && run.configKey !== configKey;
  const canRun = modelRegistered && validation.valid;

  const targetPattern = patterns[params.targetIndex] ?? patterns[0] ?? [];
  const liveCue = useMemo(() => {
    if (targetPattern.length === 0) return null;
    // The preview only exists for valid corruption parameters; otherwise the UI
    // shows an honest placeholder instead of drawing a cue from rejected values.
    if (
      !Number.isFinite(params.noiseProbability) ||
      params.noiseProbability < 0 ||
      params.noiseProbability > 0.5 ||
      !Number.isInteger(params.seed) ||
      params.seed < 0 ||
      params.seed > HOPFIELD_MAX_SEED
    ) {
      return null;
    }
    try {
      return corruptPattern(targetPattern, params.noiseProbability, params.seed);
    } catch {
      return null;
    }
  }, [targetPattern, params]);

  const handleConfigChange = (message?: string) => {
    if (run) {
      setStatusMessage(
        message ??
          'Configuration changed. The recorded retrieval belongs to the previous configuration and is marked outdated; the live cue preview already uses the new values.',
      );
    } else if (message) {
      setStatusMessage(message);
    }
  };

  const handleChangeScalar = (key: HopfieldScalarKey, value: number | string) => {
    setParams((previous) => ({ ...previous, [key]: value }) as HopfieldParameters);
    handleConfigChange();
  };

  const handleChangeIterationLimit = (value: number) => {
    setIterationLimit(value);
    handleConfigChange();
  };

  const handleChangeGridSize = (gridSize: number) => {
    const resetPatterns = defaultHopfieldPatterns(gridSize);
    setParams((previous) => ({
      ...previous,
      gridSize,
      patternsEncoded: encodeHopfieldPatterns(resetPatterns),
      targetIndex: 0,
    }));
    setEditorPattern([...(resetPatterns[0] as number[])]);
    handleConfigChange(
      `Grid changed to ${gridSize}×${gridSize} (${gridSize * gridSize} neurons): memory reset to the three default orthogonal patterns.`,
    );
  };

  const handleToggleEditorCell = (index: number) => {
    setEditorPattern((previous) => previous.map((bit, position) => (position === index ? -bit : bit)));
  };

  const handlePresetEditor = (presetIndex: number) => {
    const preset = defaultHopfieldPatterns(params.gridSize)[presetIndex];
    if (preset) setEditorPattern([...preset]);
  };

  const handleStoreEditor = () => {
    if (patterns.length >= 6) return;
    if (editorPattern.length !== params.gridSize * params.gridSize) return;
    const next = [...patterns.map((pattern) => [...pattern]), [...editorPattern]];
    setParams((previous) => ({
      ...previous,
      patternsEncoded: encodeHopfieldPatterns(next),
    }));
    handleConfigChange(
      `Pattern stored. Memory now holds ${next.length} ${next.length === 1 ? 'pattern' : 'patterns'}; target remains #${params.targetIndex + 1}.`,
    );
  };

  const handleRemovePattern = (index: number) => {
    if (patterns.length <= 1) return;
    const next = patterns
      .filter((_, position) => position !== index)
      .map((pattern) => [...pattern]);
    let nextTarget = params.targetIndex;
    if (index < nextTarget) nextTarget -= 1;
    else if (index === nextTarget) nextTarget = Math.min(index, next.length - 1);
    setParams((previous) => ({
      ...previous,
      patternsEncoded: encodeHopfieldPatterns(next),
      targetIndex: nextTarget,
    }));
    handleConfigChange(
      `Pattern ${index + 1} removed. Memory holds ${next.length} ${next.length === 1 ? 'pattern' : 'patterns'}; target is #${nextTarget + 1}.`,
    );
  };

  const handleSetTarget = (index: number) => {
    setParams((previous) => ({ ...previous, targetIndex: index }));
    handleConfigChange(`Target pattern set to #${index + 1}.`);
  };

  const handleRestoreDefaults = () => {
    const defaults = defaultParameters();
    setParams(defaults);
    setIterationLimit(DEFAULT_HOPFIELD_SETTINGS.duration);
    setEditorPattern([...(defaultHopfieldPatterns(defaults.gridSize)[0] as number[])]);
    handleConfigChange(
      run
        ? 'Defaults restored. The recorded retrieval is outdated — select Run to record again.'
        : 'Defaults restored.',
    );
  };

  const handleRun = () => {
    if (!canRun) return;
    const paramsSnapshot: HopfieldParameters = { ...params };
    const settingsSnapshot: SimulationSettings = { ...settings };
    const startedAt = performance.now();
    const result = runHopfieldSimulation(paramsSnapshot, settingsSnapshot);
    const computeTimeMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const summary = summarizeHopfieldResult(result);
    const record = createReproducibilityRecord<HopfieldParameters>({
      experimentId: HOPFIELD_EXPERIMENT_ID,
      laboratoryId: 'memora',
      modelId: hopfieldModel.id,
      modelVersion: hopfieldModel.version,
      appVersion: APP_VERSION,
      parameters: paramsSnapshot,
      initialConditions: { initPattern: paramsSnapshot.initMode },
      seed: summary.seedUsed ?? 0,
      randomness: summary.randomness === 'seeded' ? 'seeded' : 'deterministic',
      settings: settingsSnapshot,
      results: { completed: result.completed, output: summary },
      references: hopfieldModel.references,
      limitations: hopfieldModel.limitations,
    });
    const execution: HistoryExecution = {
      computeTimeMs,
      stepCount: result.data.iterations,
    };
    const historyEntry = addRun({ record, summary, execution });
    setRun({
      result,
      record,
      summary,
      execution,
      configKey: createHopfieldConfigKey(paramsSnapshot, settingsSnapshot.duration),
      historyId: historyEntry.id,
      reopened: false,
      reopenedMatchesRecord: null,
    });
    const data = result.data;
    const accuracy = formatPercent(data.retrievalAccuracy, 1);
    const iterationNoun = data.iterations === 1 ? 'iteration' : 'iterations';
    if (data.exactRecall) {
      setStatusMessage(
        `Retrieval recorded: the target pattern was recovered exactly after ${data.iterations} ${iterationNoun} (${accuracy} bit accuracy, ${data.converged ? 'converged' : 'stopped at the iteration limit'}, final energy ${formatDecimal(data.energyFinal, 4)}).`,
      );
    } else if (data.converged) {
      setStatusMessage(
        `Retrieval converged after ${data.iterations} ${iterationNoun}, but to a state that differs from the target (${data.bitErrorsAfter} bit ${data.bitErrorsAfter === 1 ? 'error' : 'errors'}, ${accuracy} bit accuracy). Converging is not the same as recalling the target.`,
      );
    } else {
      setStatusMessage(
        `Retrieval reached the iteration limit (${data.iterations} ${iterationNoun}) without converging; ${data.bitErrorsAfter} bit ${data.bitErrorsAfter === 1 ? 'error' : 'errors'} vs the target (${accuracy} bit accuracy).`,
      );
    }
  };

  const handleReset = () => {
    setRun(null);
    setStatusMessage(
      'Retrieval result cleared. Configuration is unchanged and the cue preview keeps updating. Select Run to retrieve again.',
    );
  };

  const handleReopen = (entry: HopfieldHistoryEntry) => {
    const nextParams: HopfieldParameters = { ...entry.record.parameters };
    const nextSettings: SimulationSettings = { ...entry.record.settings };
    const check = validateHopfieldConfiguration(nextParams, nextSettings);
    if (!check.valid) {
      setStatusMessage('This history entry cannot be reopened because its configuration is no longer valid.');
      return;
    }
    const result = runHopfieldSimulation(nextParams, nextSettings);
    const summary = summarizeHopfieldResult(result);
    const matches = hopfieldSummariesMatch(summary, entry.summary);
    const reopened = decodeHopfieldPatterns(nextParams.patternsEncoded, nextParams.gridSize) ?? [];
    setParams(nextParams);
    setIterationLimit(nextSettings.duration);
    const reopenedTarget = reopened[nextParams.targetIndex] ?? reopened[0];
    if (reopenedTarget) setEditorPattern([...reopenedTarget]);
    setRun({
      result,
      record: entry.record,
      summary,
      execution: entry.execution,
      configKey: createHopfieldConfigKey(nextParams, nextSettings.duration),
      historyId: entry.id,
      reopened: true,
      reopenedMatchesRecord: matches,
    });
    setStatusMessage(
      matches
        ? `Reopened run from ${formatRecordTime(entry.recordedAt)}: recomputation with seed ${entry.record.seed} reproduces the stored record${summary.randomness === 'seeded' ? ' and the same corrupted cue' : ''}.`
        : `Reopened run from ${formatRecordTime(entry.recordedAt)}, but recomputation differs from the stored record. Check the model version.`,
    );
  };

  /* ---------------------------------------------------------- visualization */

  const displayGridSize = run ? run.result.data.gridSize : params.gridSize;
  const displayTarget = run ? run.result.data.targetPattern : targetPattern;
  const displayCue = run ? run.result.data.cuePattern : liveCue ? liveCue.cue : null;
  const displayFlipped = run ? run.result.data.flippedIndices : liveCue ? liveCue.flippedIndices : [];
  const displayRetrieved = run ? run.result.data.retrievedPattern : null;
  const mismatchIndices = useMemo(() => {
    if (!run) return [];
    const target = run.result.data.targetPattern;
    return run.result.data.retrievedPattern
      .map((bit, index) => (bit !== target[index] ? index : -1))
      .filter((index) => index >= 0);
  }, [run]);

  const displayCueErrors = run ? run.result.data.bitErrorsBefore : liveCue ? liveCue.flippedCount : null;
  const displaySeedLabel = run
    ? run.result.data.randomness === 'seeded'
      ? `p = ${formatDecimal(run.result.data.noiseProbability, 2)}, seed ${run.result.data.seedUsed}`
      : 'p = 0, no random numbers drawn'
    : liveCue
      ? liveCue.randomness === 'seeded'
        ? `p = ${formatDecimal(params.noiseProbability, 2)}, seed ${liveCue.seedUsed}`
        : 'p = 0, no random numbers drawn'
      : '';

  const gridBadge = !run ? (
    <Badge tone="neutral">Live preview · not run</Badge>
  ) : isStale ? (
    <Badge tone="warning">Outdated</Badge>
  ) : (
    <Badge tone="info" dot>
      Recorded retrieval
    </Badge>
  );

  const gridCaption = !run
    ? 'Before a run, the retrieved panel is empty. Target and cue previews come from the stored memory and the seeded cue corruption; select Run to retrieve the pattern.'
    : isStale
      ? `Outdated: these grids belong to the recorded run with the previous configuration (${run.result.data.gridSize}×${run.result.data.gridSize}, target #${run.result.data.targetIndex + 1}). Select Run to recompute for the current controls.`
      : `Seeded cue corruption: each bit is flipped independently with probability p using mulberry32(seed) in row-major order. Result of ${hopfieldModel.id} v${hopfieldModel.version} · ${updateLabel(run.result.data.updateMode)} · ${initLabel(run.result.data.initMode)}.`;

  const visualization = (
    <div className="space-y-4">
      <FigureFrame
        figureId="Fig. M-04"
        title="Target · corrupted cue · retrieved pattern"
        aside={gridBadge}
        caption={gridCaption}
      >
        <div className={isStale ? 'opacity-70' : undefined}>
          <div className="grid gap-5 px-4 py-4 sm:grid-cols-3 sm:px-5">
            <div className="min-w-0">
              <p className="label-mono text-[10px] text-muted">
                Target pattern #{run ? run.result.data.targetIndex + 1 : params.targetIndex + 1}
              </p>
              {displayTarget.length > 0 ? (
                <PatternGrid
                  gridSize={displayGridSize}
                  pattern={displayTarget}
                  label={`Target pattern ${run ? run.result.data.targetIndex + 1 : params.targetIndex + 1}`}
                  className="mt-2 w-full max-w-[200px]"
                />
              ) : (
                <p className="mt-2 text-xs text-muted">No target pattern available.</p>
              )}
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                {displayGridSize}×{displayGridSize} bipolar grid (+1 filled, −1 surface)
              </p>
            </div>

            <div className="min-w-0">
              <p className="label-mono text-[10px] text-muted">Corrupted cue</p>
              {displayCue ? (
                <PatternGrid
                  gridSize={displayGridSize}
                  pattern={displayCue}
                  label="Corrupted cue"
                  flippedIndices={displayFlipped}
                  className="mt-2 w-full max-w-[200px]"
                />
              ) : (
                <div className="mt-2 flex aspect-square w-full max-w-[200px] items-center justify-center rounded-sm border border-dashed border-line-strong bg-paper px-3 text-center text-xs leading-relaxed text-muted">
                  Cue preview unavailable until the flip probability and seed are valid.
                </div>
              )}
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                {displayCueErrors !== null
                  ? `${displayCueErrors} ${displayCueErrors === 1 ? 'bit' : 'bits'} flipped · ${displaySeedLabel}`
                  : 'Seeded corruption unavailable'}
              </p>
            </div>

            <div className="min-w-0">
              <p className="label-mono text-[10px] text-muted">Retrieved pattern</p>
              {displayRetrieved ? (
                <PatternGrid
                  gridSize={displayGridSize}
                  pattern={displayRetrieved}
                  label="Retrieved pattern"
                  mismatchIndices={mismatchIndices}
                  className="mt-2 w-full max-w-[200px]"
                />
              ) : (
                <div
                  data-testid="hopfield-retrieved-empty"
                  className="mt-2 flex aspect-square w-full max-w-[200px] items-center justify-center rounded-sm border border-dashed border-line-strong bg-paper px-4 text-center text-xs leading-relaxed text-muted"
                >
                  Retrieved pattern appears after Run
                </div>
              )}
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                {run
                  ? run.result.data.exactRecall
                    ? `Exact recall · ${run.result.data.bitErrorsAfter} bit errors`
                    : `Not recalled · ${run.result.data.bitErrorsAfter} ${run.result.data.bitErrorsAfter === 1 ? 'bit differs' : 'bits differ'} from target`
                  : 'Awaiting retrieval'}
              </p>
            </div>
          </div>
          <p className="border-t border-line px-4 py-2 text-[11px] leading-relaxed text-muted sm:px-5">
            Orange dot = bit flipped in the cue relative to the target · orange outline = retrieved
            bit differs from the target.
          </p>
          <p
            data-testid="hopfield-live-cue"
            className="border-t border-line px-4 py-2 text-[11px] leading-relaxed text-muted sm:px-5"
          >
            Live cue for the current controls:{' '}
            {liveCue
              ? liveCue.randomness === 'seeded'
                ? `${liveCue.flippedCount} of ${targetPattern.length} bits flipped (p = ${formatDecimal(params.noiseProbability, 2)}, seed ${liveCue.seedUsed}, mulberry32).`
                : `0 of ${targetPattern.length} bits flipped (p = 0; no random numbers drawn, seed unused).`
              : 'unavailable until the flip probability and seed are valid.'}
          </p>
        </div>
      </FigureFrame>

      <FigureFrame
        figureId="Fig. M-05"
        title="Energy E(s) over retrieval iterations"
        aside={
          !run ? (
            <Badge tone="neutral">No energy trace</Badge>
          ) : isStale ? (
            <Badge tone="warning">Outdated</Badge>
          ) : run.result.data.converged ? (
            <Badge tone="info" dot>
              Converged
            </Badge>
          ) : (
            <Badge tone="warning">Iteration limit reached</Badge>
          )
        }
        caption={
          !run
            ? 'After a run this plate shows E = −½ Σ w_ij s_i s_j for the initial state and after every iteration. Under asynchronous updates with symmetric zero-diagonal weights, energy never increases at a flip; synchronous updates have no such guarantee.'
            : isStale
              ? 'Outdated energy trace from the previous configuration. Select Run to recompute.'
              : `Energy is computed with E = −½ Σ_{i,j} w_ij s_i s_j from the recorded state sequence. ${
                  run.result.data.updateMode === 'asynchronous'
                    ? 'Asynchronous sweeps: energy cannot increase at any single-neuron flip under the documented tie rule.'
                    : 'Synchronous updates change all neurons at once; energy is not guaranteed to decrease.'
                }`
        }
      >
        <div className={isStale ? 'opacity-70' : undefined}>
          <HopfieldEnergyTracePlot
            energyTrace={run ? run.result.data.energyTrace : []}
            updateMode={run ? run.result.data.updateMode : params.updateMode}
            converged={run ? run.result.data.converged : false}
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

      {run ? (
        <>
          <div className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-display text-2xl leading-tight text-ink">
                  {isStale
                    ? 'Previous retrieval'
                    : run.reopened
                      ? 'Reopened retrieval'
                      : 'Recorded retrieval results'}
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
                {hopfieldModel.id} · v{hopfieldModel.version}
              </span>
            </div>
            {isStale ? (
              <p className="border-b border-line bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning sm:px-5">
                Outdated result: these numbers, the grids, and the energy trace were computed with
                the previous configuration. Select Run to retrieve with the current controls.
              </p>
            ) : null}

            <dl data-testid="hopfield-metrics" className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
              {[
                {
                  label: 'Retrieval accuracy',
                  value: formatPercent(run.result.data.retrievalAccuracy, 1),
                  note: '1 − bit errors after / N',
                },
                {
                  label: 'Exact recall',
                  value: run.result.data.exactRecall ? 'Yes' : 'No',
                  note: run.result.data.exactRecall
                    ? 'Retrieved equals target bit for bit'
                    : 'Retrieved differs from target; not recalled',
                },
                {
                  label: 'Bit errors',
                  value: `${run.result.data.bitErrorsBefore} → ${run.result.data.bitErrorsAfter}`,
                  note: 'Cue vs target → retrieved vs target',
                },
                {
                  label: 'Iterations',
                  value: String(run.result.data.iterations),
                  note: run.result.data.converged
                    ? 'Converged: a full iteration changed nothing'
                    : `Stopped at limit ${run.result.data.iterationLimit}`,
                },
                {
                  label: 'Final energy',
                  value: formatDecimal(run.result.data.energyFinal, 3),
                  note: `Initial ${formatDecimal(run.result.data.energyInitial, 3)} · Δ ${formatSigned(run.result.data.energyFinal - run.result.data.energyInitial, 3)}`,
                },
                {
                  label: 'Overlap with target',
                  value: formatDecimal(run.result.data.overlapWithTarget, 3),
                  note: '(1/N) Σ retrieved_i · target_i',
                },
                {
                  label: 'Flips from cue',
                  value: String(run.result.data.flipsFromCue),
                  note: 'Bits changed during retrieval',
                },
                {
                  label: 'Network',
                  value: String(run.result.data.neuronCount),
                  note: `${run.result.data.gridSize}×${run.result.data.gridSize} · ${run.result.data.patternCount} stored · ${run.result.data.updateMode}`,
                },
              ].map((metric) => (
                <div key={metric.label} className="min-w-0 bg-raised px-4 py-3.5">
                  <dt className="label-mono text-muted">{metric.label}</dt>
                  <dd className="mt-2 font-mono text-[1.5rem] leading-none text-ink">
                    {metric.value}
                  </dd>
                  <dd className="mt-1.5 text-[11px] leading-snug text-muted">{metric.note}</dd>
                </div>
              ))}
            </dl>

            <p
              data-testid="hopfield-verdict"
              className={`border-t border-line px-4 py-3 text-xs leading-relaxed sm:px-5 ${
                run.result.data.exactRecall
                  ? 'text-ink-soft'
                  : 'bg-warning-wash text-warning'
              }`}
            >
              {run.result.data.exactRecall ? (
                <>
                  <span className="font-medium">Exact recall.</span> The retrieved pattern matches
                  the target in all {run.result.data.neuronCount} bits after{' '}
                  {run.result.data.iterations}{' '}
                  {run.result.data.iterations === 1 ? 'iteration' : 'iterations'} and{' '}
                  {run.result.data.converged ? 'converged' : 'stopped at the iteration limit'}.
                </>
              ) : (
                <>
                  <span className="font-medium">Not recalled.</span> The retrieved pattern differs
                  from the target in {run.result.data.bitErrorsAfter}{' '}
                  {run.result.data.bitErrorsAfter === 1 ? 'bit' : 'bits'}.{' '}
                  {run.result.data.converged
                    ? 'Retrieval converged to a different state (another stored pattern, a mixture, or a spurious attractor); settling is not the same as recalling the target.'
                    : 'Retrieval stopped at the iteration limit without converging.'}
                </>
              )}
            </p>

            <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted sm:px-5">
              Simulated associative memory output, not a model of human memory. Retrieval accuracy is
              the fraction of retrieved bits equal to the target: 1 − bitErrorsAfter / N. Converging
              to a non-target state is never counted as a successful recall.
            </p>
          </div>
          <LabHistoryPanel adapter={hopfieldHistoryAdapter} onReopen={handleReopen} />
        </>
      ) : (
        <>
          <div className="rounded-sm border border-line bg-raised px-5 py-6">
            <h3 className="font-display text-2xl leading-tight text-ink">No retrieval run yet</h3>
            <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-ink-soft">
              The cue preview is live. Select <span className="font-medium text-ink">Run</span> to
              corrupt the target with the seeded process, run asynchronous or synchronous retrieval
              up to the iteration limit, and record exact recall, accuracy, bit errors, iterations,
              convergence, the energy trace, and a reproducibility record.
            </p>
          </div>
          <LabHistoryPanel adapter={hopfieldHistoryAdapter} onReopen={handleReopen} />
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
            How the associative memory works
          </h3>
          <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            This is a Hopfield-style associative memory [1]: a recurrent network of binary neurons
            that stores patterns as attractors. It is a simplified computational memory, clearly
            distinct from the single-synapse STDP studio in the other tab: there is no spike timing
            and no plasticity during retrieval. Patterns are stored in one shot with the Hebbian
            outer-product rule [2], normalised by the neuron count N and with self-connections
            removed, so the weight matrix is symmetric with a zero diagonal.
          </p>

          <div tabIndex={0} role="region" aria-label="Scrollable equations" className="mt-5 overflow-x-auto rounded-sm border border-line bg-paper px-4 py-4 font-mono text-[13px] leading-7 text-ink">
            <p className="whitespace-nowrap">
              w_ij = (1 / <span className="text-jade-text">N</span>) · Σ_μ x_i^μ x_j^μ · (i ≠ j),  w_ii = 0
            </p>
            <p className="whitespace-nowrap">
              h_i = Σ_j w_ij s_j;  s_i ← <span className="text-orange-text">+1</span> if h_i &gt; 0,{' '}
              <span className="text-jade-text">−1</span> if h_i &lt; 0, unchanged if h_i = 0
            </p>
            <p className="whitespace-nowrap">
              E(s) = −(1/2) Σ_i Σ_j w_ij s_i s_j = −Σ_(i&lt;j) w_ij s_i s_j
            </p>
            <p className="whitespace-nowrap text-ink-soft">
              accuracy = 1 − (bit errors after / N);  exact recall ⇔ retrieved = target bit for bit
            </p>
          </div>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-muted">
            Units: states x_i, s_i ∈ {'{'}−1, +1{'}'}; weights dimensionless (1/N normalised); energy
            dimensionless; iterations are discrete sweeps. Defaults: 10×10 grid (N = 100), three
            orthogonal preset patterns, flip probability p = 0.2, seed 1, asynchronous updates, limit
            20 iterations — illustrative choices, not biological constants.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">
            Update modes, convergence, and energy
          </h3>
          <p className="mt-3 max-w-[66ch] text-[15px] leading-relaxed text-ink-soft">
            Under <span className="font-medium text-ink">asynchronous</span> updates, neurons are
            visited one at a time in a fixed row-major order (0…N−1) and each one immediately uses
            the latest state of its neighbours. Because weights are symmetric with zero diagonal,
            each single-neuron flip changes the energy by ΔE ≤ 0, and the tie rule (h_i = 0 keeps
            the current state) means no flip occurs at zero field. Energy therefore never increases
            and the network must reach a fixed point on a finite state space; the iteration limit
            caps the run. Under <span className="font-medium text-ink">synchronous</span> updates,
            every neuron updates at the same time from the previous state: there is no such energy
            guarantee, and the network can enter a two-cycle instead of settling. Convergence is
            reported only when a full iteration produces no state change [3]. Settling at a state
            other than the target is convergence without recall, and is reported as not recalled.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">
            Capacity, interference, and spurious attractors
          </h3>
          <p className="mt-3 max-w-[66ch] text-[15px] leading-relaxed text-ink-soft">
            Storage is not unlimited. For random patterns the conventional Hopfield capacity is about
            0.138·N patterns [4], roughly 14 patterns for N = 100; interference rises as more
            patterns share the same weights, and errors appear well before that limit. Patterns that
            are balanced and mutually orthogonal, like the three presets here (quadrants, vertical
            split, horizontal split), are stored far more robustly than random ones. Besides stored
            patterns, the dynamics has other fixed points: mixture states, pattern complements, and
            spurious attractors, any of which can capture a cue. Whether retrieval succeeds depends
            on the cue overlap, the update mode and order, the tie rule, and — for the inverted
            initialization — on the complement geometry. Because a synchronous update can cycle, the
            iteration limit is a real stopping rule, not just a safety cap.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">
            Why this is not a model of human memory
          </h3>
          <p className="mt-3 max-w-[66ch] text-[15px] leading-relaxed text-ink-soft">
            A Hopfield network has binary ±1 neurons, symmetric weights, no spike timing, no
            plasticity during recall, and a single global energy function. Human memory is
            distributed across many regions, depends on synaptic and systems-level consolidation, and
            includes encoding, reconsolidation, forgetting, and reconstruction rather than exact
            pattern completion. Associative recall from a partial cue is one useful computational
            analogy for pattern completion; nothing here shows that the brain uses this algorithm,
            and the model makes no claims about human memory beyond that analogy.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">
            Verification and assumptions
          </h3>
          <ul className="mt-3 space-y-2.5">
            {[
              'Unit tests check Hebbian weight construction against direct outer products, symmetry, zero diagonal, energy against the double sum, async energy non-increase at every flip, synchronous updates, tie handling, iteration limits, convergence detection, seeded corruption reproducibility, and accuracy/exact-recall definitions.',
              'The cue is corrupted by flipping each bit independently with probability p using mulberry32(seed) in row-major order. With p = 0 no random numbers are drawn, the run is deterministic, and the seed is recorded but unused.',
              'Seeded runs declare seeded randomness and record the seed; reopening a history entry reruns the model with the stored parameters and seed, which reproduces the same cue and result.',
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
            {hopfieldModel.limitations.map((limitation) => (
              <li key={limitation} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {limitation}
              </li>
            ))}
          </ul>

          <h3 className="label-mono mt-7 text-muted">References</h3>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Sources for the Hopfield network and its collective dynamics, the Hebbian learning
            principle, the textbook treatment of energy and capacity, and the 0.138·N capacity
            result. Bibliographic details were checked against publisher and DOI records.
          </p>
          <ReferenceList referenceIds={hopfieldModel.references} className="mt-3" />

          <div className="mt-7 rounded-sm border border-line bg-paper px-4 py-3.5">
            <p className="label-mono text-muted">Where this fits in MEMORA</p>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              The <span className="font-medium text-ink">Synaptic plasticity</span> tab studies how
              one synapse changes with spike timing. This lab builds a network from many Hebbian
              connections and tests pattern completion;{' '}
              <span className="font-medium text-ink">Memory research notes</span> explains the shared
              assumptions, the differences, and the limits of both analogies.
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  /* ------------------------------------------------------------ shell wiring */

  const controlsNote = !modelRegistered
    ? 'The Hopfield model is not registered, so runs are disabled.'
    : !validation.valid
      ? 'Fix the highlighted configuration issues to enable Run.'
      : isStale
        ? 'Controls changed. The recorded retrieval is outdated — select Run to retrieve again.'
        : 'Seeded corruption is reproducible: the same configuration and seed give the same cue and result. Every Run adds a record to local history.';

  const headerStatus = (
    <>
      <Badge tone="positive" dot>
        Available · M2
      </Badge>
      <Badge tone="neutral">
        {params.noiseProbability > 0 ? 'Seeded randomness' : 'Deterministic · p = 0'}
      </Badge>
      {!run ? (
        <Badge tone="neutral">Cue preview live · retrieval not run</Badge>
      ) : isStale ? (
        <Badge tone="warning">Outdated</Badge>
      ) : (
        <Badge tone="info" dot>
          Retrieval recorded
        </Badge>
      )}
    </>
  );

  return (
    <ExperimentWorkspace
      eyebrow={`MEMORA · Experiment M-02 · Model ${hopfieldModel.id} v${hopfieldModel.version}`}
      title="Associative Memory: Hopfield Network"
      description="Store bipolar patterns with Hebbian outer-product weights, corrupt a cue with seeded noise, and watch a recurrent network attempt to retrieve the stored pattern. Compare target, cue, and retrieved patterns and inspect accuracy, convergence, and energy. This is a simplified computational associative memory, not a model of human memory."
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
        <HopfieldControls
          params={params}
          iterationLimit={iterationLimit}
          validation={validation}
          patterns={patterns}
          editorPattern={editorPattern}
          onChangeGridSize={handleChangeGridSize}
          onChangeScalar={handleChangeScalar}
          onChangeIterationLimit={handleChangeIterationLimit}
          onToggleEditorCell={handleToggleEditorCell}
          onPresetEditor={handlePresetEditor}
          onStoreEditor={handleStoreEditor}
          onRemovePattern={handleRemovePattern}
          onSetTarget={handleSetTarget}
          onRestoreDefaults={handleRestoreDefaults}
        />
      }
      results={results}
      sidePanel={<HopfieldRunRecord run={run} isStale={isStale} />}
      sidePanelTitle="Run record"
      explanation={explanation}
    />
  );
}

