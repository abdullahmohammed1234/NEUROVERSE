import type {
  SimulationModel,
  SimulationResult,
  SimulationSettings,
  SimulationState,
} from '../../core/simulation';
import {
  DEFAULT_STDP_SETTINGS,
  STDP_MAX_PAIRS,
  STDP_MODEL_ID,
  STDP_MODEL_NAME,
  STDP_MODEL_VERSION,
  STDP_PARAMETER_SPECS,
  STDP_TIME_EPSILON,
  applyStdpPair,
  evaluateStdpPair,
  validateStdpConfiguration,
  validateStdpParameters,
  type StdpClassification,
  type StdpParameters,
} from './parameters';

/**
 * Multi-pair pair-based STDP protocol.
 *
 * Pairing convention: ALL-TO-ALL. Every presynaptic spike × every postsynaptic
 * spike forms one pair. Each pair is applied at the later spike's time,
 * ordered by (event time, presynaptic time, postsynaptic time). After each
 * pair the weight is clipped to [w_min, w_max]. Pairs with Δt = 0 contribute
 * zero. Splitting the protocol window into timesteps of size dt therefore does
 * not change which pairs are applied or their order: results are independent
 * of dt.
 */

export interface StdpPairRecord {
  readonly preTimeMs: number;
  readonly postTimeMs: number;
  readonly deltaTMs: number;
  readonly eventTimeMs: number;
  readonly deltaWeight: number;
  readonly weightBefore: number;
  readonly weightAfter: number;
  readonly clipped: boolean;
  readonly classification: StdpClassification;
}

export interface StdpWeightSample {
  /** End time of a protocol timestep, ms. */
  readonly timeMs: number;
  readonly weight: number;
}

interface StdpPairSeed {
  readonly preTimeMs: number;
  readonly postTimeMs: number;
  readonly deltaTMs: number;
  readonly eventTimeMs: number;
}

export interface StdpStateData {
  readonly weight: number;
  readonly pairs: readonly StdpPairRecord[];
  readonly weightSamples: readonly StdpWeightSample[];
  readonly nextPairIndex: number;
  readonly allPairs: readonly StdpPairSeed[];
  readonly params: StdpParameters;
  readonly settings: SimulationSettings;
  readonly seed: number;
}

export type StdpSimulationState = SimulationState<StdpStateData>;

export interface StdpResultData {
  /** Single-pair evaluation for the current single-pair spike times. */
  readonly deltaTMs: number;
  readonly classification: StdpClassification;
  readonly pairDeltaWeight: number;
  readonly pairWeightBefore: number;
  readonly pairWeightAfter: number;
  readonly pairClipped: boolean;
  /** Every all-to-all pair in application order. */
  readonly pairs: readonly StdpPairRecord[];
  readonly pairCount: number;
  readonly potentiationPairs: number;
  readonly depressionPairs: number;
  readonly zeroPairs: number;
  readonly clippedPairs: number;
  readonly protocolWeightBefore: number;
  readonly protocolWeightAfter: number;
  /** Observed change: protocolWeightAfter − protocolWeightBefore. */
  readonly protocolWeightChange: number;
  /** Sum of the raw window values over all pairs, before clipping. */
  readonly netPairDeltaWeight: number;
  readonly weightTraceTimesMs: readonly number[];
  readonly weightTraceWeights: readonly number[];
  readonly durationMs: number;
  readonly dtMs: number;
  readonly randomness: 'none';
  readonly modelParameters: StdpParameters;
}

export type StdpSimulationResult = SimulationResult<StdpResultData>;

/** Compact JSON-serializable summary stored in reproducibility records and history. */
export interface StdpRunSummary {
  readonly deltaTMs: number;
  readonly classification: StdpClassification;
  readonly pairDeltaWeight: number;
  readonly pairWeightBefore: number;
  readonly pairWeightAfter: number;
  readonly pairClipped: boolean;
  readonly pairCount: number;
  readonly potentiationPairs: number;
  readonly depressionPairs: number;
  readonly zeroPairs: number;
  readonly clippedPairs: number;
  readonly protocolWeightBefore: number;
  readonly protocolWeightAfter: number;
  readonly protocolWeightChange: number;
  readonly randomness: 'none';
}

export function summarizeStdpResult(result: StdpSimulationResult): StdpRunSummary {
  const data = result.data;
  return {
    deltaTMs: data.deltaTMs,
    classification: data.classification,
    pairDeltaWeight: data.pairDeltaWeight,
    pairWeightBefore: data.pairWeightBefore,
    pairWeightAfter: data.pairWeightAfter,
    pairClipped: data.pairClipped,
    pairCount: data.pairCount,
    potentiationPairs: data.potentiationPairs,
    depressionPairs: data.depressionPairs,
    zeroPairs: data.zeroPairs,
    clippedPairs: data.clippedPairs,
    protocolWeightBefore: data.protocolWeightBefore,
    protocolWeightAfter: data.protocolWeightAfter,
    protocolWeightChange: data.protocolWeightChange,
    randomness: 'none',
  };
}

/** Build the sorted all-to-all pair list for two explicit spike trains. */
export function buildStdpPairs(
  preTrainMs: readonly number[],
  postTrainMs: readonly number[],
): StdpPairSeed[] {
  const pairs: StdpPairSeed[] = [];
  for (const preTimeMs of preTrainMs) {
    for (const postTimeMs of postTrainMs) {
      pairs.push({
        preTimeMs,
        postTimeMs,
        deltaTMs: postTimeMs - preTimeMs,
        eventTimeMs: Math.max(preTimeMs, postTimeMs),
      });
    }
  }
  pairs.sort(
    (a, b) =>
      a.eventTimeMs - b.eventTimeMs ||
      a.preTimeMs - b.preTimeMs ||
      a.postTimeMs - b.postTimeMs,
  );
  return pairs;
}

/**
 * Build an initial state and apply any pairs whose later spike is at t = 0.
 * Multi-pair simulation is deterministic; the seed is recorded but unused.
 */
export function initializeStdpSimulation(
  params: StdpParameters,
  settings: SimulationSettings = DEFAULT_STDP_SETTINGS,
  seed = 0,
): StdpSimulationState {
  if (!Number.isFinite(seed) || !Number.isInteger(seed) || seed < 0) {
    throw new RangeError('Seed must be a non-negative integer.');
  }
  const paramsSnapshot: StdpParameters = { ...params };
  const settingsSnapshot: SimulationSettings = { ...settings };
  const allPairs = buildStdpPairs(paramsSnapshot.preTrainMs, paramsSnapshot.postTrainMs);
  let weight = paramsSnapshot.initialWeight;
  const pairs: StdpPairRecord[] = [];
  let nextPairIndex = 0;
  while (
    nextPairIndex < allPairs.length &&
    (allPairs[nextPairIndex] as StdpPairSeed).eventTimeMs <= STDP_TIME_EPSILON
  ) {
    const pair = allPairs[nextPairIndex] as StdpPairSeed;
    const update = applyStdpPair(weight, pair.deltaTMs, paramsSnapshot);
    weight = update.weightAfter;
    pairs.push({ ...pair, ...updateWeightFields(update) });
    nextPairIndex += 1;
  }
  return {
    time: 0,
    step: 0,
    data: {
      weight,
      pairs,
      weightSamples: [{ timeMs: 0, weight }],
      nextPairIndex,
      allPairs,
      params: paramsSnapshot,
      settings: settingsSnapshot,
      seed,
    },
  };
}

function updateWeightFields(update: ReturnType<typeof applyStdpPair>) {
  return {
    deltaWeight: update.deltaWeight,
    weightBefore: update.weightBefore,
    weightAfter: update.weightAfter,
    clipped: update.clipped,
    classification: update.classification,
  };
}

/**
 * Advance the STDP protocol by dt ms. Pure: returns a new state and does not
 * mutate the previous state or params. All pairs whose later spike time lies
 * in (state.time, state.time + dt] are applied in chronological order.
 */
export function stepStdp(
  state: StdpSimulationState,
  dt: number,
  params: StdpParameters,
): StdpSimulationState {
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new RangeError('Timestep dt must be a finite number greater than zero.');
  }
  const endTime = state.time + dt;
  const data = state.data;
  let weight = data.weight;
  const newPairs: StdpPairRecord[] = [];
  let nextPairIndex = data.nextPairIndex;

  while (nextPairIndex < data.allPairs.length) {
    const pair = data.allPairs[nextPairIndex] as StdpPairSeed;
    if (pair.eventTimeMs > endTime + STDP_TIME_EPSILON) break;
    if (nextPairIndex >= STDP_MAX_PAIRS) break;
    const update = applyStdpPair(weight, pair.deltaTMs, params);
    weight = update.weightAfter;
    newPairs.push({ ...pair, ...updateWeightFields(update) });
    nextPairIndex += 1;
  }

  const pairs = newPairs.length > 0 ? [...data.pairs, ...newPairs] : data.pairs;
  const paramsSnapshot = params === data.params ? data.params : ({ ...params } as StdpParameters);
  const weightSamples = [...data.weightSamples, { timeMs: endTime, weight }];

  return {
    time: endTime,
    step: state.step + 1,
    data: {
      ...data,
      weight,
      pairs,
      weightSamples,
      nextPairIndex,
      params: paramsSnapshot,
    },
  };
}

/** Extract the complete structured STDP result from a state (pure). */
export function getStdpResults(state: StdpSimulationState): StdpSimulationResult {
  const data = state.data;
  const params = data.params;
  const evaluation = evaluateStdpPair(params);
  const pairs = [...data.pairs];
  let potentiationPairs = 0;
  let depressionPairs = 0;
  let zeroPairs = 0;
  let clippedPairs = 0;
  let netPairDeltaWeight = 0;
  for (const pair of pairs) {
    if (pair.classification === 'potentiation') potentiationPairs += 1;
    else if (pair.classification === 'depression') depressionPairs += 1;
    else zeroPairs += 1;
    if (pair.clipped) clippedPairs += 1;
    netPairDeltaWeight += pair.deltaWeight;
  }
  const protocolWeightBefore = params.initialWeight;
  const protocolWeightAfter = data.weight;
  const durationMs = state.time;
  const configuredDuration = data.settings.duration;
  const completed =
    Number.isFinite(configuredDuration) &&
    configuredDuration > 0 &&
    state.time >= configuredDuration - 1e-6;

  return {
    modelId: STDP_MODEL_ID,
    modelVersion: STDP_MODEL_VERSION,
    seed: data.seed,
    settings: { ...data.settings },
    completed,
    data: {
      deltaTMs: evaluation.deltaTMs,
      classification: evaluation.classification,
      pairDeltaWeight: evaluation.deltaWeight,
      pairWeightBefore: evaluation.weightBefore,
      pairWeightAfter: evaluation.weightAfter,
      pairClipped: evaluation.clipped,
      pairs,
      pairCount: pairs.length,
      potentiationPairs,
      depressionPairs,
      zeroPairs,
      clippedPairs,
      protocolWeightBefore,
      protocolWeightAfter,
      protocolWeightChange: protocolWeightAfter - protocolWeightBefore,
      netPairDeltaWeight,
      weightTraceTimesMs: data.weightSamples.map((sample) => sample.timeMs),
      weightTraceWeights: data.weightSamples.map((sample) => sample.weight),
      durationMs,
      dtMs: data.settings.dt,
      randomness: 'none',
      modelParameters: { ...params },
    },
  };
}

/**
 * Run the full multi-pair STDP protocol. Pure and deterministic. Throws when
 * the configuration is invalid; call validateStdpConfiguration first in UI code.
 */
export function runStdpSimulation(
  params: StdpParameters,
  settings: SimulationSettings = DEFAULT_STDP_SETTINGS,
  options: { readonly seed?: number } = {},
): StdpSimulationResult {
  const seed = options.seed ?? 0;
  const validation = validateStdpConfiguration(params, settings);
  if (!validation.valid) {
    const reasons = validation.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(' ');
    throw new Error(`Invalid STDP configuration. ${reasons}`);
  }
  if (!Number.isInteger(seed) || seed < 0) {
    throw new RangeError('Seed must be a non-negative integer.');
  }

  let state = initializeStdpSimulation(params, settings, seed);
  const stepCount = Math.max(1, Math.ceil(settings.duration / settings.dt - STDP_TIME_EPSILON));
  for (let index = 0; index < stepCount; index += 1) {
    const targetTime =
      index === stepCount - 1
        ? settings.duration
        : Math.min((index + 1) * settings.dt, settings.duration);
    const stepDt = targetTime - state.time;
    if (stepDt <= STDP_TIME_EPSILON) break;
    state = stepStdp(state, stepDt, params);
  }
  return getStdpResults(state);
}

export const stdpModel: SimulationModel<
  StdpParameters,
  StdpSimulationResult,
  StdpSimulationState
> = {
  id: STDP_MODEL_ID,
  name: STDP_MODEL_NAME,
  version: STDP_MODEL_VERSION,
  description:
    'Pair-based spike-timing-dependent plasticity with a potentiation branch for pre-before-post pairs and a depression branch for post-before-pre pairs. Weight updates are clipped to configured bounds. The multi-pair protocol uses explicit all-to-all pairing. Deterministic; no stochastic plasticity or triplet terms.',
  parameters: STDP_PARAMETER_SPECS,
  references: ['markram-1997', 'bi-poo-1998', 'song-abbott-2000', 'caporale-dan-2008', 'gerstner-2014'],
  limitations: [
    'A phenomenological pair-based rule: it summarises many biological mechanisms in one exponential window and is not a universal description of synaptic plasticity.',
    'Triplet, voltage-dependent, receptor-saturation, and neuromodulator effects are not modelled.',
    'The multi-pair protocol uses all-to-all pairing with clipping after each pair; nearest-neighbor or mixed pairing schemes would give different results.',
    'Weight bounds [w_min, w_max] are imposed by hand; the rule does not explain how biological synapses stabilise weight.',
    'One synapse only: no dendrites, cell types, or interaction between neighbouring synapses (no heterosynaptic plasticity).',
  ],
  validate(params: StdpParameters) {
    return validateStdpParameters(params);
  },
  initialize(params: StdpParameters, seed: number) {
    return initializeStdpSimulation(params, DEFAULT_STDP_SETTINGS, seed);
  },
  step(state: StdpSimulationState, dt: number, params: StdpParameters) {
    return stepStdp(state, dt, params);
  },
  getResults(state: StdpSimulationState) {
    return getStdpResults(state);
  },
};

