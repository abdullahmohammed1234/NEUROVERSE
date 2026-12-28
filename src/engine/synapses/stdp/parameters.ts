import type {
  SimulationParameterSpec,
  SimulationParameters,
  SimulationSettings,
} from '../../core/simulation';
import {
  mergeValidationResults,
  validationIssue,
  validationResult,
  type ValidationIssue,
  type ValidationResult,
} from '../../core/validation';

/**
 * Pair-based spike-timing-dependent plasticity (STDP).
 *
 * Timing convention: Δt = t_post − t_pre.
 *   Δt > 0 (pre before post): potentiation  Δw = +A_+ exp(−Δt / τ_+)
 *   Δt < 0 (post before pre): depression    Δw = −A_− exp(+Δt / τ_−)
 *   Δt = 0:                   no change     Δw = 0
 *
 * Weight update: w_new = clip(w + Δw, w_min, w_max).
 *
 * Multi-pair protocol: all-to-all pairing. Every (presynaptic, postsynaptic)
 * spike pair contributes once, applied at the later spike's time in
 * chronological order, with clipping after each pair. No nearest-neighbor or
 * mixed pairing is used.
 *
 * Units: time in ms, weights and amplitudes in dimensionless weight units.
 * No React, no DOM.
 */

export const STDP_MODEL_ID = 'memora-stdp';
export const STDP_MODEL_VERSION = '1.0.0';
export const STDP_MODEL_NAME = 'Pair-based spike-timing-dependent plasticity (STDP)';
export const STDP_EXPERIMENT_ID = 'memora-stdp-pair-protocol';

/** Single-pair timing and multi-pair protocol times must lie in [0, 100] ms. */
export const STDP_PROTOCOL_WINDOW_MS = 100;
export const STDP_MAX_TRAIN_SPIKES = 8;
export const STDP_MAX_PAIRS = STDP_MAX_TRAIN_SPIKES * STDP_MAX_TRAIN_SPIKES;
export const STDP_TIME_EPSILON = 1e-9;

export interface StdpParameters extends SimulationParameters {
  /** Potentiation amplitude A_+ (dimensionless weight units). */
  aPlus: number;
  /** Depression amplitude A_− (dimensionless weight units). */
  aMinus: number;
  /** Potentiation time constant τ_+, ms. */
  tauPlusMs: number;
  /** Depression time constant τ_−, ms. */
  tauMinusMs: number;
  /** Initial synaptic weight before any pairing. */
  initialWeight: number;
  /** Lower weight bound w_min. */
  minWeight: number;
  /** Upper weight bound w_max. */
  maxWeight: number;
  /** Presynaptic spike time for the single-pair evaluation, ms. */
  preSpikeMs: number;
  /** Postsynaptic spike time for the single-pair evaluation, ms. */
  postSpikeMs: number;
  /** Presynaptic spike train for the multi-pair protocol, ms, strictly increasing. */
  preTrainMs: readonly number[];
  /** Postsynaptic spike train for the multi-pair protocol, ms, strictly increasing. */
  postTrainMs: readonly number[];
}

/** Illustrative teaching defaults; not universal biological constants. */
export const DEFAULT_STDP_PARAMETERS: Readonly<StdpParameters> = Object.freeze({
  aPlus: 0.05,
  aMinus: 0.05,
  tauPlusMs: 20,
  tauMinusMs: 20,
  initialWeight: 0.5,
  minWeight: 0,
  maxWeight: 1,
  preSpikeMs: 20,
  postSpikeMs: 30,
  preTrainMs: Object.freeze([10, 30, 50]) as readonly number[],
  postTrainMs: Object.freeze([25, 45, 65]) as readonly number[],
});

export const DEFAULT_STDP_SETTINGS: Readonly<SimulationSettings> = Object.freeze({
  dt: 1,
  duration: STDP_PROTOCOL_WINDOW_MS,
  unit: 'ms',
});

export type StdpParameterKey = keyof StdpParameters & string;

export const STDP_PARAMETER_SPECS: readonly SimulationParameterSpec<StdpParameterKey>[] = [
  {
    key: 'aPlus',
    label: 'Potentiation amplitude A+',
    description: 'Weight increment for a pre-before-post pair at Δt → 0+.',
    unit: 'weight',
    defaultValue: DEFAULT_STDP_PARAMETERS.aPlus,
    min: 0.001,
    max: 0.5,
    step: 0.005,
  },
  {
    key: 'aMinus',
    label: 'Depression amplitude A−',
    description: 'Weight decrement for a post-before-pre pair at Δt → 0−.',
    unit: 'weight',
    defaultValue: DEFAULT_STDP_PARAMETERS.aMinus,
    min: 0.001,
    max: 0.5,
    step: 0.005,
  },
  {
    key: 'tauPlusMs',
    label: 'Potentiation time constant τ+',
    description: 'Decay time constant of the potentiation branch.',
    unit: 'ms',
    defaultValue: DEFAULT_STDP_PARAMETERS.tauPlusMs,
    min: 1,
    max: 100,
    step: 1,
  },
  {
    key: 'tauMinusMs',
    label: 'Depression time constant τ−',
    description: 'Decay time constant of the depression branch.',
    unit: 'ms',
    defaultValue: DEFAULT_STDP_PARAMETERS.tauMinusMs,
    min: 1,
    max: 100,
    step: 1,
  },
  {
    key: 'initialWeight',
    label: 'Initial weight w',
    description: 'Starting synaptic weight before the update.',
    unit: 'weight',
    defaultValue: DEFAULT_STDP_PARAMETERS.initialWeight,
    min: 0,
    max: 2,
    step: 0.01,
  },
  {
    key: 'minWeight',
    label: 'Minimum weight w_min',
    description: 'Lower bound applied after every pair update.',
    unit: 'weight',
    defaultValue: DEFAULT_STDP_PARAMETERS.minWeight,
    min: 0,
    max: 2,
    step: 0.01,
  },
  {
    key: 'maxWeight',
    label: 'Maximum weight w_max',
    description: 'Upper bound applied after every pair update.',
    unit: 'weight',
    defaultValue: DEFAULT_STDP_PARAMETERS.maxWeight,
    min: 0.01,
    max: 2,
    step: 0.01,
  },
  {
    key: 'preSpikeMs',
    label: 'Presynaptic spike time',
    description: 'Time of the presynaptic spike in the single-pair evaluation.',
    unit: 'ms',
    defaultValue: DEFAULT_STDP_PARAMETERS.preSpikeMs,
    min: 0,
    max: STDP_PROTOCOL_WINDOW_MS,
    step: 0.5,
  },
  {
    key: 'postSpikeMs',
    label: 'Postsynaptic spike time',
    description: 'Time of the postsynaptic spike in the single-pair evaluation.',
    unit: 'ms',
    defaultValue: DEFAULT_STDP_PARAMETERS.postSpikeMs,
    min: 0,
    max: STDP_PROTOCOL_WINDOW_MS,
    step: 0.5,
  },
  {
    key: 'preTrainMs',
    label: 'Presynaptic spike train',
    description: 'Presynaptic spike times (ms) for the all-to-all multi-pair protocol.',
    unit: 'ms',
    defaultValue: DEFAULT_STDP_PARAMETERS.preTrainMs,
  },
  {
    key: 'postTrainMs',
    label: 'Postsynaptic spike train',
    description: 'Postsynaptic spike times (ms) for the all-to-all multi-pair protocol.',
    unit: 'ms',
    defaultValue: DEFAULT_STDP_PARAMETERS.postTrainMs,
  },
];

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function checkFinite(issues: ValidationIssue[], path: string, value: unknown, label: string): boolean {
  if (!isFiniteNumber(value)) {
    issues.push(validationIssue(path, `${label} must be a finite number.`));
    return false;
  }
  return true;
}

function validateSpikeTrain(
  issues: ValidationIssue[],
  path: string,
  value: unknown,
  label: string,
): void {
  if (!Array.isArray(value) || value.some((item) => !isFiniteNumber(item))) {
    issues.push(validationIssue(path, `${label} must be a list of finite spike times in ms.`));
    return;
  }
  if (value.length < 1 || value.length > STDP_MAX_TRAIN_SPIKES) {
    issues.push(
      validationIssue(path, `${label} must contain between 1 and ${STDP_MAX_TRAIN_SPIKES} spike times.`),
    );
    return;
  }
  let outOfWindow = false;
  let notIncreasing = false;
  for (let index = 0; index < value.length; index += 1) {
    const time = value[index] as number;
    if (time < 0 || time > STDP_PROTOCOL_WINDOW_MS) outOfWindow = true;
    if (index > 0 && time <= (value[index - 1] as number)) notIncreasing = true;
  }
  if (outOfWindow) {
    issues.push(
      validationIssue(
        path,
        `${label} must lie between 0 and ${STDP_PROTOCOL_WINDOW_MS} ms.`,
      ),
    );
  }
  if (notIncreasing) {
    issues.push(validationIssue(path, `${label} must be strictly increasing.`));
  }
}

/** Validate STDP rule parameters, single-pair timing, and both spike trains. */
export function validateStdpParameters(params: StdpParameters): ValidationResult {
  const issues: ValidationIssue[] = [];

  const finite: Record<string, boolean> = {};
  const scalarKeys: [StdpParameterKey, string][] = [
    ['aPlus', 'Potentiation amplitude'],
    ['aMinus', 'Depression amplitude'],
    ['tauPlusMs', 'Potentiation time constant'],
    ['tauMinusMs', 'Depression time constant'],
    ['initialWeight', 'Initial weight'],
    ['minWeight', 'Minimum weight'],
    ['maxWeight', 'Maximum weight'],
    ['preSpikeMs', 'Presynaptic spike time'],
    ['postSpikeMs', 'Postsynaptic spike time'],
  ];
  for (const [key, label] of scalarKeys) {
    finite[key] = checkFinite(issues, key, params[key], label);
  }

  if (finite.aPlus && params.aPlus <= 0) {
    issues.push(validationIssue('aPlus', 'Potentiation amplitude must be greater than zero.'));
  }
  if (finite.aMinus && params.aMinus <= 0) {
    issues.push(validationIssue('aMinus', 'Depression amplitude must be greater than zero.'));
  }
  if (finite.tauPlusMs && params.tauPlusMs <= 0) {
    issues.push(validationIssue('tauPlusMs', 'Potentiation time constant must be greater than zero.'));
  }
  if (finite.tauMinusMs && params.tauMinusMs <= 0) {
    issues.push(validationIssue('tauMinusMs', 'Depression time constant must be greater than zero.'));
  }
  if (finite.minWeight && params.minWeight < 0) {
    issues.push(validationIssue('minWeight', 'Minimum weight must be zero or greater.'));
  }
  if (finite.minWeight && finite.maxWeight && params.maxWeight <= params.minWeight) {
    issues.push(validationIssue('maxWeight', 'Maximum weight must be greater than the minimum weight.'));
  }
  if (
    finite.initialWeight &&
    finite.minWeight &&
    finite.maxWeight &&
    params.maxWeight > params.minWeight &&
    (params.initialWeight < params.minWeight || params.initialWeight > params.maxWeight)
  ) {
    issues.push(
      validationIssue('initialWeight', 'Initial weight must lie between the minimum and maximum weight.'),
    );
  }
  if (finite.preSpikeMs && (params.preSpikeMs < 0 || params.preSpikeMs > STDP_PROTOCOL_WINDOW_MS)) {
    issues.push(
      validationIssue(
        'preSpikeMs',
        `Presynaptic spike time must lie between 0 and ${STDP_PROTOCOL_WINDOW_MS} ms.`,
      ),
    );
  }
  if (finite.postSpikeMs && (params.postSpikeMs < 0 || params.postSpikeMs > STDP_PROTOCOL_WINDOW_MS)) {
    issues.push(
      validationIssue(
        'postSpikeMs',
        `Postsynaptic spike time must lie between 0 and ${STDP_PROTOCOL_WINDOW_MS} ms.`,
      ),
    );
  }

  validateSpikeTrain(issues, 'preTrainMs', params.preTrainMs, 'Presynaptic spike times');
  validateSpikeTrain(issues, 'postTrainMs', params.postTrainMs, 'Postsynaptic spike times');

  return validationResult(issues);
}

/** Validate multi-pair protocol settings. The window must cover all spike pairs. */
export function validateStdpSettings(settings: SimulationSettings): ValidationResult {
  const issues: ValidationIssue[] = [];

  if (settings.unit !== 'ms') {
    issues.push(validationIssue('unit', 'STDP protocol simulations use milliseconds (unit must be "ms").'));
  }
  const dtFinite = checkFinite(issues, 'dt', settings.dt, 'Protocol timestep');
  const durationFinite = checkFinite(issues, 'duration', settings.duration, 'Protocol window');
  if (dtFinite && settings.dt <= 0) {
    issues.push(validationIssue('dt', 'Protocol timestep must be greater than zero.'));
  }
  if (durationFinite && settings.duration < STDP_PROTOCOL_WINDOW_MS) {
    issues.push(
      validationIssue(
        'duration',
        `Protocol window must be at least ${STDP_PROTOCOL_WINDOW_MS} ms so that every spike pair is included.`,
      ),
    );
  }
  if (durationFinite && settings.duration > 1000) {
    issues.push(validationIssue('duration', 'Protocol window must not exceed 1000 ms.'));
  }
  if (dtFinite && durationFinite && settings.dt > 0 && settings.duration > 0 && settings.dt > settings.duration) {
    issues.push(validationIssue('dt', 'Protocol timestep must not exceed the protocol window.'));
  }

  return validationResult(issues);
}

export function validateStdpConfiguration(
  params: StdpParameters,
  settings: SimulationSettings = DEFAULT_STDP_SETTINGS,
): ValidationResult {
  return mergeValidationResults(validateStdpParameters(params), validateStdpSettings(settings));
}

export type StdpClassification = 'potentiation' | 'depression' | 'none';

/**
 * Pair-based STDP window Δw(Δt). Δt = t_post − t_pre, in ms.
 * Δt = 0 gives exactly zero change under this convention.
 */
export function stdpDeltaWeight(deltaTMs: number, params: StdpParameters): number {
  if (!Number.isFinite(deltaTMs)) {
    throw new RangeError('Timing difference Δt must be finite.');
  }
  if (deltaTMs === 0) return 0;
  if (deltaTMs > 0) {
    return params.aPlus * Math.exp(-deltaTMs / params.tauPlusMs);
  }
  return -params.aMinus * Math.exp(deltaTMs / params.tauMinusMs);
}

export function classifyStdpDeltaT(deltaTMs: number): StdpClassification {
  if (!Number.isFinite(deltaTMs)) {
    throw new RangeError('Timing difference Δt must be finite.');
  }
  if (deltaTMs > 0) return 'potentiation';
  if (deltaTMs < 0) return 'depression';
  return 'none';
}

export function clipStdpWeight(weight: number, params: StdpParameters): number {
  return Math.min(params.maxWeight, Math.max(params.minWeight, weight));
}

export interface StdpPairUpdate {
  readonly weightBefore: number;
  readonly rawWeight: number;
  readonly deltaWeight: number;
  readonly weightAfter: number;
  readonly clipped: boolean;
  readonly classification: StdpClassification;
}

/** Apply one pair update: Δw from the window, then clip to [w_min, w_max]. */
export function applyStdpPair(weight: number, deltaTMs: number, params: StdpParameters): StdpPairUpdate {
  const deltaWeight = stdpDeltaWeight(deltaTMs, params);
  const rawWeight = weight + deltaWeight;
  const weightAfter = clipStdpWeight(rawWeight, params);
  return {
    weightBefore: weight,
    rawWeight,
    deltaWeight,
    weightAfter,
    clipped: weightAfter !== rawWeight,
    classification: classifyStdpDeltaT(deltaTMs),
  };
}

/** Parse single-pair evaluation for the current parameters (pure). */
export function evaluateStdpPair(params: StdpParameters): StdpPairUpdate & { readonly deltaTMs: number } {
  const deltaTMs = params.postSpikeMs - params.preSpikeMs;
  return { deltaTMs, ...applyStdpPair(params.initialWeight, deltaTMs, params) };
}

