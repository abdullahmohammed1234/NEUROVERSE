import type { ValidationIssue, ValidationResult } from '../../core/validation';
import { validationIssue, validationResult } from '../../core/validation';
import { applyFrequencyFilter } from './filter';
import {
  computeBandPowers,
  computeSignalStats,
  computeSpectrum,
  findDominantPeak,
  findSpectralPeaks,
  generateSyntheticSignal,
  type BandPower,
  type SignalStats,
  type SpectralPeak,
  type SpectrumResult,
} from './analysis';
import {
  NEURAL_BANDS,
  WAVES_DURATIONS_S,
  WAVES_FILTER_MIN_WIDTH_HZ,
  WAVES_FILTER_MODES,
  WAVES_MAX_AMPLITUDE_MV,
  WAVES_MAX_NOISE_MV,
  WAVES_SAMPLE_RATES_HZ,
  WAVES_TIME_EPSILON,
  WAVES_WINDOW_OPTIONS,
  type WavesFilterMode,
  type WavesParameters,
  type WavesWindowFunction,
} from './parameters';
import { computeSpectrogram, type SpectrogramResult } from './spectrogram';

/**
 * M8 NEURAL SIGNAL LAB — multi-channel synthetic signal analysis.
 *
 * Every channel is generated with the existing WAVES generator
 * (`generateSyntheticSignal`), filtered with the existing zero-phase filter,
 * and analysed with the existing radix-2 FFT, PSD, band-power, peak, and STFT
 * functions. This module adds no alternative signal equations. Mixing is a
 * weighted sample-wise sum of the generated channel signals; filtering is
 * applied both to each channel and to the mix with the same documented filter.
 *
 * All generated signals are synthetic. They are not patient recordings,
 * clinical EEG, or event-related potentials from human participants.
 */

export const SIGNAL_LAB_CHANNEL_MIN = 2;
export const SIGNAL_LAB_CHANNEL_MAX = 4;
export const SIGNAL_LAB_COMPONENTS_MIN = 1;
export const SIGNAL_LAB_COMPONENTS_MAX = 3;
export const SIGNAL_LAB_MAX_SEED = 4294967295;
export const SIGNAL_LAB_MAX_NAME_LENGTH = 40;
export const SIGNAL_LAB_MAX_METADATA_LENGTH = 160;
/** Cross-correlation is evaluated for lags up to this fraction of the record length. */
export const SIGNAL_LAB_MAX_LAG_FRACTION = 0.5;
export const SIGNAL_LAB_MIN_MIX_WEIGHT = -2;
export const SIGNAL_LAB_MAX_MIX_WEIGHT = 2;
export const SIGNAL_LAB_SYNTHETIC_LABEL =
  'Synthetic signal · Educational model · Not clinical EEG';
export const SIGNAL_LAB_NOISE_LEVELS_MV = [0, 0.05, 0.1, 0.2, 0.4] as const;
export const SIGNAL_LAB_NOISE_TRIALS = 4;

export interface SignalComponent {
  readonly frequencyHz: number;
  readonly amplitudeMv: number;
  readonly phaseRad: number;
}

export interface SignalChannelConfig {
  readonly id: string;
  readonly name: string;
  /** Optional short channel note (for example a synthetic source label), ≤160 characters. */
  readonly metadata?: string;
  readonly components: readonly SignalComponent[];
  readonly noiseLevelMv: number;
  readonly seed: number;
}

export interface EventRelatedConfig {
  /** Time of the synthetic event after the record starts, s. */
  readonly eventTimeS: number;
  /** Delay from the synthetic event to the start of the synthetic response, s. */
  readonly responseLatencyS: number;
  /** Duration of the synthetic response burst, s. */
  readonly responseDurationS: number;
  /** Frequency of the synthetic response burst, Hz. */
  readonly responseFrequencyHz: number;
  /** Peak amplitude of the synthetic response envelope, mV. */
  readonly responseAmplitudeMv: number;
  /** Number of independent seeded noise trials averaged together. */
  readonly trialCount: number;
}

export interface SignalLabConfig {
  readonly sampleRateHz: number;
  readonly durationS: number;
  readonly windowFunction: WavesWindowFunction;
  readonly filterMode: WavesFilterMode;
  readonly filterLowHz: number;
  readonly filterHighHz: number;
  readonly channels: readonly SignalChannelConfig[];
  /** One weight per channel; the mix is Σ w_i · raw channel_i, sample by sample. */
  readonly mixWeights: readonly number[];
  readonly event: EventRelatedConfig;
}

export interface SignalAnalysis {
  readonly stats: SignalStats;
  readonly spectrum: SpectrumResult;
  readonly dominantPeak: SpectralPeak;
  readonly peaks: readonly SpectralPeak[];
  readonly bands: readonly BandPower[];
  readonly totalPowerMv2: number;
  readonly unassignedPowerMv2: number;
  readonly spectrogram: SpectrogramResult;
}

export interface SignalChannelResult {
  readonly id: string;
  readonly name: string;
  /** Channel metadata note; empty string when none was configured. */
  readonly metadata: string;
  readonly components: readonly SignalComponent[];
  readonly noiseLevelMv: number;
  readonly seedUsed: number | null;
  readonly randomness: 'none' | 'seeded';
  /** Generated signal before filtering, mV. */
  readonly rawSignalMv: readonly number[];
  /** Analysed signal (filtered when filterMode is active), mV. */
  readonly signalMv: readonly number[];
  readonly analysis: SignalAnalysis;
}

export interface SignalMixResult {
  readonly label: string;
  readonly weights: readonly number[];
  readonly rawSignalMv: readonly number[];
  readonly signalMv: readonly number[];
  readonly analysis: SignalAnalysis;
}

export interface ChannelComparison {
  readonly aId: string;
  readonly bId: string;
  readonly aName: string;
  readonly bName: string;
  /** Pearson correlation of the analysed signals; null when either signal has zero variance. */
  readonly correlation: number | null;
  /** Root-mean-square of the sample-wise difference between analysed signals, mV. */
  readonly rmsDifferenceMv: number;
  readonly maxAbsDifferenceMv: number;
}

export interface CrossCorrelationResult {
  readonly aId: string;
  readonly bId: string;
  readonly aName: string;
  readonly bName: string;
  /** Largest lag magnitude evaluated, in samples (half the record length). */
  readonly maxLagSamples: number;
  /** Lag of the largest |coefficient|; positive means channel B follows channel A. */
  readonly bestLagSamples: number;
  readonly bestLagS: number;
  /** Mean-centred normalized cross-correlation at the best lag; null for a zero-variance signal. */
  readonly coefficientAtBestLag: number | null;
  /** Mean-centred normalized cross-correlation at zero lag; null for a zero-variance signal. */
  readonly zeroLagCoefficient: number | null;
  readonly method: string;
  readonly note: string;
}

export interface FftComponent {
  readonly rank: number;
  readonly frequencyHz: number;
  readonly amplitudeMv: number;
  /** Bin-centre frequency nearest to the detected peak, Hz. */
  readonly nearestBinHz: number;
  readonly bandLabel: string | null;
}

export interface NoiseExperimentRow {
  readonly noiseLevelMv: number;
  readonly trialCount: number;
  /** Mean across trials of RMS(noisy − noiseless), mV. */
  readonly meanRmsErrorMv: number;
  /** 20·log10(noiseless RMS / mean RMS error), dB; null when no error occurs. */
  readonly snrDb: number | null;
}

export interface EventRelatedResult {
  readonly eventTimeS: number;
  readonly responseLatencyS: number;
  readonly responseDurationS: number;
  readonly responseFrequencyHz: number;
  readonly responseAmplitudeMv: number;
  readonly trialCount: number;
  readonly timesS: readonly number[];
  /** First trial: generated Channel 1 background plus the synthetic event response (unfiltered), mV. */
  readonly singleTrialMv: readonly number[];
  /** Average across all trials after adding the synthetic response. */
  readonly averageMv: readonly number[];
  readonly baselineWindowS: readonly [number, number];
  readonly responseWindowS: readonly [number, number];
  readonly baselineRmsMv: number;
  readonly responseWindowRmsMv: number;
}

export interface SignalLabResult {
  readonly config: SignalLabConfig;
  readonly timesS: readonly number[];
  readonly sampleRateHz: number;
  readonly durationS: number;
  readonly sampleCount: number;
  readonly frequencyResolutionHz: number;
  readonly nyquistHz: number;
  readonly windowFunction: WavesWindowFunction;
  readonly filtered: boolean;
  readonly filterMode: WavesFilterMode;
  readonly filterLowHz: number;
  readonly filterHighHz: number;
  readonly channels: readonly SignalChannelResult[];
  readonly mix: SignalMixResult;
  readonly comparisons: readonly ChannelComparison[];
  /** Pairwise mean-centred normalized cross-correlation over ±50% of the record length. */
  readonly crossCorrelations: readonly CrossCorrelationResult[];
  readonly noiseExperiment: readonly NoiseExperimentRow[];
  readonly eventRelated: EventRelatedResult;
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function cloneComponents(components: readonly SignalComponent[]): SignalComponent[] {
  return components.map((component) => ({ ...component }));
}

export function cloneSignalLabConfig(config: SignalLabConfig): SignalLabConfig {
  return {
    ...config,
    channels: config.channels.map((channel) => ({
      ...channel,
      components: cloneComponents(channel.components),
    })),
    mixWeights: [...config.mixWeights],
    event: { ...config.event },
  };
}

/** Two-channel illustrative default configuration. */
export function defaultSignalLabConfig(): SignalLabConfig {
  return {
    sampleRateHz: 512,
    durationS: 2,
    windowFunction: 'hann',
    filterMode: 'none',
    filterLowHz: 8,
    filterHighHz: 13,
    channels: [
      {
        id: 'channel-1',
        name: 'Channel 1 · theta + alpha',
        components: [
          { frequencyHz: 6, amplitudeMv: 0.6, phaseRad: 0 },
          { frequencyHz: 10, amplitudeMv: 1.0, phaseRad: 0.4 },
        ],
        noiseLevelMv: 0.1,
        seed: 7,
      },
      {
        id: 'channel-2',
        name: 'Channel 2 · alpha + beta',
        components: [
          { frequencyHz: 10, amplitudeMv: 0.4, phaseRad: 1.1 },
          { frequencyHz: 22, amplitudeMv: 0.7, phaseRad: 0.2 },
        ],
        noiseLevelMv: 0.08,
        seed: 19,
      },
    ],
    mixWeights: [1, 1],
    event: {
      eventTimeS: 1,
      responseLatencyS: 0.1,
      responseDurationS: 0.45,
      responseFrequencyHz: 10,
      responseAmplitudeMv: 0.8,
      trialCount: 20,
    },
  };
}

/** Build the existing WAVES parameter object for one channel (no semantic changes). */
export function wavesParametersForSignalChannel(
  channel: SignalChannelConfig,
  config: Pick<
    SignalLabConfig,
    'sampleRateHz' | 'durationS' | 'windowFunction' | 'filterMode' | 'filterLowHz' | 'filterHighHz'
  >,
): WavesParameters {
  return {
    frequenciesHz: channel.components.map((component) => component.frequencyHz),
    amplitudesMv: channel.components.map((component) => component.amplitudeMv),
    phasesRad: channel.components.map((component) => component.phaseRad),
    noiseLevelMv: channel.noiseLevelMv,
    seed: channel.seed,
    durationS: config.durationS,
    sampleRateHz: config.sampleRateHz,
    windowFunction: config.windowFunction,
    filterMode: config.filterMode,
    filterLowHz: config.filterLowHz,
    filterHighHz: config.filterHighHz,
  };
}

/** Validate a complete Signal Lab configuration. Non-finite values are rejected. */
export function validateSignalLabConfig(config: SignalLabConfig): ValidationResult {
  const issues: ValidationIssue[] = [];
  const sampleRate = config.sampleRateHz;
  const durationS = config.durationS;
  const sampleRateValid = finite(sampleRate);
  const durationValid = finite(durationS);
  let nyquistHz: number | null = null;

  if (!sampleRateValid) {
    issues.push(validationIssue('sampleRateHz', 'Sample rate must be a finite number.'));
  } else if (!(WAVES_SAMPLE_RATES_HZ as readonly number[]).includes(sampleRate)) {
    issues.push(
      validationIssue(
        'sampleRateHz',
        `Sample rate must be one of ${WAVES_SAMPLE_RATES_HZ.join(', ')} Hz so that the sample count is a power of two.`,
      ),
    );
  } else {
    nyquistHz = sampleRate / 2;
  }
  if (!durationValid) {
    issues.push(validationIssue('durationS', 'Duration must be a finite number.'));
  } else if (!(WAVES_DURATIONS_S as readonly number[]).includes(durationS)) {
    issues.push(
      validationIssue(
        'durationS',
        `Duration must be one of ${WAVES_DURATIONS_S.join(', ')} s so that the sample count is a power of two.`,
      ),
    );
  }
  if (!(WAVES_WINDOW_OPTIONS as readonly string[]).includes(config.windowFunction)) {
    issues.push(
      validationIssue('windowFunction', 'Analysis window must be "hann", "hamming", or "rectangular".'),
    );
  }
  if (!(WAVES_FILTER_MODES as readonly string[]).includes(config.filterMode)) {
    issues.push(validationIssue('filterMode', 'Filter mode must be "none", "bandpass", or "bandstop".'));
  }
  if (config.filterMode !== 'none') {
    const lowFinite = finite(config.filterLowHz);
    const highFinite = finite(config.filterHighHz);
    if (!lowFinite) issues.push(validationIssue('filterLowHz', 'Lower cutoff must be a finite number.'));
    if (!highFinite) issues.push(validationIssue('filterHighHz', 'Upper cutoff must be a finite number.'));
    if (lowFinite && config.filterLowHz <= 0) {
      issues.push(validationIssue('filterLowHz', 'Lower cutoff must be greater than 0 Hz.'));
    }
    if (highFinite && nyquistHz !== null && config.filterHighHz >= nyquistHz - WAVES_TIME_EPSILON) {
      issues.push(validationIssue('filterHighHz', 'Upper cutoff must be below the Nyquist frequency.'));
    }
    if (lowFinite && highFinite) {
      if (config.filterHighHz <= config.filterLowHz) {
        issues.push(validationIssue('filterHighHz', 'Upper cutoff must be greater than the lower cutoff.'));
      } else if (config.filterHighHz - config.filterLowHz < WAVES_FILTER_MIN_WIDTH_HZ) {
        issues.push(
          validationIssue(
            'filterHighHz',
            `Filter band must be at least ${WAVES_FILTER_MIN_WIDTH_HZ} Hz wide because each edge has a 1 Hz raised-cosine transition.`,
          ),
        );
      }
    }
  }

  const channels = config.channels;
  if (!Array.isArray(channels) || channels.length < SIGNAL_LAB_CHANNEL_MIN || channels.length > SIGNAL_LAB_CHANNEL_MAX) {
    issues.push(
      validationIssue(
        'channels',
        `Configure between ${SIGNAL_LAB_CHANNEL_MIN} and ${SIGNAL_LAB_CHANNEL_MAX} channels.`,
      ),
    );
  } else {
    const seenIds = new Set<string>();
    channels.forEach((channel, channelIndex) => {
      const prefix = `channels.${channelIndex}`;
      if (typeof channel.id !== 'string' || channel.id.trim() === '') {
        issues.push(validationIssue(`${prefix}.id`, 'Each channel needs a non-empty ID.'));
      } else if (seenIds.has(channel.id)) {
        issues.push(validationIssue(`${prefix}.id`, 'Channel IDs must be unique.'));
      } else {
        seenIds.add(channel.id);
      }
      if (typeof channel.name !== 'string' || channel.name.trim() === '') {
        issues.push(validationIssue(`${prefix}.name`, `Channel ${channelIndex + 1} needs a name.`));
      } else if (channel.name.length > SIGNAL_LAB_MAX_NAME_LENGTH) {
        issues.push(
          validationIssue(
            `${prefix}.name`,
            `Channel ${channelIndex + 1} name must be at most ${SIGNAL_LAB_MAX_NAME_LENGTH} characters.`,
          ),
        );
      }
      if (channel.metadata !== undefined) {
        if (typeof channel.metadata !== 'string' || channel.metadata.length > SIGNAL_LAB_MAX_METADATA_LENGTH) {
          issues.push(
            validationIssue(
              `${prefix}.metadata`,
              `Channel ${channelIndex + 1} metadata must be text of at most ${SIGNAL_LAB_MAX_METADATA_LENGTH} characters.`,
            ),
          );
        }
      }

      const components = channel.components;
      if (!Array.isArray(components)) {
        issues.push(validationIssue(`${prefix}.components`, `Channel ${channelIndex + 1} components are missing.`));
      } else if (components.length < SIGNAL_LAB_COMPONENTS_MIN || components.length > SIGNAL_LAB_COMPONENTS_MAX) {
        issues.push(
          validationIssue(
            `${prefix}.components`,
            `Channel ${channelIndex + 1} needs between ${SIGNAL_LAB_COMPONENTS_MIN} and ${SIGNAL_LAB_COMPONENTS_MAX} sinusoidal components.`,
          ),
        );
      } else {
        components.forEach((component, componentIndex) => {
          const cPrefix = `${prefix}.components.${componentIndex}`;
          const label = `Channel ${channelIndex + 1} component ${componentIndex + 1}`;
          if (!finite(component.frequencyHz)) {
            issues.push(validationIssue(`${cPrefix}.frequencyHz`, `${label} frequency must be a finite number.`));
          } else if (component.frequencyHz <= 0) {
            issues.push(validationIssue(`${cPrefix}.frequencyHz`, `${label} frequency must be greater than 0 Hz.`));
          } else if (nyquistHz !== null && component.frequencyHz >= nyquistHz - WAVES_TIME_EPSILON) {
            issues.push(
              validationIssue(
                `${cPrefix}.frequencyHz`,
                `${label} frequency must be below the Nyquist frequency (${nyquistHz} Hz).`,
              ),
            );
          }
          if (!finite(component.amplitudeMv)) {
            issues.push(validationIssue(`${cPrefix}.amplitudeMv`, `${label} amplitude must be a finite number.`));
          } else if (component.amplitudeMv <= 0) {
            issues.push(validationIssue(`${cPrefix}.amplitudeMv`, `${label} amplitude must be greater than 0 mV.`));
          } else if (component.amplitudeMv > WAVES_MAX_AMPLITUDE_MV) {
            issues.push(
              validationIssue(
                `${cPrefix}.amplitudeMv`,
                `${label} amplitude must not exceed ${WAVES_MAX_AMPLITUDE_MV} mV.`,
              ),
            );
          }
          if (!finite(component.phaseRad)) {
            issues.push(validationIssue(`${cPrefix}.phaseRad`, `${label} phase must be a finite number.`));
          }
        });
      }

      if (!finite(channel.noiseLevelMv)) {
        issues.push(validationIssue(`${prefix}.noiseLevelMv`, `Channel ${channelIndex + 1} noise level must be a finite number.`));
      } else if (channel.noiseLevelMv < 0 || channel.noiseLevelMv > WAVES_MAX_NOISE_MV) {
        issues.push(
          validationIssue(
            `${prefix}.noiseLevelMv`,
            `Channel ${channelIndex + 1} noise level must lie between 0 and ${WAVES_MAX_NOISE_MV} mV.`,
          ),
        );
      }
      if (!finite(channel.seed) || !Number.isInteger(channel.seed) || channel.seed < 0 || channel.seed > SIGNAL_LAB_MAX_SEED) {
        issues.push(
          validationIssue(
            `${prefix}.seed`,
            `Channel ${channelIndex + 1} seed must be an integer between 0 and ${SIGNAL_LAB_MAX_SEED}.`,
          ),
        );
      }
    });
  }

  const weights = config.mixWeights;
  if (!Array.isArray(weights) || (Array.isArray(channels) && weights.length !== channels.length)) {
    issues.push(validationIssue('mixWeights', 'Provide one mix weight for each channel.'));
  } else {
    let anyNonZero = false;
    weights.forEach((weight, index) => {
      if (!finite(weight)) {
        issues.push(validationIssue(`mixWeights.${index}`, `Mix weight for channel ${index + 1} must be a finite number.`));
        return;
      }
      if (weight < SIGNAL_LAB_MIN_MIX_WEIGHT || weight > SIGNAL_LAB_MAX_MIX_WEIGHT) {
        issues.push(
          validationIssue(
            `mixWeights.${index}`,
            `Mix weight for channel ${index + 1} must lie between ${SIGNAL_LAB_MIN_MIX_WEIGHT} and ${SIGNAL_LAB_MAX_MIX_WEIGHT}.`,
          ),
        );
      }
      if (Math.abs(weight) > 1e-12) anyNonZero = true;
    });
    if (!anyNonZero) {
      issues.push(validationIssue('mixWeights', 'At least one mix weight must be non-zero.'));
    }
  }

  const event = config.event;
  if (event === undefined || event === null) {
    issues.push(validationIssue('event', 'Synthetic event configuration is missing.'));
  } else {
    const eventFinite = finite(event.eventTimeS);
    const latencyFinite = finite(event.responseLatencyS);
    const responseDurationFinite = finite(event.responseDurationS);
    if (!eventFinite) {
      issues.push(validationIssue('event.eventTimeS', 'Event time must be a finite number.'));
    } else if (durationValid && event.eventTimeS <= 0) {
      issues.push(
        validationIssue(
          'event.eventTimeS',
          'Event time must be greater than zero so the baseline window contains a pre-event sample.',
        ),
      );
    } else if (durationValid && event.eventTimeS > durationS) {
      issues.push(validationIssue('event.eventTimeS', 'Event time must not exceed the record duration.'));
    }
    if (!latencyFinite) {
      issues.push(validationIssue('event.responseLatencyS', 'Response latency must be a finite number.'));
    } else if (event.responseLatencyS < 0) {
      issues.push(validationIssue('event.responseLatencyS', 'Response latency must be zero or greater.'));
    }
    if (!responseDurationFinite) {
      issues.push(validationIssue('event.responseDurationS', 'Response duration must be a finite number.'));
    } else if (event.responseDurationS <= 0) {
      issues.push(validationIssue('event.responseDurationS', 'Response duration must be greater than zero.'));
    }
    if (eventFinite && latencyFinite && responseDurationFinite && durationValid) {
      if (event.eventTimeS <= 0 || event.responseLatencyS < 0 || event.responseDurationS <= 0) {
        // Individual errors above already explain the problem.
      } else if (event.eventTimeS + event.responseLatencyS + event.responseDurationS > durationS) {
        issues.push(
          validationIssue(
            'event.responseDurationS',
            'Event time + response latency + response duration must fit inside the record duration.',
          ),
        );
      }
    }
    if (!finite(event.responseFrequencyHz)) {
      issues.push(validationIssue('event.responseFrequencyHz', 'Response frequency must be a finite number.'));
    } else if (event.responseFrequencyHz <= 0) {
      issues.push(validationIssue('event.responseFrequencyHz', 'Response frequency must be greater than 0 Hz.'));
    } else if (nyquistHz !== null && event.responseFrequencyHz >= nyquistHz - WAVES_TIME_EPSILON) {
      issues.push(
        validationIssue(
          'event.responseFrequencyHz',
          `Response frequency must be below the Nyquist frequency (${nyquistHz} Hz).`,
        ),
      );
    }
    if (!finite(event.responseAmplitudeMv)) {
      issues.push(validationIssue('event.responseAmplitudeMv', 'Response amplitude must be a finite number.'));
    } else if (event.responseAmplitudeMv < 0 || event.responseAmplitudeMv > WAVES_MAX_AMPLITUDE_MV) {
      issues.push(
        validationIssue(
          'event.responseAmplitudeMv',
          `Response amplitude must lie between 0 and ${WAVES_MAX_AMPLITUDE_MV} mV.`,
        ),
      );
    }
    if (!finite(event.trialCount) || !Number.isInteger(event.trialCount) || event.trialCount < 1 || event.trialCount > 50) {
      issues.push(validationIssue('event.trialCount', 'Event demonstration trial count must be an integer from 1 to 50.'));
    }
  }

  return validationResult(issues);
}

function analyseSignal(
  signalMv: readonly number[],
  sampleRateHz: number,
  windowFunction: WavesWindowFunction,
): SignalAnalysis {
  const stats = computeSignalStats(signalMv);
  const spectrum = computeSpectrum(signalMv, sampleRateHz, windowFunction);
  const dominantPeak = findDominantPeak(spectrum.frequenciesHz, spectrum.amplitudeSpectrumMv);
  const peaks = findSpectralPeaks(spectrum.frequenciesHz, spectrum.amplitudeSpectrumMv);
  const bandAnalysis = computeBandPowers(
    spectrum.frequenciesHz,
    spectrum.psdMv2PerHz,
    spectrum.frequencyResolutionHz,
  );
  const spectrogram = computeSpectrogram(signalMv, sampleRateHz);
  return {
    stats,
    spectrum,
    dominantPeak,
    peaks,
    bands: bandAnalysis.bands,
    totalPowerMv2: bandAnalysis.totalPowerMv2,
    unassignedPowerMv2: bandAnalysis.unassignedPowerMv2,
    spectrogram,
  };
}

function bandLabelForFrequency(frequencyHz: number): string | null {
  for (const band of NEURAL_BANDS) {
    if (frequencyHz >= band.lowHz - WAVES_TIME_EPSILON && frequencyHz < band.highHz - WAVES_TIME_EPSILON) {
      return band.label;
    }
  }
  return null;
}

/**
 * List detected FFT peaks of an analysis, sorted by amplitude (strongest first).
 * These are bin-centre spectral peaks, not a parametric model fit or a claim
 * that the original mixture has been recovered exactly.
 */
export function decomposeSignalAnalysis(analysis: SignalAnalysis): FftComponent[] {
  const resolution = analysis.spectrum.frequencyResolutionHz;
  return [...analysis.peaks]
    .sort((a, b) => b.amplitudeMv - a.amplitudeMv || a.frequencyHz - b.frequencyHz)
    .map((peak, index) => ({
      rank: index + 1,
      frequencyHz: peak.frequencyHz,
      amplitudeMv: peak.amplitudeMv,
      nearestBinHz: Math.round(peak.frequencyHz / resolution) * resolution,
      bandLabel: bandLabelForFrequency(peak.frequencyHz),
    }));
}

function pearsonCorrelation(a: readonly number[], b: readonly number[]): number | null {
  const length = Math.min(a.length, b.length);
  if (length < 2) return null;
  let meanA = 0;
  let meanB = 0;
  for (let index = 0; index < length; index += 1) {
    meanA += a[index] as number;
    meanB += b[index] as number;
  }
  meanA /= length;
  meanB /= length;
  let covariance = 0;
  let varianceA = 0;
  let varianceB = 0;
  for (let index = 0; index < length; index += 1) {
    const da = (a[index] as number) - meanA;
    const db = (b[index] as number) - meanB;
    covariance += da * db;
    varianceA += da * da;
    varianceB += db * db;
  }
  if (varianceA <= 1e-24 || varianceB <= 1e-24) return null;
  return covariance / Math.sqrt(varianceA * varianceB);
}

/** Pairwise comparison of analysed channel signals. */
export function compareSignalChannels(channels: readonly SignalChannelResult[]): ChannelComparison[] {
  const comparisons: ChannelComparison[] = [];
  for (let i = 0; i < channels.length; i += 1) {
    for (let j = i + 1; j < channels.length; j += 1) {
      const a = channels[i] as SignalChannelResult;
      const b = channels[j] as SignalChannelResult;
      const length = Math.min(a.signalMv.length, b.signalMv.length);
      let sumSquares = 0;
      let maxAbs = 0;
      for (let index = 0; index < length; index += 1) {
        const difference = (a.signalMv[index] as number) - (b.signalMv[index] as number);
        sumSquares += difference * difference;
        maxAbs = Math.max(maxAbs, Math.abs(difference));
      }
      comparisons.push({
        aId: a.id,
        bId: b.id,
        aName: a.name,
        bName: b.name,
        correlation: pearsonCorrelation(a.signalMv, b.signalMv),
        rmsDifferenceMv: length > 0 ? Math.sqrt(sumSquares / length) : 0,
        maxAbsDifferenceMv: maxAbs,
      });
    }
  }
  return comparisons;
}

export const CROSS_CORRELATION_METHOD =
  'Mean-centred normalized cross-correlation (Pearson-type coefficient) computed for integer lags from −L to +L, where L = floor(N/2) so every lag uses at least 50% overlap. The reported lag is the lag with the largest |coefficient| (ties prefer the smaller |lag|, then the negative lag). Positive lag means channel B follows channel A.';

/**
 * Pairwise temporal relationship between analysed channel signals.
 * The coefficient at a lag uses the overlapping samples without renormalising
 * for overlap length; it is a descriptive similarity measure for synthetic
 * signals, not a test of physiological connectivity or directionality.
 */
export function computeCrossCorrelations(
  channels: readonly SignalChannelResult[],
  sampleRateHz: number,
): CrossCorrelationResult[] {
  const results: CrossCorrelationResult[] = [];
  for (let i = 0; i < channels.length; i += 1) {
    for (let j = i + 1; j < channels.length; j += 1) {
      const a = channels[i] as SignalChannelResult;
      const b = channels[j] as SignalChannelResult;
      const n = Math.min(a.signalMv.length, b.signalMv.length);
      const maxLagSamples = Math.floor(n * SIGNAL_LAB_MAX_LAG_FRACTION);
      let meanA = 0;
      let meanB = 0;
      for (let index = 0; index < n; index += 1) {
        meanA += a.signalMv[index] as number;
        meanB += b.signalMv[index] as number;
      }
      meanA = n > 0 ? meanA / n : 0;
      meanB = n > 0 ? meanB / n : 0;
      let sumA = 0;
      let sumB = 0;
      for (let index = 0; index < n; index += 1) {
        const da = (a.signalMv[index] as number) - meanA;
        const db = (b.signalMv[index] as number) - meanB;
        sumA += da * da;
        sumB += db * db;
      }
      const denominator = Math.sqrt(sumA * sumB);
      const zeroVariance = n < 2 || denominator <= 1e-24;
      let bestLag = 0;
      let bestCoefficient: number | null = zeroVariance ? null : 0;
      let zeroLagCoefficient: number | null = zeroVariance ? null : 0;
      if (!zeroVariance) {
        for (let lag = -maxLagSamples; lag <= maxLagSamples; lag += 1) {
          let products = 0;
          for (let index = 0; index < n; index += 1) {
            const other = index + lag;
            if (other < 0 || other >= n) continue;
            products += ((a.signalMv[index] as number) - meanA) * ((b.signalMv[other] as number) - meanB);
          }
          const coefficient = products / denominator;
          if (lag === 0) zeroLagCoefficient = coefficient;
          if (bestCoefficient === null) {
            bestCoefficient = coefficient;
            bestLag = lag;
            continue;
          }
          const abs = Math.abs(coefficient);
          const bestAbs = Math.abs(bestCoefficient);
          if (
            abs > bestAbs + 1e-12 ||
            (Math.abs(abs - bestAbs) <= 1e-12 &&
              (Math.abs(lag) < Math.abs(bestLag) || (Math.abs(lag) === Math.abs(bestLag) && lag < bestLag)))
          ) {
            bestCoefficient = coefficient;
            bestLag = lag;
          }
        }
      }
      results.push({
        aId: a.id,
        bId: b.id,
        aName: a.name,
        bName: b.name,
        maxLagSamples,
        bestLagSamples: zeroVariance ? 0 : bestLag,
        bestLagS: zeroVariance ? 0 : bestLag / sampleRateHz,
        coefficientAtBestLag: bestCoefficient,
        zeroLagCoefficient,
        method: CROSS_CORRELATION_METHOD,
        note: zeroVariance
          ? 'Cross-correlation is undefined because at least one signal has zero variance.'
          : 'Descriptive temporal similarity of these synthetic analysed signals; not evidence of a biological connection or direction.',
      });
    }
  }
  return results;
}

/**
 * Seeded noise experiment on one channel: compare noisy realisations with the
 * same configuration at σ = 0. Noise comes only from the existing WAVES
 * generator (mulberry32 + Box–Muller), with distinct seeds per trial.
 */
export function runSignalNoiseExperiment(
  channel: SignalChannelConfig,
  config: Pick<
    SignalLabConfig,
    'sampleRateHz' | 'durationS' | 'windowFunction' | 'filterMode' | 'filterLowHz' | 'filterHighHz'
  >,
  levels: readonly number[] = SIGNAL_LAB_NOISE_LEVELS_MV,
  trialCount: number = SIGNAL_LAB_NOISE_TRIALS,
): NoiseExperimentRow[] {
  const noiselessParams = wavesParametersForSignalChannel(
    { ...channel, noiseLevelMv: 0 },
    config,
  );
  const baseline = generateSyntheticSignal(noiselessParams).signalMv;
  const baseStats = computeSignalStats(baseline);
  const rows: NoiseExperimentRow[] = [];
  for (const level of levels) {
    let errorTotal = 0;
    for (let trial = 0; trial < trialCount; trial += 1) {
      const seed = (channel.seed + trial * 104729) >>> 0;
      const params = wavesParametersForSignalChannel(
        { ...channel, noiseLevelMv: level, seed },
        config,
      );
      const generated = generateSyntheticSignal(params).signalMv;
      let sumSquares = 0;
      for (let index = 0; index < baseline.length; index += 1) {
        const error = (generated[index] as number) - (baseline[index] as number);
        sumSquares += error * error;
      }
      errorTotal += Math.sqrt(sumSquares / baseline.length);
    }
    const meanRmsErrorMv = errorTotal / trialCount;
    rows.push({
      noiseLevelMv: level,
      trialCount,
      meanRmsErrorMv,
      snrDb:
        meanRmsErrorMv > 1e-15 && baseStats.rmsMv > 0
          ? 20 * Math.log10(baseStats.rmsMv / meanRmsErrorMv)
          : null,
    });
  }
  return rows;
}

function syntheticResponseAt(timeS: number, event: EventRelatedConfig): number {
  const start = event.eventTimeS + event.responseLatencyS;
  const end = start + event.responseDurationS;
  if (timeS < start || timeS > end) return 0;
  const local = timeS - start;
  const envelope = 0.5 * (1 - Math.cos((2 * Math.PI * local) / event.responseDurationS));
  return event.responseAmplitudeMv * envelope * Math.sin(2 * Math.PI * event.responseFrequencyHz * local);
}

/**
 * Educational event-related synthetic demonstration: a deterministic background
 * plus a smooth synthetic response burst at the event, repeated with optional
 * seeded noise (no random numbers when Channel 1 σ = 0) and averaged. This is
 * not a real ERP, not a participant recording, and not evidence of a biological
 * response.
 */
export function runEventRelatedDemo(
  config: SignalLabConfig,
  channel: SignalChannelConfig,
  timesS: readonly number[],
): EventRelatedResult {
  const events = config.event;
  const trialCount = events.trialCount;
  const average = new Array<number>(timesS.length).fill(0);
  let firstTrial: number[] = [];
  for (let trial = 0; trial < trialCount; trial += 1) {
    const seed = (channel.seed + trial * 104729) >>> 0;
    const params = wavesParametersForSignalChannel({ ...channel, seed }, config);
    const generated = generateSyntheticSignal(params).signalMv;
    const trialSignal = new Array<number>(timesS.length);
    for (let index = 0; index < timesS.length; index += 1) {
      const value = (generated[index] as number) + syntheticResponseAt(timesS[index] as number, events);
      trialSignal[index] = value;
      average[index] = (average[index] as number) + value / trialCount;
    }
    if (trial === 0) firstTrial = trialSignal;
  }

  const baselineWindow: readonly [number, number] = [0, events.eventTimeS];
  const responseStart = events.eventTimeS + events.responseLatencyS;
  const responseEnd = Math.min(config.durationS, responseStart + events.responseDurationS);
  const responseWindow: readonly [number, number] = [responseStart, responseEnd];

  const rmsWindow = (startS: number, endS: number): number => {
    let sumSquares = 0;
    let count = 0;
    for (let index = 0; index < timesS.length; index += 1) {
      const time = timesS[index] as number;
      if (time < startS - WAVES_TIME_EPSILON || time > endS + WAVES_TIME_EPSILON) continue;
      const value = average[index] as number;
      sumSquares += value * value;
      count += 1;
    }
    return count > 0 ? Math.sqrt(sumSquares / count) : 0;
  };

  return {
    eventTimeS: events.eventTimeS,
    responseLatencyS: events.responseLatencyS,
    responseDurationS: events.responseDurationS,
    responseFrequencyHz: events.responseFrequencyHz,
    responseAmplitudeMv: events.responseAmplitudeMv,
    trialCount,
    timesS: [...timesS],
    singleTrialMv: firstTrial,
    averageMv: average,
    baselineWindowS: baselineWindow,
    responseWindowS: responseWindow,
    baselineRmsMv: rmsWindow(baselineWindow[0], baselineWindow[1]),
    responseWindowRmsMv: rmsWindow(responseWindow[0], responseWindow[1]),
  };
}

/**
 * Run the complete multi-channel analysis. Throws when the configuration is
 * invalid; call `validateSignalLabConfig` first in UI code.
 */
export function runSignalLab(config: SignalLabConfig): SignalLabResult {
  const validation = validateSignalLabConfig(config);
  if (!validation.valid) {
    const reasons = validation.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(' ');
    throw new Error(`Invalid Signal Lab configuration. ${reasons}`);
  }
  const snapshot = cloneSignalLabConfig(config);
  const sampleCount = Math.round(snapshot.sampleRateHz * snapshot.durationS);
  const timesS = Array.from({ length: sampleCount }, (_, index) => index / snapshot.sampleRateHz);
  const nyquistHz = snapshot.sampleRateHz / 2;
  const frequencyResolutionHz = snapshot.sampleRateHz / sampleCount;

  const channels: SignalChannelResult[] = snapshot.channels.map((channel) => {
    const params = wavesParametersForSignalChannel(channel, snapshot);
    const generated = generateSyntheticSignal(params);
    const applied = applyFrequencyFilter(
      generated.signalMv,
      snapshot.sampleRateHz,
      snapshot.filterMode,
      snapshot.filterLowHz,
      snapshot.filterHighHz,
    );
    const analysis = analyseSignal(applied.signalMv, snapshot.sampleRateHz, snapshot.windowFunction);
    return {
      id: channel.id,
      name: channel.name,
      metadata: channel.metadata ?? '',
      components: cloneComponents(channel.components),
      noiseLevelMv: channel.noiseLevelMv,
      seedUsed: generated.seedUsed,
      randomness: generated.randomness,
      rawSignalMv: generated.signalMv,
      signalMv: applied.signalMv,
      analysis,
    };
  });

  const rawMix = new Array<number>(sampleCount).fill(0);
  channels.forEach((channel, channelIndex) => {
    const weight = snapshot.mixWeights[channelIndex] as number;
    for (let index = 0; index < sampleCount; index += 1) {
      rawMix[index] = (rawMix[index] as number) + weight * (channel.rawSignalMv[index] as number);
    }
  });
  const filteredMix = applyFrequencyFilter(
    rawMix,
    snapshot.sampleRateHz,
    snapshot.filterMode,
    snapshot.filterLowHz,
    snapshot.filterHighHz,
  );
  const mixAnalysis = analyseSignal(filteredMix.signalMv, snapshot.sampleRateHz, snapshot.windowFunction);
  const mix: SignalMixResult = {
    label: 'Weighted mix',
    weights: [...snapshot.mixWeights],
    rawSignalMv: rawMix,
    signalMv: filteredMix.signalMv,
    analysis: mixAnalysis,
  };

  const firstChannel = snapshot.channels[0] as SignalChannelConfig;
  const noiseExperiment = runSignalNoiseExperiment(firstChannel, snapshot);
  const eventRelated = runEventRelatedDemo(snapshot, firstChannel, timesS);

  return {
    config: snapshot,
    timesS,
    sampleRateHz: snapshot.sampleRateHz,
    durationS: snapshot.durationS,
    sampleCount,
    frequencyResolutionHz,
    nyquistHz,
    windowFunction: snapshot.windowFunction,
    filtered: snapshot.filterMode !== 'none',
    filterMode: snapshot.filterMode,
    filterLowHz: snapshot.filterLowHz,
    filterHighHz: snapshot.filterHighHz,
    channels,
    mix,
    comparisons: compareSignalChannels(channels),
    crossCorrelations: computeCrossCorrelations(channels, snapshot.sampleRateHz),
    noiseExperiment,
    eventRelated,
  };
}
