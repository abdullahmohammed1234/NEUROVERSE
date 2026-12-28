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
 * NEUROSYNTH Model C — rate coding versus spike timing.
 *
 * Two constructed 400 ms spike trains carry the same number of spikes (8):
 * - regular: evenly spaced at 25, 75, …, 375 ms (period 50 ms).
 * - bursty: 20, 30, 40, 50 ms followed by 300, 310, 320, 330 ms.
 *
 * Over the whole 0–400 ms window both have r = N/T = 8 / 0.4 s = 20 Hz, so
 * rate alone cannot distinguish them. Moving the observation window changes
 * the count N inside it and therefore the rate estimate; the full spike-time
 * set S = {t_1, …, t_n} preserves the temporal pattern. The two descriptions
 * are complementary: real neurons can carry information in both rate and
 * timing, and this constructed example does not claim they are mutually
 * exclusive.
 *
 * A spike belongs to the window [windowStartMs, windowStartMs + windowDurationMs)
 * (half-open). Rate r = N_spikes / (T_window / 1000), Hz.
 */

export const RATE_TIMING_MODEL_ID = 'neurosynth-rate-vs-timing';
export const RATE_TIMING_MODEL_VERSION = '1.0.0';
export const RATE_TIMING_MODEL_NAME = 'Rate coding versus spike-timing coding';
export const RATE_TIMING_EXPERIMENT_ID = 'neurosynth-n03-rate-vs-timing';

export const RATE_TIMING_DURATION_MS = 400;
export const RATE_TIMING_REGULAR_SPIKES_MS: readonly number[] = [25, 75, 125, 175, 225, 275, 325, 375];
export const RATE_TIMING_BURSTY_SPIKES_MS: readonly number[] = [20, 30, 40, 50, 300, 310, 320, 330];
export const RATE_TIMING_MIN_WINDOW_MS = 10;
export const RATE_TIMING_MAX_WINDOW_MS = 400;
export const RATE_TIMING_DEFAULT_SETTINGS: SimulationSettings = { dt: 1, duration: 400, unit: 'ms' };

export interface RateTimingParameters extends SimulationParameters {
  /** Inclusive start of the observation window, ms (0..390). */
  windowStartMs: number;
  /** Length of the observation window, ms (10..400); start + duration ≤ 400. */
  windowDurationMs: number;
}

export type RateTimingParameterKey = keyof RateTimingParameters & string;

export const DEFAULT_RATE_TIMING_PARAMETERS: RateTimingParameters = {
  windowStartMs: 0,
  windowDurationMs: 400,
};

export const RATE_TIMING_PARAMETER_SPECS: readonly SimulationParameterSpec<RateTimingParameterKey>[] = [
  {
    key: 'windowStartMs',
    label: 'Window start',
    description: 'Start of the observation window, ms.',
    unit: 'ms',
    defaultValue: DEFAULT_RATE_TIMING_PARAMETERS.windowStartMs,
    min: 0,
    max: 390,
    step: 5,
  },
  {
    key: 'windowDurationMs',
    label: 'Window length',
    description: 'Duration T of the observation window, ms. Must end at or before 400 ms.',
    unit: 'ms',
    defaultValue: DEFAULT_RATE_TIMING_PARAMETERS.windowDurationMs,
    min: RATE_TIMING_MIN_WINDOW_MS,
    max: RATE_TIMING_MAX_WINDOW_MS,
    step: 5,
  },
];

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function validateRateTimingParameters(params: RateTimingParameters): ValidationResult {
  const issues: ValidationIssue[] = [];
  const startFinite = isFiniteNumber(params.windowStartMs);
  const durationFinite = isFiniteNumber(params.windowDurationMs);
  if (!startFinite) {
    issues.push(validationIssue('windowStartMs', 'Window start must be a finite number.'));
  } else if (params.windowStartMs < 0 || params.windowStartMs > RATE_TIMING_DURATION_MS - RATE_TIMING_MIN_WINDOW_MS) {
    issues.push(validationIssue('windowStartMs', 'Window start must lie between 0 and 390 ms.'));
  }
  if (!durationFinite) {
    issues.push(validationIssue('windowDurationMs', 'Window length must be a finite number.'));
  } else if (
    params.windowDurationMs < RATE_TIMING_MIN_WINDOW_MS ||
    params.windowDurationMs > RATE_TIMING_MAX_WINDOW_MS
  ) {
    issues.push(validationIssue('windowDurationMs', 'Window length must lie between 10 and 400 ms.'));
  }
  if (startFinite && durationFinite && params.windowStartMs >= 0 && params.windowDurationMs > 0) {
    if (params.windowStartMs + params.windowDurationMs > RATE_TIMING_DURATION_MS + 1e-9) {
      issues.push(
        validationIssue('windowDurationMs', 'The observation window must end at or before 400 ms.'),
      );
    }
  }
  return validationResult(issues);
}

export function validateRateTimingSettings(settings: SimulationSettings): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (settings.unit !== 'ms') {
    issues.push(validationIssue('unit', 'Rate-versus-timing settings use milliseconds (unit must be "ms").'));
  }
  if (!isFiniteNumber(settings.dt) || Math.abs(settings.dt - 1) > 1e-12) {
    issues.push(validationIssue('dt', 'Rate-versus-timing settings use dt = 1 ms.'));
  }
  if (!isFiniteNumber(settings.duration) || Math.abs(settings.duration - RATE_TIMING_DURATION_MS) > 1e-9) {
    issues.push(validationIssue('duration', 'Settings duration must equal 400 ms.'));
  }
  return validationResult(issues);
}

export function validateRateTimingConfiguration(
  params: RateTimingParameters,
  settings: SimulationSettings = RATE_TIMING_DEFAULT_SETTINGS,
): ValidationResult {
  return mergeValidationResults(validateRateTimingParameters(params), validateRateTimingSettings(settings));
}
