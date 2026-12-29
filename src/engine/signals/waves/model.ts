import type {
  SimulationModel,
  SimulationResult,
  SimulationSettings,
  SimulationState,
} from '../../core/simulation';
import {
  computeBandPowers,
  computeSignalStats,
  computeSpectrum,
  findDominantPeak,
  findSpectralPeaks,
  generateSyntheticSignal,
  type BandPower,
  type SpectralPeak,
} from './analysis';
import { applyFrequencyFilter } from './filter';
import {
  DEFAULT_WAVES_PARAMETERS,
  WAVES_MODEL_ID,
  WAVES_MODEL_NAME,
  WAVES_MODEL_VERSION,
  WAVES_PARAMETER_SPECS,
  validateWavesConfiguration,
  validateWavesParameters,
  validateWavesSettings,
  wavesSettingsFor,
  type WavesFilterMode,
  type WavesParameters,
  type WavesWindowFunction,
} from './parameters';
import { computeSpectrogram, type SpectrogramResult } from './spectrogram';

/**
 * WAVES batch model: generate a synthetic signal, optionally filter it, and
 * compute time statistics, a windowed full-length spectrum (amplitude and
 * PSD), peaks, band power, and an STFT spectrogram.
 *
 * Batch semantics: generation and analysis are atomic. `initialize` computes
 * the complete result; `step` advances nothing (there is no temporal state to
 * integrate) and returns an equivalent snapshot. Randomness comes only from
 * the seeded noise generator when noiseLevelMv > 0.
 */

export interface WavesFilterDescription {
  readonly mode: Exclude<WavesFilterMode, 'none'>;
  readonly lowHz: number;
  readonly highHz: number;
  readonly transitionHalfWidthHz: number;
  readonly zeroPhase: true;
  readonly circular: true;
}

export interface WavesResultData {
  /** Sample times n / fs, s. */
  readonly timesS: readonly number[];
  /** Generated signal before filtering, mV. */
  readonly rawSignalMv: readonly number[];
  /** Analysed signal (filtered when a filter is active), mV. */
  readonly signalMv: readonly number[];
  readonly filtered: boolean;
  readonly filter: WavesFilterDescription | null;
  readonly sampleRateHz: number;
  readonly durationS: number;
  readonly sampleCount: number;
  readonly sampleIntervalS: number;
  readonly nyquistHz: number;
  readonly frequencyResolutionHz: number;
  readonly fftSize: number;
  readonly windowFunction: WavesWindowFunction;
  readonly windowCoherentGain: number;
  readonly windowPowerSum: number;
  readonly meanMv: number;
  readonly rmsMv: number;
  readonly minMv: number;
  readonly maxMv: number;
  readonly peakToPeakMv: number;
  readonly frequenciesHz: readonly number[];
  readonly amplitudeSpectrumMv: readonly number[];
  readonly psdMv2PerHz: readonly number[];
  readonly peakFrequencyHz: number;
  readonly peakAmplitudeMv: number;
  readonly peaks: readonly SpectralPeak[];
  readonly bands: readonly BandPower[];
  readonly totalPowerMv2: number;
  readonly unassignedPowerMv2: number;
  readonly spectrogram: SpectrogramResult;
  readonly noiseLevelMv: number;
  readonly randomness: 'none' | 'seeded';
  readonly seedUsed: number | null;
  readonly modelParameters: WavesParameters;
}

export type WavesSimulationResult = SimulationResult<WavesResultData>;

/** Compact JSON-serializable summary stored in reproducibility records and history. */
export interface WavesRunSummary {
  readonly sampleRateHz: number;
  readonly durationS: number;
  readonly sampleCount: number;
  readonly frequencyResolutionHz: number;
  readonly nyquistHz: number;
  readonly windowFunction: WavesWindowFunction;
  readonly filtered: boolean;
  readonly filterMode: WavesFilterMode;
  readonly noiseLevelMv: number;
  readonly seedUsed: number | null;
  readonly randomness: 'none' | 'seeded';
  readonly peakFrequencyHz: number;
  readonly peakAmplitudeMv: number;
  readonly peakCount: number;
  readonly rmsMv: number;
  readonly peakToPeakMv: number;
  readonly meanMv: number;
  /** Band powers in NEURAL_BANDS order (delta, theta, alpha, beta, gamma), mV². */
  readonly bandPowerMv2: readonly number[];
  /** Band powers divided by total estimated power, same order, 0..1. */
  readonly bandRelativePower: readonly number[];
  readonly spectrogramFrames: number;
}

export function summarizeWavesResult(result: WavesSimulationResult): WavesRunSummary {
  const data = result.data;
  return {
    sampleRateHz: data.sampleRateHz,
    durationS: data.durationS,
    sampleCount: data.sampleCount,
    frequencyResolutionHz: data.frequencyResolutionHz,
    nyquistHz: data.nyquistHz,
    windowFunction: data.windowFunction,
    filtered: data.filtered,
    filterMode: data.filtered ? (data.filter?.mode ?? 'none') : 'none',
    noiseLevelMv: data.noiseLevelMv,
    seedUsed: data.seedUsed,
    randomness: data.randomness,
    peakFrequencyHz: data.peakFrequencyHz,
    peakAmplitudeMv: data.peakAmplitudeMv,
    peakCount: data.peaks.length,
    rmsMv: data.rmsMv,
    peakToPeakMv: data.peakToPeakMv,
    meanMv: data.meanMv,
    bandPowerMv2: data.bands.map((band) => band.powerMv2),
    bandRelativePower: data.bands.map((band) => band.relativePower),
    spectrogramFrames: data.spectrogram.frameCount,
  };
}

function buildWavesResult(
  params: WavesParameters,
  settings: SimulationSettings,
): WavesSimulationResult {
  const paramsSnapshot: WavesParameters = {
    ...params,
    frequenciesHz: [...params.frequenciesHz],
    amplitudesMv: [...params.amplitudesMv],
    phasesRad: [...params.phasesRad],
  };
  const settingsSnapshot: SimulationSettings = { ...settings };
  const generated = generateSyntheticSignal(paramsSnapshot);
  const applied = applyFrequencyFilter(
    generated.signalMv,
    paramsSnapshot.sampleRateHz,
    paramsSnapshot.filterMode,
    paramsSnapshot.filterLowHz,
    paramsSnapshot.filterHighHz,
  );
  const signalMv = applied.signalMv;
  const stats = computeSignalStats(signalMv);
  const spectrum = computeSpectrum(signalMv, paramsSnapshot.sampleRateHz, paramsSnapshot.windowFunction);
  const dominant = findDominantPeak(spectrum.frequenciesHz, spectrum.amplitudeSpectrumMv);
  const peaks = findSpectralPeaks(spectrum.frequenciesHz, spectrum.amplitudeSpectrumMv);
  const bandAnalysis = computeBandPowers(
    spectrum.frequenciesHz,
    spectrum.psdMv2PerHz,
    spectrum.frequencyResolutionHz,
  );
  const spectrogram = computeSpectrogram(signalMv, paramsSnapshot.sampleRateHz);
  const seedUsed = generated.seedUsed;
  const filterDescription: WavesFilterDescription | null =
    applied.filtered && applied.mode !== 'none'
      ? {
          mode: applied.mode,
          lowHz: applied.lowHz,
          highHz: applied.highHz,
          transitionHalfWidthHz: applied.transitionHalfWidthHz,
          zeroPhase: true,
          circular: true,
        }
      : null;

  return {
    modelId: WAVES_MODEL_ID,
    modelVersion: WAVES_MODEL_VERSION,
    seed: seedUsed ?? 0,
    settings: settingsSnapshot,
    completed: true,
    data: {
      timesS: generated.timesS,
      rawSignalMv: generated.signalMv,
      signalMv,
      filtered: applied.filtered,
      filter: filterDescription,
      sampleRateHz: paramsSnapshot.sampleRateHz,
      durationS: paramsSnapshot.durationS,
      sampleCount: generated.sampleCount,
      sampleIntervalS: 1 / paramsSnapshot.sampleRateHz,
      nyquistHz: spectrum.nyquistHz,
      frequencyResolutionHz: spectrum.frequencyResolutionHz,
      fftSize: spectrum.fftSize,
      windowFunction: paramsSnapshot.windowFunction,
      windowCoherentGain: spectrum.coherentGain,
      windowPowerSum: spectrum.windowPowerSum,
      meanMv: stats.meanMv,
      rmsMv: stats.rmsMv,
      minMv: stats.minMv,
      maxMv: stats.maxMv,
      peakToPeakMv: stats.peakToPeakMv,
      frequenciesHz: spectrum.frequenciesHz,
      amplitudeSpectrumMv: spectrum.amplitudeSpectrumMv,
      psdMv2PerHz: spectrum.psdMv2PerHz,
      peakFrequencyHz: dominant.frequencyHz,
      peakAmplitudeMv: dominant.amplitudeMv,
      peaks,
      bands: bandAnalysis.bands,
      totalPowerMv2: bandAnalysis.totalPowerMv2,
      unassignedPowerMv2: bandAnalysis.unassignedPowerMv2,
      spectrogram,
      noiseLevelMv: generated.noiseLevelMv,
      randomness: generated.randomness,
      seedUsed,
      modelParameters: paramsSnapshot,
    },
  };
}

export interface WavesStateData {
  readonly params: WavesParameters;
  readonly settings: SimulationSettings;
  readonly result: WavesSimulationResult;
}

export type WavesSimulationState = SimulationState<WavesStateData>;

/**
 * Build the batch state for a WAVES configuration. The passed contract seed is
 * ignored for computation: noise randomness is controlled by `params.seed`
 * and recorded in the result as `seedUsed` (null when noise is off).
 */
export function initializeWavesSimulation(
  params: WavesParameters,
  settings: SimulationSettings = wavesSettingsFor(params),
): WavesSimulationState {
  const validation = validateWavesConfiguration(params, settings);
  if (!validation.valid) {
    const reasons = validation.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(' ');
    throw new Error(`Invalid WAVES configuration. ${reasons}`);
  }
  const result = buildWavesResult(params, settings);
  return {
    time: 0,
    step: 0,
    data: {
      params: result.data.modelParameters,
      settings: { ...result.settings },
      result,
    },
  };
}

/**
 * WAVES is a batch model: generation and analysis are atomic, so `step`
 * advances nothing. It validates dt and returns an equivalent snapshot.
 */
export function stepWaves(
  state: WavesSimulationState,
  dt: number,
  _params: WavesParameters,
): WavesSimulationState {
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new RangeError('Timestep dt must be a finite number greater than zero.');
  }
  return state;
}

export function getWavesResults(state: WavesSimulationState): WavesSimulationResult {
  return state.data.result;
}

/**
 * Run the complete WAVES analysis. Pure and deterministic for the same
 * parameters. Throws when the configuration is invalid; call
 * validateWavesConfiguration first in UI code.
 */
export function runWavesSimulation(
  params: WavesParameters,
  settings: SimulationSettings = wavesSettingsFor(params),
): WavesSimulationResult {
  return initializeWavesSimulation(params, settings).data.result;
}

export const wavesModel: SimulationModel<
  WavesParameters,
  WavesSimulationResult,
  WavesSimulationState
> = {
  id: WAVES_MODEL_ID,
  name: WAVES_MODEL_NAME,
  version: WAVES_MODEL_VERSION,
  description:
    'Generates synthetic sinusoidal signals (optional seeded Gaussian noise) and computes time-domain statistics, a windowed radix-2 FFT amplitude spectrum and PSD, peak frequencies, band power, an STFT spectrogram, and optional zero-phase band filtering. Synthetic data only; not clinical EEG.',
  parameters: WAVES_PARAMETER_SPECS,
  references: [
    'nunez-srinivasan-2006',
    'buzsaki-draguhn-2004',
    'cooley-tukey-1965',
    'harris-1978',
    'oppenheim-schafer-2010',
  ],
  limitations: [
    'Synthetic signals are sums of sines plus seeded Gaussian noise. They are not cortical column models, not volume-conducted EEG, and not patient recordings.',
    'Components are stationary (constant amplitude, frequency, and phase). Real neural signals change over time.',
    'The five frequency bands are conventional approximations; a band does not identify an emotion, mental state, or cognitive function.',
    'The finite-window FFT has bin spacing fs/N and spectral leakage. Peak frequencies are bin centres; Hann lobes span about four bins, so close components blur together.',
    'The optional filter is a zero-phase circular frequency-domain filter with 2 Hz raised-cosine edges (half-width 1 Hz). It cannot separate overlapping bands or frequencies perfectly.',
    'The spectrogram uses a fixed 0.5 s Hann window and 0.125 s hop, trading time against frequency resolution; frame centres span 0.25 s to T − 0.25 s, so no frame centre lies in the first or last 0.25 s even though the edge frames still overlap those intervals.',
  ],
  validate(params: WavesParameters) {
    return validateWavesParameters(params);
  },
  initialize(params: WavesParameters) {
    return initializeWavesSimulation(params, wavesSettingsFor(params));
  },
  step(state: WavesSimulationState, dt: number, params: WavesParameters) {
    return stepWaves(state, dt, params);
  },
  getResults(state: WavesSimulationState) {
    return getWavesResults(state);
  },
};

export { DEFAULT_WAVES_PARAMETERS, validateWavesParameters, validateWavesSettings };
