import { useMemo, useState } from 'react';
import { ExperimentWorkspace } from '@/components/scientific/ExperimentWorkspace';
import { LabHistoryPanel, type LabHistoryAdapter, type HistoryDifferenceRow } from '@/components/scientific/LabHistoryPanel';
import { ReferenceList } from '@/components/scientific/ReferenceList';
import { RunRecordCard } from '@/components/scientific/RunRecordCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import { ArtificialDecisionBoundaryPlot, ArtificialLossPlot } from '@/components/visualization/NeurosynthPlots';
import { APP_VERSION } from '@/config/app';
import { createReproducibilityRecord, type ReproducibilityRecord } from '@/engine/core';
import {
  ARTIFICIAL_EXPERIMENT_ID,
  DEFAULT_ARTIFICIAL_PARAMETERS,
  artificialNetworkModel,
  artificialSettingsFor,
  runArtificialSimulation,
  summarizeArtificialResult,
  validateArtificialConfiguration,
  type ArtificialNetworkParameterKey,
  type ArtificialNetworkParameters,
  type ArtificialNetworkRunSummary,
  type ArtificialSimulationResult,
} from '@/engine/learning/artificial';
import { modelRegistry } from '@/engine/registry';
import {
  isArtificialHistoryEntry,
  useExperimentHistoryStore,
  type HistoryExecution,
  type ArtificialHistoryEntry,
} from '@/stores/experimentHistoryStore';
import { ArtificialControls } from './NeurosynthControls';
import { formatDecimal, formatRecordTime, summariesMatch } from './format';

interface CompletedArtificialRun {
  readonly result: ArtificialSimulationResult;
  readonly record: ReproducibilityRecord<ArtificialNetworkParameters>;
  readonly summary: ArtificialNetworkRunSummary;
  readonly execution: HistoryExecution;
  readonly configKey: string;
  readonly historyId: string | null;
  readonly reopened: boolean;
  readonly reopenedMatchesRecord: boolean | null;
}

function configKeyFor(params: ArtificialNetworkParameters): string {
  return JSON.stringify(params);
}

const ARTIFICIAL_DIFF_FIELDS: readonly (readonly [keyof ArtificialNetworkParameters, string])[] = [
  ['inputDim', 'Input units'],
  ['hiddenDim', 'Hidden units'],
  ['outputDim', 'Output units'],
  ['activation', 'Activation'],
  ['dataset', 'Dataset'],
  ['learningRate', 'Learning rate'],
  ['epochs', 'Epochs'],
  ['initSeed', 'Initialisation seed'],
];

const artificialHistoryAdapter: LabHistoryAdapter<ArtificialHistoryEntry> = {
  filter: isArtificialHistoryEntry,
  summaryLine: (entry) =>
    `loss ${formatDecimal(entry.summary.finalLoss, 4)} · ${Math.round(entry.summary.accuracy * 100)}% correct`,
  detailPrimary: (entry) =>
    `${entry.summary.inputDim}→${entry.summary.hiddenDim}→${entry.summary.outputDim} · ${entry.summary.activation} · ${entry.summary.dataset === 'xor' ? 'XOR' : 'two clusters'} · η ${formatDecimal(entry.summary.learningRate, 3)} · ${entry.summary.epochs} epochs · seed ${entry.summary.initSeed}`,
  detailSecondary: (entry) =>
    `loss ${formatDecimal(entry.summary.initialLoss, 4)} → ${formatDecimal(entry.summary.finalLoss, 5)} · ${entry.summary.parameterCount} parameters · seeded Xavier init (mulberry32) · schema v${entry.record.schemaVersion}`,
  emptyMessage: (
    <>
      No saved network runs yet. Select <span className="font-medium text-ink">Run</span> to train
      the network and store its configuration, initialisation seed, loss summary, predictions,
      references, and limitations in this browser. Reopen retrains from the stored record and
      checks the recomputed summary.
    </>
  ),
  comparisonBadge: 'Same model version · same seed reproduces training',
  comparisonCaption: 'Comparison of two recorded artificial-network training runs',
  differencesCaption: 'Network parameters that differ between the two runs',
  metrics: [
    { label: 'Initial loss', value: (entry) => formatDecimal(entry.summary.initialLoss, 4) },
    { label: 'Final loss', value: (entry) => formatDecimal(entry.summary.finalLoss, 5) },
    { label: 'Accuracy', value: (entry) => `${Math.round(entry.summary.accuracy * 100)}%` },
    { label: 'Parameters', value: (entry) => String(entry.summary.parameterCount) },
    { label: 'Epochs', value: (entry) => String(entry.summary.epochs) },
    { label: 'Learning rate', value: (entry) => formatDecimal(entry.summary.learningRate, 3) },
  ],
  differences: (a, b): readonly HistoryDifferenceRow[] => {
    const rows: HistoryDifferenceRow[] = [];
    for (const [key, label] of ARTIFICIAL_DIFF_FIELDS) {
      const valueA = String(a.record.parameters[key]);
      const valueB = String(b.record.parameters[key]);
      if (a.record.parameters[key] !== b.record.parameters[key]) {
        rows.push({ label, valueA, valueB });
      }
    }
    return rows;
  },
  noDifferencesMessage: 'Both runs use the same network parameters. Reopening either run retrains and matches its record.',
};

export function ArtificialSection() {
  const [params, setParams] = useState<ArtificialNetworkParameters>(() => ({ ...DEFAULT_ARTIFICIAL_PARAMETERS }));
  const [run, setRun] = useState<CompletedArtificialRun | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    'Ready. Configure the network and select Run to train it with backpropagation and inspect the loss, predictions, and decision boundary.',
  );
  const addRun = useExperimentHistoryStore((state) => state.addRun);

  const settings = useMemo(() => artificialSettingsFor(params), [params]);
  const validation = useMemo(() => validateArtificialConfiguration(params, settings), [params, settings]);
  const configKey = useMemo(() => configKeyFor(params), [params]);
  const registration = modelRegistry.get(artificialNetworkModel.id);
  const modelRegistered =
    registration !== undefined &&
    registration.laboratoryId === 'neurosynth' &&
    registration.model.version === artificialNetworkModel.version;

  const isStale = run !== null && run.configKey !== configKey;
  const canRun = modelRegistered && validation.valid;

  const handleChangeParam = (key: ArtificialNetworkParameterKey, value: number | string) => {
    setParams((previous) => ({ ...previous, [key]: value }) as ArtificialNetworkParameters);
    if (run) {
      setStatusMessage(
        'Configuration changed. The displayed loss, predictions, and boundary belong to the previous configuration and are marked outdated. Select Run to retrain.',
      );
    }
  };

  const handleRestoreDefaults = () => {
    setParams({ ...DEFAULT_ARTIFICIAL_PARAMETERS });
    setStatusMessage(
      run
        ? 'Defaults restored. The displayed result is outdated — select Run to retrain.'
        : 'Defaults restored: 2→4→1 tanh network on XOR, η = 0.5, 800 epochs, initialisation seed 7.',
    );
  };

  const handleReset = () => {
    setRun(null);
    setStatusMessage('Result cleared. Configuration is unchanged. Select Run to retrain the network.');
  };

  const handleRun = () => {
    if (!canRun) return;
    const paramsSnapshot: ArtificialNetworkParameters = { ...params };
    const startedAt = performance.now();
    const result = runArtificialSimulation(paramsSnapshot, artificialSettingsFor(paramsSnapshot));
    const computeTimeMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const summary = summarizeArtificialResult(result);
    const record = createReproducibilityRecord<ArtificialNetworkParameters>({
      experimentId: ARTIFICIAL_EXPERIMENT_ID,
      laboratoryId: 'neurosynth',
      modelId: artificialNetworkModel.id,
      modelVersion: artificialNetworkModel.version,
      appVersion: APP_VERSION,
      parameters: paramsSnapshot,
      initialConditions: { initialization: 'xavier-uniform', initSeed: paramsSnapshot.initSeed },
      seed: summary.seedUsed,
      randomness: 'seeded',
      settings: { ...result.settings },
      results: { completed: result.completed, output: summary },
      references: artificialNetworkModel.references,
      limitations: artificialNetworkModel.limitations,
    });
    const execution: HistoryExecution = { computeTimeMs, stepCount: paramsSnapshot.epochs };
    const historyEntry = addRun({ record, summary, execution });
    setRun({
      result,
      record,
      summary,
      execution,
      configKey: configKeyFor(paramsSnapshot),
      historyId: historyEntry.id,
      reopened: false,
      reopenedMatchesRecord: null,
    });
    const correct = summary.decisions.filter((item) => item).length;
    setStatusMessage(
      `Training complete: loss ${formatDecimal(summary.initialLoss, 4)} → ${formatDecimal(summary.finalLoss, 5)} over ${summary.epochs} epochs; ${correct} of ${summary.sampleCount} samples classified correctly.`,
    );
  };

  const handleReopen = (entry: ArtificialHistoryEntry) => {
    const nextParams: ArtificialNetworkParameters = { ...entry.record.parameters };
    const check = validateArtificialConfiguration(nextParams, artificialSettingsFor(nextParams));
    if (!check.valid) {
      setStatusMessage('This history entry cannot be reopened because its configuration is no longer valid.');
      return;
    }
    const result = runArtificialSimulation(nextParams, artificialSettingsFor(nextParams));
    const summary = summarizeArtificialResult(result);
    const matches = summariesMatch(summary, entry.summary);
    setParams(nextParams);
    setRun({
      result,
      record: entry.record,
      summary,
      execution: entry.execution,
      configKey: configKeyFor(nextParams),
      historyId: entry.id,
      reopened: true,
      reopenedMatchesRecord: matches,
    });
    setStatusMessage(
      matches
        ? `Reopened run from ${formatRecordTime(entry.recordedAt)}: retraining with initialisation seed ${summary.seedUsed} matches the stored record.`
        : `Reopened run from ${formatRecordTime(entry.recordedAt)}, but recomputation differs from the stored record. Check the model version or runtime.`,
    );
  };

  const runData = run ? run.result.data : null;

  const visualization =
    !run || !runData ? (
      <div data-testid="artificial-empty-state" className="rounded-sm border border-dashed border-line-strong bg-raised px-5 py-10 sm:px-8">
        <p className="label-mono text-orange-text">Awaiting training run</p>
        <h2 className="mt-2 font-display text-2xl leading-tight text-ink">No trained network yet</h2>
        <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-ink-soft">
          Choose the architecture, activation, dataset, learning rate, and epochs, then select{' '}
          <span className="font-medium text-ink">Run</span>. Nothing is trained or plotted until you
          run the model: no placeholder curve and no invented boundary.
        </p>
        <ul className="mt-4 grid gap-2 text-sm leading-relaxed text-ink-soft sm:grid-cols-2">
          <li className="border-l-2 border-line-strong pl-3">Loss curve over training epochs</li>
          <li className="border-l-2 border-line-strong pl-3">Decision boundary on the 2-input square</li>
          <li className="border-l-2 border-line-strong pl-3">Per-sample outputs, predictions, and errors</li>
          <li className="border-l-2 border-line-strong pl-3">Seed, settings, and reproducibility record</li>
        </ul>
      </div>
    ) : (
      <div className="space-y-4">
        {isStale ? (
          <p className="rounded-sm border border-warning/40 bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning">
            Outdated plots: these figures were computed with the previous configuration ({runData.inputDim}→
            {runData.hiddenDim}→{runData.outputDim}, {runData.activation}, {runData.epochs} epochs).
            Select Run to retrain for the current controls.
          </p>
        ) : null}
        <FigureFrame
          figureId="Fig. N-01"
          title="Training loss L over epochs"
          aside={isStale ? <Badge tone="warning">Outdated</Badge> : <Badge tone="info" dot>Computed output</Badge>}
          caption={`Mean squared-error loss L = (1/(2N)) Σₙ Σⱼ (aⱼ − yⱼ)² after each full-batch epoch, evaluated on all ${runData.sampleCount} samples of the ${runData.dataset === 'xor' ? 'XOR' : 'two-cluster'} dataset. Loss starts at ${formatDecimal(runData.initialLoss, 5)} before training and ends at ${formatDecimal(runData.finalLoss, 6)} after ${runData.epochs} epochs with learning rate ${formatDecimal(runData.learningRate, 3)}. Axes: epoch, dimensionless MSE loss.`}
        >
          <div className={isStale ? 'opacity-70' : undefined}>
            <ArtificialLossPlot result={run.result} />
          </div>
        </FigureFrame>
        <FigureFrame
          figureId="Fig. N-02"
          title="Output unit 1 · decision regions"
          aside={isStale ? <Badge tone="warning">Outdated</Badge> : <Badge tone="info">Grid 33 × 33</Badge>}
          caption={`Activation of output unit 1 evaluated on a 33 × 33 grid over x₁, x₂ ∈ [−0.25, 1.25]. Jade cells: activation below 0.5 (predicted class 0); orange cells: activation at or above 0.5 (predicted class 1); the dark line marks the boundary between neighbouring cells. Circles mark the four training samples, coloured by their target class. ${runData.outputDim > 1 ? 'With multiple outputs, only unit 1 is shown; the table lists every output.' : ''}`}
        >
          <div className={isStale ? 'opacity-70' : undefined}>
            <ArtificialDecisionBoundaryPlot result={run.result} />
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
                  {isStale ? 'Previous training run' : run.reopened ? 'Reopened training run' : 'Training results'}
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
                {artificialNetworkModel.id} · v{artificialNetworkModel.version}
              </span>
            </div>
            {isStale ? (
              <p className="border-b border-line bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning sm:px-5">
                Outdated result: these numbers and predictions were computed with the previous
                configuration. Select Run to retrain.
              </p>
            ) : null}
            <dl data-testid="artificial-metrics" className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
              {[
                { label: 'Initial loss', value: formatDecimal(runData.initialLoss, 4), unit: '', note: 'Before the first update' },
                { label: 'Final loss', value: formatDecimal(runData.finalLoss, 5), unit: '', note: `After ${runData.epochs} full-batch epochs` },
                { label: 'Accuracy', value: `${Math.round(runData.accuracy * 100)}`, unit: '%', note: `${runData.predictions.filter((item) => item.correct).length} of ${runData.sampleCount} samples correct` },
                { label: 'Parameters', value: String(runData.parameterCount), unit: 'values', note: `${runData.inputDim}×${runData.hiddenDim} + ${runData.hiddenDim} + ${runData.hiddenDim}×${runData.outputDim} + ${runData.outputDim}` },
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
                <h4 className="label-mono text-muted">Predictions and errors · final weights</h4>
                <span className="font-mono text-[10.5px] text-muted">error = Σⱼ (aⱼ − yⱼ)²</span>
              </div>
              <ul data-testid="artificial-predictions" className="mt-2.5 space-y-2">
                {runData.predictions.map((prediction) => (
                  <li key={prediction.sampleIndex} className="rounded-xs border border-line bg-paper px-3 py-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span className="font-mono text-[11px] text-muted">
                        Sample {prediction.sampleIndex + 1} · x = [{prediction.input.map((value) => formatDecimal(value, 2)).join(', ')}]
                      </span>
                      <span className={`text-xs font-medium ${prediction.correct ? 'text-jade-text' : 'text-orange-text'}`}>
                        {prediction.correct ? 'Correct' : 'Incorrect'} · predicted {prediction.prediction} · target {prediction.target.map((value) => formatDecimal(value, 2)).join(', ')}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-ink-soft">
                      <span>output a = [{prediction.output.map((value) => formatDecimal(value, 4)).join(', ')}]</span>
                      <span>error {formatDecimal(prediction.error, 5)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted sm:px-5">
              Simulated training output on four fixed teaching samples, not a benchmark or a model of
              biological learning. Initialisation is deterministic for the stored seed; results can
              differ across runtimes only through floating-point rounding.
            </p>
          </div>
          <LabHistoryPanel adapter={artificialHistoryAdapter} onReopen={handleReopen} />
        </>
      ) : (
        <>
          <div className="rounded-sm border border-line bg-raised px-5 py-6">
            <h3 className="font-display text-2xl leading-tight text-ink">No training run yet</h3>
            <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-ink-soft">
              The configuration is validated live. Select <span className="font-medium text-ink">Run</span>{' '}
              to initialise the weights, train with full-batch backpropagation, and store a
              reproducibility record with the loss history, predictions, and boundary grid.
            </p>
          </div>
          <LabHistoryPanel adapter={artificialHistoryAdapter} onReopen={handleReopen} />
        </>
      )}
    </div>
  );

  const sidePanel = (
    <RunRecordCard
      empty={!run || !runData}
      isStale={isStale}
      reopened={run?.reopened ?? false}
      rows={
        run && runData
          ? [
              ['Model', `${run.record.modelId} · v${run.record.modelVersion}`],
              ['Experiment', run.record.experimentId],
              ['Recorded', `${formatRecordTime(run.record.recordedAt)} · schema v${run.record.schemaVersion}`],
              ['Network', `${runData.inputDim}→${runData.hiddenDim}→${runData.outputDim} · ${runData.activation} · ${runData.parameterCount} parameters`],
              ['Dataset', `${runData.dataset === 'xor' ? 'XOR' : 'Two clusters'} · ${runData.sampleCount} samples`],
              ['Training', `η ${formatDecimal(runData.learningRate, 3)} · ${runData.epochs} epochs · full batch`],
              ['Initialisation', `Xavier-uniform · mulberry32 seed ${runData.initSeed} · biases 0`],
              ['Settings', `dt ${run.record.settings.dt} step · duration ${run.record.settings.duration} epochs`],
              ['Seed field', String(run.record.seed)],
              ['Randomness mode', 'Seeded (initialisation only)'],
              ['Computation', run.reopened ? 'Recomputed from stored record' : `${formatDecimal(run.execution.computeTimeMs, 2)} ms in this browser · ${run.execution.stepCount} epochs`],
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
          <h3 className="font-display text-2xl leading-tight text-ink">How the artificial network learns</h3>
          <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            A small fully connected feedforward network passes each input through one hidden layer
            to an output layer. Every unit computes a weighted sum plus a bias and applies a
            non-linear activation. Training compares the output with the target through an explicit
            loss, propagates the error backwards, and moves every weight down the gradient
            [1, 2]. Backpropagation is a mathematical procedure, not a claim that biological
            synapses implement it; it is the standard contrast for biological spike-based
            computation in this laboratory [3].
          </p>
          <div tabIndex={0} role="region" aria-label="Scrollable equations" className="mt-5 overflow-x-auto rounded-sm border border-line bg-paper px-4 py-4 font-mono text-[13px] leading-7 text-ink">
            <p className="whitespace-nowrap">zⱼ = Σᵢ wⱼᵢ xᵢ + bⱼ &nbsp;·&nbsp; aⱼ = f(zⱼ)</p>
            <p className="whitespace-nowrap">L = (1 / 2N) Σₙ Σⱼ (aⱼ⁽ⁿ⁾ − yⱼ⁽ⁿ⁾)²</p>
            <p className="whitespace-nowrap">output δⱼ = (aⱼ − yⱼ) · f′(zⱼ)</p>
            <p className="whitespace-nowrap">hidden δᵢ = f′(zᵢ) · Σⱼ wⱼᵢ δⱼ</p>
            <p className="whitespace-nowrap">wⱼᵢ ← wⱼᵢ − η · (1/N) Σₙ δⱼ⁽ⁿ⁾ aᵢ⁽ⁿ⁾</p>
          </div>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-muted">
            Units: activations, targets, loss, and weights are dimensionless; η is per epoch. Sigmoid
            σ(z) = 1/(1 + e⁻ᶻ) or tanh(z); f′(z) is its derivative. Biases follow the same δ rule
            with input 1. One update is applied after all N = 4 samples (full batch).
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">Reading the figures</h3>
          <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            The loss curve shows whether training is reducing the mean squared error over epochs. A
            flat curve means the learning rate is too small, epochs too few, or the network is stuck
            in a local minimum. The decision map shows output unit 1 on the 2-input square: XOR
            cannot be solved by a straight line, so a trained network bends the boundary and the two
            same-class corners share a region (the default tanh run separates all four samples).
            Samples marked by circles are coloured by target; the prediction list shows whether each
            final output falls on the correct side.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">What each control changes</h3>
          <dl className="mt-3 divide-y divide-line border-t border-line">
            {[
              ['d_in, d_h, d_out', 'Architecture', 'Numbers of input, hidden, and output units. The single hidden layer is what lets the network represent non-linear boundaries.'],
              ['f(z)', 'Activation', 'Sigmoid outputs lie in (0, 1); tanh outputs lie in (−1, 1). The same activation is used in hidden and output layers.'],
              ['Dataset', 'Teaching set', 'XOR is the classic non-linearly-separable 2-input task; two clusters is linearly separable in any dimension and works with every architecture.'],
              ['η', 'Learning rate', 'Step size for each weight update. Too small learns slowly; near the upper bound training can overshoot.'],
              ['E', 'Epochs', 'Number of full-batch updates; the loss curve has one point per epoch.'],
              ['s', 'Initialisation seed', 'Selects the Xavier-uniform starting weights. It fixes reproducibility; it is not a scientific parameter.'],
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
              'Numerical tests check forward passes and activation derivatives against hand calculations, compare analytic gradients with finite differences for sigmoid and tanh, verify deterministic Xavier initialisation, show that loss falls on a small training case, and reproduce XOR with the default seeded run.',
              'The seed controls only initialisation; training itself draws no random numbers. Reopening a record retrains with the stored seed and compares every summary field within relative tolerance 1e-9.',
            ].map((note) => (
              <li key={note} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {note}
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0 lg:col-span-5">
          <div className="rounded-sm border border-orange/40 bg-orange-wash px-4 py-3.5">
            <p className="label-mono text-orange-text">Scope statement</p>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              This is a transparent teaching network trained on four fixed samples. It is not a
              pretrained model, not a benchmark, and not a theory of how the brain learns. Its value
              is that every equation, weight update, and output can be inspected.
            </p>
          </div>

          <h3 className="label-mono mt-7 text-muted">Assumptions &amp; limitations</h3>
          <ul className="mt-3 space-y-2.5">
            {artificialNetworkModel.limitations.map((limitation) => (
              <li key={limitation} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {limitation}
              </li>
            ))}
          </ul>

          <h3 className="label-mono mt-7 text-muted">References</h3>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Primary sources for backpropagation and the perceptron lineage, plus a theoretical
            neuroscience textbook. Bibliographic details and DOIs were checked against publisher
            and DOI records.
          </p>
          <ReferenceList referenceIds={artificialNetworkModel.references} className="mt-3" />
        </div>
      </div>
    </div>
  );

  const controlsNote = !modelRegistered
    ? 'The artificial-network model is not registered, so runs are disabled.'
    : !validation.valid
      ? 'Fix the highlighted configuration issues to enable Run.'
      : isStale
        ? 'Controls changed. The displayed result is outdated — select Run to retrain.'
        : 'Batch model: one Run initialises, trains for all epochs, and evaluates the network atomically. Every Run adds a record to local history.';

  const headerStatus = (
    <>
      <Badge tone="positive" dot>Available · M3</Badge>
      <Badge tone="neutral">Seeded initialisation</Badge>
      {!run ? (
        <Badge tone="neutral">No result yet</Badge>
      ) : isStale ? (
        <Badge tone="warning">Outdated</Badge>
      ) : (
        <Badge tone="info" dot>Computed output</Badge>
      )}
    </>
  );

  return (
    <ExperimentWorkspace
      eyebrow={`NEUROSYNTH · Experiment N-01 · Model ${artificialNetworkModel.id} v${artificialNetworkModel.version}`}
      title="Artificial Feedforward Network"
      description="Train a small feedforward network by backpropagation on a deterministic teaching set. Inspect the loss curve, every prediction and error, and the decision boundary when the input dimension is two — then compare it with spike-based computation in the next section."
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
        <ArtificialControls
          params={params}
          validation={validation}
          onChangeParam={handleChangeParam}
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
