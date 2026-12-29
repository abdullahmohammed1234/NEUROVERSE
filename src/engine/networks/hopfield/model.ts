import type {
  SimulationModel,
  SimulationResult,
  SimulationSettings,
  SimulationState,
} from '../../core/simulation';
import { mulberry32 } from '../../../utils/random';
import {
  DEFAULT_HOPFIELD_SETTINGS,
  HOPFIELD_MODEL_ID,
  HOPFIELD_MODEL_NAME,
  HOPFIELD_MODEL_VERSION,
  HOPFIELD_PARAMETER_SPECS,
  HOPFIELD_TIME_EPSILON,
  decodeHopfieldPatterns,
  validateHopfieldConfiguration,
  validateHopfieldParameters,
  type HopfieldInitMode,
  type HopfieldParameters,
  type HopfieldUpdateMode,
} from './parameters';

/**
 * Hopfield-style associative retrieval.
 *
 * Weight matrix (Hebbian outer product, 1/N normalisation, zero diagonal):
 *     w_ij = (1/N) Σ_μ x_i^μ x_j^μ  (i ≠ j),   w_ii = 0
 *
 * Update rule for neuron i with local field h_i = Σ_{j≠i} w_ij s_j:
 *     s_i ← +1 if h_i > 0,  −1 if h_i < 0,  unchanged if h_i = 0
 *
 * Update modes:
 * - asynchronous: one sweep visits neurons in fixed index order 0..N−1, each
 *   updated immediately using the latest state (Gauss–Seidel). A sweep is one
 *   iteration. Energy never increases at any single-neuron update because the
 *   weights are symmetric with zero diagonal and ties keep the current state.
 * - synchronous: all neurons update at once from the previous state (Jacobi).
 *   A sweep is one iteration. Convergence is not guaranteed and energy need
 *   not decrease; the iteration limit stops the run.
 *
 * Energy: E(s) = −(1/2) Σ_{i,j} w_ij s_i s_j = −Σ_{i<j} w_ij s_i s_j.
 *
 * Retrieval accuracy = fraction of retrieved bits equal to the target
 * pattern: 1 − (bit errors after / N). Exact recall requires every bit to
 * match the target; convergence to any other state is not a successful recall.
 */

export interface CorruptionResult {
  /** Corrupted cue after independent bit flips. */
  readonly cue: number[];
  /** Indices (row-major) whose bit was flipped. */
  readonly flippedIndices: number[];
  /** Number of bits flipped from the pattern. */
  readonly flippedCount: number;
  /** Seed actually consumed, or null when the flip probability is 0. */
  readonly seedUsed: number | null;
  readonly randomness: 'none' | 'seeded';
}

/**
 * Deterministic cue corruption. Each neuron n = 0..N−1 is flipped when the
 * next mulberry32(seed) draw is strictly less than noiseProbability. With
 * noiseProbability = 0 no random number is drawn and the cue equals the target.
 */
export function corruptPattern(
  pattern: readonly number[],
  noiseProbability: number,
  seed: number,
): CorruptionResult {
  if (!Number.isFinite(noiseProbability) || noiseProbability < 0 || noiseProbability > 1) {
    throw new RangeError('Flip probability must lie between 0 and 1.');
  }
  if (!Number.isInteger(seed) || seed < 0) {
    throw new RangeError('Seed must be a non-negative integer.');
  }
  if (noiseProbability === 0) {
    return {
      cue: [...pattern],
      flippedIndices: [],
      flippedCount: 0,
      seedUsed: null,
      randomness: 'none',
    };
  }
  const random = mulberry32(seed);
  const cue: number[] = [];
  const flippedIndices: number[] = [];
  for (let index = 0; index < pattern.length; index += 1) {
    const bit = pattern[index] as number;
    if (random() < noiseProbability) {
      cue.push(-bit);
      flippedIndices.push(index);
    } else {
      cue.push(bit);
    }
  }
  return {
    cue,
    flippedIndices,
    flippedCount: flippedIndices.length,
    seedUsed: seed,
    randomness: 'seeded',
  };
}

/**
 * Build the symmetric, zero-diagonal Hebbian weight matrix:
 * W_ij = (1/N) Σ_μ x_i^μ x_j^μ for i ≠ j.
 */
export function buildHebbianWeights(patterns: readonly (readonly number[])[]): number[][] {
  const patternCount = patterns.length;
  if (patternCount === 0) throw new RangeError('At least one pattern is required.');
  const n = (patterns[0] as readonly number[]).length;
  if (n === 0) throw new RangeError('Patterns must contain at least one neuron.');
  for (const pattern of patterns) {
    if (pattern.length !== n) throw new RangeError('All patterns must have the same length.');
  }
  const weights: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      let sum = 0;
      for (let mu = 0; mu < patternCount; mu += 1) {
        const pattern = patterns[mu] as readonly number[];
        sum += (pattern[i] as number) * (pattern[j] as number);
      }
      const weight = sum / n;
      weights[i]![j] = weight;
      weights[j]![i] = weight;
    }
  }
  return weights;
}

/**
 * Network energy E = −(1/2) Σ_{i,j} w_ij s_i s_j, computed as −Σ_{i<j} w_ij s_i s_j
 * (algebraically identical for symmetric zero-diagonal weights).
 */
export function hopfieldEnergy(weights: readonly (readonly number[])[], state: readonly number[]): number {
  const n = state.length;
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const row = weights[i] as readonly number[];
    const si = state[i] as number;
    for (let j = i + 1; j < n; j += 1) {
      sum += (row[j] as number) * si * (state[j] as number);
    }
  }
  return -sum;
}

/** Local field h_i = Σ_{j≠i} w_ij s_j for neuron i. */
export function hopfieldLocalField(
  weights: readonly (readonly number[])[],
  state: readonly number[],
  neuronIndex: number,
): number {
  const row = weights[neuronIndex] as readonly number[];
  let field = 0;
  for (let j = 0; j < state.length; j += 1) {
    if (j === neuronIndex) continue;
    field += (row[j] as number) * (state[j] as number);
  }
  return field;
}

/** Sign update with tie rule: h > 0 → +1, h < 0 → −1, h = 0 → keep current. */
export function hopfieldNextState(field: number, current: number): number {
  if (field > 0) return 1;
  if (field < 0) return -1;
  return current >= 0 ? 1 : -1;
}

function hammingDistance(a: readonly number[], b: readonly number[]): number {
  let distance = 0;
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) distance += 1;
  }
  return distance;
}

function patternOverlap(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0) return 0;
  let sum = 0;
  for (let index = 0; index < a.length; index += 1) {
    sum += (a[index] as number) * (b[index] as number);
  }
  return sum / a.length;
}

export interface HopfieldStateData {
  readonly params: HopfieldParameters;
  readonly settings: SimulationSettings;
  readonly seed: number;
  readonly patterns: readonly (readonly number[])[];
  readonly weights: readonly (readonly number[])[];
  readonly targetPattern: readonly number[];
  readonly cuePattern: readonly number[];
  readonly initialPattern: readonly number[];
  readonly stateVector: readonly number[];
  readonly iterations: number;
  readonly converged: boolean;
  readonly energySamples: readonly number[];
  readonly flippedIndices: readonly number[];
  readonly seedUsed: number | null;
  readonly randomness: 'none' | 'seeded';
}

export type HopfieldSimulationState = SimulationState<HopfieldStateData>;

export interface HopfieldResultData {
  readonly gridSize: number;
  readonly neuronCount: number;
  readonly patternCount: number;
  readonly patterns: readonly (readonly number[])[];
  readonly targetIndex: number;
  readonly targetPattern: readonly number[];
  readonly cuePattern: readonly number[];
  readonly initialPattern: readonly number[];
  readonly retrievedPattern: readonly number[];
  readonly flippedIndices: readonly number[];
  readonly noiseProbability: number;
  readonly seedUsed: number | null;
  readonly randomness: 'none' | 'seeded';
  readonly initMode: HopfieldInitMode;
  readonly updateMode: HopfieldUpdateMode;
  readonly iterationLimit: number;
  /** Completed retrieval iterations (sweeps or parallel updates). */
  readonly iterations: number;
  /** True when a full iteration produced no state change. */
  readonly converged: boolean;
  /** True only when the retrieved pattern equals the target bit for bit. */
  readonly exactRecall: boolean;
  /** Hamming distance between cue and target. */
  readonly bitErrorsBefore: number;
  /** Hamming distance between retrieved pattern and target. */
  readonly bitErrorsAfter: number;
  /** 1 − bitErrorsAfter / N, in [0, 1]. */
  readonly retrievalAccuracy: number;
  /** Hamming distance between retrieved pattern and the cue. */
  readonly flipsFromCue: number;
  /** (1/N) Σ_i retrieved_i · target_i, in [−1, 1]. */
  readonly overlapWithTarget: number;
  readonly energyInitial: number;
  readonly energyFinal: number;
  /** Energy after iteration 0 (initial state) and after each iteration. */
  readonly energyTrace: readonly number[];
  readonly durationSteps: number;
  readonly completed: boolean;
  readonly modelParameters: HopfieldParameters;
}

export type HopfieldSimulationResult = SimulationResult<HopfieldResultData>;

/** Compact JSON-serializable summary stored in reproducibility records and history. */
export interface HopfieldRunSummary {
  readonly gridSize: number;
  readonly neuronCount: number;
  readonly patternCount: number;
  readonly targetIndex: number;
  readonly noiseProbability: number;
  readonly seedUsed: number | null;
  readonly randomness: 'none' | 'seeded';
  readonly initMode: HopfieldInitMode;
  readonly updateMode: HopfieldUpdateMode;
  readonly iterationLimit: number;
  readonly cueBitErrors: number;
  readonly bitErrorsAfter: number;
  readonly retrievalAccuracy: number;
  readonly iterations: number;
  readonly converged: boolean;
  readonly exactRecall: boolean;
  readonly energyFinal: number;
}

export function summarizeHopfieldResult(result: HopfieldSimulationResult): HopfieldRunSummary {
  const data = result.data;
  return {
    gridSize: data.gridSize,
    neuronCount: data.neuronCount,
    patternCount: data.patternCount,
    targetIndex: data.targetIndex,
    noiseProbability: data.noiseProbability,
    seedUsed: data.seedUsed,
    randomness: data.randomness,
    initMode: data.initMode,
    updateMode: data.updateMode,
    iterationLimit: data.iterationLimit,
    cueBitErrors: data.bitErrorsBefore,
    bitErrorsAfter: data.bitErrorsAfter,
    retrievalAccuracy: data.retrievalAccuracy,
    iterations: data.iterations,
    converged: data.converged,
    exactRecall: data.exactRecall,
    energyFinal: data.energyFinal,
  };
}

/**
 * Build the initial retrieval state: decode patterns, build weights, corrupt
 * the target (seeded or deterministic), and choose the starting pattern.
 * Throws when the configuration is invalid.
 */
export function initializeHopfieldSimulation(
  params: HopfieldParameters,
  settings: SimulationSettings = DEFAULT_HOPFIELD_SETTINGS,
  seed = 0,
): HopfieldSimulationState {
  // `params.seed` is the model's authoritative seed parameter (the history
  // codec requires summary.seedUsed === parameters.seed). The third argument is
  // kept for SimulationModel compatibility and must not override it.
  const validation = validateHopfieldConfiguration(params, settings);
  if (!validation.valid) {
    const reasons = validation.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(' ');
    throw new Error(`Invalid Hopfield configuration. ${reasons}`);
  }
  if (!Number.isInteger(seed) || seed < 0) {
    throw new RangeError('Seed must be a non-negative integer.');
  }
  const paramsSnapshot: HopfieldParameters = { ...params };
  const settingsSnapshot: SimulationSettings = { ...settings };
  const patterns = decodeHopfieldPatterns(paramsSnapshot.patternsEncoded, paramsSnapshot.gridSize) as number[][];
  const weights = buildHebbianWeights(patterns);
  const targetPattern = patterns[paramsSnapshot.targetIndex] as number[];
  const effectiveSeed = paramsSnapshot.seed;
  const corruption = corruptPattern(targetPattern, paramsSnapshot.noiseProbability, effectiveSeed);
  const initialPattern =
    paramsSnapshot.initMode === 'inverted'
      ? corruption.cue.map((bit) => -bit)
      : [...corruption.cue];
  return {
    time: 0,
    step: 0,
    data: {
      params: paramsSnapshot,
      settings: settingsSnapshot,
      seed: effectiveSeed,
      patterns,
      weights,
      targetPattern: [...targetPattern],
      cuePattern: corruption.cue,
      initialPattern,
      stateVector: [...initialPattern],
      iterations: 0,
      converged: false,
      energySamples: [hopfieldEnergy(weights, initialPattern)],
      flippedIndices: corruption.flippedIndices,
      seedUsed: corruption.seedUsed,
      randomness: corruption.randomness,
    },
  };
}

/**
 * Advance retrieval by one iteration (dt must be 1). Pure: returns a new
 * state. A converged network is a fixed point under the documented rule and
 * is returned unchanged.
 */
export function stepHopfield(
  state: HopfieldSimulationState,
  dt: number,
  params: HopfieldParameters,
): HopfieldSimulationState {
  if (dt !== 1) {
    throw new RangeError('Each Hopfield iteration must advance exactly 1 step (dt = 1).');
  }
  const data = state.data;
  if (data.converged) return state;

  const n = data.stateVector.length;
  const weights = data.weights;
  let nextVector: number[];
  if (params.updateMode === 'synchronous') {
    nextVector = new Array<number>(n);
    for (let i = 0; i < n; i += 1) {
      const field = hopfieldLocalField(weights, data.stateVector, i);
      nextVector[i] = hopfieldNextState(field, data.stateVector[i] as number);
    }
  } else {
    nextVector = [...data.stateVector];
    for (let i = 0; i < n; i += 1) {
      const field = hopfieldLocalField(weights, nextVector, i);
      nextVector[i] = hopfieldNextState(field, nextVector[i] as number);
    }
  }

  let changed = 0;
  for (let i = 0; i < n; i += 1) {
    if (nextVector[i] !== data.stateVector[i]) changed += 1;
  }
  const converged = changed === 0;
  const energy = hopfieldEnergy(weights, nextVector);
  const paramsSnapshot = params === data.params ? data.params : ({ ...params } as HopfieldParameters);
  return {
    time: state.time + 1,
    step: state.step + 1,
    data: {
      ...data,
      params: paramsSnapshot,
      stateVector: nextVector,
      iterations: data.iterations + 1,
      converged,
      energySamples: [...data.energySamples, energy],
    },
  };
}

/** Extract the complete structured Hopfield result from a state (pure). */
export function getHopfieldResults(state: HopfieldSimulationState): HopfieldSimulationResult {
  const data = state.data;
  const params = data.params;
  const retrievedPattern = [...data.stateVector];
  const target = data.targetPattern;
  const n = retrievedPattern.length;
  const bitErrorsBefore = hammingDistance(data.cuePattern, target);
  const bitErrorsAfter = hammingDistance(retrievedPattern, target);
  const energyTrace = [...data.energySamples];
  const durationSteps = data.settings.duration;
  const completed =
    data.converged || (Number.isFinite(durationSteps) && data.iterations >= durationSteps - HOPFIELD_TIME_EPSILON);

  return {
    modelId: HOPFIELD_MODEL_ID,
    modelVersion: HOPFIELD_MODEL_VERSION,
    seed: data.seed,
    settings: { ...data.settings },
    completed,
    data: {
      gridSize: params.gridSize,
      neuronCount: n,
      patternCount: data.patterns.length,
      patterns: data.patterns.map((pattern) => [...pattern]),
      targetIndex: params.targetIndex,
      targetPattern: [...target],
      cuePattern: [...data.cuePattern],
      initialPattern: [...data.initialPattern],
      retrievedPattern,
      flippedIndices: [...data.flippedIndices],
      noiseProbability: params.noiseProbability,
      seedUsed: data.seedUsed,
      randomness: data.randomness,
      initMode: params.initMode,
      updateMode: params.updateMode,
      iterationLimit: durationSteps,
      iterations: data.iterations,
      converged: data.converged,
      exactRecall: bitErrorsAfter === 0,
      bitErrorsBefore,
      bitErrorsAfter,
      retrievalAccuracy: n === 0 ? 0 : 1 - bitErrorsAfter / n,
      flipsFromCue: hammingDistance(retrievedPattern, data.cuePattern),
      overlapWithTarget: patternOverlap(retrievedPattern, target),
      energyInitial: energyTrace[0] ?? 0,
      energyFinal: energyTrace[energyTrace.length - 1] ?? 0,
      energyTrace,
      durationSteps,
      completed,
      modelParameters: { ...params },
    },
  };
}

/**
 * Run a full Hopfield retrieval (up to the iteration limit or convergence).
 * Pure and deterministic for the same parameters and settings. Throws on an
 * invalid configuration.
 */
export function runHopfieldSimulation(
  params: HopfieldParameters,
  settings: SimulationSettings = DEFAULT_HOPFIELD_SETTINGS,
  _options: { readonly seed?: number } = {},
): HopfieldSimulationResult {
  const validation = validateHopfieldConfiguration(params, settings);
  if (!validation.valid) {
    const reasons = validation.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(' ');
    throw new Error(`Invalid Hopfield configuration. ${reasons}`);
  }
  // One seed controls both cue corruption and the result's reproducibility
  // record. `params.seed` is authoritative so a caller cannot report a seed
  // different from the one actually used; `_options.seed` is retained only for
  // source compatibility with earlier callers.
  const seed = params.seed;
  if (!Number.isInteger(seed) || seed < 0) {
    throw new RangeError('Seed must be a non-negative integer.');
  }
  let state = initializeHopfieldSimulation(params, settings, seed);
  const limit = settings.duration;
  for (let iteration = 0; iteration < limit; iteration += 1) {
    if (state.data.converged) break;
    state = stepHopfield(state, 1, params);
  }
  return getHopfieldResults(state);
}

export const hopfieldModel: SimulationModel<
  HopfieldParameters,
  HopfieldSimulationResult,
  HopfieldSimulationState
> = {
  id: HOPFIELD_MODEL_ID,
  name: HOPFIELD_MODEL_NAME,
  version: HOPFIELD_MODEL_VERSION,
  description:
    'Binary Hopfield-style associative memory with symmetric, zero-diagonal Hebbian weights (1/N normalisation), seeded cue corruption, asynchronous or synchronous retrieval, convergence detection, and an energy trace. Deterministic given the seed.',
  parameters: HOPFIELD_PARAMETER_SPECS,
  references: ['hopfield-1982', 'hebb-1949', 'hertz-krogh-palmer-1991', 'amit-gutfreund-sompolinsky-1985'],
  limitations: [
    'Binary neurons (+1/−1) with symmetric weights: a simplified computational associative memory, not a model of human memory.',
    'Storage uses one-shot Hebbian outer products. The conventional capacity is about 0.138·N patterns; interference grows as more patterns are stored.',
    'Spurious attractors (mixture states, pattern complements, and other fixed points) can trap retrieval; converging is not the same as recalling the target.',
    'Retrieval depends on the cue overlap, the update mode, the fixed update order, and the tie rule (zero field keeps the current state).',
    'Asynchronous updates guarantee non-increasing energy on flips; synchronous updates have no such guarantee and can cycle at the iteration limit.',
    'No biological detail: no spike timing, synaptic plasticity during recall, inhibition, or anatomy.',
  ],
  validate(params: HopfieldParameters) {
    return validateHopfieldParameters(params);
  },
  initialize(params: HopfieldParameters, seed: number) {
    return initializeHopfieldSimulation(params, DEFAULT_HOPFIELD_SETTINGS, seed);
  },
  step(state: HopfieldSimulationState, dt: number, params: HopfieldParameters) {
    return stepHopfield(state, dt, params);
  },
  getResults(state: HopfieldSimulationState) {
    return getHopfieldResults(state);
  },
};

