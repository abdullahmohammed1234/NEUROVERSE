import type {
  SimulationParameterSpec,
  SimulationParameters,
  SimulationSettings,
} from '../../core/simulation';
import {
  mergeValidationResults,
  validationIssue,
  validationResult,
  validationSuccess,
  type ValidationIssue,
  type ValidationResult,
} from '../../core/validation';

/**
 * Leaky integrate-and-fire (LIF) neuron: parameters, units, defaults, and
 * input-current protocols. Pure data and pure functions only; no React or DOM.
 *
 * Units (consistent because MΩ × nA = mV):
 *   voltage mV · resistance MΩ · time constant ms · current nA · time ms
 */

export const LIF_MODEL_ID = 'neurogenesis-lif';
export const LIF_MODEL_VERSION = '1.0.0';
export const LIF_MODEL_NAME = 'Leaky integrate-and-fire neuron (LIF)';

export const LIF_PROTOCOL_OPTIONS = ['constant', 'step', 'pulse'] as const;
export type LifInputProtocol = (typeof LIF_PROTOCOL_OPTIONS)[number];

export interface LifParameters extends SimulationParameters {
  /** Resting (leak reversal) potential V_rest, mV. */
  restingPotential: number;
  /** Spike threshold V_th, mV. Must exceed both resting and reset potential. */
  threshold: number;
  /** Reset potential V_reset after a spike, mV. */
  resetPotential: number;
  /** Membrane resistance R, MΩ. */
  membraneResistance: number;
  /** Membrane time constant τ_m, ms. */
  membraneTimeConstant: number;
  /** Refractory clamp duration τ_ref, ms. */
  refractoryPeriod: number;
  /** Input-current protocol: constant, step, or pulse. */
  inputProtocol: LifInputProtocol;
  /** Constant current, step level, or pulse amplitude, nA. */
  currentAmplitude: number;
  /** Baseline current outside the step, nA (step protocol only). */
  baselineCurrent: number;
  /** Step onset, ms (step protocol only). */
  stepStart: number;
  /** Step duration, ms (step protocol only). */
  stepDuration: number;
  /** Pulse onset, ms (pulse protocol only). */
  pulseStart: number;
  /** Pulse duration, ms (pulse protocol only). */
  pulseDuration: number;
}

/** Valid illustrative defaults for teaching. Not universal biological constants. */
export const DEFAULT_LIF_PARAMETERS: Readonly<LifParameters> = Object.freeze({
  restingPotential: -70,
  threshold: -55,
  resetPotential: -75,
  membraneResistance: 10,
  membraneTimeConstant: 20,
  refractoryPeriod: 2,
  inputProtocol: 'step',
  currentAmplitude: 2,
  baselineCurrent: 0,
  stepStart: 50,
  stepDuration: 300,
  pulseStart: 50,
  pulseDuration: 100,
});

export const DEFAULT_LIF_SETTINGS: Readonly<SimulationSettings> = Object.freeze({
  dt: 0.1,
  duration: 500,
  unit: 'ms',
});

export type LifParameterKey = keyof LifParameters & string;

export const LIF_PARAMETER_SPECS: readonly SimulationParameterSpec<LifParameterKey>[] = [
  {
    key: 'restingPotential',
    label: 'Resting potential',
    description: 'Leak reversal potential V_rest that the passive membrane relaxes toward.',
    unit: 'mV',
    defaultValue: DEFAULT_LIF_PARAMETERS.restingPotential,
    min: -90,
    max: -45,
    step: 1,
  },
  {
    key: 'threshold',
    label: 'Spike threshold',
    description: 'Voltage V_th at which a spike is recorded and the membrane resets.',
    unit: 'mV',
    defaultValue: DEFAULT_LIF_PARAMETERS.threshold,
    min: -75,
    max: -20,
    step: 1,
  },
  {
    key: 'resetPotential',
    label: 'Reset potential',
    description: 'Voltage V_reset held immediately after a spike and during the refractory clamp.',
    unit: 'mV',
    defaultValue: DEFAULT_LIF_PARAMETERS.resetPotential,
    min: -90,
    max: -45,
    step: 1,
  },
  {
    key: 'membraneResistance',
    label: 'Membrane resistance',
    description: 'Input resistance R. Current times resistance gives the steady-state voltage shift.',
    unit: 'MΩ',
    defaultValue: DEFAULT_LIF_PARAMETERS.membraneResistance,
    min: 1,
    max: 100,
    step: 1,
  },
  {
    key: 'membraneTimeConstant',
    label: 'Membrane time constant',
    description: 'Leak time constant τ_m = R·C. Sets how fast the voltage relaxes.',
    unit: 'ms',
    defaultValue: DEFAULT_LIF_PARAMETERS.membraneTimeConstant,
    min: 1,
    max: 100,
    step: 1,
  },
  {
    key: 'refractoryPeriod',
    label: 'Refractory period',
    description: 'Time τ_ref after each spike during which voltage is held at reset.',
    unit: 'ms',
    defaultValue: DEFAULT_LIF_PARAMETERS.refractoryPeriod,
    min: 0,
    max: 20,
    step: 0.5,
  },
  {
    key: 'inputProtocol',
    label: 'Input protocol',
    description: 'How injected current I(t) changes over the simulated window.',
    defaultValue: DEFAULT_LIF_PARAMETERS.inputProtocol,
    options: LIF_PROTOCOL_OPTIONS,
  },
  {
    key: 'currentAmplitude',
    label: 'Current amplitude',
    description: 'Constant current, step level, or pulse amplitude in nA.',
    unit: 'nA',
    defaultValue: DEFAULT_LIF_PARAMETERS.currentAmplitude,
    min: -5,
    max: 10,
    step: 0.1,
  },
  {
    key: 'baselineCurrent',
    label: 'Baseline current',
    description: 'Current outside the step, in nA. Used by the step protocol only.',
    unit: 'nA',
    defaultValue: DEFAULT_LIF_PARAMETERS.baselineCurrent,
    min: -5,
    max: 10,
    step: 0.1,
  },
  {
    key: 'stepStart',
    label: 'Step onset',
    description: 'Time at which the step current begins, in ms.',
    unit: 'ms',
    defaultValue: DEFAULT_LIF_PARAMETERS.stepStart,
    min: 0,
    max: 2000,
    step: 1,
  },
  {
    key: 'stepDuration',
    label: 'Step duration',
    description: 'Length of the step plateau before returning to baseline, in ms.',
    unit: 'ms',
    defaultValue: DEFAULT_LIF_PARAMETERS.stepDuration,
    min: 0.1,
    max: 2000,
    step: 1,
  },
  {
    key: 'pulseStart',
    label: 'Pulse onset',
    description: 'Time at which the current pulse begins, in ms.',
    unit: 'ms',
    defaultValue: DEFAULT_LIF_PARAMETERS.pulseStart,
    min: 0,
    max: 2000,
    step: 1,
  },
  {
    key: 'pulseDuration',
    label: 'Pulse duration',
    description: 'Length of the current pulse, in ms.',
    unit: 'ms',
    defaultValue: DEFAULT_LIF_PARAMETERS.pulseDuration,
    min: 0.1,
    max: 2000,
    step: 1,
  },
];

/** Tolerance used to compare simulated times. */
export const TIME_EPSILON = 1e-9;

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

/**
 * Injected current I(t) at time t (ms), in nA. Right-continuous, half-open
 * intervals: a step or pulse is active for start <= t < start + duration.
 */
export function inputCurrentAt(timeMs: number, params: LifParameters): number {
  switch (params.inputProtocol) {
    case 'constant':
      return params.currentAmplitude;
    case 'step':
      return timeMs >= params.stepStart && timeMs < params.stepStart + params.stepDuration
        ? params.currentAmplitude
        : params.baselineCurrent;
    case 'pulse':
      return timeMs >= params.pulseStart && timeMs < params.pulseStart + params.pulseDuration
        ? params.currentAmplitude
        : 0;
    default:
      return 0;
  }
}

/**
 * Earliest time after `timeMs` at which I(t) can change, or null for a
 * constant protocol. Used to split a timestep so the exact solution is applied
 * to each piecewise-constant current segment.
 */
export function nextProtocolBoundaryAfter(timeMs: number, params: LifParameters): number | null {
  let boundaries: readonly number[];
  if (params.inputProtocol === 'step') {
    boundaries = [params.stepStart, params.stepStart + params.stepDuration];
  } else if (params.inputProtocol === 'pulse') {
    boundaries = [params.pulseStart, params.pulseStart + params.pulseDuration];
  } else {
    return null;
  }
  let next: number | null = null;
  for (const boundary of boundaries) {
    // Strict comparison: a boundary within floating-point noise below or at
    // `timeMs` has already been crossed; one just above it is still split out
    // so the exact constant-current solution is applied on each side.
    if (boundary > timeMs && (next === null || boundary < next)) {
      next = boundary;
    }
  }
  return next;
}

/** Validate model parameters. Returns errors (block a run) and no warnings. */
export function validateLifParameters(params: LifParameters): ValidationResult {
  const issues: ValidationIssue[] = [];

  const keyFinite: [LifParameterKey, string][] = [
    ['restingPotential', 'Resting potential'],
    ['threshold', 'Threshold'],
    ['resetPotential', 'Reset potential'],
    ['membraneResistance', 'Membrane resistance'],
    ['membraneTimeConstant', 'Membrane time constant'],
    ['refractoryPeriod', 'Refractory period'],
    ['currentAmplitude', 'Current amplitude'],
    ['baselineCurrent', 'Baseline current'],
    ['stepStart', 'Step onset'],
    ['stepDuration', 'Step duration'],
    ['pulseStart', 'Pulse onset'],
    ['pulseDuration', 'Pulse duration'],
  ];
  const finite: Record<string, boolean> = {};
  for (const [key, label] of keyFinite) {
    finite[key] = checkFinite(issues, key, params[key], label);
  }

  if (!LIF_PROTOCOL_OPTIONS.includes(params.inputProtocol)) {
    issues.push(
      validationIssue('inputProtocol', 'Input protocol must be constant, step, or pulse.'),
    );
  }

  if (finite.membraneTimeConstant && params.membraneTimeConstant <= 0) {
    issues.push(validationIssue('membraneTimeConstant', 'Membrane time constant must be greater than zero.'));
  }
  if (finite.membraneResistance && params.membraneResistance <= 0) {
    issues.push(validationIssue('membraneResistance', 'Membrane resistance must be greater than zero.'));
  }
  if (finite.refractoryPeriod && params.refractoryPeriod < 0) {
    issues.push(validationIssue('refractoryPeriod', 'Refractory period must be zero or greater.'));
  }
  if (finite.threshold && finite.resetPotential && params.threshold <= params.resetPotential) {
    issues.push(validationIssue('threshold', 'Threshold must be greater than the reset potential.'));
  }
  if (finite.threshold && finite.restingPotential && params.threshold <= params.restingPotential) {
    issues.push(validationIssue('threshold', 'Threshold must be greater than the resting potential.'));
  }
  if (finite.stepStart && params.stepStart < 0) {
    issues.push(validationIssue('stepStart', 'Step onset must be zero or greater.'));
  }
  if (finite.stepDuration && params.stepDuration <= 0) {
    issues.push(validationIssue('stepDuration', 'Step duration must be greater than zero.'));
  }
  if (finite.pulseStart && params.pulseStart < 0) {
    issues.push(validationIssue('pulseStart', 'Pulse onset must be zero or greater.'));
  }
  if (finite.pulseDuration && params.pulseDuration <= 0) {
    issues.push(validationIssue('pulseDuration', 'Pulse duration must be greater than zero.'));
  }

  return validationResult(issues);
}

/** Validate simulation settings. LIF uses milliseconds only. */
export function validateLifSettings(settings: SimulationSettings): ValidationResult {
  const issues: ValidationIssue[] = [];

  if (settings.unit !== 'ms') {
    issues.push(validationIssue('unit', 'LIF simulations use milliseconds (unit must be "ms").'));
  }
  const dtFinite = checkFinite(issues, 'dt', settings.dt, 'Timestep');
  const durationFinite = checkFinite(issues, 'duration', settings.duration, 'Simulation duration');

  if (dtFinite && settings.dt <= 0) {
    issues.push(validationIssue('dt', 'Timestep must be greater than zero.'));
  }
  if (durationFinite && settings.duration <= 0) {
    issues.push(validationIssue('duration', 'Simulation duration must be greater than zero.'));
  }
  if (dtFinite && durationFinite && settings.dt > 0 && settings.duration > 0 && settings.dt > settings.duration) {
    issues.push(validationIssue('dt', 'Timestep must not exceed the simulation duration.'));
  }
  if (settings.recordInterval !== undefined) {
    const recordFinite = checkFinite(
      issues,
      'recordInterval',
      settings.recordInterval,
      'Record interval',
    );
    if (recordFinite && settings.recordInterval <= 0) {
      issues.push(validationIssue('recordInterval', 'Record interval must be greater than zero.'));
    }
  }

  return validationResult(issues);
}

export function validateLifInitialVoltage(
  initialVoltage: number,
  params: LifParameters,
): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (!isFiniteNumber(initialVoltage)) {
    issues.push(validationIssue('initialConditions.voltage', 'Initial membrane potential must be a finite number.'));
  } else if (isFiniteNumber(params.threshold) && initialVoltage >= params.threshold) {
    issues.push(
      validationIssue(
        'initialConditions.voltage',
        'Initial membrane potential must be below threshold. Use reset or resting potential as a starting point.',
      ),
    );
  }
  return issues.length === 0 ? validationSuccess() : validationResult(issues);
}

/** Full validation of a runnable LIF configuration. */
export function validateLifConfiguration(
  params: LifParameters,
  settings: SimulationSettings,
  initialVoltage: number = params.restingPotential,
): ValidationResult {
  const results = [validateLifParameters(params), validateLifSettings(settings)];
  if (isFiniteNumber(params.threshold)) {
    results.push(validateLifInitialVoltage(initialVoltage, params));
  }
  return mergeValidationResults(...results);
}
