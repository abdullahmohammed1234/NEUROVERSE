import { fftRadix2, ifftRadix2, isPowerOfTwo } from './fft';
import {
  WAVES_FILTER_HALF_WIDTH_HZ,
  type WavesFilterMode,
} from './parameters';

/**
 * Optional zero-phase frequency-domain filter for WAVES.
 *
 * Response: a raised-cosine band-pass gain for a band [low, high]:
 *   rising edge  s_low(f)  = 0 below low − W, 1 above low + W, cosine between
 *   falling edge s_high(f) = 1 below high − W, 0 above high + W, cosine between
 *   g_pass(f) = s_low(f) · s_high(f),  g_stop(f) = 1 − g_pass(f)
 * with W = 1 Hz. Nominal cutoffs are the −6 dB points (gain 0.5 for band-pass,
 * attenuation 0.5 for band-stop); total transition width is 2 Hz per edge.
 * A band must be at least 2 Hz wide so that the passband reaches gain 1.
 *
 * Implementation: the gain is real and even, so it is applied directly to FFT
 * bins of the full signal (k and N−k share the same gain) and transformed
 * back with the inverse FFT. The filter is zero-phase and circular over the
 * finite window: it adds no delay, and edge samples can show wrap-around.
 * Overlapping components are attenuated according to this response, not
 * separated perfectly.
 */

export type ActiveFilterMode = Exclude<WavesFilterMode, 'none'>;

function clampUnit(value: number): number {
  return Math.min(1, Math.max(-1, value));
}

function risingEdge(frequencyHz: number, cutoffHz: number, widthHz: number): number {
  if (frequencyHz <= cutoffHz - widthHz) return 0;
  if (frequencyHz >= cutoffHz + widthHz) return 1;
  return 0.5 * (1 + Math.sin((Math.PI * (frequencyHz - cutoffHz)) / (2 * widthHz)));
}

function fallingEdge(frequencyHz: number, cutoffHz: number, widthHz: number): number {
  if (frequencyHz <= cutoffHz - widthHz) return 1;
  if (frequencyHz >= cutoffHz + widthHz) return 0;
  return 0.5 * (1 + Math.sin((Math.PI * (cutoffHz - frequencyHz)) / (2 * widthHz)));
}

/**
 * Real frequency response gain at a given frequency. For bandpass: 0 in the
 * stopband, 0.5 at each cutoff, 1 in the passband. For bandstop: 1, 0.5, 0.
 */
export function filterGainAt(
  frequencyHz: number,
  mode: ActiveFilterMode,
  lowHz: number,
  highHz: number,
  halfWidthHz: number = WAVES_FILTER_HALF_WIDTH_HZ,
): number {
  const widthHz = Math.max(0, halfWidthHz);
  let pass: number;
  if (widthHz === 0) {
    pass = frequencyHz > lowHz && frequencyHz < highHz ? 1 : frequencyHz === lowHz || frequencyHz === highHz ? 0.5 : 0;
  } else {
    pass = risingEdge(frequencyHz, lowHz, widthHz) * fallingEdge(frequencyHz, highHz, widthHz);
  }
  return mode === 'bandpass' ? clampUnit(pass) : clampUnit(1 - pass);
}

export interface AppliedFilter {
  /** Signal after filtering (same length as the input), mV. */
  readonly signalMv: number[];
  readonly filtered: boolean;
  readonly mode: WavesFilterMode;
  readonly lowHz: number;
  readonly highHz: number;
  readonly transitionHalfWidthHz: number;
  readonly zeroPhase: boolean;
  readonly circular: boolean;
}

/**
 * Apply the documented zero-phase filter to a real signal via its FFT.
 * With mode "none" the signal is returned unchanged (copied).
 */
export function applyFrequencyFilter(
  signal: readonly number[],
  sampleRateHz: number,
  mode: WavesFilterMode,
  lowHz: number,
  highHz: number,
  halfWidthHz: number = WAVES_FILTER_HALF_WIDTH_HZ,
): AppliedFilter {
  if (mode === 'none') {
    return {
      signalMv: [...signal],
      filtered: false,
      mode: 'none',
      lowHz,
      highHz,
      transitionHalfWidthHz: halfWidthHz,
      zeroPhase: true,
      circular: true,
    };
  }
  const n = signal.length;
  if (!isPowerOfTwo(n)) {
    throw new RangeError('Filtering needs a power-of-two sample count (radix-2 FFT).');
  }
  const spectrum = fftRadix2(signal);
  const re = Float64Array.from(spectrum.re);
  const im = Float64Array.from(spectrum.im);
  const nyquistIndex = n / 2;
  for (let k = 0; k <= nyquistIndex; k += 1) {
    const frequencyHz = (k * sampleRateHz) / n;
    const gain = filterGainAt(frequencyHz, mode, lowHz, highHz, halfWidthHz);
    re[k] = (re[k] as number) * gain;
    im[k] = (im[k] as number) * gain;
    if (k > 0 && k < nyquistIndex) {
      re[n - k] = (re[n - k] as number) * gain;
      im[n - k] = (im[n - k] as number) * gain;
    }
  }
  const filtered = ifftRadix2(re, im);
  const signalMv = new Array<number>(n);
  for (let index = 0; index < n; index += 1) {
    signalMv[index] = filtered.re[index] as number;
  }
  return {
    signalMv,
    filtered: true,
    mode,
    lowHz,
    highHz,
    transitionHalfWidthHz: halfWidthHz,
    zeroPhase: true,
    circular: true,
  };
}
