import type { SimulationSettings, ValidationResult } from '@/engine/core';
import type { ChartSeries } from '@/experiments/types';
import {
  ARTIFICIAL_MODEL_ID,
  ARTIFICIAL_MODEL_NAME,
  ARTIFICIAL_MODEL_VERSION,
  DEFAULT_ARTIFICIAL_PARAMETERS,
  artificialSettingsFor,
  runArtificialSimulation,
  summarizeArtificialResult,
  validateArtificialConfiguration,
  type ArtificialActivation,
  type ArtificialNetworkParameters,
} from '@/engine/learning/artificial';
import {
  DDM_MODEL_ID,
  DDM_MODEL_NAME,
  DDM_MODEL_VERSION,
  DEFAULT_DDM_PARAMETERS,
  runDdmSimulation,
  summarizeDdmResult,
  validateDdmConfiguration,
  type DdmParameters,
} from '@/engine/cognition/ddm';
import {
  BASAL_GANGLIA_MODEL_ID,
  BASAL_GANGLIA_MODEL_NAME,
  BASAL_GANGLIA_MODEL_VERSION,
  DEFAULT_BASAL_GANGLIA_PARAMETERS,
  DEFAULT_BASAL_GANGLIA_SETTINGS,
  runBasalGangliaSimulation,
  summarizeBasalGangliaResult,
  validateBasalGangliaConfiguration,
  type BasalGangliaParameters,
} from '@/engine/networks/basal-ganglia';
import {
  DEFAULT_HOPFIELD_PARAMETERS,
  DEFAULT_HOPFIELD_SETTINGS,
  HOPFIELD_MODEL_ID,
  HOPFIELD_MODEL_NAME,
  HOPFIELD_MODEL_VERSION,
  defaultHopfieldPatterns,
  encodeHopfieldPatterns,
  runHopfieldSimulation,
  summarizeHopfieldResult,
  validateHopfieldConfiguration,
  type HopfieldParameters,
  type HopfieldUpdateMode,
} from '@/engine/networks/hopfield';
import {
  DEFAULT_LIF_PARAMETERS,
  DEFAULT_LIF_SETTINGS,
  LIF_MODEL_ID,
  LIF_MODEL_NAME,
  LIF_MODEL_VERSION,
  runLifSimulation,
  summarizeLifResult,
  validateLifConfiguration,
  type LifParameters,
} from '@/engine/neurons/lif';
import {
  DEFAULT_WAVES_PARAMETERS,
  WAVES_MODEL_ID,
  WAVES_MODEL_NAME,
  WAVES_MODEL_VERSION,
  runWavesSimulation,
  summarizeWavesResult,
  validateWavesConfiguration,
  wavesSettingsFor,
  type WavesFilterMode,
  type WavesParameters,
} from '@/engine/signals/waves';
import {
  DEFAULT_NEUROCHEM_PARAMETERS,
  DEFAULT_NEUROCHEM_SETTINGS,
  NEUROCHEM_MODEL_ID,
  NEUROCHEM_MODEL_NAME,
  NEUROCHEM_MODEL_VERSION,
  runNeurochemSimulation,
  summarizeNeurochemResult,
  validateNeurochemConfiguration,
  type NeurochemParameters,
} from '@/engine/synapses/neurochem';
import {
  DEFAULT_STDP_PARAMETERS,
  DEFAULT_STDP_SETTINGS,
  STDP_MODEL_ID,
  STDP_MODEL_NAME,
  STDP_MODEL_VERSION,
  runStdpSimulation,
  summarizeStdpResult,
  validateStdpConfiguration,
  type StdpParameters,
} from '@/engine/synapses/stdp';
import { formatDecimal, formatSigned } from '@/utils/format';
import type {
  ChallengeConfig,
  ChallengeCriterion,
  ChallengeEvaluation,
  ChallengeId,
  ChallengeMetric,
  ChallengeRunOutcome,
} from './types';

/* ------------------------------------------------------------------ helpers */

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function stringValue(config: ChallengeConfig, key: string): string {
  const value = config[key];
  return typeof value === 'string' ? value : String(value);
}

function sampleIndices(length: number, maxPoints = 240): number[] {
  if (!Number.isInteger(length) || length <= 0) return [];
  if (length <= maxPoints) return Array.from({ length }, (_, index) => index);
  if (maxPoints <= 1) return [0];
  const indices: number[] = [];
  for (let index = 0; index < maxPoints; index += 1) {
    indices.push(Math.round((index * (length - 1)) / (maxPoints - 1)));
  }
  return [...new Set(indices)];
}

function pairedSeries(
  label: string,
  xLabel: string,
  yLabel: string,
  xs: readonly number[],
  ys: readonly number[],
  note?: string,
): ChartSeries {
  const indices = sampleIndices(Math.min(xs.length, ys.length));
  return {
    label,
    xLabel,
    yLabel,
    note,
    points: indices.map((index) => ({ x: xs[index] as number, y: ys[index] as number })),
  };
}

function metric(label: string, value: string): ChallengeMetric {
  return { label, value };
}

function criterion(label: string, actual: string, met: boolean): ChallengeCriterion {
  return { label, actual, met };
}

function percent(value: number, digits = 1): string {
  return `${formatDecimal(value * 100, digits)}%`;
}

function evaluation(
  passed: boolean,
  criteria: readonly ChallengeCriterion[],
  passedHeadline: string,
  failedHeadline: string,
  explanation: string,
  guidance: readonly string[],
): ChallengeEvaluation {
  return {
    passed,
    headline: passed ? passedHeadline : failedHeadline,
    explanation,
    guidance,
    criteria,
  };
}

interface OutcomeParts {
  readonly challengeId: ChallengeId;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly modelName: string;
  readonly laboratoryId: string;
  readonly config: ChallengeConfig;
  readonly startMs: number;
  readonly metrics: readonly ChallengeMetric[];
  readonly series: readonly ChartSeries[];
  readonly evaluation: ChallengeEvaluation;
}

function outcome(parts: OutcomeParts): ChallengeRunOutcome {
  return {
    challengeId: parts.challengeId,
    modelId: parts.modelId,
    modelVersion: parts.modelVersion,
    modelName: parts.modelName,
    laboratoryId: parts.laboratoryId,
    config: { ...parts.config },
    ranAt: new Date().toISOString(),
    computationMs: Math.round((nowMs() - parts.startMs) * 100) / 100,
    metrics: parts.metrics,
    series: parts.series,
    evaluation: parts.evaluation,
  };
}

function configNumberBase(config: ChallengeConfig): Record<string, number> {
  const result: Record<string, number> = {};
  for (const key of Object.keys(config)) {
    const value = config[key];
    if (typeof value === 'number') result[key] = value;
    else if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
      result[key] = Number(value);
    }
  }
  return result;
}

/* ------------------------------------------------ 1 · Make the Neuron Fire */

function lifChallengeParams(config: ChallengeConfig): LifParameters {
  const values = configNumberBase(config);
  return {
    ...DEFAULT_LIF_PARAMETERS,
    inputProtocol: 'constant',
    currentAmplitude: values.currentAmplitude ?? Number.NaN,
    membraneResistance: values.membraneResistance ?? Number.NaN,
    membraneTimeConstant: values.membraneTimeConstant ?? Number.NaN,
    baselineCurrent: 0,
  };
}

export function validateLifChallengeConfig(config: ChallengeConfig): ValidationResult {
  const params = lifChallengeParams(config);
  return validateLifConfiguration(params, { ...DEFAULT_LIF_SETTINGS }, params.restingPotential);
}

/** Explicit objective function for the LIF challenge, based on actual spikes. */
export function evaluateLifChallenge(params: LifParameters): ChallengeEvaluation {
  const result = runLifSimulation(
    params,
    { ...DEFAULT_LIF_SETTINGS, dt: 0.1, duration: 500, unit: 'ms' },
    { seed: 0, initialVoltage: params.restingPotential },
  );
  const summary = summarizeLifResult(result);
  const spikes = summary.spikeCount;
  const criteria = [
    criterion('Record at least 3 spikes in the 500 ms window', `${spikes} ${spikes === 1 ? 'spike' : 'spikes'}`, spikes >= 3),
  ];
  const vInfinity = params.restingPotential + params.membraneResistance * params.currentAmplitude;
  const passed = spikes >= 3;
  const explanation = passed
    ? `With constant current I = ${formatDecimal(params.currentAmplitude, 2)} nA, R = ${formatDecimal(params.membraneResistance, 1)} MΩ, and τ_m = ${formatDecimal(params.membraneTimeConstant, 1)} ms, the LIF engine recorded ${spikes} spikes (${formatDecimal(summary.firingRateHz, 2)} Hz). The objective of at least 3 spikes is met.`
    : `With constant current I = ${formatDecimal(params.currentAmplitude, 2)} nA, R = ${formatDecimal(params.membraneResistance, 1)} MΩ, and τ_m = ${formatDecimal(params.membraneTimeConstant, 1)} ms, the LIF engine recorded ${spikes} ${spikes === 1 ? 'spike' : 'spikes'}. The steady-state voltage for a constant current would be V_∞ = V_rest + R·I = ${formatDecimal(vInfinity, 2)} mV; reaching threshold ${formatDecimal(params.threshold, 1)} mV is what allows repeat firing.`;
  const guidance = passed
    ? [
        'The objective is met. You can still change one parameter at a time to see how drive, input resistance, and the time constant change the spike count.',
        'This deterministic point neuron treats each threshold crossing as a spike; it does not simulate an action-potential waveform.',
      ]
    : [
        `Increase the constant current amplitude or membrane resistance so V_∞ = V_rest + R·I rises clearly above threshold (${formatDecimal(params.threshold, 1)} mV). At R = ${formatDecimal(params.membraneResistance, 1)} MΩ, the threshold condition is I > ${formatDecimal((params.threshold - params.restingPotential) / params.membraneResistance, 3)} nA.`,
        'A smaller membrane time constant makes the voltage approach V_∞ faster, so the same drive produces crossings sooner; it does not change the threshold condition itself.',
      ];
  return evaluation(
    passed,
    criteria,
    'The neuron fires',
    'The neuron stayed below the firing target',
    explanation,
    guidance,
  );
}

export function executeLifChallenge(config: ChallengeConfig): ChallengeRunOutcome {
  const startMs = nowMs();
  const params = lifChallengeParams(config);
  const settings: SimulationSettings = { ...DEFAULT_LIF_SETTINGS, dt: 0.1, duration: 500, unit: 'ms' };
  const result = runLifSimulation(params, settings, { seed: 0, initialVoltage: params.restingPotential });
  const summary = summarizeLifResult(result);
  const data = result.data;
  const series = [
    pairedSeries('Membrane potential', 'Time (ms)', 'V (mV)', data.times, data.voltages, 'Actual LIF samples, evenly downsampled for display.'),
  ];
  const metrics = [
    metric('Spike count', String(summary.spikeCount)),
    metric('Mean firing rate', `${formatDecimal(summary.firingRateHz, 3)} Hz`),
    metric('Final membrane potential', `${formatDecimal(summary.finalVoltageMv, 2)} mV`),
    metric('Steady-state drive V_∞', `${formatDecimal(params.restingPotential + params.membraneResistance * params.currentAmplitude, 2)} mV`),
  ];
  return outcome({
    challengeId: 'make-neuron-fire',
    modelId: LIF_MODEL_ID,
    modelVersion: LIF_MODEL_VERSION,
    modelName: LIF_MODEL_NAME,
    laboratoryId: 'neurogenesis',
    config,
    startMs,
    metrics,
    series,
    evaluation: evaluateLifChallenge(params),
  });
}

/* --------------------------------------------- 2 · Discover the STDP Window */

function stdpChallengeParams(config: ChallengeConfig): StdpParameters {
  const values = configNumberBase(config);
  return {
    ...DEFAULT_STDP_PARAMETERS,
    preTrainMs: [...DEFAULT_STDP_PARAMETERS.preTrainMs],
    postTrainMs: [...DEFAULT_STDP_PARAMETERS.postTrainMs],
    preSpikeMs: values.preSpikeMs ?? Number.NaN,
    postSpikeMs: values.postSpikeMs ?? Number.NaN,
    aPlus: values.aPlus ?? Number.NaN,
    aMinus: values.aMinus ?? Number.NaN,
  };
}

export function validateStdpChallengeConfig(config: ChallengeConfig): ValidationResult {
  return validateStdpConfiguration(stdpChallengeParams(config), { ...DEFAULT_STDP_SETTINGS });
}

/** Explicit objective function for the STDP challenge, based on the actual protocol run. */
export function evaluateStdpChallenge(params: StdpParameters): ChallengeEvaluation {
  const result = runStdpSimulation(params, { ...DEFAULT_STDP_SETTINGS }, { seed: 0 });
  const summary = summarizeStdpResult(result);
  const preBeforePost = summary.classification === 'potentiation' && summary.deltaTMs >= 5 && summary.deltaTMs <= 25;
  const bothBranches = summary.potentiationPairs >= 1 && summary.depressionPairs >= 1;
  const criteria = [
    criterion(
      'Choose pre-before-post timing with a 5–25 ms lead',
      `Δt = ${formatSigned(summary.deltaTMs, 2)} ms (${summary.classification})`,
      preBeforePost,
    ),
    criterion('Produce a positive single-pair weight change', formatSigned(summary.pairDeltaWeight, 5), summary.pairDeltaWeight > 0),
    criterion(
      'Keep both potentiation and depression pairs in the all-to-all protocol',
      `${summary.potentiationPairs} potentiation · ${summary.depressionPairs} depression`,
      bothBranches,
    ),
  ];
  const passed = criteria.every((item) => item.met);
  const explanation = `The STDP engine evaluated Δt = t_post − t_pre = ${formatSigned(summary.deltaTMs, 2)} ms and classified the single pair as ${summary.classification} with raw weight change ${formatSigned(summary.pairDeltaWeight, 5)}. The fixed all-to-all spike trains produced ${summary.pairCount} pairs: ${summary.potentiationPairs} potentiating, ${summary.depressionPairs} depressing, and ${summary.zeroPairs} with zero timing difference.`;
  const guidance = passed
    ? [
        'The objective is met. Notice that the single-pair classification follows the sign of Δt, while the multi-pair protocol contains both regimes because its spike trains interleave pre and post events.',
        'Amplitudes A+ and A− scale the branches; clipping to [w_min, w_max] means observed protocol changes need not equal the sum of raw pair changes.',
      ]
    : [
        'With Δt = t_post − t_pre, pre-before-post (positive Δt) uses the potentiation branch +A+·exp(−Δt/τ+). Try setting the presynaptic spike about 10 ms before the postsynaptic spike, for example pre = 20 ms and post = 30 ms.',
        'Keep the fixed all-to-all spike trains: they include pairs with both signs, so the protocol still tests potentiation and depression together.',
      ];
  return evaluation(
    passed,
    criteria,
    'STDP window discovered',
    'The STDP timing target is not met yet',
    explanation,
    guidance,
  );
}

export function executeStdpChallenge(config: ChallengeConfig): ChallengeRunOutcome {
  const startMs = nowMs();
  const params = stdpChallengeParams(config);
  const settings: SimulationSettings = { ...DEFAULT_STDP_SETTINGS };
  const result = runStdpSimulation(params, settings, { seed: 0 });
  const summary = summarizeStdpResult(result);
  const data = result.data;
  const series = [
    pairedSeries(
      'Protocol weight trace',
      'Time (ms)',
      'Weight',
      data.weightTraceTimesMs,
      data.weightTraceWeights,
      'Weight after each protocol timestep; pair updates are applied at the later spike time.',
    ),
  ];
  const metrics = [
    metric('Single-pair Δt', `${formatSigned(summary.deltaTMs, 2)} ms`),
    metric('Single-pair classification', summary.classification),
    metric('Raw single-pair Δw', formatSigned(summary.pairDeltaWeight, 5)),
    metric('Potentiation / depression / zero pairs', `${summary.potentiationPairs} / ${summary.depressionPairs} / ${summary.zeroPairs}`),
    metric('Clipped pairs', String(summary.clippedPairs)),
    metric('Protocol weight', `${formatDecimal(summary.protocolWeightBefore, 4)} → ${formatDecimal(summary.protocolWeightAfter, 4)}`),
  ];
  return outcome({
    challengeId: 'discover-stdp-window',
    modelId: STDP_MODEL_ID,
    modelVersion: STDP_MODEL_VERSION,
    modelName: STDP_MODEL_NAME,
    laboratoryId: 'memora',
    config,
    startMs,
    metrics,
    series,
    evaluation: evaluateStdpChallenge(params),
  });
}

/* ---------------------------------------------------- 3 · Recover the Memory */

function hopfieldChallengeParams(config: ChallengeConfig): HopfieldParameters {
  const values = configNumberBase(config);
  const updateMode = stringValue(config, 'updateMode') as HopfieldUpdateMode;
  const patterns = defaultHopfieldPatterns(10);
  return {
    ...DEFAULT_HOPFIELD_PARAMETERS,
    gridSize: 10,
    patternsEncoded: encodeHopfieldPatterns(patterns),
    targetIndex: 0,
    noiseProbability: values.noiseProbability ?? Number.NaN,
    seed: values.seed ?? Number.NaN,
    initMode: 'cue',
    updateMode,
  };
}

export function validateHopfieldChallengeConfig(config: ChallengeConfig): ValidationResult {
  const params = hopfieldChallengeParams(config);
  const iterationLimit = configNumberBase(config).iterationLimit ?? Number.NaN;
  return validateHopfieldConfiguration(params, {
    ...DEFAULT_HOPFIELD_SETTINGS,
    duration: iterationLimit,
  });
}

/** Explicit objective function for the memory challenge, based on actual retrieval. */
export function evaluateHopfieldChallenge(params: HopfieldParameters, iterationLimit: number): ChallengeEvaluation {
  const settings: SimulationSettings = { ...DEFAULT_HOPFIELD_SETTINGS, duration: iterationLimit };
  const result = runHopfieldSimulation(params, settings, { seed: 0 });
  const summary = summarizeHopfieldResult(result);
  const corrupted = summary.cueBitErrors > 0;
  const criteria = [
    criterion('Start from a cue with at least one corrupted bit', `${summary.cueBitErrors} bit ${summary.cueBitErrors === 1 ? 'error' : 'errors'}`, corrupted),
    criterion('Retrieve the stored pattern exactly', `${summary.bitErrorsAfter} bit errors after retrieval`, summary.exactRecall),
    criterion('Reach a converged state within the iteration limit', `${summary.iterations} of ${summary.iterationLimit} iterations`, summary.converged),
  ];
  const passed = criteria.every((item) => item.met);
  const explanation = `With flip probability ${formatDecimal(summary.noiseProbability, 2)} and seed ${summary.seedUsed ?? 'unused'}, the cue differed from the stored target in ${summary.cueBitErrors} of ${summary.neuronCount} bits. After ${summary.iterations} ${summary.updateMode} iterations, retrieval differed in ${summary.bitErrorsAfter} bits (accuracy ${percent(summary.retrievalAccuracy)}); converged: ${summary.converged ? 'yes' : 'no'}, exact recall: ${summary.exactRecall ? 'yes' : 'no'}.`;
  const guidance = passed
    ? [
        'The objective is met. The cue was actually corrupted and retrieval still matched the target bit for bit.',
        'Converging to some pattern is not the same as exact recall; check bit errors after retrieval, not only the convergence flag.',
      ]
    : [
        'Lower the cue flip probability so fewer bits are corrupted, and use asynchronous update mode: single-neuron updates are guaranteed not to increase the Hopfield energy at a flip.',
        'Increase the iteration limit if retrieval has not settled. Changing the seed changes which cue bits are flipped, so a different corruption pattern can change the outcome. A zero flip probability gives zero cue errors and cannot satisfy the corruption requirement.',
      ];
  return evaluation(
    passed,
    criteria,
    'Memory recovered',
    'The stored pattern was not recovered exactly',
    explanation,
    guidance,
  );
}

export function executeHopfieldChallenge(config: ChallengeConfig): ChallengeRunOutcome {
  const startMs = nowMs();
  const params = hopfieldChallengeParams(config);
  const iterationLimit = configNumberBase(config).iterationLimit ?? Number.NaN;
  const settings: SimulationSettings = { ...DEFAULT_HOPFIELD_SETTINGS, duration: iterationLimit };
  const result = runHopfieldSimulation(params, settings, { seed: 0 });
  const summary = summarizeHopfieldResult(result);
  const data = result.data;
  const energy = data.energyTrace;
  const series = [
    {
      label: 'Energy by retrieval iteration',
      xLabel: 'Iteration',
      yLabel: 'Energy',
      note: 'Actual energy samples from the Hopfield engine (iteration 0 is the initial cue).',
      points: energy.map((y, index) => ({ x: index, y })),
    },
  ];
  const metrics = [
    metric('Cue bit errors', String(summary.cueBitErrors)),
    metric('Bit errors after retrieval', String(summary.bitErrorsAfter)),
    metric('Retrieval accuracy', percent(summary.retrievalAccuracy)),
    metric('Exact recall', summary.exactRecall ? 'Yes' : 'No'),
    metric('Converged', summary.converged ? 'Yes' : 'No'),
    metric('Iterations', `${summary.iterations} / ${summary.iterationLimit}`),
    metric('Final energy', formatDecimal(summary.energyFinal, 5)),
  ];
  return outcome({
    challengeId: 'recover-memory',
    modelId: HOPFIELD_MODEL_ID,
    modelVersion: HOPFIELD_MODEL_VERSION,
    modelName: HOPFIELD_MODEL_NAME,
    laboratoryId: 'memora',
    config,
    startMs,
    metrics,
    series,
    evaluation: evaluateHopfieldChallenge(params, iterationLimit),
  });
}

/* ----------------------------------------------------- 4 · Decode the Decision */

function ddmChallengeParams(config: ChallengeConfig): DdmParameters {
  const values = configNumberBase(config);
  return {
    ...DEFAULT_DDM_PARAMETERS,
    driftRate: values.driftRate ?? Number.NaN,
    boundarySeparation: values.boundarySeparation ?? Number.NaN,
    noiseSigma: values.noiseSigma ?? Number.NaN,
    trialCount: 200,
    seed: 42,
  };
}

const DDM_CHALLENGE_SETTINGS: SimulationSettings = { dt: 1, duration: 2000, unit: 'ms' };

export function validateDdmChallengeConfig(config: ChallengeConfig): ValidationResult {
  return validateDdmConfiguration(ddmChallengeParams(config), { ...DDM_CHALLENGE_SETTINGS });
}

/** Explicit objective function for the DDM challenge, based on actual simulated trials. */
export function evaluateDdmChallenge(params: DdmParameters): ChallengeEvaluation {
  const result = runDdmSimulation(params, DDM_CHALLENGE_SETTINGS);
  const summary = summarizeDdmResult(result);
  const criteria = [
    criterion('Choose the upper boundary on at least 65% of trials', percent(summary.upperProportion), summary.upperProportion >= 0.65),
    criterion('Time out on at most 15% of trials', percent(summary.timeoutProportion), summary.timeoutProportion <= 0.15),
    criterion('Complete at least 170 of 200 trials', `${summary.completedCount} completed`, summary.completedCount >= 170),
  ];
  const passed = criteria.every((item) => item.met);
  const meanDecision =
    summary.meanDecisionTimeMs === null ? 'not defined (no completed trials)' : `${formatDecimal(summary.meanDecisionTimeMs, 1)} ms`;
  const explanation = `Across ${summary.trialCount} seeded simulated trials the DDM produced ${summary.upperCount} upper choices, ${summary.lowerCount} lower choices, and ${summary.timeoutCount} timeouts. Upper proportion: ${percent(summary.upperProportion)}; timeout proportion: ${percent(summary.timeoutProportion)}; mean decision time over completed trials: ${meanDecision}. Timeouts are counted as timeouts and are excluded from decision-time statistics.`;
  const guidance = passed
    ? [
        'The objective is met. Upper choices dominate and most trials reached a boundary before the 2000 ms limit.',
        'Try changing one of drift, boundary separation, or noise to see how choice proportions and decision times trade off.',
      ]
    : [
        'A positive drift rate pushes evidence toward the upper boundary. Try a positive drift such as +2 ev/s.',
        'Wider boundaries and larger noise produce more timeouts within the fixed 2000 ms limit. Reducing boundary separation or noise can raise the completed count while positive drift keeps upper choices above 65%.',
        'Change one parameter at a time. With a fixed seed the trial sequence is reproducible on this runtime, but a single run is not a statistical estimate of a person.',
      ];
  return evaluation(
    passed,
    criteria,
    'Decision decoded',
    'The decision target is not met yet',
    explanation,
    guidance,
  );
}

export function executeDdmChallenge(config: ChallengeConfig): ChallengeRunOutcome {
  const startMs = nowMs();
  const params = ddmChallengeParams(config);
  const result = runDdmSimulation(params, { ...DDM_CHALLENGE_SETTINGS });
  const summary = summarizeDdmResult(result);
  const trajectory = result.data.firstTrialTrajectory;
  const series = [
    pairedSeries(
      'First simulated trial · evidence trajectory',
      'Time (ms)',
      'Evidence',
      trajectory.timesMs,
      trajectory.evidence,
      'Actual first trial only; the objective is evaluated over all 200 simulated trials.',
    ),
  ];
  const metrics = [
    metric('Upper choices', `${summary.upperCount} · ${percent(summary.upperProportion)}`),
    metric('Lower choices', `${summary.lowerCount} · ${percent(summary.lowerProportion)}`),
    metric('Timeouts', `${summary.timeoutCount} · ${percent(summary.timeoutProportion)}`),
    metric('Completed trials', `${summary.completedCount} / ${summary.trialCount}`),
    metric('Mean decision time', summary.meanDecisionTimeMs === null ? '—' : `${formatDecimal(summary.meanDecisionTimeMs, 1)} ms`),
    metric('Mean reaction time', summary.meanReactionTimeMs === null ? '—' : `${formatDecimal(summary.meanReactionTimeMs, 1)} ms`),
  ];
  return outcome({
    challengeId: 'decode-decision',
    modelId: DDM_MODEL_ID,
    modelVersion: DDM_MODEL_VERSION,
    modelName: DDM_MODEL_NAME,
    laboratoryId: 'cognition',
    config,
    startMs,
    metrics,
    series,
    evaluation: evaluateDdmChallenge(params),
  });
}

/* ---------------------------------------------- 5 · Restore Circuit Balance */

function basalGangliaChallengeParams(config: ChallengeConfig): BasalGangliaParameters {
  const values = configNumberBase(config);
  return {
    ...DEFAULT_BASAL_GANGLIA_PARAMETERS,
    corticalInput: 1,
    directPathwayGain: values.directPathwayGain ?? Number.NaN,
    indirectPathwayGain: values.indirectPathwayGain ?? Number.NaN,
    subthalamicDrive: values.subthalamicDrive ?? Number.NaN,
    dopamineModulation: values.dopamineModulation ?? Number.NaN,
  };
}

export function validateBasalGangliaChallengeConfig(config: ChallengeConfig): ValidationResult {
  return validateBasalGangliaConfiguration(basalGangliaChallengeParams(config), { ...DEFAULT_BASAL_GANGLIA_SETTINGS });
}

/** Explicit objective function for the circuit-balance challenge, based on actual activities. */
export function evaluateBasalGangliaChallenge(params: BasalGangliaParameters): ChallengeEvaluation {
  const result = runBasalGangliaSimulation(params, { ...DEFAULT_BASAL_GANGLIA_SETTINGS });
  const summary = summarizeBasalGangliaResult(result);
  // Display order: cortex, direct, indirect, GPe, STN, GPi/SNr (output), thalamus.
  const output = summary.finalActivities[5] as number;
  const thalamus = summary.finalActivities[6] as number;
  const criteria = [
    criterion('Raise final GPi/SNr output above 0.90 a.u.', `${formatDecimal(output, 3)} a.u.`, output >= 0.9),
    criterion('Keep final thalamus activity at or below 0.30 a.u.', `${formatDecimal(thalamus, 3)} a.u.`, thalamus <= 0.3),
  ];
  const passed = criteria.every((item) => item.met);
  const explanation = `At the end of the 1000 ms run, final GPi/SNr output was ${formatDecimal(output, 3)} a.u. and thalamus activity was ${formatDecimal(thalamus, 3)} a.u. (cortex ${formatDecimal(summary.finalActivities[0] ?? 0, 3)}, direct ${formatDecimal(summary.finalActivities[1] ?? 0, 3)}, indirect ${formatDecimal(summary.finalActivities[2] ?? 0, 3)} a.u.). This is a target inside the reduced educational circuit, not a clinical target.`;
  const guidance = passed
    ? [
        'The objective is met. GPi/SNr output is strong enough and thalamus activity is low enough in this reduced circuit.',
        'This circuit is not a model of Parkinson’s disease or any patient. The target is an arbitrary learning goal, not a treatment recommendation.',
      ]
    : [
        'Lower effective dopamine modulation d toward 0.35: direct-pathway cortical drive is multiplied by d (weaker), while indirect-pathway drive is multiplied by 1.5 − 0.5·d (stronger). In this model that raises GPi/SNr output and lowers thalamus activity.',
        'Increasing direct-pathway gain or reducing indirect-pathway gain pushes the circuit the other way. Adjust one control at a time and inspect the final population values.',
        'This is an educational rate circuit with rectified activation and illustrative weights; it cannot show spiking, oscillations, or clinical effects.',
      ];
  return evaluation(
    passed,
    criteria,
    'Circuit balance restored',
    'The circuit target is not met yet',
    explanation,
    guidance,
  );
}

export function executeBasalGangliaChallenge(config: ChallengeConfig): ChallengeRunOutcome {
  const startMs = nowMs();
  const params = basalGangliaChallengeParams(config);
  const result = runBasalGangliaSimulation(params, { ...DEFAULT_BASAL_GANGLIA_SETTINGS });
  const summary = summarizeBasalGangliaResult(result);
  const data = result.data;
  const times = data.timesMs;
  const series = [
    pairedSeries('GPi/SNr output activity', 'Time (ms)', 'Activity (a.u.)', times, data.activities.output, 'Actual final timestep is the value used by the objective.'),
    pairedSeries('Thalamus activity', 'Time (ms)', 'Activity (a.u.)', times, data.activities.thalamus, 'Actual final timestep is the value used by the objective.'),
  ];
  const metrics = [
    metric('Final GPi/SNr output', `${formatDecimal(summary.finalActivities[5] ?? Number.NaN, 3)} a.u.`),
    metric('Final thalamus', `${formatDecimal(summary.finalActivities[6] ?? Number.NaN, 3)} a.u.`),
    metric('Final cortex', `${formatDecimal(summary.finalActivities[0] ?? Number.NaN, 3)} a.u.`),
    metric('Final direct striatum', `${formatDecimal(summary.finalActivities[1] ?? Number.NaN, 3)} a.u.`),
    metric('Final indirect striatum', `${formatDecimal(summary.finalActivities[2] ?? Number.NaN, 3)} a.u.`),
    metric('Final GPe / STN', `${formatDecimal(summary.finalActivities[3] ?? Number.NaN, 3)} / ${formatDecimal(summary.finalActivities[4] ?? Number.NaN, 3)} a.u.`),
    metric('Effective dopamine modulation', formatDecimal(params.dopamineModulation, 2)),
  ];
  return outcome({
    challengeId: 'restore-circuit-balance',
    modelId: BASAL_GANGLIA_MODEL_ID,
    modelVersion: BASAL_GANGLIA_MODEL_VERSION,
    modelName: BASAL_GANGLIA_MODEL_NAME,
    laboratoryId: 'neuropath',
    config,
    startMs,
    metrics,
    series,
    evaluation: evaluateBasalGangliaChallenge(params),
  });
}

/* ----------------------------------------------------- 6 · Recover the Signal */

function wavesChallengeParams(config: ChallengeConfig): WavesParameters {
  const values = configNumberBase(config);
  const filterMode = stringValue(config, 'filterMode') as WavesFilterMode;
  return {
    ...DEFAULT_WAVES_PARAMETERS,
    frequenciesHz: [6, 10, 25],
    amplitudesMv: [0.7, 1.0, 0.4],
    phasesRad: [0, 0.4, 1.1],
    noiseLevelMv: values.noiseLevelMv ?? Number.NaN,
    seed: 7,
    durationS: 2,
    sampleRateHz: 512,
    windowFunction: 'hann',
    filterMode,
    filterLowHz: values.filterLowHz ?? Number.NaN,
    filterHighHz: values.filterHighHz ?? Number.NaN,
  };
}

export function validateWavesChallengeConfig(config: ChallengeConfig): ValidationResult {
  const params = wavesChallengeParams(config);
  return validateWavesConfiguration(params, wavesSettingsFor(params));
}

/** Explicit objective function for the signal challenge, based on actual spectral analysis. */
export function evaluateWavesChallenge(params: WavesParameters): ChallengeEvaluation {
  const result = runWavesSimulation(params, wavesSettingsFor(params));
  const summary = summarizeWavesResult(result);
  // NEURAL_BANDS order: delta, theta, alpha, beta, gamma.
  const alphaShare = summary.bandRelativePower[2] ?? 0;
  const alphaPeak = summary.peakFrequencyHz >= 9.5 && summary.peakFrequencyHz <= 10.5;
  const noisyEnough = summary.noiseLevelMv >= 0.25;
  const criteria = [
    criterion('Find the dominant peak in the alpha range 9.5–10.5 Hz', `${formatDecimal(summary.peakFrequencyHz, 3)} Hz`, alphaPeak),
    criterion('Put at least 60% of estimated power in the alpha band (8–13 Hz)', percent(alphaShare), alphaShare >= 0.6),
    criterion('Keep the alpha peak amplitude at or above 0.70 mV', `${formatDecimal(summary.peakAmplitudeMv, 3)} mV`, summary.peakAmplitudeMv >= 0.7),
    criterion('Keep at least 0.25 mV of additive noise in the exercise', `${formatDecimal(summary.noiseLevelMv, 2)} mV`, noisyEnough),
  ];
  const passed = criteria.every((item) => item.met);
  const filterText =
    summary.filterMode === 'none'
      ? 'no filter'
      : `${summary.filterMode === 'bandpass' ? 'band-pass' : 'band-stop'} ${formatDecimal(params.filterLowHz, 1)}–${formatDecimal(params.filterHighHz, 1)} Hz`;
  const explanation = `The synthetic signal was analysed with ${filterText}, window ${summary.windowFunction}, fs ${summary.sampleRateHz} Hz, and noise σ = ${formatDecimal(summary.noiseLevelMv, 2)} mV. The strongest spectral bin was ${formatDecimal(summary.peakFrequencyHz, 3)} Hz with amplitude ${formatDecimal(summary.peakAmplitudeMv, 3)} mV; alpha-band share was ${percent(alphaShare)}. Peak frequencies are bin centres (Δf = ${formatDecimal(summary.frequencyResolutionHz, 3)} Hz).`;
  const guidance = passed
    ? [
        'The objective is met: the 10 Hz component is the dominant bin, most estimated power sits in the alpha band, and the signal still contains noise.',
        'This is a synthetic sum of sinusoids, not EEG. The filter cannot remove noise inside the pass band; it only attenuates frequencies outside it.',
      ]
    : [
        'Use band-pass mode with cutoffs around the alpha range (for example 8–13 Hz). The synthetic mixture contains 6, 10, and 25 Hz components; a band-stop filter over 8–13 Hz removes the component you are trying to recover.',
        'Keep noise at a moderate level (for example 0.5 mV). With too much noise, the alpha share falls and the peak can shift; setting noise to zero would violate the exercise constraint that noise stay at least 0.25 mV.',
        'Inspect the actual spectrum: a Hann window has a main lobe about four bins wide and the peak frequency is reported at a bin centre.',
      ];
  return evaluation(
    passed,
    criteria,
    'Signal recovered',
    'The alpha signal was not recovered yet',
    explanation,
    guidance,
  );
}

export function executeWavesChallenge(config: ChallengeConfig): ChallengeRunOutcome {
  const startMs = nowMs();
  const params = wavesChallengeParams(config);
  const settings = wavesSettingsFor(params);
  const result = runWavesSimulation(params, settings);
  const summary = summarizeWavesResult(result);
  const data = result.data;
  const series = [
    pairedSeries(
      'Analysed synthetic signal',
      'Time (s)',
      'Amplitude (mV)',
      data.timesS,
      data.signalMv,
      `Synthetic signal after ${params.filterMode === 'none' ? 'no filtering' : `${params.filterMode} filtering`}; not clinical EEG.`,
    ),
    pairedSeries(
      'Power spectral density',
      'Frequency (Hz)',
      'PSD (mV²/Hz)',
      data.frequenciesHz,
      data.psdMv2PerHz,
      'Single-sided PSD from the windowed radix-2 FFT.',
    ),
  ];
  const alphaShare = summary.bandRelativePower[2] ?? 0;
  const metrics = [
    metric('Dominant peak', `${formatDecimal(summary.peakFrequencyHz, 3)} Hz`),
    metric('Peak amplitude', `${formatDecimal(summary.peakAmplitudeMv, 3)} mV`),
    metric('Alpha-band share', percent(alphaShare)),
    metric('Alpha-band power', `${formatDecimal(summary.bandPowerMv2[2] ?? 0, 4)} mV²`),
    metric('Noise level σ', `${formatDecimal(summary.noiseLevelMv, 2)} mV`),
    metric('Filter', params.filterMode === 'none' ? 'None' : `${params.filterMode} ${formatDecimal(params.filterLowHz, 1)}–${formatDecimal(params.filterHighHz, 1)} Hz`),
    metric('Frequency resolution', `${formatDecimal(summary.frequencyResolutionHz, 3)} Hz`),
    metric('Nyquist frequency', `${formatDecimal(summary.nyquistHz, 1)} Hz`),
  ];
  return outcome({
    challengeId: 'recover-signal',
    modelId: WAVES_MODEL_ID,
    modelVersion: WAVES_MODEL_VERSION,
    modelName: WAVES_MODEL_NAME,
    laboratoryId: 'waves',
    config,
    startMs,
    metrics,
    series,
    evaluation: evaluateWavesChallenge(params),
  });
}

/* ---------------------------------------------- 7 · Explore Neurotransmitter Clearance */

function neurochemChallengeParams(config: ChallengeConfig): NeurochemParameters {
  const values = configNumberBase(config);
  return {
    ...DEFAULT_NEUROCHEM_PARAMETERS,
    releaseMagnitude: values.releaseMagnitude ?? Number.NaN,
    releaseStartMs: 100,
    releaseDurationMs: values.releaseDurationMs ?? Number.NaN,
    clearanceRatePerS: values.clearanceRatePerS ?? Number.NaN,
    receptorKd: values.receptorKd ?? Number.NaN,
  };
}

export function validateNeurochemChallengeConfig(config: ChallengeConfig): ValidationResult {
  return validateNeurochemConfiguration(neurochemChallengeParams(config), { ...DEFAULT_NEUROCHEM_SETTINGS });
}

/** Explicit objective function for the clearance challenge, based on actual kinetics. */
export function evaluateNeurochemChallenge(params: NeurochemParameters): ChallengeEvaluation {
  const result = runNeurochemSimulation(params, { ...DEFAULT_NEUROCHEM_SETTINGS });
  const summary = summarizeNeurochemResult(result);
  const halfRecovery = summary.halfRecoveryMs;
  const finalRelative = summary.peakConcentration > 0 ? summary.finalConcentration / summary.peakConcentration : 1;
  const criteria = [
    criterion('Reach a peak concentration of at least 0.15 a.u.', `${formatDecimal(summary.peakConcentration, 4)} a.u.`, summary.peakConcentration >= 0.15),
    criterion('Reach at least 30% peak receptor occupancy', percent(summary.peakOccupancy, 2), summary.peakOccupancy >= 0.3),
    criterion(
      'Fall to half of peak concentration within 1000 ms of the peak',
      halfRecovery === null ? 'not reached in the 2000 ms window' : `${formatDecimal(halfRecovery - summary.timeToPeakMs, 0)} ms after peak (at ${formatDecimal(halfRecovery, 0)} ms)`,
      halfRecovery !== null && halfRecovery - summary.timeToPeakMs <= 1000,
    ),
    criterion('Clear to at most 20% of peak by the end of the window', percent(finalRelative), finalRelative <= 0.2),
  ];
  const passed = criteria.every((item) => item.met);
  const explanation = `The release–clearance–occupancy engine produced peak concentration ${formatDecimal(summary.peakConcentration, 4)} a.u. at ${formatDecimal(summary.timeToPeakMs, 0)} ms and peak occupancy ${percent(summary.peakOccupancy, 2)}. Half-recovery was ${halfRecovery === null ? 'not reached inside the window' : `${formatDecimal(halfRecovery, 0)} ms`}, and final concentration was ${percent(finalRelative)} of the peak. All quantities use arbitrary model units.`;
  const guidance = passed
    ? [
        'The objective is met. Peak concentration and occupancy rose high enough, then clearance reduced concentration to less than 20% of its peak by the end of the window.',
        'Occupancy is an equilibrium binding calculation, not a drug effect. These arbitrary units are not measured concentrations or doses.',
      ]
    : [
        'Raise release magnitude and/or release duration to increase peak concentration. Lower receptor K_d (higher affinity) increases occupancy for the same concentration.',
        'Check clearance rate k_c: the decay time constant after the pulse is 1/k_c. A larger k_c makes half-recovery faster and clears more of the peak by 2000 ms, but it also lowers the peak during a fixed pulse.',
        'Try release magnitude 8 a.u./s for 50 ms with clearance 3 /s and K_d 0.4 a.u. as one valid combination, then vary one control at a time.',
      ];
  return evaluation(
    passed,
    criteria,
    'Clearance explored',
    'The clearance target is not met yet',
    explanation,
    guidance,
  );
}

export function executeNeurochemChallenge(config: ChallengeConfig): ChallengeRunOutcome {
  const startMs = nowMs();
  const params = neurochemChallengeParams(config);
  const settings: SimulationSettings = { ...DEFAULT_NEUROCHEM_SETTINGS };
  const result = runNeurochemSimulation(params, settings);
  const summary = summarizeNeurochemResult(result);
  const data = result.data;
  const series = [
    pairedSeries('Modelled concentration C(t)', 'Time (ms)', 'Concentration (a.u.)', data.timesMs, data.concentrations, 'Actual sampled concentration in arbitrary model units.'),
    pairedSeries('Receptor occupancy θ(t)', 'Time (ms)', 'Occupancy (fraction)', data.timesMs, data.occupancies, 'θ = C / (K_d + C), equilibrium binding approximation.'),
  ];
  const metrics = [
    metric('Peak concentration', `${formatDecimal(summary.peakConcentration, 4)} a.u.`),
    metric('Peak occupancy', percent(summary.peakOccupancy, 2)),
    metric('Time to peak', `${formatDecimal(summary.timeToPeakMs, 0)} ms`),
    metric('Half-recovery', summary.halfRecoveryMs === null ? 'Not reached' : `${formatDecimal(summary.halfRecoveryMs, 0)} ms`),
    metric('Final concentration', `${formatDecimal(summary.finalConcentration, 4)} a.u.`),
    metric('Final occupancy', percent(summary.finalOccupancy, 2)),
    metric('Clearance rate k_c', `${formatDecimal(params.clearanceRatePerS, 2)} /s`),
    metric('Receptor K_d', `${formatDecimal(params.receptorKd, 2)} a.u.`),
  ];
  return outcome({
    challengeId: 'explore-clearance',
    modelId: NEUROCHEM_MODEL_ID,
    modelVersion: NEUROCHEM_MODEL_VERSION,
    modelName: NEUROCHEM_MODEL_NAME,
    laboratoryId: 'neurochem',
    config,
    startMs,
    metrics,
    series,
    evaluation: evaluateNeurochemChallenge(params),
  });
}

/* ------------------------------------------------------ 8 · Train the Network */

function artificialChallengeParams(config: ChallengeConfig): ArtificialNetworkParameters {
  const values = configNumberBase(config);
  const activation = stringValue(config, 'activation') as ArtificialActivation;
  return {
    ...DEFAULT_ARTIFICIAL_PARAMETERS,
    inputDim: 2,
    hiddenDim: 4,
    outputDim: 1,
    activation,
    dataset: 'xor',
    learningRate: values.learningRate ?? Number.NaN,
    epochs: values.epochs ?? Number.NaN,
    initSeed: values.initSeed ?? Number.NaN,
  };
}

export function validateArtificialChallengeConfig(config: ChallengeConfig): ValidationResult {
  const params = artificialChallengeParams(config);
  return validateArtificialConfiguration(params, artificialSettingsFor(params));
}

/** Explicit objective function for the training challenge, based on actual training output. */
export function evaluateArtificialChallenge(params: ArtificialNetworkParameters): ChallengeEvaluation {
  const result = runArtificialSimulation(params, artificialSettingsFor(params));
  const summary = summarizeArtificialResult(result);
  const learns = summary.finalLoss < summary.initialLoss;
  const criteria = [
    criterion('Classify all four XOR teaching samples correctly', percent(summary.accuracy), summary.accuracy === 1),
    criterion('Reduce final mean squared error to at most 0.05', formatDecimal(summary.finalLoss, 6), summary.finalLoss <= 0.05),
    criterion('Reduce loss below the initial value', `${formatDecimal(summary.initialLoss, 5)} → ${formatDecimal(summary.finalLoss, 6)}`, learns),
  ];
  const passed = criteria.every((item) => item.met);
  const explanation = `The artificial network trained for ${summary.epochs} epochs at learning rate ${formatDecimal(summary.learningRate, 2)} with ${summary.activation} activation and init seed ${summary.initSeed}. Mean squared error moved from ${formatDecimal(summary.initialLoss, 5)} to ${formatDecimal(summary.finalLoss, 6)}, and accuracy on the four XOR teaching samples was ${percent(summary.accuracy)}.`;
  const guidance = passed
    ? [
        'The objective is met on the four fixed XOR teaching samples. This demonstrates fitting a small teaching set, not generalisation or biological learning.',
        'Change the learning rate or seed and retrain to inspect how initialisation and step size affect convergence and local minima.',
      ]
    : [
        'A very low learning rate with few epochs underfits: weights move too little to separate XOR. Increase the learning rate (for example toward 0.5) and/or train for more epochs (for example 800).',
        'XOR has a non-linear structure and one hidden layer can settle in a local minimum. If one configuration stalls, change the initialisation seed or activation (tanh or sigmoid) and compare actual loss curves.',
        'Gradient descent and backpropagation here are mathematical training methods on four deterministic samples; they are not a model of how biological synapses learn.',
      ];
  return evaluation(
    passed,
    criteria,
    'Network trained',
    'The training target is not met yet',
    explanation,
    guidance,
  );
}

export function executeArtificialChallenge(config: ChallengeConfig): ChallengeRunOutcome {
  const startMs = nowMs();
  const params = artificialChallengeParams(config);
  const settings = artificialSettingsFor(params);
  const result = runArtificialSimulation(params, settings);
  const summary = summarizeArtificialResult(result);
  const data = result.data;
  const series = [
    {
      label: 'Training loss by epoch',
      xLabel: 'Epoch',
      yLabel: 'MSE loss',
      note: 'Actual full-batch loss samples from the artificial-network engine.',
      points: data.lossHistory.map((y, index) => ({ x: index, y })),
    },
  ];
  const metrics = [
    metric('Dataset', 'XOR · 4 samples'),
    metric('Architecture', '2 → 4 → 1 · ' + summary.activation),
    metric('Learning rate', formatDecimal(summary.learningRate, 2)),
    metric('Epochs', String(summary.epochs)),
    metric('Initial loss', formatDecimal(summary.initialLoss, 5)),
    metric('Final loss', formatDecimal(summary.finalLoss, 6)),
    metric('Accuracy', percent(summary.accuracy)),
    metric('Parameter count', String(summary.parameterCount)),
  ];
  return outcome({
    challengeId: 'train-network',
    modelId: ARTIFICIAL_MODEL_ID,
    modelVersion: ARTIFICIAL_MODEL_VERSION,
    modelName: ARTIFICIAL_MODEL_NAME,
    laboratoryId: 'neurosynth',
    config,
    startMs,
    metrics,
    series,
    evaluation: evaluateArtificialChallenge(params),
  });
}
