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
import type { LifParameters } from '../../neurons/lif';

/**
 * NEUROSYNTH Model B — small current-based spiking network.
 *
 * Three input neurons send spike trains to two output neurons. Each input→output
 * connection is a current-based exponential synapse with weight w (nA) and
 * shared decay constant τ_s = 10 ms:
 *
 *     τ_s dI_s/dt = −I_s
 *     I_s(t⁺) = I_s(t⁻) + w    for each presynaptic spike
 *
 * The output neuron receives I_syn(t) = Σ_inputs I_s(t) as its injected current
 * and is integrated by the existing LIF engine (exact subthreshold solution,
 * threshold −55 mV, reset −75 mV, rest −70 mV, R = 10 MΩ, τ_m = 20 ms,
 * refractory period 2 ms, interpolated spike crossings).
 *
 * Event and timestep handling (Δ t = settings.dt, default 1 ms):
 *   I_k = I_(k−1) · exp(−Δt/τ_s) + Σ_{t_e ∈ (t_(k−1), t_k]} w · exp(−(t_k − t_e)/τ_s)
 * The resulting I_k is held constant over the LIF step from t_(k−1) to t_k.
 * Because I_k includes every input spike in (t_(k−1), t_k], it is evaluated at
 * the step end and then applied across the step ending at t_k. A sub-step input
 * spike can therefore affect the output membrane before its exact arrival time.
 * This is a first-order end-boundary approximation of the continuous drive;
 * smaller Δt resolves sub-step timing more finely.
 *
 * Input spike trains:
 * - regular: deterministic, spike m of input i at (m + 0.5) · 1000 / rate_i ms,
 *   strictly before the simulated duration. No random numbers are used.
 * - poisson: homogeneous Poisson trains with rate r_i, generated in input order
 *   1, 2, 3 from successive mulberry32(seed) draws: each inter-arrival interval
 *   is −ln(1 − u) · 1000 / r_i ms.
 *
 * Units: time ms, rate Hz (spikes/s), weight nA, synaptic current nA, membrane
 * potential mV (MΩ × nA = mV).
 */

export const SPIKING_MODEL_ID = 'neurosynth-spiking-network';
export const SPIKING_MODEL_VERSION = '1.0.0';
export const SPIKING_MODEL_NAME = 'Current-based spiking network with LIF output neurons';
export const SPIKING_EXPERIMENT_ID = 'neurosynth-n02-spiking-network';

export const SPIKING_INPUT_COUNT = 3;
export const SPIKING_OUTPUT_COUNT = 2;
export const SPIKING_INPUT_MODES = ['regular', 'poisson'] as const;
export const SPIKING_TAU_SYN_MS = 10;
export const SPIKING_MAX_SEED = 4294967295;
export const SPIKING_MIN_RATE_HZ = 5;
export const SPIKING_MAX_RATE_HZ = 200;
export const SPIKING_MIN_WEIGHT_NA = -10;
export const SPIKING_MAX_WEIGHT_NA = 10;
export const SPIKING_MIN_DT_MS = 0.25;
export const SPIKING_MAX_DT_MS = 2;
export const SPIKING_MIN_DURATION_MS = 20;
export const SPIKING_MAX_DURATION_MS = 1000;
export const SPIKING_MAX_STEPS = 4000;

export type SpikingInputMode = (typeof SPIKING_INPUT_MODES)[number];

export interface SpikingNetworkParameters extends SimulationParameters {
  /** Input spike-train model: regular (deterministic) or seeded Poisson. */
  inputMode: SpikingInputMode;
  /** Mean firing rate of input 1, Hz. */
  rate1Hz: number;
  /** Mean firing rate of input 2, Hz. */
  rate2Hz: number;
  /** Mean firing rate of input 3, Hz. */
  rate3Hz: number;
  /** Weight input 1 → output 1, nA (excitatory positive, inhibitory negative). */
  w11: number;
  /** Weight input 2 → output 1, nA. */
  w21: number;
  /** Weight input 3 → output 1, nA. */
  w31: number;
  /** Weight input 1 → output 2, nA. */
  w12: number;
  /** Weight input 2 → output 2, nA. */
  w22: number;
  /** Weight input 3 → output 2, nA. */
  w32: number;
  /** Seed for Poisson input trains; unused when inputMode is regular. */
  seed: number;
}

export type SpikingNetworkParameterKey = keyof SpikingNetworkParameters & string;

export const DEFAULT_SPIKING_NETWORK_PARAMETERS: SpikingNetworkParameters = {
  inputMode: 'regular',
  rate1Hz: 40,
  rate2Hz: 80,
  rate3Hz: 120,
  w11: 1,
  w21: 1.5,
  w31: 2,
  w12: 1,
  w22: 1.5,
  w32: -2,
  seed: 11,
};

export const DEFAULT_SPIKING_NETWORK_SETTINGS: SimulationSettings = {
  dt: 1,
  duration: 200,
  unit: 'ms',
};

/**
 * Fixed LIF parameters for the two output neurons. The injected current is
 * replaced at every step by that neuron's synaptic current, so the passive and
 * threshold/reset constants below are the only neuron parameters used.
 */
export const SPIKING_LIF_PARAMETERS: LifParameters = {
  restingPotential: -70,
  threshold: -55,
  resetPotential: -75,
  membraneResistance: 10,
  membraneTimeConstant: 20,
  refractoryPeriod: 2,
  inputProtocol: 'constant',
  currentAmplitude: 0,
  baselineCurrent: 0,
  stepStart: 0,
  stepDuration: 1,
  pulseStart: 0,
  pulseDuration: 1,
};

export const SPIKING_WEIGHT_KEYS = ['w11', 'w21', 'w31', 'w12', 'w22', 'w32'] as const;
export const SPIKING_RATE_KEYS = ['rate1Hz', 'rate2Hz', 'rate3Hz'] as const;

export const SPIKING_PARAMETER_SPECS: readonly SimulationParameterSpec<SpikingNetworkParameterKey>[] = [
  {
    key: 'inputMode',
    label: 'Input spike trains',
    description: 'Regular (deterministic, evenly spaced) or Poisson (seeded random timing).',
    defaultValue: DEFAULT_SPIKING_NETWORK_PARAMETERS.inputMode,
    options: SPIKING_INPUT_MODES,
  },
  { key: 'rate1Hz', label: 'Input 1 rate', description: 'Mean firing rate of input 1, Hz.', unit: 'Hz', defaultValue: DEFAULT_SPIKING_NETWORK_PARAMETERS.rate1Hz, min: SPIKING_MIN_RATE_HZ, max: SPIKING_MAX_RATE_HZ, step: 1 },
  { key: 'rate2Hz', label: 'Input 2 rate', description: 'Mean firing rate of input 2, Hz.', unit: 'Hz', defaultValue: DEFAULT_SPIKING_NETWORK_PARAMETERS.rate2Hz, min: SPIKING_MIN_RATE_HZ, max: SPIKING_MAX_RATE_HZ, step: 1 },
  { key: 'rate3Hz', label: 'Input 3 rate', description: 'Mean firing rate of input 3, Hz.', unit: 'Hz', defaultValue: DEFAULT_SPIKING_NETWORK_PARAMETERS.rate3Hz, min: SPIKING_MIN_RATE_HZ, max: SPIKING_MAX_RATE_HZ, step: 1 },
  { key: 'w11', label: 'Weight input 1 → output 1', description: 'Synaptic weight, nA per spike.', unit: 'nA', defaultValue: DEFAULT_SPIKING_NETWORK_PARAMETERS.w11, min: SPIKING_MIN_WEIGHT_NA, max: SPIKING_MAX_WEIGHT_NA, step: 0.1 },
  { key: 'w21', label: 'Weight input 2 → output 1', description: 'Synaptic weight, nA per spike.', unit: 'nA', defaultValue: DEFAULT_SPIKING_NETWORK_PARAMETERS.w21, min: SPIKING_MIN_WEIGHT_NA, max: SPIKING_MAX_WEIGHT_NA, step: 0.1 },
  { key: 'w31', label: 'Weight input 3 → output 1', description: 'Synaptic weight, nA per spike.', unit: 'nA', defaultValue: DEFAULT_SPIKING_NETWORK_PARAMETERS.w31, min: SPIKING_MIN_WEIGHT_NA, max: SPIKING_MAX_WEIGHT_NA, step: 0.1 },
  { key: 'w12', label: 'Weight input 1 → output 2', description: 'Synaptic weight, nA per spike.', unit: 'nA', defaultValue: DEFAULT_SPIKING_NETWORK_PARAMETERS.w12, min: SPIKING_MIN_WEIGHT_NA, max: SPIKING_MAX_WEIGHT_NA, step: 0.1 },
  { key: 'w22', label: 'Weight input 2 → output 2', description: 'Synaptic weight, nA per spike.', unit: 'nA', defaultValue: DEFAULT_SPIKING_NETWORK_PARAMETERS.w22, min: SPIKING_MIN_WEIGHT_NA, max: SPIKING_MAX_WEIGHT_NA, step: 0.1 },
  { key: 'w32', label: 'Weight input 3 → output 2', description: 'Synaptic weight, nA per spike.', unit: 'nA', defaultValue: DEFAULT_SPIKING_NETWORK_PARAMETERS.w32, min: SPIKING_MIN_WEIGHT_NA, max: SPIKING_MAX_WEIGHT_NA, step: 0.1 },
  {
    key: 'seed',
    label: 'Poisson seed',
    description: 'Seed for mulberry32 Poisson input trains; unused for regular input.',
    defaultValue: DEFAULT_SPIKING_NETWORK_PARAMETERS.seed,
    min: 0,
    max: SPIKING_MAX_SEED,
    step: 1,
  },
];

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/** True when the input mode consumes the seeded Poisson generator. */
export function isSeededSpikingMode(params: SpikingNetworkParameters): boolean {
  return params.inputMode === 'poisson';
}

export function validateSpikingNetworkParameters(params: SpikingNetworkParameters): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (!SPIKING_INPUT_MODES.includes(params.inputMode)) {
    issues.push(validationIssue('inputMode', 'Input mode must be regular or poisson.'));
  }
  for (const key of SPIKING_RATE_KEYS) {
    const value = params[key];
    if (!isFiniteNumber(value)) {
      issues.push(validationIssue(key, 'Input rate must be a finite number.'));
    } else if (value < SPIKING_MIN_RATE_HZ || value > SPIKING_MAX_RATE_HZ) {
      issues.push(validationIssue(key, 'Input rate must lie between 5 and 200 Hz.'));
    }
  }
  for (const key of SPIKING_WEIGHT_KEYS) {
    const value = params[key];
    if (!isFiniteNumber(value)) {
      issues.push(validationIssue(key, 'Synaptic weight must be a finite number.'));
    } else if (value < SPIKING_MIN_WEIGHT_NA || value > SPIKING_MAX_WEIGHT_NA) {
      issues.push(validationIssue(key, 'Synaptic weight must lie between −10 and +10 nA.'));
    }
  }
  if (!isIntegerInRange(params.seed, 0, SPIKING_MAX_SEED)) {
    issues.push(validationIssue('seed', 'Poisson seed must be an integer from 0 to 4294967295.'));
  }
  return validationResult(issues);
}

export function validateSpikingNetworkSettings(settings: SimulationSettings): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (settings.unit !== 'ms') {
    issues.push(validationIssue('unit', 'Spiking-network settings use milliseconds (unit must be "ms").'));
  }
  const dtFinite = isFiniteNumber(settings.dt);
  const durationFinite = isFiniteNumber(settings.duration);
  if (!dtFinite) {
    issues.push(validationIssue('dt', 'Timestep must be a finite number.'));
  } else if (settings.dt < SPIKING_MIN_DT_MS || settings.dt > SPIKING_MAX_DT_MS) {
    issues.push(validationIssue('dt', 'Timestep must lie between 0.25 and 2 ms.'));
  }
  if (!durationFinite) {
    issues.push(validationIssue('duration', 'Duration must be a finite number.'));
  } else if (settings.duration < SPIKING_MIN_DURATION_MS || settings.duration > SPIKING_MAX_DURATION_MS) {
    issues.push(validationIssue('duration', 'Duration must lie between 20 and 1000 ms.'));
  }
  if (dtFinite && durationFinite && settings.dt > 0 && settings.duration > 0) {
    const stepCount = Math.round(settings.duration / settings.dt);
    if (Math.abs(stepCount - settings.duration / settings.dt) > 1e-9) {
      issues.push(validationIssue('duration', 'Duration must be an integer number of timesteps.'));
    } else if (stepCount > SPIKING_MAX_STEPS) {
      issues.push(validationIssue('dt', `Duration / dt must not exceed ${SPIKING_MAX_STEPS} steps.`));
    }
  }
  return validationResult(issues);
}

export function validateSpikingNetworkConfiguration(
  params: SpikingNetworkParameters,
  settings: SimulationSettings = DEFAULT_SPIKING_NETWORK_SETTINGS,
): ValidationResult {
  return mergeValidationResults(
    validateSpikingNetworkParameters(params),
    validateSpikingNetworkSettings(settings),
  );
}
