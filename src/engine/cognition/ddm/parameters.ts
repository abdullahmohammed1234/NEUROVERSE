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
 * COGNITION — Drift Diffusion Model (DDM) of two-choice decision making.
 *
 * Continuous process:
 *     dx = v dt + σ dW_t,     boundaries ±a, initial evidence x(0) = (2z − 1)·a
 * where v is drift rate (evidence per second), σ is diffusion magnitude
 * (evidence per √second), W_t is a standard Wiener process, z is the relative
 * starting point (0 = lower boundary, 0.5 = unbiased centre, 1 = upper
 * boundary), and a is the half-separation of the two symmetric boundaries.
 *
 * Discrete Euler–Maruyama approximation with step Δt (ms, converted to
 * seconds for the update):
 *     x_(k+1) = x_k + v Δt + σ √Δt · ε_k,   ε_k ~ N(0, 1) i.i.d.
 *
 * Gaussian draws: Box–Muller using two successive mulberry32(seed) uniform
 * draws per step and trial: u1 = 1 − draw (so u1 ∈ (0, 1]), u2 = draw, then
 * ε = sqrt(−2 ln u1) · cos(2π u2). Trials consume the stream in trial order
 * 1..N and steps in time order. When σ = 0 no random number is drawn, the
 * seed is not used, and the process is deterministic.
 *
 * Decision rule: after each update, x ≥ +a is an upper decision and x ≤ −a is
 * a lower decision; the first boundary reached ends the trial, and decision
 * time is the step time k·Δt (no within-step interpolation). A trial that
 * reaches neither boundary before the maximum duration times out: it is not
 * forced to a boundary, its decision and reaction time are null, and it is
 * excluded from decision-time and reaction-time statistics. Choice proportions
 * use all trials as the denominator.
 *
 * Reaction time = decision time + non-decision time (ter). Non-decision time
 * shifts every completed reaction time but changes neither choice nor
 * decision time.
 *
 * The seed is a reproducibility control, not a scientific parameter. This is a
 * simplified computational model of two-choice decisions, not a complete model
 * of human cognition, and parameters do not map uniquely to psychological traits.
 */

export const DDM_MODEL_ID = 'cognition-ddm';
export const DDM_MODEL_VERSION = '1.0.0';
export const DDM_MODEL_NAME = 'Drift Diffusion Model of two-choice decisions';
export const DDM_EXPERIMENT_ID = 'cognition-c01-drift-diffusion';

export const DDM_MIN_DRIFT = -10;
export const DDM_MAX_DRIFT = 10;
export const DDM_MIN_SIGMA = 0;
export const DDM_MAX_SIGMA = 10;
export const DDM_MIN_BOUNDARY = 0.1;
export const DDM_MAX_BOUNDARY = 5;
export const DDM_MIN_STARTING_POINT = 0.05;
export const DDM_MAX_STARTING_POINT = 0.95;
export const DDM_MIN_NON_DECISION_MS = 0;
export const DDM_MAX_NON_DECISION_MS = 1000;
export const DDM_MIN_TRIALS = 1;
export const DDM_MAX_TRIALS = 500;
export const DDM_MAX_SEED = 4294967295;
export const DDM_MIN_DT_MS = 0.1;
export const DDM_MAX_DT_MS = 5;
export const DDM_MIN_DURATION_MS = 100;
export const DDM_MAX_DURATION_MS = 10000;
export const DDM_MAX_STEPS_PER_TRIAL = 100000;
export const DDM_MAX_TOTAL_STEPS = 2000000;

export interface DdmParameters extends SimulationParameters {
  /** Drift rate v, evidence per second (−10..10). */
  driftRate: number;
  /** Diffusion magnitude σ, evidence per √second (0..10). 0 = deterministic. */
  noiseSigma: number;
  /** Boundary half-separation a, evidence units (0.1..5). Boundaries are ±a. */
  boundarySeparation: number;
  /** Relative starting point z (0.05..0.95); x0 = (2z − 1)·a. */
  startingPoint: number;
  /** Non-decision time ter, ms (0..1000). Added to completed reaction times. */
  nonDecisionTimeMs: number;
  /** Number of independent simulated trials (1..500). */
  trialCount: number;
  /** Seed for the Gaussian generator; used only when noiseSigma > 0. */
  seed: number;
}

export type DdmParameterKey = keyof DdmParameters & string;

export const DEFAULT_DDM_PARAMETERS: DdmParameters = {
  driftRate: 1.2,
  noiseSigma: 1.5,
  boundarySeparation: 1.2,
  startingPoint: 0.5,
  nonDecisionTimeMs: 250,
  trialCount: 100,
  seed: 42,
};

export const DEFAULT_DDM_SETTINGS: SimulationSettings = { dt: 1, duration: 2000, unit: 'ms' };

export const DDM_PARAMETER_SPECS: readonly SimulationParameterSpec<DdmParameterKey>[] = [
  {
    key: 'driftRate',
    label: 'Drift rate',
    description: 'Mean rate of evidence accumulation v, evidence per second. Positive drift favours the upper boundary.',
    unit: 'ev/s',
    defaultValue: DEFAULT_DDM_PARAMETERS.driftRate,
    min: DDM_MIN_DRIFT,
    max: DDM_MAX_DRIFT,
    step: 0.1,
  },
  {
    key: 'noiseSigma',
    label: 'Noise magnitude',
    description: 'Diffusion magnitude σ, evidence per √second. Zero gives a deterministic ramp.',
    unit: 'ev/√s',
    defaultValue: DEFAULT_DDM_PARAMETERS.noiseSigma,
    min: DDM_MIN_SIGMA,
    max: DDM_MAX_SIGMA,
    step: 0.1,
  },
  {
    key: 'boundarySeparation',
    label: 'Boundary separation',
    description: 'Half-separation a of the symmetric decision boundaries ±a, evidence units.',
    unit: 'ev',
    defaultValue: DEFAULT_DDM_PARAMETERS.boundarySeparation,
    min: DDM_MIN_BOUNDARY,
    max: DDM_MAX_BOUNDARY,
    step: 0.05,
  },
  {
    key: 'startingPoint',
    label: 'Starting point',
    description: 'Relative starting point z: 0.5 is unbiased, values above 0.5 start closer to the upper boundary.',
    unit: 'fraction',
    defaultValue: DEFAULT_DDM_PARAMETERS.startingPoint,
    min: DDM_MIN_STARTING_POINT,
    max: DDM_MAX_STARTING_POINT,
    step: 0.01,
  },
  {
    key: 'nonDecisionTimeMs',
    label: 'Non-decision time',
    description: 'Encoding and response time ter added to decision time; does not change choices or decision time.',
    unit: 'ms',
    defaultValue: DEFAULT_DDM_PARAMETERS.nonDecisionTimeMs,
    min: DDM_MIN_NON_DECISION_MS,
    max: DDM_MAX_NON_DECISION_MS,
    step: 10,
  },
  {
    key: 'trialCount',
    label: 'Trials',
    description: 'Number of independent simulated trials for the multi-trial experiment (1–500).',
    defaultValue: DEFAULT_DDM_PARAMETERS.trialCount,
    min: DDM_MIN_TRIALS,
    max: DDM_MAX_TRIALS,
    step: 1,
  },
  {
    key: 'seed',
    label: 'Random seed',
    description: 'Reproducibility seed for mulberry32 + Box–Muller. Not a scientific parameter; unused when σ = 0.',
    defaultValue: DEFAULT_DDM_PARAMETERS.seed,
    min: 0,
    max: DDM_MAX_SEED,
    step: 1,
  },
];

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/** True when the run consumes the seeded Gaussian generator (σ > 0). */
export function isSeededDdm(params: DdmParameters): boolean {
  return isFiniteNumber(params.noiseSigma) && params.noiseSigma > 0;
}

/** Initial evidence x0 = (2z − 1)·a. */
export function startingEvidenceFor(boundarySeparation: number, startingPoint: number): number {
  return (2 * startingPoint - 1) * boundarySeparation;
}

/** Steps per trial for a duration/dt pair when duration is an integer multiple of dt. */
export function ddmStepsPerTrial(settings: SimulationSettings): number {
  return Math.round(settings.duration / settings.dt);
}

export function validateDdmParameters(params: DdmParameters): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (!isFiniteNumber(params.driftRate)) {
    issues.push(validationIssue('driftRate', 'Drift rate must be a finite number.'));
  } else if (params.driftRate < DDM_MIN_DRIFT || params.driftRate > DDM_MAX_DRIFT) {
    issues.push(validationIssue('driftRate', 'Drift rate must lie between −10 and +10 evidence per second.'));
  }
  if (!isFiniteNumber(params.noiseSigma)) {
    issues.push(validationIssue('noiseSigma', 'Noise magnitude must be a finite number.'));
  } else if (params.noiseSigma < DDM_MIN_SIGMA || params.noiseSigma > DDM_MAX_SIGMA) {
    issues.push(validationIssue('noiseSigma', 'Noise magnitude must lie between 0 and 10 evidence per √second.'));
  }
  if (!isFiniteNumber(params.boundarySeparation)) {
    issues.push(validationIssue('boundarySeparation', 'Boundary separation must be a finite number.'));
  } else if (params.boundarySeparation < DDM_MIN_BOUNDARY || params.boundarySeparation > DDM_MAX_BOUNDARY) {
    issues.push(validationIssue('boundarySeparation', 'Boundary separation must lie between 0.1 and 5.'));
  }
  if (!isFiniteNumber(params.startingPoint)) {
    issues.push(validationIssue('startingPoint', 'Starting point must be a finite number.'));
  } else if (
    params.startingPoint < DDM_MIN_STARTING_POINT ||
    params.startingPoint > DDM_MAX_STARTING_POINT
  ) {
    issues.push(
      validationIssue('startingPoint', 'Starting point must lie between 0.05 and 0.95 so it stays strictly inside the boundaries.'),
    );
  }
  if (!isFiniteNumber(params.nonDecisionTimeMs)) {
    issues.push(validationIssue('nonDecisionTimeMs', 'Non-decision time must be a finite number.'));
  } else if (params.nonDecisionTimeMs < DDM_MIN_NON_DECISION_MS || params.nonDecisionTimeMs > DDM_MAX_NON_DECISION_MS) {
    issues.push(validationIssue('nonDecisionTimeMs', 'Non-decision time must lie between 0 and 1000 ms.'));
  }
  if (!isIntegerInRange(params.trialCount, DDM_MIN_TRIALS, DDM_MAX_TRIALS)) {
    issues.push(validationIssue('trialCount', 'Trial count must be an integer from 1 to 500.'));
  }
  if (!isIntegerInRange(params.seed, 0, DDM_MAX_SEED)) {
    issues.push(validationIssue('seed', 'Random seed must be an integer from 0 to 4294967295.'));
  }
  return validationResult(issues);
}

export function validateDdmSettings(params: DdmParameters, settings: SimulationSettings): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (settings.unit !== 'ms') {
    issues.push(validationIssue('unit', 'Drift-diffusion settings use milliseconds (unit must be "ms").'));
  }
  const dtFinite = isFiniteNumber(settings.dt);
  const durationFinite = isFiniteNumber(settings.duration);
  if (!dtFinite) {
    issues.push(validationIssue('dt', 'Timestep must be a finite number.'));
  } else if (settings.dt < DDM_MIN_DT_MS || settings.dt > DDM_MAX_DT_MS) {
    issues.push(validationIssue('dt', 'Timestep must lie between 0.1 and 5 ms.'));
  }
  if (!durationFinite) {
    issues.push(validationIssue('duration', 'Maximum duration must be a finite number.'));
  } else if (settings.duration < DDM_MIN_DURATION_MS || settings.duration > DDM_MAX_DURATION_MS) {
    issues.push(validationIssue('duration', 'Maximum duration must lie between 100 and 10000 ms.'));
  }
  if (dtFinite && durationFinite && settings.dt > 0 && settings.duration > 0) {
    const steps = settings.duration / settings.dt;
    const rounded = Math.round(steps);
    if (Math.abs(steps - rounded) > 1e-9) {
      issues.push(validationIssue('duration', 'Maximum duration must be an integer number of timesteps.'));
    } else if (rounded > DDM_MAX_STEPS_PER_TRIAL) {
      issues.push(validationIssue('dt', `Maximum duration / dt must not exceed ${DDM_MAX_STEPS_PER_TRIAL} steps per trial.`));
    } else if (isIntegerInRange(params.trialCount, DDM_MIN_TRIALS, DDM_MAX_TRIALS) && params.trialCount * rounded > DDM_MAX_TOTAL_STEPS) {
      issues.push(
        validationIssue(
          'trialCount',
          `Trials × steps per trial must not exceed ${DDM_MAX_TOTAL_STEPS.toLocaleString('en-US')} for responsive runs. Reduce trials, shorten duration, or increase dt.`,
        ),
      );
    }
  }
  return validationResult(issues);
}

export function validateDdmConfiguration(
  params: DdmParameters,
  settings: SimulationSettings = DEFAULT_DDM_SETTINGS,
): ValidationResult {
  return mergeValidationResults(validateDdmParameters(params), validateDdmSettings(params, settings));
}
