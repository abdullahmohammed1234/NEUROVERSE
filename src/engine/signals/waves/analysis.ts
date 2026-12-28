import { mulberry32 } from '../../../utils/random';
import { fftRadix2, isPowerOfTwo } from './fft';
import {
  NEURAL_BANDS,
  WAVES_TIME_EPSILON,
  wavesSampleCount,
  type NeuralBandId,
  type WavesParameters,
  type WavesWindowFunction,
} from './parameters';

/**
 * Signal generation, time-domain statistics, windowed full-length spectrum,
 * peak identification, and band power. Pure functions; no React or DOM.
 */

/* ------------------------------------------------------------- windowing */

/**
 * Periodic window coefficients w[n], n = 0..N−1:
 *   hann:        0.5 (1 − cos(2π n / N))
 *   hamming:     0.54 − 0.46 cos(2π n / N)
 *   rectangular: 1
 * Periodic (FFT-oriented) definitions are used so that a bin-centred sinusoid
 * sees the tabulated window gains without the endpoint correction of a
 * symmetric window.
 */
export function windowValues(windowFunction: WavesWindowFunction, length: number): Float64Array {
  if (!Number.isInteger(length) || length < 1) {
    throw new RangeError('Window length must be a positive integer.');
  }
  const values = new Float64Array(length);
  for (let n = 0; n < length; n += 1) {
    const phase = (2 * Math.PI * n) / length;
    if (windowFunction === 'hann') values[n] = 0.5 * (1 - Math.cos(phase));
    else if (windowFunction === 'hamming') values[n] = 0.54 - 0.46 * Math.cos(phase);
    else values[n] = 1;
  }
  return values;
}

/** Mean window coefficient (coherent gain) and sum of squared coefficients. */
export function windowStats(windowFunction: WavesWindowFunction, length: number): {
  coherentGain: number;
  powerSum: number;
} {
  const window = windowValues(windowFunction, length);
  let sum = 0;
  let squares = 0;
  for (let n = 0; n < length; n += 1) {
    const value = window[n] as number;
    sum += value;
    squares += value * value;
  }
  return { coherentGain: sum / length, powerSum: squares };
}

/* ------------------------------------------------------------- generation */

export interface SyntheticSignal {
  readonly timesS: number[];
  readonly signalMv: number[];
  readonly sampleRateHz: number;
  readonly durationS: number;
  readonly sampleCount: number;
  readonly noiseLevelMv: number;
  readonly seedUsed: number | null;
  readonly randomness: 'none' | 'seeded';
}

/**
 * Generate the deterministic synthetic signal
 *   x[n] = Σ_k A_k sin(2π f_k n / fs + φ_k) + σ g[n]
 * where g[n] is a standard normal variate from the Box–Muller cosine branch
 *   g = sqrt(−2 ln u1) · cos(2π u2)
 * using two successive mulberry32(seed) draws per sample (u1 clamped away from
 * 0). With σ = 0, no random numbers are drawn and seedUsed is null.
 */
export function generateSyntheticSignal(params: WavesParameters): SyntheticSignal {
  const sampleRateHz = params.sampleRateHz;
  const durationS = params.durationS;
  const n = wavesSampleCount(params);
  if (!(n > 0)) throw new RangeError('Signal duration and sample rate must give at least one sample.');
  const timesS = new Array<number>(n);
  const signalMv = new Array<number>(n);
  const sigma = params.noiseLevelMv;
  const hasNoise = sigma > 0;
  const random = hasNoise ? mulberry32(params.seed) : null;
  const components = params.frequenciesHz.map((frequencyHz, index) => ({
    omega: (2 * Math.PI * frequencyHz) / sampleRateHz,
    amplitudeMv: params.amplitudesMv[index] as number,
    phaseRad: params.phasesRad[index] as number,
  }));

  for (let sample = 0; sample < n; sample += 1) {
    let value = 0;
    for (const component of components) {
      value += component.amplitudeMv * Math.sin(component.omega * sample + component.phaseRad);
    }
    if (random) {
      const u1 = Math.max(random(), 1e-12);
      const u2 = random();
      const gaussian = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      value += sigma * gaussian;
    }
    timesS[sample] = sample / sampleRateHz;
    signalMv[sample] = value;
  }

  return {
    timesS,
    signalMv,
    sampleRateHz,
    durationS,
    sampleCount: n,
    noiseLevelMv: sigma,
    seedUsed: hasNoise ? params.seed : null,
    randomness: hasNoise ? 'seeded' : 'none',
  };
}

/* --------------------------------------------------------- time statistics */

export interface SignalStats {
  /** Arithmetic mean (1/N) Σ x[n], mV (includes any DC offset). */
  readonly meanMv: number;
  /** Root mean square sqrt((1/N) Σ x[n]²), mV (not mean-removed). */
  readonly rmsMv: number;
  readonly minMv: number;
  readonly maxMv: number;
  /** max(x) − min(x) over the stored samples, mV. */
  readonly peakToPeakMv: number;
}

export function computeSignalStats(signal: readonly number[]): SignalStats {
  if (signal.length === 0) {
    return { meanMv: 0, rmsMv: 0, minMv: 0, maxMv: 0, peakToPeakMv: 0 };
  }
  let sum = 0;
  let squares = 0;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const value of signal) {
    sum += value;
    squares += value * value;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return {
    meanMv: sum / signal.length,
    rmsMv: Math.sqrt(squares / signal.length),
    minMv: min,
    maxMv: max,
    peakToPeakMv: max - min,
  };
}

/* ---------------------------------------------------------------- spectrum */

export interface SpectrumResult {
  /** Bin centre frequencies k·fs/N for k = 0..N/2, Hz. */
  readonly frequenciesHz: number[];
  /**
   * Single-sided amplitude spectrum, mV.
   * k = 0 (DC) and k = N/2 (Nyquist) use 1/(N·CG); other bins use 2/(N·CG),
   * where CG is the window coherent gain (mean window coefficient) and
   * N is the sample count. A bin-centred sinusoid of amplitude A peaks at ≈ A.
   */
  readonly amplitudeSpectrumMv: number[];
  /**
   * Single-sided power spectral density, mV²/Hz.
   * P[k] = c_k |X[k]|² / (fs · Σ w[n]²), with c_k = 1 at DC and Nyquist and
   * c_k = 2 elsewhere. Integrating P over frequency estimates mean-square
   * amplitude (window-weighted). This is a density, not raw FFT magnitude.
   */
  readonly psdMv2PerHz: number[];
  /** Bin spacing Δf = fs / N, Hz. */
  readonly frequencyResolutionHz: number;
  readonly nyquistHz: number;
  readonly coherentGain: number;
  readonly windowPowerSum: number;
  readonly fftSize: number;
}

/**
 * Windowed single-sided spectrum of a real signal. The signal length must be
 * a power of two; the FFT is applied directly with no zero-padding.
 */
export function computeSpectrum(
  signal: readonly number[],
  sampleRateHz: number,
  windowFunction: WavesWindowFunction,
): SpectrumResult {
  const n = signal.length;
  if (!isPowerOfTwo(n)) {
    throw new RangeError('Spectrum analysis needs a power-of-two sample count (radix-2 FFT).');
  }
  if (!(sampleRateHz > 0)) throw new RangeError('Sample rate must be greater than zero.');
  const window = windowValues(windowFunction, n);
  const windowed = new Array<number>(n);
  let windowSum = 0;
  let windowPowerSum = 0;
  for (let index = 0; index < n; index += 1) {
    const w = window[index] as number;
    windowed[index] = w * (signal[index] as number);
    windowSum += w;
    windowPowerSum += w * w;
  }
  const coherentGain = windowSum / n;
  const spectrum = fftRadix2(windowed);
  const binCount = n / 2 + 1;
  const frequenciesHz = new Array<number>(binCount);
  const amplitudeSpectrumMv = new Array<number>(binCount);
  const psdMv2PerHz = new Array<number>(binCount);
  const frequencyResolutionHz = sampleRateHz / n;
  for (let k = 0; k < binCount; k += 1) {
    const re = spectrum.re[k] as number;
    const im = spectrum.im[k] as number;
    const magnitude = Math.hypot(re, im);
    const scale = k === 0 || k === n / 2 ? 1 : 2;
    frequenciesHz[k] = k * frequencyResolutionHz;
    amplitudeSpectrumMv[k] = (scale * magnitude) / (n * coherentGain);
    psdMv2PerHz[k] = (scale * magnitude * magnitude) / (sampleRateHz * windowPowerSum);
  }
  return {
    frequenciesHz,
    amplitudeSpectrumMv,
    psdMv2PerHz,
    frequencyResolutionHz,
    nyquistHz: sampleRateHz / 2,
    coherentGain,
    windowPowerSum,
    fftSize: n,
  };
}

/* ------------------------------------------------------------------- peaks */

export interface SpectralPeak {
  readonly frequencyHz: number;
  readonly amplitudeMv: number;
}

/**
 * Dominant peak over non-DC bins k = 1..N/2 (DC is excluded; ties keep the
 * lowest frequency). The value is a bin centre; the true frequency may lie
 * between bins (uncertainty ±1 bin, and a Hann main lobe spans about 4 bins).
 */
export function findDominantPeak(
  frequenciesHz: readonly number[],
  amplitudeSpectrumMv: readonly number[],
): SpectralPeak {
  if (frequenciesHz.length < 3) return { frequencyHz: 0, amplitudeMv: 0 };
  let bestIndex = 1;
  let bestAmplitude = Number.NEGATIVE_INFINITY;
  for (let k = 1; k < amplitudeSpectrumMv.length; k += 1) {
    const amplitude = amplitudeSpectrumMv[k] as number;
    if (amplitude > bestAmplitude) {
      bestAmplitude = amplitude;
      bestIndex = k;
    }
  }
  return {
    frequencyHz: frequenciesHz[bestIndex] as number,
    amplitudeMv: bestAmplitude,
  };
}

/**
 * Largest local maxima of the amplitude spectrum, excluding DC. A local
 * maximum at bin k satisfies A[k] > A[k−1] and A[k] ≥ A[k+1] (or k is the
 * Nyquist bin) and exceeds 15% of the largest non-DC amplitude. Up to six
 * peaks are returned, sorted by frequency.
 */
export function findSpectralPeaks(
  frequenciesHz: readonly number[],
  amplitudeSpectrumMv: readonly number[],
): SpectralPeak[] {
  const binCount = amplitudeSpectrumMv.length;
  if (binCount < 3) return [];
  let maxAmplitude = 0;
  for (let k = 1; k < binCount; k += 1) {
    maxAmplitude = Math.max(maxAmplitude, amplitudeSpectrumMv[k] as number);
  }
  if (!(maxAmplitude > 0)) return [];
  const threshold = maxAmplitude * 0.15;
  const candidates: { index: number; amplitude: number }[] = [];
  for (let k = 1; k < binCount; k += 1) {
    const amplitude = amplitudeSpectrumMv[k] as number;
    if (amplitude < threshold) continue;
    const left = amplitudeSpectrumMv[k - 1] as number;
    const right = k === binCount - 1 ? Number.NEGATIVE_INFINITY : (amplitudeSpectrumMv[k + 1] as number);
    if (amplitude > left && amplitude >= right) {
      candidates.push({ index: k, amplitude });
    }
  }
  candidates.sort((a, b) => b.amplitude - a.amplitude || a.index - b.index);
  return candidates
    .slice(0, 6)
    .sort((a, b) => a.index - b.index)
    .map((candidate) => ({
      frequencyHz: frequenciesHz[candidate.index] as number,
      amplitudeMv: candidate.amplitude,
    }));
}

/* -------------------------------------------------------------- band power */

export interface BandPower {
  readonly band: NeuralBandId;
  readonly label: string;
  readonly lowHz: number;
  readonly highHz: number;
  /** Integrated single-sided PSD over bins with lowHz ≤ f < highHz, mV². */
  readonly powerMv2: number;
  /** band power / total estimated power (all bins 0..Nyquist), 0..1. */
  readonly relativePower: number;
}

export interface BandAnalysis {
  readonly bands: BandPower[];
  /** Σ P[k]·Δf over all single-sided bins (0..Nyquist), mV². */
  readonly totalPowerMv2: number;
  /** Power in bins outside all five labelled bands (DC–0.5 Hz and ≥100 Hz), mV². */
  readonly unassignedPowerMv2: number;
}

/**
 * Band-limited power by summing the PSD over half-open bin ranges
 * lowHz ≤ f_k < highHz. A bin exactly on a boundary belongs to the upper band.
 * The five bands do not cover DC–0.5 Hz or frequencies ≥ 100 Hz; that power
 * stays in totalPowerMv2 and unassignedPowerMv2.
 */
export function computeBandPowers(
  frequenciesHz: readonly number[],
  psdMv2PerHz: readonly number[],
  frequencyResolutionHz: number,
): BandAnalysis {
  const binCount = frequenciesHz.length;
  let totalPowerMv2 = 0;
  for (let k = 0; k < binCount; k += 1) {
    totalPowerMv2 += (psdMv2PerHz[k] as number) * frequencyResolutionHz;
  }
  const bands: BandPower[] = NEURAL_BANDS.map((definition) => {
    let power = 0;
    for (let k = 0; k < binCount; k += 1) {
      const frequency = frequenciesHz[k] as number;
      if (frequency >= definition.lowHz - WAVES_TIME_EPSILON && frequency < definition.highHz - WAVES_TIME_EPSILON) {
        power += (psdMv2PerHz[k] as number) * frequencyResolutionHz;
      }
    }
    return {
      band: definition.id,
      label: definition.label,
      lowHz: definition.lowHz,
      highHz: definition.highHz,
      powerMv2: power,
      relativePower: totalPowerMv2 > 0 ? power / totalPowerMv2 : 0,
    };
  });
  const assigned = bands.reduce((sum, band) => sum + band.powerMv2, 0);
  return {
    bands,
    totalPowerMv2,
    unassignedPowerMv2: Math.max(0, totalPowerMv2 - assigned),
  };
}
