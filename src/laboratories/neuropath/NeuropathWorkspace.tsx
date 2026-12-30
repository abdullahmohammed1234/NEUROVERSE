import { useMemo, useState } from 'react';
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
import {
  BasalGangliaCircuitDiagram,
  PopulationActivityPlot,
  SelectedPopulationPlot,
} from '@/components/visualization/BasalGangliaPlots';
import { APP_VERSION } from '@/config/app';
import {
  createReproducibilityRecord,
  type ReproducibilityRecord,
  type SimulationSettings,
} from '@/engine/core';
import {
  BASAL_GANGLIA_CONNECTIONS,
  BASAL_GANGLIA_EXPERIMENT_ID,
  BASAL_GANGLIA_POPULATION_BY_ID,
  BASAL_GANGLIA_POPULATION_IDS,
  BASAL_GANGLIA_PRESETS,
  DEFAULT_BASAL_GANGLIA_PARAMETERS,
  DEFAULT_BASAL_GANGLIA_SETTINGS,
  basalGangliaModel,
  dopamineFactors,
  runBasalGangliaSimulation,
  summarizeBasalGangliaResult,
  validateBasalGangliaConfiguration,
  type BasalGangliaParameterKey,
  type BasalGangliaParameters,
  type BasalGangliaPopulationId,
  type BasalGangliaPresetId,
  type BasalGangliaRunSummary,
  type BasalGangliaSimulationResult,
} from '@/engine/networks/basal-ganglia';
import { modelRegistry } from '@/engine/registry';
import {
  isBasalGangliaHistoryEntry,
  useExperimentHistoryStore,
  type BasalGangliaHistoryEntry,
  type HistoryExecution,
} from '@/stores/experimentHistoryStore';
import { formatDecimal, formatRecordTime, formatSigned, summariesMatch } from '@/utils/format';
import { BasalGangliaControls } from './BasalGangliaControls';
import { CircuitBuilder } from './CircuitBuilder';
import { registerNeuropathModels } from './register';

registerNeuropathModels();

const PARAM_KEYS: readonly BasalGangliaParameterKey[] = [
  'corticalInput',
  'directPathwayGain',
  'indirectPathwayGain',
  'subthalamicDrive',
  'dopamineModulation',
];

const DIFF_FIELDS: readonly (readonly [BasalGangliaParameterKey, string])[] = [
  ['corticalInput', 'Cortical input u (a.u.)'],
  ['directPathwayGain', 'Direct-pathway gain gD1'],
  ['indirectPathwayGain', 'Indirect-pathway gain gD2'],
  ['subthalamicDrive', 'STN drive gSTN'],
  ['dopamineModulation', 'Effective dopamine modulation d'],
];

function populationIndex(id: BasalGangliaPopulationId): number {
  return BASAL_GANGLIA_POPULATION_IDS.indexOf(id);
}

function finalOf(summary: BasalGangliaRunSummary, id: BasalGangliaPopulationId): number {
  return summary.finalActivities[populationIndex(id)] ?? 0;
}

function presetLabelFor(params: BasalGangliaParameters): string {
  const preset = BASAL_GANGLIA_PRESETS.find((candidate) =>
    PARAM_KEYS.every((key) => candidate.parameters[key] === params[key]),
  );
  return preset ? preset.label : 'Custom configuration';
}

interface CompletedBasalGangliaRun {
  readonly result: BasalGangliaSimulationResult;
  readonly record: ReproducibilityRecord<BasalGangliaParameters>;
  readonly summary: BasalGangliaRunSummary;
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

function configKeyFor(params: BasalGangliaParameters, settings: SimulationSettings): string {
  return JSON.stringify({ params, settings });
}

const basalGangliaHistoryAdapter: LabHistoryAdapter<BasalGangliaHistoryEntry> = {
  filter: isBasalGangliaHistoryEntry,
  summaryLine: (entry) =>
    `GPi/SNr ${formatDecimal(finalOf(entry.summary, 'output'), 2)} · thalamus ${formatDecimal(finalOf(entry.summary, 'thalamus'), 2)} a.u.`,
  detailPrimary: (entry) =>
    `u ${formatDecimal(entry.summary.corticalInput, 2)} · gD1 ${formatDecimal(entry.summary.directPathwayGain, 2)}× · gD2 ${formatDecimal(entry.summary.indirectPathwayGain, 2)}× · gSTN ${formatDecimal(entry.summary.subthalamicDrive, 2)}× · d ${formatDecimal(entry.summary.dopamineModulation, 2)}`,
  detailSecondary: (entry) =>
    `deterministic · seed 0 · Δt ${formatDecimal(entry.summary.dtMs, 2)} ms · ${formatDecimal(entry.summary.durationMs, 0)} ms · ${entry.summary.stepCount} steps · schema v${entry.record.schemaVersion}`,
  emptyMessage: (
    <>
      No saved NEUROPATH runs yet. Select <span className="font-medium text-ink">Run simulation</span>{' '}
      to compute the reduced circuit. Each run stores its parameters, zero initial activities, settings,
      deterministic seed field, compact summary, references, and limitations in this browser. Reopen
      recomputes the run from the stored record; Compare places two runs side by side.
    </>
  ),
  comparisonBadge: 'Same model version · deterministic',
  comparisonCaption: 'Comparison of two recorded basal ganglia circuit runs',
  differencesCaption: 'Parameters and settings that differ between the two runs',
  metrics: [
    { label: 'Cortex final (a.u.)', value: (entry) => formatDecimal(finalOf(entry.summary, 'cortex'), 3) },
    { label: 'Direct striatum final (a.u.)', value: (entry) => formatDecimal(finalOf(entry.summary, 'direct'), 3) },
    { label: 'Indirect striatum final (a.u.)', value: (entry) => formatDecimal(finalOf(entry.summary, 'indirect'), 3) },
    { label: 'GPe final (a.u.)', value: (entry) => formatDecimal(finalOf(entry.summary, 'gpe'), 3) },
    { label: 'STN final (a.u.)', value: (entry) => formatDecimal(finalOf(entry.summary, 'stn'), 3) },
    { label: 'GPi/SNr output final (a.u.)', value: (entry) => formatDecimal(finalOf(entry.summary, 'output'), 3) },
    { label: 'Thalamus final (a.u.)', value: (entry) => formatDecimal(finalOf(entry.summary, 'thalamus'), 3) },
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
      rows.push({ label: 'Timestep Δt (ms)', valueA: String(a.record.settings.dt), valueB: String(b.record.settings.dt) });
    }
    if (a.record.settings.duration !== b.record.settings.duration) {
      rows.push({
        label: 'Duration (ms)',
        valueA: String(a.record.settings.duration),
        valueB: String(b.record.settings.duration),
      });
    }
    return rows;
  },
  noDifferencesMessage:
    'Both runs use the same configuration. Reopening either run recomputes it and compares the stored summary.',
};

/**
 * NEUROPATH workspace: reduced basal ganglia firing-rate circuit with
 * presets, pathway controls, population activity plots, an effective-weight
 * connectivity diagram, a run record, and local experiment history.
 */
export function NeuropathWorkspace() {
  const [params, setParams] = useState<BasalGangliaParameters>(() => ({ ...DEFAULT_BASAL_GANGLIA_PARAMETERS }));
  const [settings, setSettings] = useState<SimulationSettings>(() => copySettings(DEFAULT_BASAL_GANGLIA_SETTINGS));
  const [run, setRun] = useState<CompletedBasalGangliaRun | null>(null);
  const [selectedPopulation, setSelectedPopulation] = useState<BasalGangliaPopulationId>('output');
  const [statusMessage, setStatusMessage] = useState(
    'Ready. Configure the circuit or choose a preset, then select Run simulation to compute the deterministic trajectory.',
  );
  const addRun = useExperimentHistoryStore((state) => state.addRun);
  const [workspaceView, setWorkspaceView] = useState<'basal-ganglia' | 'circuit-builder'>('basal-ganglia');

  const validation = useMemo(() => validateBasalGangliaConfiguration(params, settings), [params, settings]);
  const registration = modelRegistry.get(basalGangliaModel.id);
  const modelRegistered =
    registration !== undefined &&
    registration.laboratoryId === 'neuropath' &&
    registration.model.version === basalGangliaModel.version;

  const currentKey = useMemo(() => configKeyFor(params, settings), [params, settings]);
  const isStale = run !== null && run.configKey !== currentKey;
  const canRun = modelRegistered && validation.valid;

  const noteOutdated = () => {
    if (run) {
      setStatusMessage(
        'Configuration changed. The displayed plots, circuit weights, and numbers belong to the previous configuration and are marked outdated. Run again to recompute.',
      );
    }
  };

  const handleChangeParam = (key: BasalGangliaParameterKey, value: number) => {
    setParams((previous) => ({ ...previous, [key]: value }) as BasalGangliaParameters);
    noteOutdated();
  };

  const handleChangeSettings = (next: SimulationSettings) => {
    setSettings(copySettings(next));
    noteOutdated();
  };

  const handleApplyPreset = (presetId: BasalGangliaPresetId) => {
    const preset = BASAL_GANGLIA_PRESETS.find((candidate) => candidate.id === presetId);
    if (!preset) return;
    setParams({ ...preset.parameters });
    if (run) {
      setStatusMessage(
        `Preset applied: ${preset.label}. The displayed result is outdated — run again to compute the preset configuration.`,
      );
    } else {
      setStatusMessage(`Preset applied: ${preset.label}. Select Run simulation to compute it.`);
    }
  };

  const handleRestoreDefaults = () => {
    setParams({ ...DEFAULT_BASAL_GANGLIA_PARAMETERS });
    setSettings(copySettings(DEFAULT_BASAL_GANGLIA_SETTINGS));
    setStatusMessage(
      run
        ? 'Defaults restored. The displayed result is outdated — run again to recompute.'
        : 'Defaults restored: u = 1, gD1 = 1, gD2 = 1, gSTN = 1, d = 1, Δt 1 ms over 1000 ms.',
    );
  };

  const handleReset = () => {
    setRun(null);
    setStatusMessage('Result cleared. Configuration is unchanged. Select Run simulation to compute again.');
  };

  const runExperiment = () => {
    if (!canRun) return;
    const paramsSnapshot: BasalGangliaParameters = { ...params };
    const settingsSnapshot = copySettings(settings);
    const startedAt = performance.now();
    const result = runBasalGangliaSimulation(paramsSnapshot, settingsSnapshot);
    const computeTimeMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const summary = summarizeBasalGangliaResult(result);
    const record = createReproducibilityRecord<BasalGangliaParameters>({
      experimentId: BASAL_GANGLIA_EXPERIMENT_ID,
      laboratoryId: 'neuropath',
      modelId: basalGangliaModel.id,
      modelVersion: basalGangliaModel.version,
      appVersion: APP_VERSION,
      parameters: paramsSnapshot,
      initialConditions: { restingActivity: 0 },
      seed: 0,
      randomness: 'deterministic',
      settings: { ...result.settings },
      results: { completed: result.completed, output: summary },
      references: basalGangliaModel.references,
      limitations: basalGangliaModel.limitations,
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
      `Simulation complete (${presetLabel}): at ${formatDecimal(result.data.durationMs, 0)} ms, GPi/SNr output is ${formatDecimal(finalOf(summary, 'output'), 3)} a.u. and thalamus is ${formatDecimal(finalOf(summary, 'thalamus'), 3)} a.u. Deterministic run, ${result.data.stepCount} Euler steps recorded to local history.`,
    );
  };

  const handleReopen = (entry: BasalGangliaHistoryEntry) => {
    const nextParams: BasalGangliaParameters = { ...entry.record.parameters };
    const nextSettings = copySettings(entry.record.settings);
    const check = validateBasalGangliaConfiguration(nextParams, nextSettings);
    if (!check.valid) {
      setStatusMessage('This history entry cannot be reopened because its configuration is no longer valid.');
      return;
    }
    const result = runBasalGangliaSimulation(nextParams, nextSettings);
    const summary = summarizeBasalGangliaResult(result);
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
  const selectedName = BASAL_GANGLIA_POPULATION_BY_ID[selectedPopulation].name;
  const factors = dopamineFactors(params.dopamineModulation);

  const visualization =
    !run || !runData ? (
      <div data-testid="neuropath-empty-state" className="rounded-sm border border-dashed border-line-strong bg-raised px-5 py-10 sm:px-8">
        <p className="label-mono text-orange-text">Awaiting simulation</p>
        <h2 className="mt-2 font-display text-2xl leading-tight text-ink">No circuit activity yet</h2>
        <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-ink-soft">
          Configure the reduced circuit or apply an educational preset, then select{' '}
          <span className="font-medium text-ink">Run simulation</span>. Nothing is integrated or plotted
          until you run the model.
        </p>
        <ul className="mt-4 grid gap-2 text-sm leading-relaxed text-ink-soft sm:grid-cols-2">
          <li className="border-l-2 border-line-strong pl-3">Seven coupled populations integrated from r(0) = 0</li>
          <li className="border-l-2 border-line-strong pl-3">Activity over time with a selectable population</li>
          <li className="border-l-2 border-line-strong pl-3">Effective-weight connectivity diagram for the run</li>
          <li className="border-l-2 border-line-strong pl-3">Deterministic record, reopening, and comparison</li>
        </ul>
      </div>
    ) : (
      <div className="space-y-4">
        {isStale ? (
          <p className="rounded-sm border border-warning/40 bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning">
            Outdated plots: these figures were computed with the previous configuration (u{' '}
            {formatDecimal(runData.parameters.corticalInput, 2)}, gD1 {formatDecimal(runData.parameters.directPathwayGain, 2)}×,
            gD2 {formatDecimal(runData.parameters.indirectPathwayGain, 2)}×, gSTN {formatDecimal(runData.parameters.subthalamicDrive, 2)}×,
            d {formatDecimal(runData.parameters.dopamineModulation, 2)}). Run again to recompute for the current controls.
          </p>
        ) : null}
        <FigureFrame
          figureId="Fig. P-01"
          title="Population activity over time · all seven populations"
          aside={
            isStale ? (
              <Badge tone="warning">Outdated</Badge>
            ) : (
              <Badge tone="info" dot>
                Highlighted: {BASAL_GANGLIA_POPULATION_BY_ID[selectedPopulation].shortName}
              </Badge>
            )
          }
          caption={`Normalised population activity r_i(t) from explicit Euler integration with Δt = ${formatDecimal(runData.dtMs, 2)} ms over ${formatDecimal(runData.durationMs, 0)} ms, starting from r_i(0) = 0. The highlighted series is the selected population (${selectedName}); all other series are dimmed. Use the legend or the circuit diagram to change the selection. Axes: time in milliseconds, activity in arbitrary units.`}
        >
          <div className={isStale ? 'opacity-70' : undefined}>
            <PopulationActivityPlot
              result={run.result}
              selectedPopulation={selectedPopulation}
              onSelectPopulation={setSelectedPopulation}
            />
          </div>
        </FigureFrame>

        <FigureFrame
          figureId="Fig. P-02"
          title="Circuit connectivity · effective weights for this run"
          aside={isStale ? <Badge tone="warning">Outdated</Badge> : <Badge tone="info">{BASAL_GANGLIA_CONNECTIONS.length} connections</Badge>}
          caption={`Directed effective weights w (from → to) calculated from the run parameters: cortex → direct = +0.70 · gD1 · d, cortex → indirect = +0.70 · gD2 · (1.5 − 0.5·d), cortex → STN = +0.60 · gSTN; the other connections are fixed. Positive weights are excitatory (jade, +) and negative weights are inhibitory (orange, −). Select a population to highlight its incident connections; the same selection drives Fig. P-03.`}
        >
          <div className={isStale ? 'opacity-70' : undefined}>
            <BasalGangliaCircuitDiagram
              result={run.result}
              selectedPopulation={selectedPopulation}
              onSelectPopulation={setSelectedPopulation}
            />
          </div>
        </FigureFrame>

        <FigureFrame
          figureId="Fig. P-03"
          title={`Selected population · ${selectedName}`}
          aside={isStale ? <Badge tone="warning">Outdated</Badge> : <Badge tone="info">r(t) from the current run</Badge>}
          caption={`${BASAL_GANGLIA_POPULATION_BY_ID[selectedPopulation].nucleus}. Time course of r(t) for the selected population. The dashed line marks the time average over all samples including t = 0; the orange point marks the peak. ${BASAL_GANGLIA_POPULATION_BY_ID[selectedPopulation].role}`}
        >
          <div className={isStale ? 'opacity-70' : undefined}>
            <SelectedPopulationPlot result={run.result} populationId={selectedPopulation} />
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
                {basalGangliaModel.id} · v{basalGangliaModel.version} · {run.presetLabel}
              </span>
            </div>
            {isStale ? (
              <p className="border-b border-line bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning sm:px-5">
                Outdated result: these numbers and the plots were computed with the previous configuration.
                Run again to recompute.
              </p>
            ) : null}

            <dl data-testid="neuropath-summary-metrics" className="grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
              {[
                { id: 'output' as const, label: 'GPi / SNr output', note: 'Final activity; lower output disinhibits the thalamus' },
                { id: 'thalamus' as const, label: 'Thalamus', note: 'Final activity; driven by tonic input and GPi/SNr inhibition' },
                { id: 'direct' as const, label: 'Direct striatum', note: `Final activity; cortical drive × gD1 × d = ${formatDecimal(factors.direct, 3)}` },
                { id: 'indirect' as const, label: 'Indirect striatum', note: `Final activity; cortical drive × gD2 × ${formatDecimal(factors.indirect, 3)}` },
              ].map((metric) => (
                <div key={metric.id} className="min-w-0 bg-raised px-4 py-3.5">
                  <dt className="label-mono text-muted">{metric.label}</dt>
                  <dd className="mt-2 flex flex-wrap items-baseline gap-x-1.5 font-mono text-[1.5rem] leading-none text-ink">
                    {formatDecimal(finalOf(run.summary, metric.id), 3)}
                    <span className="text-xs text-muted">a.u.</span>
                  </dd>
                  <dd className="mt-1.5 text-[11px] leading-snug text-muted">{metric.note}</dd>
                </div>
              ))}
            </dl>

            <div className="border-t border-line px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="label-mono text-muted">Activity by population · final, mean, and peak</h4>
                <span className="font-mono text-[10.5px] text-muted">
                  r_i(0) = 0 · {run.summary.stepCount} steps · t = {formatDecimal(runData.durationMs, 0)} ms
                </span>
              </div>
              <div className="mt-2.5 overflow-x-auto rounded-sm border border-line">
                <table data-testid="neuropath-population-table" className="w-full min-w-[560px] border-collapse text-left text-xs">
                  <caption className="sr-only">
                    Final, mean, and peak normalised activity for each of the seven populations at the end of the run, with its time constant.
                  </caption>
                  <thead className="bg-raised">
                    <tr className="border-b border-line-strong">
                      {['Population', 'Nucleus', 'Final (a.u.)', 'Mean (a.u.)', 'Peak (a.u.)', 'τ (ms)'].map((heading) => (
                        <th key={heading} scope="col" className="label-mono whitespace-nowrap px-3 py-2 text-muted">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {BASAL_GANGLIA_POPULATION_IDS.map((id, index) => {
                      const population = BASAL_GANGLIA_POPULATION_BY_ID[id];
                      const isSelected = id === selectedPopulation;
                      return (
                        <tr key={id} className={isSelected ? 'bg-orange-wash/60' : undefined}>
                          <th scope="row" className="whitespace-nowrap px-3 py-1.5 font-medium text-ink">
                            {population.name}
                            <span className="ml-1.5 font-mono text-[10px] font-normal text-muted">{population.shortName}</span>
                          </th>
                          <td className="px-3 py-1.5 text-muted">{population.nucleus}</td>
                          <td className="px-3 py-1.5 font-mono text-ink">{formatDecimal(run.summary.finalActivities[index] ?? 0, 3)}</td>
                          <td className="px-3 py-1.5 font-mono text-ink">{formatDecimal(run.summary.meanActivities[index] ?? 0, 3)}</td>
                          <td className="px-3 py-1.5 font-mono text-ink">{formatDecimal(run.summary.peakActivities[index] ?? 0, 3)}</td>
                          <td className="px-3 py-1.5 font-mono text-muted">{population.timeConstantMs}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Mean is the time average over all samples from t = 0 to t = {formatDecimal(runData.durationMs, 0)} ms,
                including the initial zero. Peak is the maximum over the same samples. Activity is normalised
                and expressed in arbitrary units (a.u.).
              </p>
            </div>

            <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted sm:px-5">
              Deterministic Euler integration of the reduced rate network, not clinical or patient data. Seed field 0;
              no random numbers are drawn. {run.reopened ? 'Recomputed from the stored history record.' : 'Parameters, initial conditions, settings, summary, references, and limitations are stored in local history.'}
            </p>
          </div>
          <LabHistoryPanel adapter={basalGangliaHistoryAdapter} onReopen={handleReopen} />
        </>
      ) : (
        <>
          <div className="rounded-sm border border-line bg-raised px-5 py-6">
            <h3 className="font-display text-2xl leading-tight text-ink">No simulation yet</h3>
            <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-ink-soft">
              The configuration is validated live. Select{' '}
              <span className="font-medium text-ink">Run simulation</span> to integrate the seven-population
              circuit, inspect the activity plots and effective connectivity, and store a reproducibility
              record in local history.
            </p>
          </div>
          <LabHistoryPanel adapter={basalGangliaHistoryAdapter} onReopen={handleReopen} />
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
                `u ${formatDecimal(runData.parameters.corticalInput, 2)} · gD1 ${formatDecimal(runData.parameters.directPathwayGain, 2)}× · gD2 ${formatDecimal(runData.parameters.indirectPathwayGain, 2)}× · gSTN ${formatDecimal(runData.parameters.subthalamicDrive, 2)}× · d ${formatDecimal(runData.parameters.dopamineModulation, 2)}`,
              ],
              [
                'Effective factors',
                `D1-like d = ${formatDecimal(runData.dopamineFactors.direct, 3)} · D2-like 1.5 − 0.5·d = ${formatDecimal(runData.dopamineFactors.indirect, 3)}`,
              ],
              ['Initial state', 'r_i(0) = 0 for all seven populations (restingActivity = 0)'],
              [
                'Settings',
                `Δt ${formatDecimal(runData.dtMs, 2)} ms · duration ${formatDecimal(runData.durationMs, 0)} ms · ${runData.stepCount} Euler steps`,
              ],
              ['Seed field', '0'],
              ['Randomness mode', 'Deterministic · no random numbers drawn, seed unused'],
              [
                'Outcome',
                `GPi/SNr ${formatDecimal(finalOf(run.summary, 'output'), 3)} a.u. · thalamus ${formatDecimal(finalOf(run.summary, 'thalamus'), 3)} a.u. · cortex ${formatDecimal(finalOf(run.summary, 'cortex'), 3)} a.u. at t = ${formatDecimal(runData.durationMs, 0)} ms`,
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
            A reduced basal ganglia–thalamocortical rate circuit
          </h3>
          <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            The basal ganglia are a group of subcortical nuclei that participate in action selection,
            movement control, and learning. Classic models organise their connections into a{' '}
            <span className="font-medium text-ink">direct pathway</span>, an{' '}
            <span className="font-medium text-ink">indirect pathway</span>, and a{' '}
            <span className="font-medium text-ink">hyperdirect pathway</span> [1–4]. This laboratory uses a
            deliberately reduced firing-rate network of seven lumped populations: cortex, direct striatum,
            indirect striatum, GPe, STN, GPi/SNr output, and thalamus.
          </p>
          <div tabIndex={0} role="region" aria-label="Scrollable equations" className="mt-5 overflow-x-auto rounded-sm border border-line bg-paper px-4 py-4 font-mono text-[13px] leading-7 text-ink">
            <p className="whitespace-nowrap">τ_i dr_i/dt = −r_i + φ( Σ_j w_ij r_j + I_i ), &nbsp; φ(x) = max(0, x)</p>
            <p className="whitespace-nowrap">Euler: r_i ← r_i + (Δt / τ_i) · ( φ(net_i) − r_i ), &nbsp; r_i(0) = 0</p>
            <p className="whitespace-nowrap">w(cortex→direct) = +0.70 · gD1 · d, &nbsp; w(cortex→indirect) = +0.70 · gD2 · (1.5 − 0.5·d)</p>
            <p className="whitespace-nowrap">w(cortex→STN) = +0.60 · gSTN</p>
          </div>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-muted">
            Units: time in ms, τ_i in ms, activities r_i and external inputs I_i in normalised arbitrary units
            (a.u.), and weights w_ij in a.u. per a.u. of presynaptic activity. Every parameter remains inside
            its validated range (u, gD1, gD2, gSTN ∈ [0, 2]; d ∈ [0, 1.5]; Δt ∈ [0.25, 2] ms; duration
            ∈ [100, 5000] ms; at most 20,000 steps). Because Δt / τ_i ≤ 0.2 for every population, the update
            factor (1 − Δt/τ_i) stays nonnegative and activities cannot become negative. The model is
            deterministic: the seed field is 0 and no random numbers are drawn.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">Modeled pathway effects</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            These are the causal relationships implied by the model equations. They describe this reduced
            circuit, not the full biological system.
          </p>
          <dl className="mt-3 divide-y divide-line border-t border-line">
            {[
              [
                'Direct pathway',
                'Cortex → direct striatum ⊣ GPi/SNr',
                'Cortical drive to direct-pathway neurons is multiplied by direct-pathway gain and by the D1-like factor d. Direct-pathway neurons inhibit GPi/SNr output. More direct-pathway drive therefore tends to lower GPi/SNr activity, disinhibit the thalamus, and raise thalamocortical feedback.',
              ],
              [
                'Indirect pathway',
                'Cortex → indirect striatum ⊣ GPe ⊣ STN → GPi/SNr (with GPe ⇄ STN and GPe ⊣ indirect)',
                'Cortical drive to indirect-pathway neurons is multiplied by indirect-pathway gain and by the D2-like factor 1.5 − 0.5·d. Indirect-pathway neurons inhibit GPe. Because GPe inhibits the STN, weaker GPe activity raises STN drive to GPi/SNr, increasing output and suppressing the thalamus. The model also includes GPe–STN and GPe–indirect feedback.',
              ],
              [
                'Hyperdirect pathway',
                'Cortex → STN → GPi/SNr and STN → GPe',
                'Cortex excites the STN directly, bypassing the striatum. STN drive scales both this cortical input and the tonic STN input. Higher STN drive raises excitation of GPi/SNr and GPe, which tends to increase output and suppress the thalamus.',
              ],
            ].map(([name, route, effect]) => (
              <div key={name} className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[10rem_1fr]">
                <dt>
                  <span className="block text-sm font-medium text-ink">{name}</span>
                  <span className="mt-1 block font-mono text-[10.5px] leading-relaxed text-jade-text">{route}</span>
                </dt>
                <dd className="text-sm leading-relaxed text-ink-soft">{effect}</dd>
              </div>
            ))}
          </dl>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">Explicit connection table</h3>
          <div tabIndex={0} role="region" aria-label="Scrollable connection table" className="mt-3 overflow-x-auto rounded-sm border border-line">
            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
              <caption className="sr-only">
                All eleven effective connections of the reduced circuit with sign, base weight, transmitter, and pathway.
              </caption>
              <thead className="bg-raised">
                <tr className="border-b border-line-strong">
                  {['Connection', 'Base weight w', 'Transmitter', 'Pathway', 'Note'].map((heading) => (
                    <th key={heading} scope="col" className="label-mono whitespace-nowrap px-3 py-2 text-muted">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {BASAL_GANGLIA_CONNECTIONS.map((connection) => (
                  <tr key={connection.id}>
                    <th scope="row" className="whitespace-nowrap px-3 py-1.5 font-medium text-ink">
                      {connection.label}
                    </th>
                    <td className="whitespace-nowrap px-3 py-1.5 font-mono text-ink">
                      {formatSigned(connection.baseWeight, 2)}
                      {connection.id === 'cortex-to-direct'
                        ? ' · gD1 · d'
                        : connection.id === 'cortex-to-indirect'
                          ? ' · gD2 · (1.5 − 0.5·d)'
                          : connection.id === 'cortex-to-stn'
                            ? ' · gSTN'
                            : ''}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-muted">{connection.transmitter}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-muted">{connection.pathway}</td>
                    <td className="px-3 py-1.5 text-ink-soft">{connection.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            External inputs: cortex u; thalamus 1.0; GPi/SNr 0.3; GPe 0.3; STN 0.2 · gSTN; striatal populations
            receive no external input. Time constants: cortex 10 ms, direct 15 ms, indirect 15 ms, GPe 20 ms,
            STN 10 ms, GPi/SNr 15 ms, thalamus 10 ms.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">
            Parameter exploration · qualitative expectations
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            These expectations follow from the model equations and are checked by numerical tests. Every
            displayed number, weight, and curve comes from the run you compute; use the controls and presets
            to test each expectation yourself.
          </p>
          <dl className="mt-3 divide-y divide-line border-t border-line">
            {[
              [
                'd ↓',
                'Reduced dopamine modulation',
                'Lower d weakens cortical drive to the direct pathway (×d) and strengthens cortical drive to the indirect pathway (×1.5 − 0.5·d). In the baseline setting this lowers direct-pathway activity, raises indirect-pathway activity, lowers GPe, and raises GPi/SNr output, so thalamus activity falls. The preset "Reduced dopamine modulation" sets d = 0.35.',
              ],
              [
                'gD1 ↑ / ↓',
                'Direct-pathway gain',
                'Higher direct-pathway gain strengthens cortex → direct striatum drive. Direct striatum activity rises, GPi/SNr output falls, and the thalamus and cortex are disinhibited. Lower gain does the opposite.',
              ],
              [
                'gD2 ↑',
                'Indirect-pathway gain',
                'Higher indirect-pathway gain strengthens cortex → indirect striatum drive. Indirect striatal activity rises and inhibits GPe more. Lower GPe reduces its excitation of the STN and its inhibition of the indirect striatum; STN activity and GPi/SNr output rise, and the thalamus falls.',
              ],
              [
                'gSTN ↑',
                'STN drive',
                'Higher STN drive strengthens the hyperdirect cortex → STN input and the tonic STN input. STN activity rises, driving GPi/SNr output higher and the thalamus lower.',
              ],
              [
                'u ↑',
                'Cortical input',
                'Higher cortical input raises cortex activity and the cortical drive to both striatal pathways and the STN. Because the direct and indirect pathways both grow with u, the net change in GPi/SNr output depends on how their gains and modulation combine in the current configuration.',
              ],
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
              'Numerical tests check that every connection has the documented sign (excitatory positive, inhibitory negative), that effective weights follow the gain and dopamine formulas, that Euler integration reproduces hand-computed steps, that activities stay finite and nonnegative across the supported parameter ranges, and that identical inputs reproduce identical outputs.',
              'Tests also check the qualitative differences between configurations that the equations imply: the reduced-dopamine preset raises GPi/SNr output and lowers thalamus relative to baseline; stronger direct-pathway drive lowers output and raises thalamus; stronger indirect-pathway drive lowers GPe and raises output; higher STN drive raises output and lowers thalamus. These are properties of this reduced model, not claims about patients.',
              'Euler integration is first-order in time. Trajectories include the transient from r(0) = 0, so short simulations can differ from the settled state. The model has no spiking, no oscillations, and no plasticity.',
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
              This is a reduced educational firing-rate circuit, not a model of Parkinson&apos;s disease or of
              any other condition. Dopamine has complex, pathway- and cell-type-dependent effects; here it is
              represented by one effective parameter that scales cortical drive to the direct and indirect
              pathways in opposite directions. The &quot;reduced dopamine modulation&quot; preset is a
              manipulation of this model. Nothing here reproduces a patient&apos;s physiology, predicts
              treatment response, or provides medical information.
            </p>
          </div>

          <h3 className="label-mono mt-7 text-muted">Assumptions &amp; limitations</h3>
          <ul className="mt-3 space-y-2.5">
            {basalGangliaModel.limitations.map((limitation) => (
              <li key={limitation} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {limitation}
              </li>
            ))}
          </ul>

          <h3 className="label-mono mt-7 text-muted">References</h3>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Sources for the direct, indirect, and hyperdirect pathway framework, dopamine modulation of
            striatal projection systems, and general neuroscience. Bibliographic details and DOIs were checked
            against publisher and DOI records.
          </p>
          <ReferenceList referenceIds={basalGangliaModel.references} className="mt-3" />
          <p className="mt-4 text-xs leading-relaxed text-muted">
            Full model notes: <span className="font-mono">docs/science/basal-ganglia-rate-model.md</span>.
          </p>
        </div>
      </div>
    </div>
  );

  const controlsNote = !modelRegistered
    ? 'The basal ganglia model is not registered, so runs are disabled.'
    : !validation.valid
      ? 'Fix the highlighted configuration issues to enable runs.'
      : isStale
        ? 'Controls changed. The displayed result is outdated — run again to recompute.'
        : 'Every run integrates from r(0) = 0 and adds a deterministic record to local history.';

  const headerStatus = (
    <>
      <Badge tone="positive" dot>
        Available · M4
      </Badge>
      <Badge tone="neutral">Deterministic rate model</Badge>
      {!run ? (
        <Badge tone="neutral">No result yet</Badge>
      ) : isStale ? (
        <Badge tone="warning">Outdated</Badge>
      ) : (
        <Badge tone="info" dot>
          7 populations
        </Badge>
      )}
    </>
  );

  if (workspaceView === 'circuit-builder') {
    return <CircuitBuilder onClose={() => setWorkspaceView('basal-ganglia')} />;
  }

  return (
    <ExperimentWorkspace
      eyebrow={`NEUROPATH · Experiment P-01 · Model ${basalGangliaModel.id} v${basalGangliaModel.version}`}
      title="Basal Ganglia Circuit"
      description="Simulate a reduced firing-rate circuit of cortex, direct and indirect striatum, GPe, STN, GPi/SNr, and thalamus. Adjust cortical input, pathway gains, STN drive, and effective dopamine modulation to explore how population activity re-organises, inspect effective connectivity, and compare recorded runs."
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
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setWorkspaceView('circuit-builder')}
            data-testid="open-circuit-builder"
          >
            Circuit builder
          </Button>
        </>
      }
      controlsNote={controlsNote}
      visualization={visualization}
      parameters={
        <BasalGangliaControls
          params={params}
          settings={settings}
          validation={validation}
          selectedPopulation={selectedPopulation}
          onChangeParam={handleChangeParam}
          onChangeSettings={handleChangeSettings}
          onSelectPopulation={setSelectedPopulation}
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
