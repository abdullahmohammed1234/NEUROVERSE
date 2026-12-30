import { useMemo, useState } from 'react';
import { ExperimentWorkspace } from '@/components/scientific/ExperimentWorkspace';
import { LabHistoryPanel, type LabHistoryAdapter, type HistoryDifferenceRow } from '@/components/scientific/LabHistoryPanel';
import { ReferenceList } from '@/components/scientific/ReferenceList';
import { RunRecordCard } from '@/components/scientific/RunRecordCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import { SpikingMembranePlot, SpikingRasterPlot } from '@/components/visualization/NeurosynthPlots';
import { APP_VERSION } from '@/config/app';
import {
  createReproducibilityRecord,
  type ReproducibilityRecord,
  type SimulationSettings,
} from '@/engine/core';
import {
  DEFAULT_SPIKING_NETWORK_PARAMETERS,
  DEFAULT_SPIKING_NETWORK_SETTINGS,
  SPIKING_EXPERIMENT_ID,
  SPIKING_LIF_PARAMETERS,
  runSpikingNetworkSimulation,
  spikingNetworkModel,
  summarizeSpikingNetworkResult,
  validateSpikingNetworkConfiguration,
  type SpikingNetworkParameterKey,
  type SpikingNetworkParameters,
  type SpikingNetworkRunSummary,
  type SpikingNetworkSimulationResult,
} from '@/engine/networks/spiking';
import { modelRegistry } from '@/engine/registry';
import {
  isSpikingHistoryEntry,
  useExperimentHistoryStore,
  type HistoryExecution,
  type SpikingHistoryEntry,
} from '@/stores/experimentHistoryStore';
import { SpikingControls } from './NeurosynthControls';
import { formatDecimal, formatRecordTime, summariesMatch } from './format';

interface CompletedSpikingRun {
  readonly result: SpikingNetworkSimulationResult;
  readonly record: ReproducibilityRecord<SpikingNetworkParameters>;
  readonly summary: SpikingNetworkRunSummary;
  readonly execution: HistoryExecution;
  readonly configKey: string;
  readonly historyId: string | null;
  readonly reopened: boolean;
  readonly reopenedMatchesRecord: boolean | null;
}

function configKeyFor(params: SpikingNetworkParameters, settings: SimulationSettings): string {
  return JSON.stringify({ params, settings });
}

function copySettings(settings: SimulationSettings): SimulationSettings {
  return { dt: settings.dt, duration: settings.duration, unit: settings.unit };
}

const SPIKING_DIFF_FIELDS: readonly (readonly [keyof SpikingNetworkParameters, string])[] = [
  ['inputMode', 'Input mode'],
  ['rate1Hz', 'Input 1 rate (Hz)'],
  ['rate2Hz', 'Input 2 rate (Hz)'],
  ['rate3Hz', 'Input 3 rate (Hz)'],
  ['w11', 'Weight 1 → output 1 (nA)'],
  ['w21', 'Weight 2 → output 1 (nA)'],
  ['w31', 'Weight 3 → output 1 (nA)'],
  ['w12', 'Weight 1 → output 2 (nA)'],
  ['w22', 'Weight 2 → output 2 (nA)'],
  ['w32', 'Weight 3 → output 2 (nA)'],
  ['seed', 'Poisson seed'],
];

const spikingHistoryAdapter: LabHistoryAdapter<SpikingHistoryEntry> = {
  filter: isSpikingHistoryEntry,
  summaryLine: (entry) =>
    `output spikes ${entry.summary.outputSpikeCounts[0] ?? 0} / ${entry.summary.outputSpikeCounts[1] ?? 0} · ${formatDecimal(entry.summary.outputRatesHz[0] ?? 0, 1)} / ${formatDecimal(entry.summary.outputRatesHz[1] ?? 0, 1)} Hz`,
  detailPrimary: (entry) =>
    `${entry.summary.inputMode === 'regular' ? 'Regular (deterministic)' : 'Poisson (seeded)'} input · rates ${entry.summary.ratesHz.map((rate) => formatDecimal(rate, 1)).join('/')} Hz · weights [${entry.summary.weightsNa.map((weight) => formatDecimal(weight, 2)).join(', ')}] nA · ${formatDecimal(entry.summary.durationMs, 0)} ms`,
  detailSecondary: (entry) =>
    `input spikes ${entry.summary.inputSpikeCounts.join(' / ')} · output spikes ${entry.summary.outputSpikeCounts.join(' / ')} · τ_s ${entry.summary.tauSynMs} ms · Δt ${entry.summary.dtMs} ms · ${entry.summary.randomness === 'seeded' ? `seed ${entry.summary.seedUsed} (mulberry32)` : 'deterministic'} · schema v${entry.record.schemaVersion}`,
  emptyMessage: (
    <>
      No saved spiking-network runs yet. Select <span className="font-medium text-ink">Run</span> to
      project input spike trains onto two LIF output neurons. Each run stores its rates, weights,
      settings, seed, spike counts, references, and limitations in this browser; Reopen recomputes
      the run from the stored record.
    </>
  ),
  comparisonBadge: 'Same model version · same seed reproduces Poisson input',
  comparisonCaption: 'Comparison of two recorded spiking-network runs',
  differencesCaption: 'Spiking-network parameters and settings that differ between the two runs',
  metrics: [
    { label: 'Output 1 spikes', value: (entry) => String(entry.summary.outputSpikeCounts[0] ?? 0) },
    { label: 'Output 2 spikes', value: (entry) => String(entry.summary.outputSpikeCounts[1] ?? 0) },
    { label: 'Output 1 rate', value: (entry) => `${formatDecimal(entry.summary.outputRatesHz[0] ?? 0, 2)} Hz` },
    { label: 'Output 2 rate', value: (entry) => `${formatDecimal(entry.summary.outputRatesHz[1] ?? 0, 2)} Hz` },
    { label: 'Input spikes', value: (entry) => entry.summary.inputSpikeCounts.join(' / ') },
    { label: 'First output 1 spike', value: (entry) => (entry.summary.firstOutputSpikeMs[0] === null ? 'None' : `${formatDecimal(entry.summary.firstOutputSpikeMs[0] as number, 2)} ms`) },
  ],
  differences: (a, b): readonly HistoryDifferenceRow[] => {
    const rows: HistoryDifferenceRow[] = [];
    for (const [key, label] of SPIKING_DIFF_FIELDS) {
      if (a.record.parameters[key] !== b.record.parameters[key]) {
        rows.push({ label, valueA: String(a.record.parameters[key]), valueB: String(b.record.parameters[key]) });
      }
    }
    if (a.record.settings.dt !== b.record.settings.dt) {
      rows.push({ label: 'Timestep Δt (ms)', valueA: String(a.record.settings.dt), valueB: String(b.record.settings.dt) });
    }
    if (a.record.settings.duration !== b.record.settings.duration) {
      rows.push({ label: 'Duration (ms)', valueA: String(a.record.settings.duration), valueB: String(b.record.settings.duration) });
    }
    return rows;
  },
  noDifferencesMessage: 'Both runs use the same rates, weights, mode, seed, and settings. Reopening either run reproduces it.',
};

export function SpikingSection() {
  const [params, setParams] = useState<SpikingNetworkParameters>(() => ({ ...DEFAULT_SPIKING_NETWORK_PARAMETERS }));
  const [settings, setSettings] = useState<SimulationSettings>(() => copySettings(DEFAULT_SPIKING_NETWORK_SETTINGS));
  const [run, setRun] = useState<CompletedSpikingRun | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    'Ready. Configure the input spike trains and synaptic weights, then select Run to project them onto two LIF output neurons.',
  );
  const addRun = useExperimentHistoryStore((state) => state.addRun);

  const validation = useMemo(() => validateSpikingNetworkConfiguration(params, settings), [params, settings]);
  const configKey = useMemo(() => configKeyFor(params, settings), [params, settings]);
  const registration = modelRegistry.get(spikingNetworkModel.id);
  const modelRegistered =
    registration !== undefined &&
    registration.laboratoryId === 'neurosynth' &&
    registration.model.version === spikingNetworkModel.version;

  const isStale = run !== null && run.configKey !== configKey;
  const canRun = modelRegistered && validation.valid;

  const handleChangeParam = (key: SpikingNetworkParameterKey, value: number | string) => {
    setParams((previous) => ({ ...previous, [key]: value }) as SpikingNetworkParameters);
    if (run) {
      setStatusMessage(
        'Configuration changed. The displayed raster and membrane traces belong to the previous configuration and are marked outdated. Select Run to integrate the network again.',
      );
    }
  };

  const handleChangeSettings = (next: SimulationSettings) => {
    setSettings(copySettings(next));
    if (run) {
      setStatusMessage(
        'Settings changed. The displayed raster and traces belong to the previous configuration and are marked outdated. Select Run to integrate again.',
      );
    }
  };

  const handleRestoreDefaults = () => {
    setParams({ ...DEFAULT_SPIKING_NETWORK_PARAMETERS });
    setSettings(copySettings(DEFAULT_SPIKING_NETWORK_SETTINGS));
    setStatusMessage(
      run
        ? 'Defaults restored. The displayed result is outdated — select Run to integrate again.'
        : 'Defaults restored: regular input at 40/80/120 Hz, weights [1, 1.5, 2; 1, 1.5, −2] nA, 1 ms steps over 200 ms.',
    );
  };

  const handleReset = () => {
    setRun(null);
    setStatusMessage('Result cleared. Configuration is unchanged. Select Run to integrate the network.');
  };

  const handleRun = () => {
    if (!canRun) return;
    const paramsSnapshot: SpikingNetworkParameters = { ...params };
    const settingsSnapshot = copySettings(settings);
    const startedAt = performance.now();
    const result = runSpikingNetworkSimulation(paramsSnapshot, settingsSnapshot);
    const computeTimeMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const summary = summarizeSpikingNetworkResult(result);
    const seeded = summary.randomness === 'seeded';
    const record = createReproducibilityRecord<SpikingNetworkParameters>({
      experimentId: SPIKING_EXPERIMENT_ID,
      laboratoryId: 'neurosynth',
      modelId: spikingNetworkModel.id,
      modelVersion: spikingNetworkModel.version,
      appVersion: APP_VERSION,
      parameters: paramsSnapshot,
      initialConditions: { inputMode: paramsSnapshot.inputMode },
      seed: summary.seedUsed ?? 0,
      randomness: seeded ? 'seeded' : 'deterministic',
      settings: { ...result.settings },
      results: { completed: result.completed, output: summary },
      references: spikingNetworkModel.references,
      limitations: spikingNetworkModel.limitations,
    });
    const execution: HistoryExecution = { computeTimeMs, stepCount: result.data.stepCount };
    const historyEntry = addRun({ record, summary, execution });
    setRun({
      result,
      record,
      summary,
      execution,
      configKey: configKeyFor(paramsSnapshot, settingsSnapshot),
      historyId: historyEntry.id,
      reopened: false,
      reopenedMatchesRecord: null,
    });
    setStatusMessage(
      `Spiking network complete: ${summary.inputSpikeCounts.join(' / ')} input spikes drove output 1 to ${summary.outputSpikeCounts[0] ?? 0} spikes (${formatDecimal(summary.outputRatesHz[0] ?? 0, 1)} Hz) and output 2 to ${summary.outputSpikeCounts[1] ?? 0} spikes (${formatDecimal(summary.outputRatesHz[1] ?? 0, 1)} Hz).`,
    );
  };

  const handleReopen = (entry: SpikingHistoryEntry) => {
    const nextParams: SpikingNetworkParameters = { ...entry.record.parameters };
    const nextSettings = copySettings(entry.record.settings);
    const check = validateSpikingNetworkConfiguration(nextParams, nextSettings);
    if (!check.valid) {
      setStatusMessage('This history entry cannot be reopened because its configuration is no longer valid.');
      return;
    }
    const result = runSpikingNetworkSimulation(nextParams, nextSettings);
    const summary = summarizeSpikingNetworkResult(result);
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
    });
    setStatusMessage(
      matches
        ? `Reopened run from ${formatRecordTime(entry.recordedAt)}: recomputation ${summary.randomness === 'seeded' ? `with seed ${summary.seedUsed} ` : ''}matches the stored record.`
        : `Reopened run from ${formatRecordTime(entry.recordedAt)}, but recomputation differs from the stored record. Check the model version or runtime.`,
    );
  };

  const runData = run ? run.result.data : null;

  const visualization =
    !run || !runData ? (
      <div data-testid="spiking-empty-state" className="rounded-sm border border-dashed border-line-strong bg-raised px-5 py-10 sm:px-8">
        <p className="label-mono text-orange-text">Awaiting network run</p>
        <h2 className="mt-2 font-display text-2xl leading-tight text-ink">No spike raster yet</h2>
        <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-ink-soft">
          Configure three input spike trains, six synaptic weights, and the timestep, then select{' '}
          <span className="font-medium text-ink">Run</span>. Nothing is integrated or plotted until
          you run the model: no placeholder spikes and no invented traces.
        </p>
        <ul className="mt-4 grid gap-2 text-sm leading-relaxed text-ink-soft sm:grid-cols-2">
          <li className="border-l-2 border-line-strong pl-3">Spike raster for 3 inputs and 2 LIF outputs</li>
          <li className="border-l-2 border-line-strong pl-3">Membrane-potential traces with threshold</li>
          <li className="border-l-2 border-line-strong pl-3">Current-based synapses, τ_s = 10 ms</li>
          <li className="border-l-2 border-line-strong pl-3">Output spike counts and rates</li>
        </ul>
      </div>
    ) : (
      <div className="space-y-4">
        {isStale ? (
          <p className="rounded-sm border border-warning/40 bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning">
            Outdated plots: these figures were computed with the previous configuration (weights [
            {runData.weightsNa.map((weight) => formatDecimal(weight, 2)).join(', ')}] nA, {runData.durationMs} ms, Δt{' '}
            {runData.dtMs} ms). Select Run to integrate the current network.
          </p>
        ) : null}
        <FigureFrame
          figureId="Fig. N-03"
          title="Spike raster · inputs and LIF outputs"
          aside={isStale ? <Badge tone="warning">Outdated</Badge> : <Badge tone="info" dot>Computed output</Badge>}
          caption={`Input spike trains (jade) for inputs 1–3 and threshold-crossing times of the two output LIF neurons (orange) over ${formatDecimal(runData.durationMs, 0)} ms. ${runData.inputMode === 'regular' ? 'Regular inputs: spikes at (m + 0.5)·1000/r ms.' : `Poisson inputs with mulberry32 seed ${runData.seedUsed}.`} Counts at right: ${runData.inputs.map((input) => input.spikesMs.length).join(' / ')} input spikes; ${runData.outputs.map((output) => output.spikeCount).join(' / ')} output spikes. Axes: time in milliseconds.`}
        >
          <div className={isStale ? 'opacity-70' : undefined}>
            <SpikingRasterPlot result={run.result} />
          </div>
        </FigureFrame>
        <FigureFrame
          figureId="Fig. N-04"
          title="Output membrane traces V(t)"
          aside={isStale ? <Badge tone="warning">Outdated</Badge> : <Badge tone="info">LIF · V_th −55 mV</Badge>}
          caption={`Membrane potential of each output neuron from the shared LIF engine (V_rest −70 mV, threshold −55 mV dashed, reset −75 mV, τ_m 20 ms, refractory 2 ms, R 10 MΩ). Synaptic current is computed for each output from τ_s dI_s/dt = −I_s with τ_s = 10 ms and I_s(t⁺) = I_s(t⁻) + w, held constant across each ${formatDecimal(runData.dtMs, 2)} ms step. Each output received its own weighted sum of the same input spike trains. Axes: time in milliseconds, membrane potential in millivolts.`}
        >
          <div className={isStale ? 'opacity-70' : undefined}>
            <SpikingMembranePlot result={run.result} />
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
                  {isStale ? 'Previous network run' : run.reopened ? 'Reopened network run' : 'Spiking-network results'}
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
                {spikingNetworkModel.id} · v{spikingNetworkModel.version}
              </span>
            </div>
            {isStale ? (
              <p className="border-b border-line bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning sm:px-5">
                Outdated result: these counts, rates, and traces were computed with the previous
                configuration. Select Run to integrate the current network.
              </p>
            ) : null}
            <dl data-testid="spiking-metrics" className="grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
              {[
                { label: 'Output 1 spikes', value: String(runData.outputs[0]?.spikeCount ?? 0), unit: 'spikes', note: `rate ${formatDecimal(runData.outputs[0]?.rateHz ?? 0, 2)} Hz over ${formatDecimal(runData.durationMs, 0)} ms` },
                { label: 'Output 2 spikes', value: String(runData.outputs[1]?.spikeCount ?? 0), unit: 'spikes', note: `rate ${formatDecimal(runData.outputs[1]?.rateHz ?? 0, 2)} Hz over ${formatDecimal(runData.durationMs, 0)} ms` },
                { label: 'Input spikes', value: runData.inputs.map((input) => input.spikesMs.length).join(' / '), unit: 'in 1 / 2 / 3', note: `${runData.inputMode === 'regular' ? 'Regular trains · deterministic' : `Poisson trains · seed ${runData.seedUsed}`}` },
                { label: 'Grid', value: `${runData.stepCount} × ${formatDecimal(runData.dtMs, 2)}`, unit: 'steps × ms', note: `${formatDecimal(runData.durationMs, 0)} ms integrated in ${runData.stepCount} LIF steps` },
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
                <h4 className="label-mono text-muted">Synaptic weights and output readout</h4>
                <span className="font-mono text-[10.5px] text-muted">weights nA per input spike · τ_s 10 ms · LIF threshold −55 mV</span>
              </div>
              <div className="mt-2.5 overflow-x-auto rounded-sm border border-line">
                <table data-testid="spiking-weight-table" className="w-full min-w-[460px] border-collapse text-left text-xs">
                  <caption className="sr-only">Synaptic weights from each input to each output neuron with resulting output spike counts, rates, and first spike latency</caption>
                  <thead>
                    <tr className="border-b border-line-strong bg-raised">
                      {['Output neuron', 'w from input 1 (nA)', 'w from input 2 (nA)', 'w from input 3 (nA)', 'Spikes', 'Rate (Hz)', 'First spike (ms)'].map((heading) => (
                        <th key={heading} scope="col" className="label-mono whitespace-nowrap px-3 py-2 text-muted">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {runData.outputs.map((output, index) => (
                      <tr key={output.outputIndex}>
                        <th scope="row" className="whitespace-nowrap px-3 py-2 font-normal text-ink">
                          Output {index + 1}
                        </th>
                        {runData.weightsNa.slice(index * 3, index * 3 + 3).map((weight, weightIndex) => (
                          <td key={weightIndex} className="px-3 py-2 font-mono text-ink">
                            {formatDecimal(weight, 2)}
                          </td>
                        ))}
                        <td className="px-3 py-2 font-mono text-ink">{output.spikeCount}</td>
                        <td className="px-3 py-2 font-mono text-ink">{formatDecimal(output.rateHz, 2)}</td>
                        <td className="px-3 py-2 font-mono text-ink">
                          {output.firstSpikeMs === null ? '—' : formatDecimal(output.firstSpikeMs, 2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted sm:px-5">
              Simulated output of a hand-built three-input, two-output network, not a recording from
              cortical circuitry. Output spikes are threshold-crossing events of the shared LIF
              neuron; V is reset to −75 mV and held for 2 ms after each spike.
            </p>
          </div>
          <LabHistoryPanel adapter={spikingHistoryAdapter} onReopen={handleReopen} />
        </>
      ) : (
        <>
          <div className="rounded-sm border border-line bg-raised px-5 py-6">
            <h3 className="font-display text-2xl leading-tight text-ink">No network run yet</h3>
            <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-ink-soft">
              The configuration is validated live. Select <span className="font-medium text-ink">Run</span>{' '}
              to generate the input spike trains, integrate the synaptic currents and LIF output
              neurons, and store a reproducibility record with spike counts and rates.
            </p>
          </div>
          <LabHistoryPanel adapter={spikingHistoryAdapter} onReopen={handleReopen} />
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
              ['Inputs', `${runData.inputMode === 'regular' ? 'Regular (no random numbers)' : 'Poisson (seeded)'} · ${runData.ratesHz.map((rate) => formatDecimal(rate, 1)).join(' / ')} Hz`],
              ['Weights', `${runData.weightsNa.map((weight) => formatDecimal(weight, 2)).join(', ')} nA (in 1–3 → out 1, then out 2)`],
              ['Synapses', `τ_s ${runData.tauSynMs} ms · current-based exponential · no conductance reversal`],
              ['LIF neurons', `V_rest ${SPIKING_LIF_PARAMETERS.restingPotential} mV · V_th ${SPIKING_LIF_PARAMETERS.threshold} mV · V_reset ${SPIKING_LIF_PARAMETERS.resetPotential} mV · τ_m ${SPIKING_LIF_PARAMETERS.membraneTimeConstant} ms · τ_ref ${SPIKING_LIF_PARAMETERS.refractoryPeriod} ms · R ${SPIKING_LIF_PARAMETERS.membraneResistance} MΩ`],
              ['Settings', `dt ${formatDecimal(run.record.settings.dt, 2)} ms · duration ${formatDecimal(run.record.settings.duration, 0)} ms · ${runData.stepCount} steps`],
              ['Seed field', String(run.record.seed)],
              ['Randomness mode', runData.randomness === 'seeded' ? `Seeded · mulberry32 seed ${runData.seedUsed}` : 'Deterministic · seed field unused'],
              ['Computation', run.reopened ? 'Recomputed from stored record' : `${formatDecimal(run.execution.computeTimeMs, 2)} ms in this browser · ${run.execution.stepCount} steps per output`],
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
          <h3 className="font-display text-2xl leading-tight text-ink">Spikes, synapses, and the shared LIF engine</h3>
          <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            In a spiking network, information travels as discrete events in time rather than as a
            continuous activation value. Three input neurons emit spike trains; each spike adds a
            fixed weight to a postsynaptic current, which decays exponentially between events. The
            two output neurons integrate that current with the same leaky integrate-and-fire
            dynamics used in NEUROGENESIS, and fire when their membrane potential reaches threshold
            [1, 2]. Networks of spiking neurons can compute in ways that rate-based units cannot
            easily mimic [3], and spike timing is central to neural coding [4].
          </p>
          <div tabIndex={0} role="region" aria-label="Scrollable equations" className="mt-5 overflow-x-auto rounded-sm border border-line bg-paper px-4 py-4 font-mono text-[13px] leading-7 text-ink">
            <p className="whitespace-nowrap">τ_s dI_s/dt = −I_s &nbsp;·&nbsp; I_s(t⁺) = I_s(t⁻) + w</p>
            <p className="whitespace-nowrap">I_syn(t) = Σ_inputs I_s(t) &nbsp;→&nbsp; injected into the LIF neuron</p>
            <p className="whitespace-nowrap">τ_m dV/dt = −(V − V_rest) + R · I_syn</p>
            <p className="whitespace-nowrap">V ≥ V_th ⇒ spike at interpolated crossing · V ← V_reset · hold τ_ref</p>
          </div>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-muted">
            Units: time ms, rate Hz (spikes/s), weight w nA per spike (positive excitatory, negative
            inhibitory), synaptic current I_s nA, membrane potential mV (MΩ × nA = mV). τ_s = 10 ms.
            Fixed LIF constants: V_rest −70 mV, V_th −55 mV, V_reset −75 mV, R 10 MΩ, τ_m 20 ms,
            τ_ref 2 ms. Event timing: at Δt = 1 ms, a spike at t_e adds w·exp(−(t_k − t_e)/τ_s) at
            the first step boundary t_k ≥ t_e, and the resulting current is held constant through
            that LIF step.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">Reading the figures</h3>
          <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            The raster shows when each input fires (jade) and when each output neuron crosses
            threshold (orange). The membrane traces show why: synaptic current accumulates with
            each input spike and decays with τ_s = 10 ms, while the membrane leaks toward rest with
            τ_m = 20 ms. In the default configuration, output 1 receives net excitation and fires
            repeatedly, while output 2 receives strong inhibition from input 3 (w = −2 nA) and stays
            silent. Compare a regular train with a Poisson train: the rate is the same but the
            precise spike times, and often the output pattern, change. Try setting weight input
            3 → output 1 negative to silence output 1, or raising the input rates.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">What each control changes</h3>
          <dl className="mt-3 divide-y divide-line border-t border-line">
            {[
              ['Mode', 'Input spike trains', 'Regular: deterministic, evenly spaced at (m + 0.5)·1000/r ms. Poisson: seeded random intervals from an exponential distribution.'],
              ['r₁, r₂, r₃', 'Input rates', 'Mean firing rate of each input in Hz. Higher rates deliver more spikes and more synaptic current per second.'],
              ['wᵢ→ₒ', 'Synaptic weights', 'Current increment in nA per input spike. Positive weights excite the output; negative weights inhibit it.'],
              ['s', 'Poisson seed', 'Selects the mulberry32 stream for Poisson input timing. Not a scientific parameter; unused for regular input.'],
              ['Δt', 'Timestep', 'Step for synaptic current updates and LIF integration. Smaller steps resolve sub-step input timing more finely.'],
              ['T', 'Duration', 'Simulated window in ms. Output rate = spikes / (T/1000 Hz); spikes are not counted outside the window.'],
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
              'Numerical tests check regular and seeded Poisson train generation, exact exponential decay and event increments of synaptic current, linear superposition across inputs, zero-weight rest behaviour, LIF reset and refractory spacing, output rates, coarse and fine timesteps, and seeded reproducibility.',
              'Output neurons are integrated by calling the existing LIF engine functions directly; no LIF equations are duplicated in this network.',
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
              A deliberately small feedforward network built to show how event-driven currents and
              LIF threshold crossings produce output spikes. It does not reproduce cortical
              circuitry, learning, or network oscillations.
            </p>
          </div>

          <h3 className="label-mono mt-7 text-muted">Assumptions &amp; limitations</h3>
          <ul className="mt-3 space-y-2.5">
            {spikingNetworkModel.limitations.map((limitation) => (
              <li key={limitation} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {limitation}
              </li>
            ))}
          </ul>

          <h3 className="label-mono mt-7 text-muted">References</h3>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Sources for spiking-neuron computation, the LIF model, synaptic and membrane dynamics,
            and neural coding. Bibliographic details were checked against publisher and DOI records.
          </p>
          <ReferenceList referenceIds={spikingNetworkModel.references} className="mt-3" />
        </div>
      </div>
    </div>
  );

  const controlsNote = !modelRegistered
    ? 'The spiking-network model is not registered, so runs are disabled.'
    : !validation.valid
      ? 'Fix the highlighted configuration issues to enable Run.'
      : isStale
        ? 'Controls changed. The displayed result is outdated — select Run to integrate again.'
        : 'Batch model: one Run generates the input trains, integrates both LIF outputs, and records a compact summary. Every Run adds a record to local history.';

  const headerStatus = (
    <>
      <Badge tone="positive" dot>Available · M3</Badge>
      <Badge tone="neutral">{params.inputMode === 'poisson' ? 'Seeded Poisson input' : 'Deterministic regular input'}</Badge>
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
      eyebrow={`NEUROSYNTH · Experiment N-02 · Model ${spikingNetworkModel.id} v${spikingNetworkModel.version}`}
      title="Spiking Network"
      description="Drive two LIF output neurons through current-based synapses from three input spike trains. Compare regular and Poisson inputs, adjust weights, and inspect the spike raster, membrane traces, and output rates. The output neurons reuse the NEUROGENESIS LIF engine."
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
        <SpikingControls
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
