import { useEffect, useMemo, useRef, useState } from 'react';
import { ExperimentWorkspace } from '@/components/scientific/ExperimentWorkspace';
import { ReferenceList } from '@/components/scientific/ReferenceList';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import { InputCurrentPlot, MembranePotentialPlot, SpikeActivityPlot } from '@/components/visualization/LifPlots';
import { APP_VERSION } from '@/config/app';
import {
  createReproducibilityRecord,
  type ReproducibilityRecord,
  type SimulationSettings,
} from '@/engine/core';
import {
  DEFAULT_LIF_PARAMETERS,
  DEFAULT_LIF_SETTINGS,
  LIF_MODEL_ID,
  lifNeuronModel,
  runLifSimulation,
  summarizeLifResult,
  validateLifConfiguration,
  type LifParameters,
  type LifRunSummary,
  type LifSimulationResult,
} from '@/engine/neurons/lif';
import { modelRegistry } from '@/engine/registry';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import {
  useExperimentHistoryStore,
  type HistoryExecution,
  type LifHistoryEntry,
} from '@/stores/experimentHistoryStore';
import {
  LIF_LIMITATIONS,
  LIF_REFERENCE_IDS,
  NUMERICAL_METHOD_NOTES,
  PARAMETER_EFFECTS,
} from './content';
import {
  createLifConfigKey,
  describeProtocol,
  formatDecimal,
  formatMetric,
  formatRecordTime,
} from './format';
import { HistoryPanel } from './HistoryPanel';
import { LifControls } from './LifControls';
import { ReferencePlates } from './ReferencePlates';
import { registerNeurogenesisModels } from './register';

registerNeurogenesisModels();

const EXPERIMENT_ID = 'neurogenesis-n01-lif';
const PLAYBACK_DURATION_MS = 2500;

interface CompletedRun {
  readonly result: LifSimulationResult;
  readonly record: ReproducibilityRecord<LifParameters>;
  readonly summary: LifRunSummary;
  readonly execution: HistoryExecution;
  readonly configKey: string;
  readonly historyId: string | null;
  readonly reopened: boolean;
  readonly reopenedMatchesRecord: boolean | null;
}

type PlaybackState = 'idle' | 'playing' | 'paused' | 'complete';

function spikeCaption(spikeTimes: readonly number[]): string {
  if (spikeTimes.length === 0) {
    return 'No spikes in this window: the membrane potential stayed below threshold.';
  }
  const shown = spikeTimes.slice(0, 18).map((time) => formatDecimal(time, 2));
  const extra = spikeTimes.length - shown.length;
  const noun = spikeTimes.length === 1 ? 'spike' : 'spikes';
  return `${spikeTimes.length} ${noun}. Interpolated crossing times (ms): ${shown.join(', ')}${
    extra > 0 ? ` … and ${extra} more` : ''
  }.`;
}

function summariesMatch(recomputed: LifRunSummary, stored: LifRunSummary): boolean {
  if (recomputed.spikeCount !== stored.spikeCount) return false;
  if (Math.abs(recomputed.firingRateHz - stored.firingRateHz) > 1e-6) return false;
  if (recomputed.spikeTimesMs.length !== stored.spikeTimesMs.length) return false;
  return recomputed.spikeTimesMs.every(
    (time, index) => Math.abs(time - (stored.spikeTimesMs[index] as number)) <= 1e-6,
  );
}

/* ----------------------------------------------------------------- run record */

function RunRecord({ run, isStale }: { run: CompletedRun | null; isStale: boolean }) {
  if (!run) {
    return (
      <div className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
        <p className="text-sm leading-relaxed text-ink-soft">
          No run recorded yet. Each completed run stores a frozen reproducibility record with the
          model ID and version, parameters, initial conditions, timestep, duration, input protocol,
          and execution mode. History is kept in this browser only.
        </p>
      </div>
    );
  }

  const { record, result, execution } = run;
  const parameters = result.data.modelParameters;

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
          [
            'Recorded',
            `${formatRecordTime(record.recordedAt)} · ${record.schemaVersion === 1 ? 'schema v1' : 'unknown schema'}`,
          ],
          ['Input', describeProtocol(parameters)],
          ['Timestep', `${formatDecimal(record.settings.dt, 3)} ms`],
          ['Duration', `${formatDecimal(record.settings.duration, 2)} ms`],
          ['Integration steps', String(execution.stepCount)],
          ['Initial V', `${formatDecimal(result.data.initialVoltageMv, 2)} mV (resting)`],
          ['Final V', `${formatDecimal(result.data.finalVoltageMv, 2)} mV`],
          ['Randomness', 'Deterministic · no random seed used'],
          ['Seed field', '0 (unused; schema requires a number)'],
          [
            'Computation',
            run.reopened
              ? 'Recomputed from stored record'
              : `${formatDecimal(execution.computeTimeMs, 1)} ms in this browser`,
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

/* ------------------------------------------------------------------- workspace */

export function NeurogenesisWorkspace() {
  const [params, setParams] = useState<LifParameters>(() => ({ ...DEFAULT_LIF_PARAMETERS }));
  const [settings, setSettings] = useState<SimulationSettings>(() => ({ ...DEFAULT_LIF_SETTINGS }));
  const [run, setRun] = useState<CompletedRun | null>(null);
  const [playback, setPlayback] = useState<PlaybackState>('idle');
  const [playheadMs, setPlayheadMs] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    'Ready. Configure the neuron and select Run to compute simulated results.'
  );

  const playheadRef = useRef(0);
  const reducedMotion = useReducedMotion();
  const addRun = useExperimentHistoryStore((state) => state.addRun);

  const validation = useMemo(() => validateLifConfiguration(params, settings), [params, settings]);
  const configKey = useMemo(() => createLifConfigKey(params, settings), [params, settings]);

  const registration = modelRegistry.get(LIF_MODEL_ID);
  const modelRegistered =
    registration !== undefined &&
    registration.laboratoryId === 'neurogenesis' &&
    registration.model.version === lifNeuronModel.version;

  const isStale = run !== null && run.configKey !== configKey;
  const canRun = modelRegistered && validation.valid;

  const plotDuration = Number.isFinite(settings.duration) && settings.duration > 0 ? settings.duration : 500;
  const revealMs =
    !isStale && (playback === 'playing' || playback === 'paused') && playheadMs !== null
      ? playheadMs
      : null;

  /* ------------------------------------------------------------- playback */

  useEffect(() => {
    if (!run || playback !== 'playing') return;
    const duration = run.result.data.durationMs;
    if (
      reducedMotion ||
      typeof window === 'undefined' ||
      typeof window.requestAnimationFrame !== 'function'
    ) {
      playheadRef.current = duration;
      setPlayheadMs(null);
      setPlayback('complete');
      return;
    }
    const fraction = duration > 0 ? Math.min(1, Math.max(0, playheadRef.current / duration)) : 0;
    const startWall = performance.now() - fraction * PLAYBACK_DURATION_MS;
    let frame = 0;
    const tick = () => {
      const now = performance.now();
      const nextFraction = Math.min(1, Math.max(0, (now - startWall) / PLAYBACK_DURATION_MS));
      const nextTime = nextFraction * duration;
      playheadRef.current = nextTime;
      setPlayheadMs(nextTime);
      if (nextFraction >= 1) {
        playheadRef.current = duration;
        setPlayheadMs(null);
        setPlayback('complete');
      } else {
        frame = window.requestAnimationFrame(tick);
      }
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [playback, run, reducedMotion]);

  const beginPlayback = () => {
    playheadRef.current = 0;
    if (
      reducedMotion ||
      typeof window === 'undefined' ||
      typeof window.requestAnimationFrame !== 'function'
    ) {
      setPlayheadMs(null);
      setPlayback('complete');
    } else {
      setPlayheadMs(0);
      setPlayback('playing');
    }
  };

  const stopPlayback = () => {
    playheadRef.current = 0;
    setPlayback('idle');
    setPlayheadMs(null);
  };

  /* ------------------------------------------------------------- handlers */

  const handleConfigChange = (message?: string) => {
    stopPlayback();
    if (run) {
      setStatusMessage(
        message ??
          'Configuration changed. The displayed result belongs to the previous configuration and is marked outdated.'
      );
    } else if (message) {
      setStatusMessage(message);
    }
  };

  const handleChangeParam = (key: keyof LifParameters & string, value: number | string) => {
    setParams((previous) => ({ ...previous, [key]: value }) as LifParameters);
    handleConfigChange();
  };

  const handleChangeSetting = (key: 'duration' | 'dt', value: number) => {
    setSettings((previous) => ({ ...previous, [key]: value }));
    handleConfigChange();
  };

  const handleRestoreDefaults = () => {
    setParams({ ...DEFAULT_LIF_PARAMETERS });
    setSettings({ ...DEFAULT_LIF_SETTINGS });
    handleConfigChange(
      run
        ? 'Defaults restored. The displayed result is outdated — select Run to compute again.'
        : 'Defaults restored.'
    );
  };

  const handleRun = () => {
    if (!canRun) return;
    const startedAt = performance.now();
    const result = runLifSimulation(params, settings, { seed: 0 });
    const computeTimeMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const summary = summarizeLifResult(result);
    const record = createReproducibilityRecord<LifParameters>({
      experimentId: EXPERIMENT_ID,
      laboratoryId: 'neurogenesis',
      modelId: lifNeuronModel.id,
      modelVersion: lifNeuronModel.version,
      appVersion: APP_VERSION,
      parameters: params,
      initialConditions: { voltage: params.restingPotential },
      seed: 0,
      randomness: 'deterministic',
      settings,
      results: { completed: result.completed, output: summary },
      references: lifNeuronModel.references,
      limitations: lifNeuronModel.limitations,
    });
    const execution: HistoryExecution = {
      computeTimeMs,
      stepCount: result.data.times.length - 1,
    };
    const historyEntry = addRun({ record, summary, execution });
    setRun({
      result,
      record,
      summary,
      execution,
      configKey: createLifConfigKey(params, settings),
      historyId: historyEntry.id,
      reopened: false,
      reopenedMatchesRecord: null,
    });
    beginPlayback();
    const spikeNoun = result.data.spikeCount === 1 ? 'spike' : 'spikes';
    setStatusMessage(
      `Simulation complete: ${result.data.spikeCount} ${spikeNoun}, mean firing rate ${formatMetric(result.data.firingRateHz, 2)} Hz over ${formatDecimal(result.data.durationMs, 1)} ms.`
    );
  };

  const handlePauseToggle = () => {
    if (!run || isStale) return;
    if (playback === 'playing') {
      setPlayback('paused');
      setStatusMessage(
        `Playback paused at ${formatDecimal(playheadRef.current, 1)} ms. Computed results are unchanged.`
      );
    } else if (playback === 'paused') {
      setPlayback('playing');
      setStatusMessage('Playback resumed. Computed results are unchanged.');
    }
  };

  const handleReset = () => {
    setRun(null);
    stopPlayback();
    setStatusMessage('Simulation reset. Configured parameters are unchanged. Select Run to compute again.');
  };

  const handleReopen = (entry: LifHistoryEntry) => {
    const record = entry.record;
    const nextParams: LifParameters = { ...record.parameters };
    const nextSettings: SimulationSettings = { ...record.settings };
    const storedVoltage = record.initialConditions.voltage;
    const initialVoltage =
      typeof storedVoltage === 'number' && Number.isFinite(storedVoltage)
        ? storedVoltage
        : nextParams.restingPotential;
    const check = validateLifConfiguration(nextParams, nextSettings, initialVoltage);
    if (!check.valid) {
      setStatusMessage('This history entry cannot be reopened because its configuration is no longer valid.');
      return;
    }
    const result = runLifSimulation(nextParams, nextSettings, {
      seed: record.seed,
      initialVoltage,
    });
    const summary = summarizeLifResult(result);
    const matches = summariesMatch(summary, entry.summary);
    setParams(nextParams);
    setSettings(nextSettings);
    setRun({
      result,
      record,
      summary,
      execution: entry.execution,
      configKey: createLifConfigKey(nextParams, nextSettings),
      historyId: entry.id,
      reopened: true,
      reopenedMatchesRecord: matches,
    });
    beginPlayback();
    setStatusMessage(
      matches
        ? `Reopened run from ${formatRecordTime(entry.recordedAt)}: deterministic recomputation matches the stored record.`
        : `Reopened run from ${formatRecordTime(entry.recordedAt)}, but recomputation differs from the stored record. Check the model version.`
    );
  };

  /* ---------------------------------------------------------- visualization */

  const runActive = run !== null;
  const activeParams = run ? run.result.data.modelParameters : params;

  const membraneBadge = !run ? (
    <Badge tone="neutral">No data · run to compute</Badge>
  ) : isStale ? (
    <Badge tone="warning">Outdated</Badge>
  ) : playback === 'playing' ? (
    <Badge tone="info" dot>
      Playback
    </Badge>
  ) : playback === 'paused' ? (
    <Badge tone="info">Playback paused</Badge>
  ) : (
    <Badge tone="info" dot>
      Simulated output
    </Badge>
  );

  const smallPlotBadge = !run ? (
    <Badge tone="neutral">No data</Badge>
  ) : isStale ? (
    <Badge tone="warning">Outdated</Badge>
  ) : (
    <Badge tone="info">Simulated output</Badge>
  );

  const playbackNote =
    !reducedMotion && (playback === 'playing' || playback === 'paused')
      ? ' Playback reveals the computed trace over about 2.5 s; computation has already finished.'
      : '';

  const reopenedNote =
    run?.reopened
      ? run.reopenedMatchesRecord
        ? ' Reopened from history; recomputation matches the stored record.'
        : ' Reopened from history; recomputation differs from the stored record.'
      : '';

  const membraneCaption = !run
    ? 'Axes and parameter markers only — no computed series yet. Marker lines show the current threshold, resting potential, and reset potential.'
    : isStale
      ? `Outdated: this trace was computed with the previous configuration (${describeProtocol(activeParams)}). Select Run to recompute for the current controls.`
      : `Model output of ${lifNeuronModel.id} v${lifNeuronModel.version} · ${describeProtocol(activeParams)}. Spike markers are interpolated threshold crossings; the line joins samples stored at step ends.${playbackNote}${reopenedNote}`;

  const currentCaption = !run
    ? 'Nothing is drawn yet. After a run this plot shows I(t) from the current values consumed by each integration segment.'
    : isStale
      ? 'Outdated input current from the previous configuration.'
      : `${describeProtocol(activeParams)}.`;

  const spikesCaption = !run
    ? 'Threshold crossings appear here after a run. Each spike is a rule-based model event, not an action-potential waveform.'
    : isStale
      ? 'Outdated spike events from the previous configuration.'
      : spikeCaption(run.result.data.spikeTimes);

  const visualization = (
    <div className="space-y-4">
      <FigureFrame
        figureId="Fig. N-01"
        title="Membrane potential V(t)"
        aside={membraneBadge}
        caption={membraneCaption}
      >
        <p className="border-b border-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-muted sm:hidden">
          Scroll sideways for the full plot
        </p>
        <div className={isStale ? 'opacity-70' : undefined}>
          <MembranePotentialPlot
            params={params}
            result={run?.result ?? null}
            durationMs={plotDuration}
            revealMs={revealMs}
          />
        </div>
      </FigureFrame>

      <div className="grid gap-4 sm:grid-cols-2">
        <FigureFrame figureId="Fig. N-02" title="Injected current I(t)" aside={smallPlotBadge} caption={currentCaption}>
          <div className={isStale ? 'opacity-70' : undefined}>
            <InputCurrentPlot
              params={params}
              result={run?.result ?? null}
              durationMs={plotDuration}
              revealMs={revealMs}
            />
          </div>
        </FigureFrame>

        <FigureFrame figureId="Fig. N-03" title="Spike activity" aside={smallPlotBadge} caption={spikesCaption}>
          <div className={isStale ? 'opacity-70' : undefined}>
            <SpikeActivityPlot
              result={run?.result ?? null}
              durationMs={plotDuration}
              revealMs={revealMs}
            />
          </div>
        </FigureFrame>
      </div>
    </div>
  );

  /* --------------------------------------------------------------- results */

  const metrics = run
    ? [
        {
          label: 'Spike count',
          value: String(run.summary.spikeCount),
          unit: run.summary.spikeCount === 1 ? 'spike' : 'spikes',
          note: 'Interpolated threshold crossings in the window',
        },
        {
          label: 'Mean firing rate',
          value: formatMetric(run.summary.firingRateHz, 2),
          unit: 'Hz',
          note: 'f = N / T with T in seconds',
        },
        {
          label: 'Mean ISI',
          value:
            run.summary.meanInterspikeIntervalMs === null
              ? '—'
              : formatMetric(run.summary.meanInterspikeIntervalMs, 2),
          unit: run.summary.meanInterspikeIntervalMs === null ? '' : 'ms',
          note:
            run.summary.meanInterspikeIntervalMs === null
              ? 'Needs at least two spikes; not defined here'
              : `${run.summary.interspikeIntervalsMs.length} inter-spike ${run.summary.interspikeIntervalsMs.length === 1 ? 'interval' : 'intervals'}`,
        },
        {
          label: 'Simulation duration',
          value: formatDecimal(run.result.data.durationMs, 1),
          unit: 'ms',
          note: `${run.result.data.times.length} stored samples`,
        },
      ]
    : [];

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
                  {isStale ? 'Previous run' : 'Simulated results'}
                </h3>
                {isStale ? (
                  <Badge tone="warning">Outdated</Badge>
                ) : (
                  <Badge tone="info" dot>
                    Current configuration
                  </Badge>
                )}
              </div>
              <span className="font-mono text-[11px] text-muted">
                {lifNeuronModel.id} · v{lifNeuronModel.version}
              </span>
            </div>
            {isStale ? (
              <p className="border-b border-line bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning sm:px-5">
                Outdated result: these numbers and plots were computed with the previous
                configuration. Select Run to compute results for the current controls.
              </p>
            ) : null}
            <dl data-testid="lif-metrics" className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
              {metrics.map((metric) => (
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
            <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted sm:px-5">
              Simulated model output, not a recording. Mean firing rate uses the full window.
              Mean ISI is computed from the N − 1 intervals between consecutive spikes and is not
              defined for fewer than two spikes.
            </p>
          </div>
          <HistoryPanel onReopen={handleReopen} />
        </>
      ) : (
        <>
          <div className="rounded-sm border border-line bg-raised px-5 py-6">
            <h3 className="font-display text-2xl leading-tight text-ink">No computed results yet</h3>
            <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-ink-soft">
              Select <span className="font-medium text-ink">Run</span> to simulate the configured
              neuron. The membrane potential, input current, spike times, spike count, mean firing
              rate, mean inter-spike interval, and a reproducibility record will appear here.
              Nothing is computed until you run the model.
            </p>
          </div>
          <HistoryPanel onReopen={handleReopen} />
        </>
      )}
    </div>
  );

  /* ----------------------------------------------------------- explanations */

  const explanation = (
    <div className="rounded-sm border border-line bg-raised">
      <div className="grid grid-cols-1 gap-8 p-5 sm:p-6 lg:grid-cols-12 lg:gap-10">
        <div className="min-w-0 lg:col-span-7">
          <h3 className="font-display text-2xl leading-tight text-ink">How the LIF model works</h3>
          <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            The leaky integrate-and-fire (LIF) neuron is a simplified, phenomenological model of a
            single point neuron. It treats the membrane as a capacitor that leaks toward a resting
            potential while injected current charges it. It is a standard first model of neuronal
            excitability [1, 2], but it is not a full description of an action potential: the
            voltage-gated ion currents described by Hodgkin and Huxley [3] and in cellular
            neuroscience texts [4] are deliberately left out.
          </p>
          <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            The membrane potential V is the voltage across the membrane. The leak conductance
            g_L = 1/R_m pulls V toward the leak reversal potential V_rest, which is the resting
            potential when no current is injected. Membrane resistance R_m sets how much steady
            voltage a given current produces (R_m · I), and the membrane time constant
            τ_m = R_m · C_m sets how quickly V approaches that steady value. When V reaches the
            threshold V_th, the model records a spike, sets V to V_reset, and holds it there for
            the refractory period τ_ref. The shape of the action potential is not simulated: a
            spike is an event at the interpolated threshold crossing. This is why LIF is easy to
            analyze, and why it cannot reproduce the full physiology of a biological neuron.
          </p>
          <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            With a constant current, V relaxes exponentially toward V_∞ = V_rest + R_m · I. If V_∞
            lies above V_th, the neuron keeps firing: each spike restarts the membrane at V_reset
            after the refractory clamp. If V_∞ is at or below V_th, V approaches a subthreshold
            steady state and no spikes occur. Step and pulse protocols change I(t) only at their
            chosen boundaries, so the cell can charge, spike, and decay within one run.
          </p>

          <div tabIndex={0} role="region" aria-label="Scrollable equations" className="mt-5 overflow-x-auto rounded-sm border border-line bg-paper px-4 py-4 font-mono text-[13px] leading-7 text-ink">
            <p className="whitespace-nowrap">
              <span className="text-jade-text">τ_m</span> · dV/dt = −(V −{' '}
              <span className="text-jade-text">V_rest</span>) + <span className="text-jade-text">R_m</span> · I(t)
            </p>
            <p className="whitespace-nowrap">
              <span className="text-jade-text">V_∞</span> = V_rest + R_m · I
            </p>
            <p className="whitespace-nowrap">
              V(t + Δt) = V_∞ + (V(t) − V_∞) · exp(−Δt / <span className="text-jade-text">τ_m</span>)
            </p>
            <p className="whitespace-nowrap text-ink-soft">
              t_cross = −τ_m · ln[(<span className="text-orange-text">V_th</span> − V_∞) / (V(t) − V_∞)],
              only if V_∞ &gt; V_th and V(t) &lt; V_th
            </p>
            <p className="whitespace-nowrap text-ink-soft">
              if V ≥ <span className="text-orange-text">V_th</span>: record spike at t + t_cross, V ←{' '}
              <span className="text-jade-text">V_reset</span>, hold V_reset for{' '}
              <span className="text-jade-text">τ_ref</span>
            </p>
          </div>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-muted">
            Units: V in mV, V_rest / V_th / V_reset in mV, R_m in MΩ, I in nA, τ_m / τ_ref / t in ms.
            MΩ × nA = mV. The defaults are illustrative teaching values, not universal biological constants.
          </p>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">What each parameter changes</h3>
          <dl className="mt-3 divide-y divide-line border-t border-line">
            {PARAMETER_EFFECTS.map((item) => (
              <div key={item.symbol} className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[6.5rem_1fr]">
                <dt>
                  <span className="block font-mono text-[13px] text-jade-text">{item.symbol}</span>
                  <span className="mt-0.5 block text-xs text-muted">{item.name}</span>
                </dt>
                <dd className="text-sm leading-relaxed text-ink-soft">{item.effect}</dd>
              </div>
            ))}
          </dl>

          <h3 className="mt-8 font-display text-2xl leading-tight text-ink">Numerical method</h3>
          <ul className="mt-3 space-y-2.5">
            {NUMERICAL_METHOD_NOTES.map((note) => (
              <li key={note} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {note}
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0 lg:col-span-5">
          <h3 className="label-mono text-muted">Reference plates · static schematics</h3>
          <div className="mt-3">
            <ReferencePlates />
          </div>

          <h3 className="label-mono mt-7 text-muted">Assumptions &amp; limitations</h3>
          <ul className="mt-3 space-y-2.5">
            {LIF_LIMITATIONS.map((limitation) => (
              <li key={limitation} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {limitation}
              </li>
            ))}
          </ul>

          <h3 className="label-mono mt-7 text-muted">References</h3>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Numbered sources support the model equations, the passive membrane description, and the
            contrast with biological action potentials.
          </p>
          <ReferenceList referenceIds={LIF_REFERENCE_IDS} className="mt-3" />
        </div>
      </div>
    </div>
  );

  /* ------------------------------------------------------------ shell wiring */

  const controlsNote = !modelRegistered
    ? 'The LIF model is not registered, so runs are disabled.'
    : !validation.valid
      ? 'Fix the highlighted configuration issues to enable Run.'
      : isStale
        ? 'Controls changed. The displayed result is outdated — select Run to recompute.'
        : playback === 'playing' || playback === 'paused'
          ? 'Playback reveals the computed trace over about 2.5 s; computation is already complete.'
          : reducedMotion && runActive
            ? 'Reduced motion is on: the full computed trace is shown immediately.'
            : 'Deterministic and computed in this browser. Every Run adds a record to local history.';

  const headerStatus = (
    <>
      <Badge tone="positive" dot>
        Available · M1
      </Badge>
      <Badge tone="neutral">Deterministic model</Badge>
      {!run ? (
        <Badge tone="neutral">No results yet</Badge>
      ) : isStale ? (
        <Badge tone="warning">Outdated</Badge>
      ) : playback === 'playing' ? (
        <Badge tone="info" dot>
          Playback
        </Badge>
      ) : playback === 'paused' ? (
        <Badge tone="info">Playback paused</Badge>
      ) : (
        <Badge tone="info" dot>
          Simulated output
        </Badge>
      )}
    </>
  );

  return (
    <ExperimentWorkspace
      eyebrow={`NEUROGENESIS · Experiment N-01 · Model ${lifNeuronModel.id} v${lifNeuronModel.version}`}
      title="Leaky Integrate-and-Fire Neuron"
      description="Drive a single point neuron with constant, step, or pulse current. The model integrates the passive membrane exactly between events, records interpolated threshold crossings, holds a refractory clamp, and reports its parameters, limits, and reproducibility record with every run. This is simulated model output, not a recording from a biological neuron."
      status={headerStatus}
      controls={
        <>
          <Button variant="primary" size="sm" onClick={handleRun} disabled={!canRun}>
            <Icon name="play" className="h-4 w-4" />
            Run
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={handlePauseToggle}
            disabled={!run || isStale || (playback !== 'playing' && playback !== 'paused')}
          >
            <Icon name={playback === 'paused' ? 'play' : 'pause'} className="h-4 w-4" />
            {playback === 'paused' ? 'Resume' : 'Pause'}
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
        <LifControls
          params={params}
          settings={settings}
          validation={validation}
          onChangeParam={handleChangeParam}
          onChangeSetting={handleChangeSetting}
          onRestoreDefaults={handleRestoreDefaults}
        />
      }
      results={results}
      sidePanel={<RunRecord run={run} isStale={isStale} />}
      sidePanelTitle="Run record"
      explanation={explanation}
    />
  );
}
