import { fftRadix2, isPowerOfTwo } from './fft';
import { windowValues } from './analysis';
import { WAVES_TIME_EPSILON } from './parameters';

/**
 * Short-time Fourier transform (STFT) spectrogram.
 *
 * Parameters (derived from the sample rate so that they are identical at
 * every supported sample rate):
 *   window length L    = fs / 2 samples  → 0.5 s
 *   hop length H       = L / 4 samples   → 0.125 s
 *   window function    = periodic Hann (regardless of the window chosen for
 *                        the full-length spectrum)
 *   frequency spacing  = fs / L = 2 Hz per bin (0..Nyquist)
 *   time between frames = H / fs = 0.125 s
 * Only full frames contained in the signal are used:
 *   frameCount = floor((N − L) / H) + 1, starts at m·H; frame centre time
 *   (m·H + L/2) / fs. No frame centre lies in the first or last 0.25 s of the
 *   signal, although the first and last frames still overlap those edges.
 *
 * Each frame is scaled like the amplitude spectrum (single-sided, coherent
 * gain corrected, in mV): a bin-centred sinusoid of amplitude A peaks at ≈ A.
 * Hann main lobes span about 4 bins (±4 Hz), so tones closer than ~4 Hz blur
 * together in time and frequency.
 */

export interface SpectrogramResult {
  readonly windowLength: number;
  readonly hopLength: number;
  readonly windowFunction: 'hann';
  /** Window duration L / fs, s. */
  readonly windowDurationS: number;
  /** Time step between frame centres H / fs, s. */
  readonly timeStepS: number;
  /** Frequency spacing fs / L, Hz. */
  readonly frequencyResolutionHz: number;
  readonly frameCount: number;
  /** Bin centre frequencies 0..Nyquist, Hz. */
  readonly frequenciesHz: number[];
  /** Frame centre times, s. */
  readonly timesS: number[];
  /** amplitudesMv[frame][bin], mV. */
  readonly amplitudesMv: number[][];
  readonly maxAmplitudeMv: number;
}

export function computeSpectrogram(signal: readonly number[], sampleRateHz: number): SpectrogramResult {
  const n = signal.length;
  if (!(sampleRateHz > 0)) throw new RangeError('Sample rate must be greater than zero.');
  let windowLength = Math.floor(sampleRateHz / 2);
  if (!isPowerOfTwo(windowLength)) {
    windowLength = 1;
    while (windowLength * 2 <= sampleRateHz / 2) windowLength *= 2;
  }
  windowLength = Math.max(16, windowLength);
  const hopLength = Math.max(1, Math.floor(windowLength / 4));
  const binCount = windowLength / 2 + 1;
  const frequencyResolutionHz = sampleRateHz / windowLength;
  const frequenciesHz = new Array<number>(binCount);
  for (let k = 0; k < binCount; k += 1) frequenciesHz[k] = k * frequencyResolutionHz;

  const empty: SpectrogramResult = {
    windowLength,
    hopLength,
    windowFunction: 'hann',
    windowDurationS: windowLength / sampleRateHz,
    timeStepS: hopLength / sampleRateHz,
    frequencyResolutionHz,
    frameCount: 0,
    frequenciesHz,
    timesS: [],
    amplitudesMv: [],
    maxAmplitudeMv: 0,
  };
  if (n < windowLength) return empty;

  const frameCount = Math.floor((n - windowLength) / hopLength) + 1;
  const window = windowValues('hann', windowLength);
  let windowSum = 0;
  for (let index = 0; index < windowLength; index += 1) windowSum += window[index] as number;
  const coherentGain = windowSum / windowLength;
  const timesS = new Array<number>(frameCount);
  const amplitudesMv: number[][] = new Array(frameCount);
  let maxAmplitudeMv = 0;
  for (let frame = 0; frame < frameCount; frame += 1) {
    const start = frame * hopLength;
    const frameSamples = new Array<number>(windowLength);
    for (let index = 0; index < windowLength; index += 1) {
      frameSamples[index] = (window[index] as number) * (signal[start + index] as number);
    }
    const spectrum = fftRadix2(frameSamples);
    const amplitudes = new Array<number>(binCount);
    for (let k = 0; k < binCount; k += 1) {
      const re = spectrum.re[k] as number;
      const im = spectrum.im[k] as number;
      const scale = k === 0 || k === windowLength / 2 ? 1 : 2;
      const amplitude = (scale * Math.hypot(re, im)) / (windowLength * coherentGain);
      amplitudes[k] = amplitude;
      if (amplitude > maxAmplitudeMv) maxAmplitudeMv = amplitude;
    }
    amplitudesMv[frame] = amplitudes;
    timesS[frame] = (start + windowLength / 2) / sampleRateHz;
  }

  return {
    windowLength,
    hopLength,
    windowFunction: 'hann',
    windowDurationS: windowLength / sampleRateHz,
    timeStepS: hopLength / sampleRateHz,
    frequencyResolutionHz,
    frameCount,
    frequenciesHz,
    timesS,
    amplitudesMv,
    maxAmplitudeMv,
  };
}

/** Re-exported tolerance for tests and documentation. */
export const SPECTROGRAM_EPSILON = WAVES_TIME_EPSILON;
