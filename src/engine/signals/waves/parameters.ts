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
 * Synthetic neural-like signal generator and frequency-domain analysis.
 *
 * Generator: x(t) = Σ_k A_k sin(2π f_k t + φ_k) + ε(t), sampled at
 * t_n = n / fs for n = 0..N−1 with N = fs · duration.
 *
 * Optional noise ε(t) is Gaussian with standard deviation σ (mV), generated
 * by the Box–Muller transform from two successive mulberry32(seed) draws per
 * sample in sample order. σ = 0 draws no random numbers and is deterministic.
 *
 * Supported sample rates and durations give power-of-two sample counts, so the
 * radix-2 FFT is applied directly with no zero-padding.
 *
 * These signals are synthetic. They are not patient recordings, clinical EEG,
 * or diagnostic evidence.
 *
 * Units: time s, frequency Hz, amplitude mV, noise standard deviation mV,
 * phase rad, power spectral density mV²/Hz, band power mV².
 */

export const WAVES_MODEL_ID = 'waves-synthetic-spectrum';
export const WAVES_MODEL_VERSION = '1.0.0';
export const WAVES_MODEL_NAME = 'Synthetic neural-like signal and spectral analysis';
export const WAVES_EXPERIMENT_ID = 'waves-n01-synthetic-spectrum';

export const WAVES_SAMPLE_RATES_HZ = [256, 512, 1024, 2048] as const;
export const WAVES_DURATIONS_S = [1, 2, 4, 8] as const;
export const WAVES_WINDOW_OPTIONS = ['hann', 'hamming', 'rectangular'] as const;
export const WAVES_FILTER_MODES = ['none', 'bandpass', 'bandstop'] as const;

export const WAVES_MIN_COMPONENTS = 1;
export const WAVES_MAX_COMPONENTS = 4;
export const WAVES_MAX_SEED = 4294967295;
export const WAVES_MAX_AMPLITUDE_MV = 10;
export const WAVES_MAX_NOISE_MV = 10;
export const WAVES_FILTER_HALF_WIDTH_HZ = 1;
export const WAVES_FILTER_MIN_WIDTH_HZ = 2 * WAVES_FILTER_HALF_WIDTH_HZ;
export const WAVES_TIME_EPSILON = 1e-9;

export type WavesWindowFunction = (typeof WAVES_WINDOW_OPTIONS)[number];
export type WavesFilterMode = (typeof WAVES_FILTER_MODES)[number];

export type NeuralBandId = 'delta' | 'theta' | 'alpha' | 'beta' | 'gamma';

export interface NeuralBandDefinition {
  readonly id: NeuralBandId;
  readonly label: string;
  readonly lowHz: number;
  readonly highHz: number;
}

/**
 * Conventional approximate frequency bands, used with half-open bin ranges
 * [low, high) Hz. Boundaries vary across references and analysis contexts.
 */
export const NEURAL_BANDS: readonly NeuralBandDefinition[] = [
  { id: 'delta', label: 'Delta', lowHz: 0.5, highHz: 4 },
  { id: 'theta', label: 'Theta', lowHz: 4, highHz: 8 },
  { id: 'alpha', label: 'Alpha', lowHz: 8, highHz: 13 },
  { id: 'beta', label: 'Beta', lowHz: 13, highHz: 30 },
  { id: 'gamma', label: 'Gamma', lowHz: 30, highHz: 100 },
];

export interface WavesParameters extends SimulationParameters {
  /** Component frequencies f_k, Hz (length K, K = 1..4). */
  frequenciesHz: readonly number[];
  /** Component amplitudes A_k, mV (same length as frequenciesHz). */
  amplitudesMv: readonly number[];
  /** Component phases φ_k, rad (same length as frequenciesHz). */
  phasesRad: readonly number[];
  /** Gaussian noise standard deviation σ, mV. 0 means no noise. */
  noiseLevelMv: number;
  /** Seed for mulberry32 noise generation; unused when noiseLevelMv = 0. */
  seed: number;
  /** Signal duration T, s. */
  durationS: number;
  /** Sample rate fs, Hz. */
  sampleRateHz: number;
  /** Analysis window applied to the full signal before the FFT. */
  windowFunction: WavesWindowFunction;
  /** Optional zero-phase frequency-domain filter applied before analysis. */
  filterMode: WavesFilterMode;
  /** Lower filter cutoff, Hz (used when filterMode is not "none"). */
  filterLowHz: number;
  /** Upper filter cutoff, Hz (used when filterMode is not "none"). */
  filterHighHz: number;
}

/** Illustrative default mixture with known component frequencies: 6, 10, 25 Hz. */
export const DEFAULT_WAVES_PARAMETERS: Readonly<WavesParameters> = Object.freeze({
  frequenciesHz: Object.freeze([6, 10, 25]) as readonly number[],
  amplitudesMv: Object.freeze([0.7, 1.0, 0.4]) as readonly number[],
  phasesRad: Object.freeze([0, 0.4, 1.1]) as readonly number[],
  noiseLevelMv: 0.15,
  seed: 7,
  durationS: 2,
  sampleRateHz: 512,
  windowFunction: 'hann',
  filterMode: 'none',
  filterLowHz: 8,
  filterHighHz: 13,
});

export type WavesParameterKey = keyof WavesParameters & string;

export const WAVES_PARAMETER_SPECS: readonly SimulationParameterSpec<WavesParameterKey>[] = [
  {
    key: 'frequenciesHz',
    label: 'Component frequencies',
    description: 'Sinusoidal component frequencies f_k in Hz. Each must be below the Nyquist frequency fs/2.',
    unit: 'Hz',
    defaultValue: DEFAULT_WAVES_PARAMETERS.frequenciesHz,
  },
  {
    key: 'amplitudesMv',
    label: 'Component amplitudes',
    description: 'Sinusoidal component amplitudes A_k in mV.',
    unit: 'mV',
    defaultValue: DEFAULT_WAVES_PARAMETERS.amplitudesMv,
  },
  {
    key: 'phasesRad',
    label: 'Component phases',
    description: 'Sinusoidal component phases φ_k in radians at t = 0.',
    unit: 'rad',
    defaultValue: DEFAULT_WAVES_PARAMETERS.phasesRad,
  },
  {
    key: 'noiseLevelMv',
    label: 'Noise level σ',
    description: 'Standard deviation of additive seeded Gaussian noise, mV. 0 disables noise.',
    unit: 'mV',
    defaultValue: DEFAULT_WAVES_PARAMETERS.noiseLevelMv,
    min: 0,
    max: WAVES_MAX_NOISE_MV,
    step: 0.05,
  },
  {
    key: 'seed',
    label: 'Noise seed',
    description: 'Seed for mulberry32 + Box–Muller noise. Recorded; unused when noise level is 0.',
    defaultValue: DEFAULT_WAVES_PARAMETERS.seed,
    min: 0,
    max: 1000000,
    step: 1,
  },
  {
    key: 'durationS',
    label: 'Duration',
    description: 'Signal duration T in seconds. Supported values keep the sample count a power of two.',
    unit: 's',
    defaultValue: DEFAULT_WAVES_PARAMETERS.durationS,
    options: WAVES_DURATIONS_S.map(String),
  },
  {
    key: 'sampleRateHz',
    label: 'Sample rate',
    description: 'Sampling rate fs in Hz. Nyquist frequency is fs/2.',
    unit: 'Hz',
    defaultValue: DEFAULT_WAVES_PARAMETERS.sampleRateHz,
    options: WAVES_SAMPLE_RATES_HZ.map(String),
  },
  {
    key: 'windowFunction',
    label: 'Analysis window',
    description: 'Window applied before the full-length FFT: periodic Hann, periodic Hamming, or rectangular.',
    defaultValue: DEFAULT_WAVES_PARAMETERS.windowFunction,
    options: WAVES_WINDOW_OPTIONS,
  },
  {
    key: 'filterMode',
    label: 'Filter mode',
    description: 'Optional zero-phase frequency-domain band-pass or band-stop filter.',
    defaultValue: DEFAULT_WAVES_PARAMETERS.filterMode,
    options: WAVES_FILTER_MODES,
  },
  {
    key: 'filterLowHz',
    label: 'Lower cutoff',
    description: 'Lower filter cutoff in Hz (−6 dB point; 2 Hz raised-cosine transition).',
    unit: 'Hz',
    defaultValue: DEFAULT_WAVES_PARAMETERS.filterLowHz,
    min: 0,
    max: 1024,
    step: 0.5,
  },
  {
    key: 'filterHighHz',
    label: 'Upper cutoff',
    description: 'Upper filter cutoff in Hz (−6 dB point; 2 Hz raised-cosine transition).',
    unit: 'Hz',
    defaultValue: DEFAULT_WAVES_PARAMETERS.filterHighHz,
    min: 0,
    max: 1024,
    step: 0.5,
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

/** Number of samples N = round(fs · T). Returns 0 when inputs are not finite. */
export function wavesSampleCount(params: Pick<WavesParameters, 'sampleRateHz' | 'durationS'>): number {
  if (!isFiniteNumber(params.sampleRateHz) || !isFiniteNumber(params.durationS)) return 0;
  if (params.sampleRateHz <= 0 || params.durationS <= 0) return 0;
  return Math.round(params.sampleRateHz * params.durationS);
}

/** Simulation settings derived from the signal parameters. */
export function wavesSettingsFor(params: WavesParameters): SimulationSettings {
  return {
    dt: 1 / params.sampleRateHz,
    duration: params.durationS,
    unit: 's',
  };
}

/** Validate generator, analysis, window, and filter parameters. */
export function validateWavesParameters(params: WavesParameters): ValidationResult {
  const issues: ValidationIssue[] = [];

  const sampleRateValid = checkFinite(issues, 'sampleRateHz', params.sampleRateHz, 'Sample rate');
  const durationValid = checkFinite(issues, 'durationS', params.durationS, 'Duration');
  let nyquistHz: number | null = null;

  if (sampleRateValid) {
    if (!(WAVES_SAMPLE_RATES_HZ as readonly number[]).includes(params.sampleRateHz)) {
      issues.push(
        validationIssue(
          'sampleRateHz',
          `Sample rate must be one of ${WAVES_SAMPLE_RATES_HZ.join(', ')} Hz so that the sample count is a power of two.`,
        ),
      );
    } else {
      nyquistHz = params.sampleRateHz / 2;
    }
  }
  if (durationValid) {
    if (!(WAVES_DURATIONS_S as readonly number[]).includes(params.durationS)) {
      issues.push(
        validationIssue(
          'durationS',
          `Duration must be one of ${WAVES_DURATIONS_S.join(', ')} s so that the sample count is a power of two.`,
        ),
      );
    }
  }

  checkFinite(issues, 'noiseLevelMv', params.noiseLevelMv, 'Noise level');
  if (isFiniteNumber(params.noiseLevelMv)) {
    if (params.noiseLevelMv < 0 || params.noiseLevelMv > WAVES_MAX_NOISE_MV) {
      issues.push(
        validationIssue('noiseLevelMv', `Noise level must lie between 0 and ${WAVES_MAX_NOISE_MV} mV.`),
      );
    }
  }
  checkFinite(issues, 'seed', params.seed, 'Noise seed');
  if (isFiniteNumber(params.seed)) {
    if (!Number.isInteger(params.seed) || params.seed < 0 || params.seed > WAVES_MAX_SEED) {
      issues.push(
        validationIssue('seed', `Noise seed must be an integer between 0 and ${WAVES_MAX_SEED}.`),
      );
    }
  }

  const frequencyList = params.frequenciesHz;
  const amplitudeList = params.amplitudesMv;
  const phaseList = params.phasesRad;
  const isNumberList = (value: unknown): value is readonly number[] =>
    Array.isArray(value) && value.every((item) => isFiniteNumber(item));

  const frequenciesOk = isNumberList(frequencyList);
  const amplitudesOk = isNumberList(amplitudeList);
  const phasesOk = isNumberList(phaseList);

  if (!frequenciesOk) {
    issues.push(validationIssue('frequenciesHz', 'Component frequencies must be a list of finite numbers in Hz.'));
  }
  if (!amplitudesOk) {
    issues.push(validationIssue('amplitudesMv', 'Component amplitudes must be a list of finite numbers in mV.'));
  }
  if (!phasesOk) {
    issues.push(validationIssue('phasesRad', 'Component phases must be a list of finite numbers in rad.'));
  }

  let componentCount: number | null = null;
  if (frequenciesOk && amplitudesOk && phasesOk) {
    if (
      frequencyList.length !== amplitudeList.length ||
      frequencyList.length !== phaseList.length
    ) {
      issues.push(
        validationIssue(
          'frequenciesHz',
          'Component frequency, amplitude, and phase lists must have the same length.',
        ),
      );
    } else if (
      frequencyList.length < WAVES_MIN_COMPONENTS ||
      frequencyList.length > WAVES_MAX_COMPONENTS
    ) {
      issues.push(
        validationIssue(
          'frequenciesHz',
          `Use between ${WAVES_MIN_COMPONENTS} and ${WAVES_MAX_COMPONENTS} sinusoidal components.`,
        ),
      );
    } else {
      componentCount = frequencyList.length;
    }
  }

  if (componentCount !== null && frequenciesOk && amplitudesOk) {
    for (let index = 0; index < componentCount; index += 1) {
      const freq = frequencyList[index] as number;
      const amp = amplitudeList[index] as number;
      if (freq <= 0) {
        issues.push(
          validationIssue(`frequenciesHz.${index}`, `Component ${index + 1} frequency must be greater than 0 Hz.`),
        );
      } else if (nyquistHz !== null && freq >= nyquistHz - WAVES_TIME_EPSILON) {
        issues.push(
          validationIssue(
            `frequenciesHz.${index}`,
            `Component ${index + 1} frequency must be below the Nyquist frequency (${nyquistHz} Hz). Lower the frequency or raise the sample rate.`,
          ),
        );
      }
      if (amp <= 0) {
        issues.push(
          validationIssue(`amplitudesMv.${index}`, `Component ${index + 1} amplitude must be greater than 0 mV.`),
        );
      } else if (amp > WAVES_MAX_AMPLITUDE_MV) {
        issues.push(
          validationIssue(
            `amplitudesMv.${index}`,
            `Component ${index + 1} amplitude must not exceed ${WAVES_MAX_AMPLITUDE_MV} mV.`,
          ),
        );
      }
    }
  }

  if (!(WAVES_WINDOW_OPTIONS as readonly string[]).includes(params.windowFunction)) {
    issues.push(
      validationIssue('windowFunction', 'Analysis window must be "hann", "hamming", or "rectangular".'),
    );
  }
  if (!(WAVES_FILTER_MODES as readonly string[]).includes(params.filterMode)) {
    issues.push(validationIssue('filterMode', 'Filter mode must be "none", "bandpass", or "bandstop".'));
  }

  const lowFinite = checkFinite(issues, 'filterLowHz', params.filterLowHz, 'Lower cutoff');
  const highFinite = checkFinite(issues, 'filterHighHz', params.filterHighHz, 'Upper cutoff');
  if (params.filterMode !== 'none' && lowFinite && highFinite) {
    if (params.filterLowHz <= 0) {
      issues.push(validationIssue('filterLowHz', 'Lower cutoff must be greater than 0 Hz.'));
    }
    if (nyquistHz !== null && params.filterHighHz >= nyquistHz - WAVES_TIME_EPSILON) {
      issues.push(
        validationIssue(
          'filterHighHz',
          `Upper cutoff must be below the Nyquist frequency (${nyquistHz} Hz).`,
        ),
      );
    }
    if (params.filterHighHz <= params.filterLowHz) {
      issues.push(validationIssue('filterHighHz', 'Upper cutoff must be greater than the lower cutoff.'));
    } else if (params.filterHighHz - params.filterLowHz < WAVES_FILTER_MIN_WIDTH_HZ) {
      issues.push(
        validationIssue(
          'filterHighHz',
          `Filter band must be at least ${WAVES_FILTER_MIN_WIDTH_HZ} Hz wide because each edge has a 1 Hz raised-cosine transition.`,
        ),
      );
    }
  }

  return validationResult(issues);
}

/**
 * Validate the analysis settings that accompany the signal parameters.
 * They are derived from the parameters: dt = 1/fs and duration = durationS.
 */
export function validateWavesSettings(
  params: WavesParameters,
  settings: SimulationSettings,
): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (settings.unit !== 's') {
    issues.push(validationIssue('unit', 'Signal analysis settings use seconds (unit must be "s").'));
  }
  const dtFinite = checkFinite(issues, 'dt', settings.dt, 'Sample interval');
  const durationFinite = checkFinite(issues, 'duration', settings.duration, 'Duration');
  if (dtFinite && settings.dt <= 0) {
    issues.push(validationIssue('dt', 'Sample interval must be greater than zero.'));
  }
  if (dtFinite && isFiniteNumber(params.sampleRateHz) && params.sampleRateHz > 0) {
    if (Math.abs(settings.dt - 1 / params.sampleRateHz) > 1e-12) {
      issues.push(
        validationIssue('dt', 'Sample interval must equal 1 / sampleRateHz (seconds).'),
      );
    }
  }
  if (durationFinite && settings.duration <= 0) {
    issues.push(validationIssue('duration', 'Duration must be greater than zero.'));
  }
  if (durationFinite && isFiniteNumber(params.durationS)) {
    if (Math.abs(settings.duration - params.durationS) > 1e-9) {
      issues.push(validationIssue('duration', 'Settings duration must equal the configured signal duration.'));
    }
  }
  return validationResult(issues);
}

/** Full validation of a WAVES configuration. */
export function validateWavesConfiguration(
  params: WavesParameters,
  settings: SimulationSettings = wavesSettingsFor(params),
): ValidationResult {
  return mergeValidationResults(validateWavesParameters(params), validateWavesSettings(params, settings));
}
