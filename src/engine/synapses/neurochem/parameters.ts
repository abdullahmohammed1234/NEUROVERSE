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
 * NEUROCHEM — Simplified synaptic release, clearance, and receptor occupancy.
 *
 * Concentration model:
 *     dC/dt = R(t) − k_c · C
 * where C is the modelled extracellular concentration in arbitrary model units
 * (a.u.), R(t) is a rectangular release pulse in a.u./s that is switched on
 * over the half-open interval [releaseStartMs, releaseStartMs + releaseDurationMs),
 * and k_c is the first-order clearance rate in 1/s.
 *
 * Receptor occupancy:
 *     θ = C / (K_d + C)
 * where K_d is the dissociation constant in the same model concentration units
 * and 0 ≤ θ < 1.
 *
 * The update is exact for piecewise-constant R(t) and first-order clearance:
 * over a sub-interval of length Δ (seconds) with constant R,
 *     C(t + Δ) = C(t)·e^(−k_c Δ) + (R / k_c)·(1 − e^(−k_c Δ)).
 * Steps that contain a pulse boundary are split at the boundary, so the
 * sampled concentration does not depend on whether the pulse edges fall on
 * grid times. Units are arbitrary model units, not measured concentrations.
 */

export const NEUROCHEM_MODEL_ID = 'neurochem-release-occupancy';
export const NEUROCHEM_MODEL_VERSION = '1.0.0';
export const NEUROCHEM_MODEL_NAME = 'Synaptic release, clearance, and receptor occupancy';
export const NEUROCHEM_EXPERIMENT_ID = 'neurochem-n01-release-occupancy';

export const NEUROCHEM_MIN_RELEASE_MAGNITUDE = 0;
export const NEUROCHEM_MAX_RELEASE_MAGNITUDE = 10;
export const NEUROCHEM_MIN_RELEASE_START_MS = 0;
export const NEUROCHEM_MIN_RELEASE_DURATION_MS = 5;
export const NEUROCHEM_MAX_RELEASE_DURATION_MS = 500;
export const NEUROCHEM_MIN_CLEARANCE_PER_S = 0.1;
export const NEUROCHEM_MAX_CLEARANCE_PER_S = 20;
export const NEUROCHEM_MIN_KD = 0.05;
export const NEUROCHEM_MAX_KD = 5;
export const NEUROCHEM_MIN_DT_MS = 0.1;
export const NEUROCHEM_MAX_DT_MS = 2;
export const NEUROCHEM_MIN_DURATION_MS = 100;
export const NEUROCHEM_MAX_DURATION_MS = 5000;
export const NEUROCHEM_MAX_STEPS = 25000;

/* -------------------------------------------------------------- parameters */

export interface NeurochemParameters extends SimulationParameters {
  /** Release rate magnitude R during the pulse, model units per second (0–10 a.u./s). */
  releaseMagnitude: number;
  /** Pulse onset time, ms (0 ≤ start and start + duration ≤ duration). */
  releaseStartMs: number;
  /** Pulse duration, ms (5–500 ms). */
  releaseDurationMs: number;
  /** First-order clearance rate k_c, 1/s (0.1–20 /s). */
  clearanceRatePerS: number;
  /** Dissociation constant K_d, model concentration units (0.05–5 a.u.). */
  receptorKd: number;
}

export type NeurochemParameterKey = keyof NeurochemParameters & string;

export const DEFAULT_NEUROCHEM_PARAMETERS: NeurochemParameters = {
  releaseMagnitude: 2,
  releaseStartMs: 100,
  releaseDurationMs: 50,
  clearanceRatePerS: 2,
  receptorKd: 0.5,
};

export const DEFAULT_NEUROCHEM_SETTINGS: SimulationSettings = {
  dt: 1,
  duration: 2000,
  unit: 'ms',
};

export const NEUROCHEM_PARAMETER_SPECS: readonly SimulationParameterSpec<NeurochemParameterKey>[] = [
  {
    key: 'releaseMagnitude',
    label: 'Release magnitude',
    description: 'Release rate R during the pulse, in model units per second.',
    unit: 'a.u./s',
    defaultValue: DEFAULT_NEUROCHEM_PARAMETERS.releaseMagnitude,
    min: NEUROCHEM_MIN_RELEASE_MAGNITUDE,
    max: NEUROCHEM_MAX_RELEASE_MAGNITUDE,
    step: 0.1,
  },
  {
    key: 'releaseStartMs',
    label: 'Release start',
    description: 'Time at which the rectangular release pulse begins. Must finish within the simulated duration.',
    unit: 'ms',
    defaultValue: DEFAULT_NEUROCHEM_PARAMETERS.releaseStartMs,
    min: NEUROCHEM_MIN_RELEASE_START_MS,
    step: 10,
  },
  {
    key: 'releaseDurationMs',
    label: 'Release duration',
    description: 'Width of the rectangular release pulse. Must finish within the simulated duration.',
    unit: 'ms',
    defaultValue: DEFAULT_NEUROCHEM_PARAMETERS.releaseDurationMs,
    min: NEUROCHEM_MIN_RELEASE_DURATION_MS,
    max: NEUROCHEM_MAX_RELEASE_DURATION_MS,
    step: 5,
  },
  {
    key: 'clearanceRatePerS',
    label: 'Clearance rate',
    description: 'First-order clearance rate constant k_c. Larger values clear the modelled concentration faster (time constant 1/k_c).',
    unit: '1/s',
    defaultValue: DEFAULT_NEUROCHEM_PARAMETERS.clearanceRatePerS,
    min: NEUROCHEM_MIN_CLEARANCE_PER_S,
    max: NEUROCHEM_MAX_CLEARANCE_PER_S,
    step: 0.1,
  },
  {
    key: 'receptorKd',
    label: 'Receptor K_d',
    description: 'Dissociation constant K_d in model concentration units. Lower values mean higher affinity: half-occupancy is reached at a lower concentration.',
    unit: 'a.u.',
    defaultValue: DEFAULT_NEUROCHEM_PARAMETERS.receptorKd,
    min: NEUROCHEM_MIN_KD,
    max: NEUROCHEM_MAX_KD,
    step: 0.05,
  },
];

/* ----------------------------------------------------------------- presets */

export type NeurochemPresetId =
  | 'baseline'
  | 'brief-pulse'
  | 'slow-clearance'
  | 'fast-clearance'
  | 'lower-affinity';

export interface NeurochemPreset {
  readonly id: NeurochemPresetId;
  readonly label: string;
  readonly description: string;
  readonly parameters: NeurochemParameters;
}

function presetParameters(overrides: Partial<NeurochemParameters>): NeurochemParameters {
  return {
    releaseMagnitude: overrides.releaseMagnitude ?? DEFAULT_NEUROCHEM_PARAMETERS.releaseMagnitude,
    releaseStartMs: overrides.releaseStartMs ?? DEFAULT_NEUROCHEM_PARAMETERS.releaseStartMs,
    releaseDurationMs: overrides.releaseDurationMs ?? DEFAULT_NEUROCHEM_PARAMETERS.releaseDurationMs,
    clearanceRatePerS: overrides.clearanceRatePerS ?? DEFAULT_NEUROCHEM_PARAMETERS.clearanceRatePerS,
    receptorKd: overrides.receptorKd ?? DEFAULT_NEUROCHEM_PARAMETERS.receptorKd,
  };
}

export const NEUROCHEM_PRESETS: readonly NeurochemPreset[] = [
  {
    id: 'baseline',
    label: 'Baseline',
    description:
      'Release 2.0 a.u./s for 50 ms starting at 100 ms, clearance 2.0 /s, receptor K_d 0.5 a.u.',
    parameters: presetParameters({}),
  },
  {
    id: 'brief-pulse',
    label: 'Brief high release',
    description:
      'A shorter, stronger pulse: 4.0 a.u./s for 20 ms starting at 100 ms, with baseline clearance and K_d.',
    parameters: presetParameters({ releaseMagnitude: 4, releaseDurationMs: 20 }),
  },
  {
    id: 'slow-clearance',
    label: 'Slow clearance',
    description: 'Clearance reduced to 0.6 /s, prolonging the decay after release; release pulse at baseline.',
    parameters: presetParameters({ clearanceRatePerS: 0.6 }),
  },
  {
    id: 'fast-clearance',
    label: 'Fast clearance',
    description: 'Clearance raised to 6.0 /s, shortening the decay after release; release pulse at baseline.',
    parameters: presetParameters({ clearanceRatePerS: 6 }),
  },
  {
    id: 'lower-affinity',
    label: 'Lower receptor affinity',
    description: 'Receptor K_d raised to 2.0 a.u. (lower affinity): the same concentration produces lower occupancy.',
    parameters: presetParameters({ receptorKd: 2 }),
  },
];

export const DEFAULT_NEUROCHEM_PRESET_ID: NeurochemPresetId = 'baseline';

export function getNeurochemPreset(id: NeurochemPresetId): NeurochemPreset {
  const preset = NEUROCHEM_PRESETS.find((candidate) => candidate.id === id);
  if (!preset) throw new Error(`Unknown NEUROCHEM preset "${id}".`);
  return preset;
}

/* ------------------------------------------------------------ model helpers */

/** Time at which the release pulse ends, start + duration, ms. */
export function releaseEndMs(params: Pick<NeurochemParameters, 'releaseStartMs' | 'releaseDurationMs'>): number {
  return params.releaseStartMs + params.releaseDurationMs;
}

/** Release input R(t) for the half-open pulse [start, start + duration). */
export function releaseRateAt(
  timeMs: number,
  params: Pick<NeurochemParameters, 'releaseMagnitude' | 'releaseStartMs' | 'releaseDurationMs'>,
): number {
  const end = releaseEndMs(params);
  return timeMs >= params.releaseStartMs && timeMs < end ? params.releaseMagnitude : 0;
}

/**
 * Exact concentration after a sub-interval of length deltaSeconds with a
 * constant release rate R: C ← C·e^(−kΔ) + (R/k)(1 − e^(−kΔ)).
 */
export function exactConcentrationUpdate(
  concentration: number,
  releaseRate: number,
  clearanceRatePerS: number,
  deltaSeconds: number,
): number {
  if (deltaSeconds <= 0) return Math.max(0, concentration);
  if (clearanceRatePerS === 0) {
    return Math.max(0, concentration + releaseRate * deltaSeconds);
  }
  const decay = Math.exp(-clearanceRatePerS * deltaSeconds);
  const next =
    concentration * decay + (releaseRate / clearanceRatePerS) * (1 - decay);
  return Math.max(0, next);
}

/** Fractional receptor occupancy θ = C / (K_d + C), always in [0, 1). */
export function receptorOccupancy(concentration: number, receptorKd: number): number {
  if (!(concentration > 0) || !(receptorKd > 0)) return 0;
  return concentration / (receptorKd + concentration);
}

/** Inverse relation: concentration that gives occupancy θ at K_d. */
export function concentrationForOccupancy(occupancy: number, receptorKd: number): number {
  if (!(occupancy > 0) || occupancy >= 1) return 0;
  return (receptorKd * occupancy) / (1 - occupancy);
}

/* -------------------------------------------------------------- validation */

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function neurochemSteps(settings: SimulationSettings): number {
  return Math.round(settings.duration / settings.dt);
}

export function validateNeurochemParameters(params: NeurochemParameters): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (!isFiniteNumber(params.releaseMagnitude)) {
    issues.push(validationIssue('releaseMagnitude', 'Release magnitude must be a finite number.'));
  } else if (
    params.releaseMagnitude < NEUROCHEM_MIN_RELEASE_MAGNITUDE ||
    params.releaseMagnitude > NEUROCHEM_MAX_RELEASE_MAGNITUDE
  ) {
    issues.push(
      validationIssue('releaseMagnitude', 'Release magnitude must lie between 0 and 10 model units per second.'),
    );
  }
  if (!isFiniteNumber(params.releaseStartMs)) {
    issues.push(validationIssue('releaseStartMs', 'Release start must be a finite number.'));
  } else if (params.releaseStartMs < NEUROCHEM_MIN_RELEASE_START_MS) {
    issues.push(validationIssue('releaseStartMs', 'Release start must be 0 ms or later.'));
  } else if (params.releaseStartMs > NEUROCHEM_MAX_DURATION_MS) {
    issues.push(
      validationIssue('releaseStartMs', 'Release start must not exceed the maximum duration of 5000 ms.'),
    );
  }
  if (!isFiniteNumber(params.releaseDurationMs)) {
    issues.push(validationIssue('releaseDurationMs', 'Release duration must be a finite number.'));
  } else if (
    params.releaseDurationMs < NEUROCHEM_MIN_RELEASE_DURATION_MS ||
    params.releaseDurationMs > NEUROCHEM_MAX_RELEASE_DURATION_MS
  ) {
    issues.push(validationIssue('releaseDurationMs', 'Release duration must lie between 5 and 500 ms.'));
  }
  if (!isFiniteNumber(params.clearanceRatePerS)) {
    issues.push(validationIssue('clearanceRatePerS', 'Clearance rate must be a finite number.'));
  } else if (
    params.clearanceRatePerS < NEUROCHEM_MIN_CLEARANCE_PER_S ||
    params.clearanceRatePerS > NEUROCHEM_MAX_CLEARANCE_PER_S
  ) {
    issues.push(validationIssue('clearanceRatePerS', 'Clearance rate must lie between 0.1 and 20 per second.'));
  }
  if (!isFiniteNumber(params.receptorKd)) {
    issues.push(validationIssue('receptorKd', 'Receptor K_d must be a finite number.'));
  } else if (params.receptorKd < NEUROCHEM_MIN_KD || params.receptorKd > NEUROCHEM_MAX_KD) {
    issues.push(validationIssue('receptorKd', 'Receptor K_d must lie between 0.05 and 5 model units.'));
  }
  return validationResult(issues);
}

export function validateNeurochemSettings(
  params: NeurochemParameters,
  settings: SimulationSettings,
): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (settings.unit !== 'ms') {
    issues.push(validationIssue('unit', 'NEUROCHEM settings use milliseconds (unit must be "ms").'));
  }
  const dtFinite = isFiniteNumber(settings.dt);
  const durationFinite = isFiniteNumber(settings.duration);
  if (!dtFinite) {
    issues.push(validationIssue('dt', 'Timestep must be a finite number.'));
  } else if (settings.dt < NEUROCHEM_MIN_DT_MS || settings.dt > NEUROCHEM_MAX_DT_MS) {
    issues.push(validationIssue('dt', 'Timestep must lie between 0.1 and 2 ms.'));
  }
  if (!durationFinite) {
    issues.push(validationIssue('duration', 'Duration must be a finite number.'));
  } else if (
    settings.duration < NEUROCHEM_MIN_DURATION_MS ||
    settings.duration > NEUROCHEM_MAX_DURATION_MS
  ) {
    issues.push(validationIssue('duration', 'Duration must lie between 100 and 5000 ms.'));
  }
  if (dtFinite && durationFinite && settings.dt > 0 && settings.duration > 0) {
    const steps = settings.duration / settings.dt;
    const rounded = Math.round(steps);
    if (Math.abs(steps - rounded) > 1e-9) {
      issues.push(validationIssue('duration', 'Duration must be an integer number of timesteps.'));
    } else if (rounded > NEUROCHEM_MAX_STEPS) {
      issues.push(
        validationIssue('dt', `Duration / dt must not exceed ${NEUROCHEM_MAX_STEPS.toLocaleString('en-US')} steps.`),
      );
    }
  }
  // The release pulse must fit inside the simulated window.
  if (
    durationFinite &&
    isFiniteNumber(params.releaseStartMs) &&
    isFiniteNumber(params.releaseDurationMs) &&
    params.releaseStartMs >= 0 &&
    params.releaseDurationMs > 0
  ) {
    const end = params.releaseStartMs + params.releaseDurationMs;
    if (params.releaseStartMs > settings.duration + 1e-9) {
      issues.push(
        validationIssue('releaseStartMs', 'Release start must not be later than the simulated duration.'),
      );
    } else if (end > settings.duration + 1e-9) {
      issues.push(
        validationIssue(
          'releaseStartMs',
          'Release must finish within the simulated duration (release start + release duration ≤ duration).',
        ),
      );
    }
  }
  return validationResult(issues);
}

export function validateNeurochemConfiguration(
  params: NeurochemParameters,
  settings: SimulationSettings = DEFAULT_NEUROCHEM_SETTINGS,
): ValidationResult {
  return mergeValidationResults(
    validateNeurochemParameters(params),
    validateNeurochemSettings(params, settings),
  );
}
