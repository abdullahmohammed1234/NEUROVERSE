import { useMemo, useState } from 'react';
import { ExperimentWorkspace } from '@/components/scientific/ExperimentWorkspace';
import { LabHistoryPanel, type LabHistoryAdapter, type HistoryDifferenceRow } from '@/components/scientific/LabHistoryPanel';
import { ReferenceList } from '@/components/scientific/ReferenceList';
import { RunRecordCard } from '@/components/scientific/RunRecordCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import { RateTimingPlot } from '@/components/visualization/NeurosynthPlots';
import { APP_VERSION } from '@/config/app';
import { createReproducibilityRecord, type ReproducibilityRecord } from '@/engine/core';
import {
  DEFAULT_RATE_TIMING_PARAMETERS,
  RATE_TIMING_DEFAULT_SETTINGS,
  RATE_TIMING_EXPERIMENT_ID,
  rateTimingModel,
  runRateTimingSimulation,
  summarizeRateTimingResult,
  validateRateTimingConfiguration,
  type RateTimingParameterKey,
  type RateTimingParameters,
  type RateTimingRunSummary,
  type RateTimingSimulationResult,
} from '@/engine/networks/rate-coding';
import { modelRegistry } from '@/engine/registry';
import {
  isRateTimingHistoryEntry,
  useExperimentHistoryStore,
  type HistoryExecution,
  type RateTimingHistoryEntry,
} from '@/stores/experimentHistoryStore';
import { RateTimingControls } from './NeurosynthControls';
import { formatDecimal, formatRecordTime, summariesMatch } from './format';

interface CompletedRateTimingRun {
  readonly result: RateTimingSimulationResult;
  readonly record: ReproducibilityRecord<RateTimingParameters>;
  readonly summary: RateTimingRunSummary;
  readonly execution: HistoryExecution;
  readonly configKey: string;
  readonly historyId: string | null;
  readonly reopened: boolean;
  readonly reopenedMatchesRecord: boolean | null;
}

function configKeyFor(params: RateTimingParameters): string {
  return JSON.stringify(params);
}

const rateTimingHistoryAdapter: LabHistoryAdapter<RateTimingHistoryEntry> = {
  filter: isRateTimingHistoryEntry,
  summaryLine: (entry) =>
    `r ${formatDecimal(entry.summary.regularRateHz, 2)} vs ${formatDecimal(entry.summary.burstyRateHz, 2)} Hz`,
  detailPrimary: (entry) =>
    `Window ${formatDecimal(entry.summary.windowStartMs, 1)}–${formatDecimal(entry.summary.windowEndMs, 1)} ms (T = ${formatDecimal(entry.summary.windowDurationMs, 1)} ms) · regular ${entry.summary.regularCountInWindow} spikes → ${formatDecimal(entry.summary.regularRateHz, 2)} Hz · bursty ${entry.summary.burstyCountInWindow} spikes → ${formatDecimal(entry.summary.burstyRateHz, 2)} Hz`,
  detailSecondary: (entry) =>
    `Constructed trains: 8 spikes each over 400 ms (whole-window rate 20 Hz) · ${entry.summary.equalRateInWindow ? 'equal window rates' : 'window rates differ'} · deterministic · schema v${entry.record.schemaVersion}`,
  emptyMessage: (
    <>
      No saved rate-versus-timing runs yet. Select <span className="font-medium text-ink">Run</span>{' '}
      to compare both constructed trains inside the selected observation window. Each run stores
      the window, counts, rates, references, and limitations in this browser; Reopen recomputes the
      analysis from the stored record.
    </>
  ),
  comparisonBadge: 'Same model version · deterministic',
  comparisonCaption: 'Comparison of two recorded rate-versus-timing window analyses',
  differencesCaption: 'Observation windows that differ between the two runs',
  metrics: [
    { label: 'Regular spikes in window', value: (entry) => String(entry.summary.regularCountInWindow) },
    { label: 'Bursty spikes in window', value: (entry) => String(entry.summary.burstyCountInWindow) },
    { label: 'Regular rate', value: (entry) => `${formatDecimal(entry.summary.regularRateHz, 2)} Hz` },
    { label: 'Bursty rate', value: (entry) => `${formatDecimal(entry.summary.burstyRateHz, 2)} Hz` },
    { label: 'Window', value: (entry) => `${formatDecimal(entry.summary.windowStartMs, 1)}–${formatDecimal(entry.summary.windowEndMs, 1)} ms` },
    { label: 'Whole-window rates', value: (entry) => `${formatDecimal(entry.summary.regularWholeRateHz, 1)} / ${formatDecimal(entry.summary.burstyWholeRateHz, 1)} Hz` },
  ],
  differences: (a, b): readonly HistoryDifferenceRow[] => {
    const rows: HistoryDifferenceRow[] = [];
    if (a.record.parameters.windowStartMs !== b.record.parameters.windowStartMs) {
      rows.push({ label: 'Window start (ms)', valueA: String(a.record.parameters.windowStartMs), valueB: String(b.record.parameters.windowStartMs) });
    }
    if (a.record.parameters.windowDurationMs !== b.record.parameters.windowDurationMs) {
      rows.push({ label: 'Window length (ms)', valueA: String(a.record.parameters.windowDurationMs), valueB: String(b.record.parameters.windowDurationMs) });
    }
    return rows;
  },
  noDifferencesMessage: 'Both runs use the same observation window. Reopening either run recomputes the same counts and rates.',
};

export function RateTimingSection() {
  const [params, setParams] = useState<RateTimingParameters>(() => ({ ...DEFAULT_RATE_TIMING_PARAMETERS }));
  const [run, setRun] = useState<CompletedRateTimingRun | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    'Ready. Choose an observation window and select Run to compare the regular and bursty spike trains.',
  );
  const addRun = useExperimentHistoryStore((state) => state.addRun);

  const validation = useMemo(
    () => validateRateTimingConfiguration(params, RATE_TIMING_DEFAULT_SETTINGS),
    [params],
  );
  const configKey = useMemo(() => configKeyFor(params), [params]);
  const registration = modelRegistry.get(rateTimingModel.id);
  const modelRegistered =
    registration !== undefined &&
    registration.laboratoryId === 'neurosynth' &&
    registration.model.version === rateTimingModel.version;

  const isStale = run !== null && run.configKey !== configKey;
  const canRun = modelRegistered && validation.valid;

  const handleChangeParam = (key: RateTimingParameterKey, value: number) => {
    setParams((previous) => ({ ...previous, [key]: value }) as RateTimingParameters);
    if (run) {
      setStatusMessage(
        'Observation window changed. The displayed counts and rates belong to the previous window and are marked outdated. Select Run to recompute.',
      );
    }
  };

  const handleRestoreDefaults = () => {
    setParams({ ...DEFAULT_RATE_TIMING_PARAMETERS });
    setStatusMessage(
      run
        ? 'Defaults restored. The displayed analysis is outdated — select Run to recompute.'
        : 'Defaults restored: whole observation window 0–400 ms.',
    );
  };

  const handleReset = () => {
    setRun(null);
    setStatusMessage('Result cleared. Window is unchanged. Select Run to recompute the comparison.');
  };

  const handleRun = () => {
    if (!canRun) return;
    const paramsSnapshot: RateTimingParameters = { ...params };
    const startedAt = performance.now();
    const result = runRateTimingSimulation(paramsSnapshot, RATE_TIMING_DEFAULT_SETTINGS);
    const computeTimeMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const summary = summarizeRateTimingResult(result);
    const record = createReproducibilityRecord<RateTimingParameters>({
      experimentId: RATE_TIMING_EXPERIMENT_ID,
      laboratoryId: 'neurosynth',
      modelId: rateTimingModel.id,
      modelVersion: rateTimingModel.version,
      appVersion: APP_VERSION,
      parameters: paramsSnapshot,
      initialConditions: { spikeSet: 'constructed-regular-bursty-8' },
      seed: 0,
      randomness: 'deterministic',
      settings: { ...result.settings },
      results: { completed: result.completed, output: summary },
      references: rateTimingModel.references,
      limitations: rateTimingModel.limitations,
    });
    const execution: HistoryExecution = { computeTimeMs, stepCount: 0 };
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
    setStatusMessage(
      summary.equalRateInWindow
        ? `Window ${formatDecimal(summary.windowStartMs, 1)}–${formatDecimal(summary.windowEndMs, 1)} ms: both trains have ${summary.regularCountInWindow} spikes and the same rate (${formatDecimal(summary.regularRateHz, 2)} Hz), but different spike timing.`
        : `Window ${formatDecimal(summary.windowStartMs, 1)}–${formatDecimal(summary.windowEndMs, 1)} ms: regular ${summary.regularCountInWindow} spikes (${formatDecimal(summary.regularRateHz, 2)} Hz) vs bursty ${summary.burstyCountInWindow} spikes (${formatDecimal(summary.burstyRateHz, 2)} Hz). The whole-window rates remain 20 Hz for both.`,
    );
  };

  const handleReopen = (entry: RateTimingHistoryEntry) => {
    const nextParams: RateTimingParameters = { ...entry.record.parameters };
    const check = validateRateTimingConfiguration(nextParams, RATE_TIMING_DEFAULT_SETTINGS);
    if (!check.valid) {
      setStatusMessage('This history entry cannot be reopened because its configuration is no longer valid.');
      return;
    }
    const result = runRateTimingSimulation(nextParams, RATE_TIMING_DEFAULT_SETTINGS);
    const summary = summarizeRateTimingResult(result);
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
        ? `Reopened run from ${formatRecordTime(entry.recordedAt)}: deterministic recomputation matches the stored record.`
        : `Reopened run from ${formatRecordTime(entry.recordedAt)}, but recomputation differs from the stored record. Check the model version.`,
    );
  };

  const runData = run ? run.result.data : null;
  const regular = runData?.trains[0];
  const bursty = runData?.trains[1];

  const visualization =
    !run || !runData ? (
      <div data-testid="rate-timing-empty-state" className="rounded-sm border border-dashed border-line-strong bg-raised px-5 py-10 sm:px-8">
        <p className="label-mono text-orange-text">Awaiting comparison</p>
        <h2 className="mt-2 font-display text-2xl leading-tight text-ink">No window analysis yet</h2>
        <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-ink-soft">
          Two constructed spike trains — one regular, one bursty — each contain 8 spikes in 400 ms.
          Choose the observation window and select <span className="font-medium text-ink">Run</span>{' '}
          to compare their windowed rates with their spike-time patterns.
        </p>
        <ul className="mt-4 grid gap-2 text-sm leading-relaxed text-ink-soft sm:grid-cols-2">
          <li className="border-l-2 border-line-strong pl-3">Regular: 25, 75, …, 375 ms</li>
          <li className="border-l-2 border-line-strong pl-3">Bursty: 20, 30, 40, 50 then 300, 310, 320, 330 ms</li>
          <li className="border-l-2 border-line-strong pl-3">Stimulus bar, rasters, and shaded window</li>
          <li className="border-l-2 border-line-strong pl-3">Rate estimate r = N/T vs spike-time set S</li>
        </ul>
      </div>
    ) : (
      <div className="space-y-4">
        {isStale ? (
          <p className="rounded-sm border border-warning/40 bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning">
            Outdated plot: this figure was computed with the previous observation window (
            {runData.windowStartMs}–{runData.windowEndMs} ms). Select Run to recompute for the current
            controls.
          </p>
        ) : null}
        <FigureFrame
          figureId="Fig. N-05"
          title="Rate coding vs spike timing · observation window"
          aside={isStale ? <Badge tone="warning">Outdated</Badge> : <Badge tone="info" dot>Constructed example</Badge>}
          caption={`Top: constant stimulus over 0–400 ms. Below: the regular train (spikes every 50 ms) and the bursty train (two bursts of four spikes separated by a 250 ms pause). The shaded band marks the observation window [${formatDecimal(runData.windowStartMs, 1)}, ${formatDecimal(runData.windowEndMs, 1)}) ms; spikes inside it are orange, spikes outside are faint jade. Windowed rate r = N/T: regular ${regular?.spikeCountInWindow ?? 0} spikes → ${formatDecimal(regular?.rateHz ?? 0, 2)} Hz; bursty ${bursty?.spikeCountInWindow ?? 0} spikes → ${formatDecimal(bursty?.rateHz ?? 0, 2)} Hz. Whole-window rates are 20 Hz for both. Axes: time in milliseconds.`}
        >
          <div className={isStale ? 'opacity-70' : undefined}>
            <RateTimingPlot result={run.result} />
          </div>
        </FigureFrame>
      </div>
    );

  const results = (
    <div>
      <p role="status" aria-live="polite" className="mb-3 min-h-5 text-xs leading-relaxed text-muted">
        {statusMessage}
      </p>
      {run && runData && regular && bursty ? (
        <>
          <div className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-display text-2xl leading-tight text-ink">
                  {isStale ? 'Previous window analysis' : run.reopened ? 'Reopened window analysis' : 'Window analysis results'}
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
                {rateTimingModel.id} · v{rateTimingModel.version}
              </span>
            </div>
            {isStale ? (
              <p className="border-b border-line bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning sm:px-5">
                Outdated result: these counts and rates were computed with the previous observation
                window. Select Run to recompute.
              </p>
            ) : null}
            <dl data-testid="rate-timing-metrics" className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
              {[
                { label: 'Regular in window', value: String(regular.spikeCountInWindow), unit: 'spikes', note: `r = ${regular.spikeCountInWindow} / ${formatDecimal(runData.windowDurationMs / 1000, 3)} s = ${formatDecimal(regular.rateHz, 2)} Hz` },
                { label: 'Bursty in window', value: String(bursty.spikeCountInWindow), unit: 'spikes', note: `r = ${bursty.spikeCountInWindow} / ${formatDecimal(runData.windowDurationMs / 1000, 3)} s = ${formatDecimal(bursty.rateHz, 2)} Hz` },
                { label: 'Observation window', value: `${formatDecimal(runData.windowStartMs, 1)}–${formatDecimal(runData.windowEndMs, 1)}`, unit: 'ms', note: `T = ${formatDecimal(runData.windowDurationMs, 1)} ms · half-open [start, end)` },
                { label: 'Whole-window rates', value: `${formatDecimal(regular.rateTotalHz, 1)} / ${formatDecimal(bursty.rateTotalHz, 1)}`, unit: 'Hz', note: 'Both trains: 8 spikes over 400 ms' },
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

            <div className="grid gap-0 border-t border-line md:grid-cols-2">
              <div className="border-b border-line px-4 py-4 sm:px-5 md:border-b-0 md:border-r">
                <h4 className="label-mono text-muted">Rate-based representation</h4>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  r = N_spikes / T over the selected window. The two trains are treated as
                  interchangeable whenever their counts agree: the summary numbers alone do not
                  carry the order or spacing of spikes.
                </p>
                <dl className="mt-3 space-y-1.5 font-mono text-xs text-ink-soft">
                  <div className="flex flex-wrap justify-between gap-x-3 border-b border-line/70 py-0.5">
                    <dt className="text-muted">Regular r</dt>
                    <dd>{regular.spikeCountInWindow} / {formatDecimal(runData.windowDurationMs / 1000, 3)} s = {formatDecimal(regular.rateHz, 2)} Hz</dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-3 border-b border-line/70 py-0.5">
                    <dt className="text-muted">Bursty r</dt>
                    <dd>{bursty.spikeCountInWindow} / {formatDecimal(runData.windowDurationMs / 1000, 3)} s = {formatDecimal(bursty.rateHz, 2)} Hz</dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-3 border-b border-line/70 py-0.5">
                    <dt className="text-muted">Rates in window</dt>
                    <dd>{runData.equalRateInWindow ? 'Equal' : 'Different'}</dd>
                  </div>
                </dl>
              </div>
              <div className="px-4 py-4 sm:px-5">
                <h4 className="label-mono text-muted">Timing-based representation</h4>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  S = {'{'}t₁, t₂, …, tₙ{'}'}: the ordered spike times and their intervals. Both trains
                  keep distinct patterns even when their window rates match.
                </p>
                <dl className="mt-3 space-y-1.5 font-mono text-xs text-ink-soft">
                  <div className="border-b border-line/70 py-0.5">
                    <dt className="text-muted">Regular S (ms)</dt>
                    <dd className="break-words">{regular.spikeTimesMs.join(', ')}</dd>
                  </div>
                  <div className="border-b border-line/70 py-0.5">
                    <dt className="text-muted">Bursty S (ms)</dt>
                    <dd className="break-words">{bursty.spikeTimesMs.join(', ')}</dd>
                  </div>
                  <div className="border-b border-line/70 py-0.5">
                    <dt className="text-muted">Intervals (regular / bursty, ms)</dt>
                    <dd className="break-words">
                      {regular.interspikeIntervalsMs.join(', ')} / {bursty.interspikeIntervalsMs.join(', ')}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="border-t border-line px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="label-mono text-muted">Rate estimate under other observation windows</h4>
                <span className="font-mono text-[10.5px] text-muted">same two trains · N / T per window</span>
              </div>
              <div className="mt-2.5 overflow-x-auto rounded-sm border border-line">
                <table data-testid="rate-window-sweep" className="w-full min-w-[560px] border-collapse text-left text-xs">
                  <caption className="sr-only">Reference observation windows with spike counts and firing-rate estimates for the regular and bursty trains</caption>
                  <thead>
                    <tr className="border-b border-line-strong bg-raised">
                      {['Window', 'Length T (ms)', 'Regular N', 'Regular r (Hz)', 'Bursty N', 'Bursty r (Hz)'].map((heading) => (
                        <th key={heading} scope="col" className="label-mono whitespace-nowrap px-3 py-2 text-muted">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {runData.windowSweep.map((entry) => {
                      const selected =
                        Math.abs(entry.startMs - runData.windowStartMs) < 1e-9 &&
                        Math.abs(entry.durationMs - runData.windowDurationMs) < 1e-9;
                      return (
                        <tr key={entry.label} className={selected ? 'bg-orange-wash' : undefined}>
                          <th scope="row" className="whitespace-nowrap px-3 py-2 font-normal text-ink">
                            {entry.label}
                            {selected ? <span className="ml-1.5 text-orange-text">selected</span> : null}
                          </th>
                          <td className="px-3 py-2 font-mono text-ink">{formatDecimal(entry.durationMs, 1)}</td>
                          <td className="px-3 py-2 font-mono text-ink">{entry.regularCount}</td>
                          <td className="px-3 py-2 font-mono text-ink">{formatDecimal(entry.regularRateHz, 2)}</td>
                          <td className="px-3 py-2 font-mono text-ink">{entry.burstyCount}</td>
                          <td className="px-3 py-2 font-mono text-ink">{formatDecimal(entry.burstyRateHz, 2)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-ink-soft">
                {runData.equalRateInWindow
                  ? `Inside ${formatDecimal(runData.windowStartMs, 1)}–${formatDecimal(runData.windowEndMs, 1)} ms both trains have the same count (${regular.spikeCountInWindow}) and the same rate (${formatDecimal(regular.rateHz, 2)} Hz). A rate-only summary cannot tell them apart here, while the ordered spike times still differ.`
                  : `Inside ${formatDecimal(runData.windowStartMs, 1)}–${formatDecimal(runData.windowEndMs, 1)} ms the counts differ (regular ${regular.spikeCountInWindow} vs bursty ${bursty.spikeCountInWindow}), so the windowed rate depends on where the window sits. Over the whole 0–400 ms both have 8 spikes and 20 Hz.`}{' '}
                Firing rate is therefore a property of the chosen observation window, and rate and
                timing are complementary descriptions of the same spike train — not mutually
                exclusive codes.
              </p>
            </div>

            <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted sm:px-5">
              Constructed teaching example with two fixed spike trains, not recorded neural activity.
            </p>
          </div>
          <LabHistoryPanel adapter={rateTimingHistoryAdapter} onReopen={handleReopen} />
        </>
      ) : (
        <>
          <div className="rounded-sm border border-line bg-raised px-5 py-6">
            <h3 className="font-display text-2xl leading-tight text-ink">No window analysis yet</h3>
            <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-ink-soft">
              Select <span className="font-medium text-ink">Run</span> to count spikes inside the
              observation window, compute r = N/T for both trains, and store a reproducibility
              record.
            </p>
          </div>
          <LabHistoryPanel adapter={rateTimingHistoryAdapter} onReopen={handleReopen} />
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
              ['Spike trains', 'Regular: 25, 75, …, 375 ms · Bursty: 20–50 ms and 300–330 ms (8 spikes each)'],
              ['Window', `[${formatDecimal(runData.windowStartMs, 1)}, ${formatDecimal(runData.windowEndMs, 1)}) ms · T ${formatDecimal(runData.windowDurationMs, 1)} ms`],
              ['Stimulus', runData.stimulus.label],
              ['Settings', `dt ${run.record.settings.dt} ms · duration ${run.record.settings.duration} ms · analysis only`],
              ['Seed field', String(run.record.seed)],
              ['Randomness mode', 'Deterministic · constructed spike times'],
              ['Computation', run.reopened ? 'Recomputed from stored record' : `${formatDecimal(run.execution.computeTimeMs, 2)} ms in this browser · batch analysis`],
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
          <h3 className="font-display text-2xl leading-tight text-ink">Rate coding and spike timing</h3>
          <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            <span className="font-medium text-ink">Rate coding</span> summarizes activity by a firing
            rate over a chosen observation window: r = N_spikes / T. <span className="font-medium text-ink">Spike-timing
            coding</span> keeps the individual event times S = {'{'}t₁, t₂, …, tₙ{'}'}, so the order and
            spacing of spikes remain available. In this comparison, two constructed 400 ms spike trains
            contain the same total number of spikes (8, so r = 20 Hz over the whole window) but have
            very different temporal patterns: one is evenly spaced, the other fires in two bursts
            separated by a 250 ms pause. Move the observation window to see that the rate estimate
            itself changes with the window, and that the spike-time sets stay distinct [1, 2].
          </p>
          <div tabIndex={0} role="region" aria-label="Scrollable equations" className="mt-5 overflow-x-auto rounded-sm border border-line bg-paper px-4 py-4 font-mono text-[13px] leading-7 text-ink">
            <p className="whitespace-nowrap">Rate coding: r = N_spikes / T</p>
            <p className="whitespace-nowrap">Spike timing: S = {'{'} t₁, t₂, …, tₙ {'}'}</p>
            <p className="whitespace-nowrap">Regular train: 25, 75, 125, 175, 225, 275, 325, 375 ms</p>
            <p className="whitespace-nowrap">Bursty train: 20, 30, 40, 50, 300, 310, 320, 330 ms</p>
          </div>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-muted">
            Units: spike times and window bounds ms; window length T converted to seconds for r in Hz
            (spikes/s). The window is half-open [start, start + T): a spike exactly at the end is
            excluded. Constructed trains are deterministic; no seed is consumed.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">Reading the figure and table</h3>
          <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            The top bar is the constant stimulus. Spikes inside the shaded observation window are
            highlighted in orange; spikes outside are faint. With the whole 0–400 ms window selected,
            both trains show N = 8 and r = 20 Hz, yet the rasters clearly differ. Select the first
            100 ms window and the regular train still reports 20 Hz while the bursty train reports
            40 Hz (4 spikes in 0.1 s). Select 100–200 ms and the bursty train reports 0 Hz while
            the regular train reports 20 Hz. The table lists the same computed sweep for fixed
            reference windows and highlights the active window when it matches one of them.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">What the comparison does and does not claim</h3>
          <ul className="mt-3 space-y-2.5">
            {[
              'Rate coding and temporal coding are complementary descriptions of real neural activity. Real neurons can carry information in both the number of spikes and their timing; this model does not claim they are mutually exclusive.',
              'A firing rate is always defined relative to an observation window. Changing the window changes N/T, which is why the window is an explicit, stored parameter here.',
              'The example uses two fixed trains with equal total counts. It illustrates the distinction; it is not evidence about how any particular brain area codes information.',
              'The timing representation also includes the interspike intervals (ISIs), which expose the regular 50 ms spacing and the bursty 10 ms / 250 ms pattern.',
            ].map((note) => (
              <li key={note} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {note}
              </li>
            ))}
          </ul>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">Verification and assumptions</h3>
          <ul className="mt-3 space-y-2.5">
            {[
              'Unit tests check half-open window boundary semantics, r = N/T calculations, the equal whole-window counts and rates, window-dependent counts for fixed windows, the reference sweep, interspike intervals, repeatability, and validation of window bounds.',
            ].map((note) => (
              <li key={note} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {note}
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0 lg:col-span-5">
          <div className="rounded-sm border border-orange/40 bg-orange-wash px-4 py-3.5">
            <p className="label-mono text-orange-text">Constructed example</p>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Both spike trains are hand-constructed teaching patterns with 8 spikes each. They are
              not recordings, not the output of a biological model, and not a benchmark of coding
              efficiency.
            </p>
          </div>

          <h3 className="label-mono mt-7 text-muted">Assumptions &amp; limitations</h3>
          <ul className="mt-3 space-y-2.5">
            {rateTimingModel.limitations.map((limitation) => (
              <li key={limitation} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {limitation}
              </li>
            ))}
          </ul>

          <h3 className="label-mono mt-7 text-muted">References</h3>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Sources on spiking-neuron computation, neural coding and oscillations, and theoretical
            neuroscience. Bibliographic details were checked against publisher and DOI records.
          </p>
          <ReferenceList referenceIds={rateTimingModel.references} className="mt-3" />
        </div>
      </div>
    </div>
  );

  const controlsNote = !modelRegistered
    ? 'The rate-versus-timing model is not registered, so runs are disabled.'
    : !validation.valid
      ? 'Fix the highlighted window bounds to enable Run.'
      : isStale
        ? 'Window changed. The displayed analysis is outdated — select Run to recompute.'
        : 'Batch model: one Run counts spikes inside the window and computes both rates atomically. Every Run adds a record to local history.';

  const headerStatus = (
    <>
      <Badge tone="positive" dot>Available · M3</Badge>
      <Badge tone="neutral">Deterministic · constructed trains</Badge>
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
      eyebrow={`NEUROSYNTH · Experiment N-03 · Model ${rateTimingModel.id} v${rateTimingModel.version}`}
      title="Rate Coding vs Spike Timing"
      description="Compare a regular spike train and a bursty spike train that share the same total spike count. Move the observation window to see how the firing-rate estimate r = N/T depends on the window while the ordered spike times remain distinct."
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
        <RateTimingControls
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
