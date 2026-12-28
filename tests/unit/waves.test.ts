import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WAVES_PARAMETERS,
  NEURAL_BANDS,
  WAVES_EXPERIMENT_ID,
  WAVES_MODEL_ID,
  WAVES_SAMPLE_RATES_HZ,
  applyFrequencyFilter,
  computeBandPowers,
  computeSignalStats,
  computeSpectrogram,
  computeSpectrum,
  fftRadix2,
  filterGainAt,
  findDominantPeak,
  findSpectralPeaks,
  generateSyntheticSignal,
  getWavesResults,
  ifftRadix2,
  initializeWavesSimulation,
  isPowerOfTwo,
  nextPowerOfTwo,
  runWavesSimulation,
  stepWaves,
  summarizeWavesResult,
  validateWavesConfiguration,
  validateWavesParameters,
  validateWavesSettings,
  wavesModel,
  wavesSampleCount,
  wavesSettingsFor,
  windowStats,
  windowValues,
  type SimulationSettings,
  type WavesParameters,
  type WavesWindowFunction,
} from '@/engine';

function makeWaves(overrides: Partial<WavesParameters> = {}): WavesParameters {
  return {
    ...DEFAULT_WAVES_PARAMETERS,
    frequenciesHz: [...DEFAULT_WAVES_PARAMETERS.frequenciesHz],
    amplitudesMv: [...DEFAULT_WAVES_PARAMETERS.amplitudesMv],
    phasesRad: [...DEFAULT_WAVES_PARAMETERS.phasesRad],
    ...overrides,
  };
}

function singleTone(
  frequencyHz: number,
  amplitudeMv: number,
  phaseRad = 0,
  overrides: Partial<WavesParameters> = {},
): WavesParameters {
  return makeWaves({
    frequenciesHz: [frequencyHz],
    amplitudesMv: [amplitudeMv],
    phasesRad: [phaseRad],
    noiseLevelMv: 0,
    windowFunction: 'rectangular',
    sampleRateHz: 512,
    durationS: 2,
    filterMode: 'none',
    ...overrides,
  });
}

function pureToneSamples(n: number, amplitude: number, bin: number, phase = 0): number[] {
  return Array.from({ length: n }, (_, index) =>
    amplitude * Math.sin((2 * Math.PI * bin * index) / n + phase),
  );
}

/** Independent naive DFT: X[k] = Σ_n x[n] exp(−i 2π k n / N). */
function naiveDft(real: readonly number[], imag?: readonly number[]): { re: number[]; im: number[] } {
  const n = real.length;
  const re = new Array<number>(n).fill(0);
  const im = new Array<number>(n).fill(0);
  for (let k = 0; k < n; k += 1) {
    let sumRe = 0;
    let sumIm = 0;
    for (let index = 0; index < n; index += 1) {
      const angle = (-2 * Math.PI * k * index) / n;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const xr = real[index] as number;
      const xi = imag ? (imag[index] as number) : 0;
      sumRe += xr * cos - xi * sin;
      sumIm += xr * sin + xi * cos;
    }
    re[k] = sumRe;
    im[k] = sumIm;
  }
  return { re, im };
}

/** Independent windowed single-sided amplitude/PSD from the definitions. */
function referenceSpectrum(signal: readonly number[], fs: number, windowFunction: WavesWindowFunction) {
  const n = signal.length;
  const window = Array.from({ length: n }, (_, index) => {
    if (windowFunction === 'hann') return 0.5 * (1 - Math.cos((2 * Math.PI * index) / n));
    if (windowFunction === 'hamming') return 0.54 - 0.46 * Math.cos((2 * Math.PI * index) / n);
    return 1;
  });
  let sum = 0;
  let squares = 0;
  for (const value of window) {
    sum += value;
    squares += value * value;
  }
  const coherentGain = sum / n;
  const windowed = signal.map((value, index) => value * (window[index] as number));
  const dft = naiveDft(windowed);
  const binCount = n / 2 + 1;
  const amplitude = new Array<number>(binCount);
  const psd = new Array<number>(binCount);
  for (let k = 0; k < binCount; k += 1) {
    const magnitude = Math.hypot(dft.re[k] as number, dft.im[k] as number);
    const scale = k === 0 || k === n / 2 ? 1 : 2;
    amplitude[k] = (scale * magnitude) / (n * coherentGain);
    psd[k] = (scale * magnitude * magnitude) / (fs * squares);
  }
  return { amplitude, psd, coherentGain, powerSum: squares };
}

/** Independent mulberry32 copy for checking seeded Gaussian noise. */
function referenceMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function maxDifference(a: readonly number[], b: readonly number[]): number {
  let max = 0;
  for (let index = 0; index < a.length; index += 1) {
    max = Math.max(max, Math.abs((a[index] as number) - (b[index] as number)));
  }
  return max;
}

describe('FFT primitives', () => {
  it('reports and rounds powers of two safely', () => {
    for (const value of [1, 2, 4, 256, 1024, 16384]) expect(isPowerOfTwo(value)).toBe(true);
    for (const value of [0, -4, 3, 6, 100, 12.5, Number.NaN]) expect(isPowerOfTwo(value)).toBe(false);
    expect(nextPowerOfTwo(1)).toBe(1);
    expect(nextPowerOfTwo(2)).toBe(2);
    expect(nextPowerOfTwo(3)).toBe(4);
    expect(nextPowerOfTwo(100)).toBe(128);
    expect(nextPowerOfTwo(1024)).toBe(1024);
    expect(nextPowerOfTwo(1025)).toBe(2048);
    expect(nextPowerOfTwo(0)).toBe(1);

    expect(() => fftRadix2([1, 2, 3])).toThrow(RangeError);
    expect(() => fftRadix2(new Array<number>(6).fill(0))).toThrow(RangeError);
    expect(() => fftRadix2([1, 2, 3, 4], [1, 2])).toThrow(RangeError);
  });

  it('matches an independent naive DFT for arbitrary inputs', () => {
    for (const n of [1, 2, 8, 16, 64]) {
      const real = Array.from({ length: n }, (_, index) =>
        n === 1 ? 2.5 : Math.sin(0.3 * index) + 0.5 * Math.cos(1.1 * index) + (index % 7) * 0.05 - 0.3,
      );
      const imag = Array.from({ length: n }, (_, index) => Math.cos(0.17 * index) * 0.2);
      const actual = fftRadix2(real);
      const expected = naiveDft(real);
      for (let k = 0; k < n; k += 1) {
        expect(actual.re[k]!).toBeCloseTo(expected.re[k]!, 9);
        expect(actual.im[k]!).toBeCloseTo(expected.im[k]!, 9);
      }
      const complexActual = fftRadix2(real, imag);
      const complexExpected = naiveDft(real, imag);
      for (let k = 0; k < n; k += 1) {
        expect(complexActual.re[k]!).toBeCloseTo(complexExpected.re[k]!, 9);
        expect(complexActual.im[k]!).toBeCloseTo(complexExpected.im[k]!, 9);
      }
    }
  });

  it('inverts exactly and transforms impulse, constant, and single-bin sinusoids correctly', () => {
    const n = 32;
    const real = Array.from({ length: n }, (_, index) => Math.sin((2 * Math.PI * 3 * index) / n) + 0.25 * Math.cos((2 * Math.PI * 7 * index) / n) + 0.1);
    const spectrum = fftRadix2(real);
    const recovered = ifftRadix2(spectrum.re, spectrum.im);
    for (let index = 0; index < n; index += 1) {
      expect(recovered.re[index]!).toBeCloseTo(real[index] as number, 10);
      expect(recovered.im[index]!).toBeCloseTo(0, 10);
    }

    const impulse = new Array<number>(16).fill(0);
    impulse[0] = 1;
    const impulseSpectrum = fftRadix2(impulse);
    for (let k = 0; k < 16; k += 1) {
      expect(impulseSpectrum.re[k]!).toBeCloseTo(1, 12);
      expect(impulseSpectrum.im[k]!).toBeCloseTo(0, 12);
    }

    const constant = new Array<number>(16).fill(2);
    const constantSpectrum = fftRadix2(constant);
    expect(constantSpectrum.re[0]!).toBeCloseTo(32, 12);
    for (let k = 1; k < 16; k += 1) {
      expect(Math.hypot(constantSpectrum.re[k]!, constantSpectrum.im[k]!)).toBeCloseTo(0, 10);
    }

    const bin = 5;
    const amplitude = 3;
    const sinusoid = pureToneSamples(32, amplitude, bin);
    const toneSpectrum = fftRadix2(sinusoid);
    expect(Math.hypot(toneSpectrum.re[bin]!, toneSpectrum.im[bin]!)).toBeCloseTo((amplitude * 32) / 2, 9);
    expect(
      Math.hypot(toneSpectrum.re[32 - bin]!, toneSpectrum.im[32 - bin]!),
    ).toBeCloseTo((amplitude * 32) / 2, 9);
    for (let k = 0; k < 32; k += 1) {
      if (k === bin || k === 32 - bin) continue;
      expect(Math.hypot(toneSpectrum.re[k]!, toneSpectrum.im[k]!)).toBeCloseTo(0, 9);
    }
  });
});

describe('windowing', () => {
  it('builds periodic Hann, Hamming, and rectangular windows with documented stats', () => {
    const n = 8;
    const hann = windowValues('hann', n);
    expect(hann[0]).toBeCloseTo(0, 12);
    expect(hann[4]).toBeCloseTo(1, 12);
    for (let index = 0; index < n; index += 1) {
      expect(hann[index]!).toBeCloseTo(0.5 * (1 - Math.cos((2 * Math.PI * index) / n)), 12);
    }
    const hannStats = windowStats('hann', n);
    expect(hannStats.coherentGain).toBeCloseTo(0.5, 12);
    expect(hannStats.powerSum).toBeCloseTo(3, 12); // 0.375 · N
    expect(windowStats('hann', 1024).coherentGain).toBeCloseTo(0.5, 12);
    expect(windowStats('hann', 1024).powerSum).toBeCloseTo(0.375 * 1024, 9);

    const hamming = windowValues('hamming', n);
    expect(hamming[0]).toBeCloseTo(0.08, 12);
    expect(windowStats('hamming', n).coherentGain).toBeCloseTo(0.54, 12);
    expect(windowStats('hamming', 1024).coherentGain).toBeCloseTo(0.54, 12);

    const rectangular = windowValues('rectangular', n);
    expect([...rectangular]).toEqual(new Array<number>(n).fill(1));
    expect(windowStats('rectangular', n)).toEqual({ coherentGain: 1, powerSum: n });
    expect(() => windowValues('hann', 0)).toThrow(RangeError);
  });
});

describe('synthetic signal generator', () => {
  it('generates a single sinusoid with exact sample times and no randomness when σ = 0', () => {
    const params = singleTone(10, 2, 0.3, { sampleRateHz: 256, durationS: 1 });
    const generated = generateSyntheticSignal(params);
    expect(generated.sampleCount).toBe(256);
    expect(generated.timesS).toHaveLength(256);
    expect(generated.signalMv).toHaveLength(256);
    expect(generated.randomness).toBe('none');
    expect(generated.seedUsed).toBeNull();
    for (let n = 0; n < 256; n += 1) {
      expect(generated.timesS[n]).toBe(n / 256);
      expect(generated.signalMv[n]!).toBeCloseTo(2 * Math.sin((2 * Math.PI * 10 * n) / 256 + 0.3), 12);
    }
  });

  it('sums multiple sinusoidal components sample by sample', () => {
    const params = makeWaves({
      frequenciesHz: [6, 10, 25],
      amplitudesMv: [0.7, 1.0, 0.4],
      phasesRad: [0, 0.4, 1.1],
      noiseLevelMv: 0,
      sampleRateHz: 512,
      durationS: 2,
    });
    const generated = generateSyntheticSignal(params);
    expect(generated.sampleCount).toBe(1024);
    for (const n of [0, 1, 17, 250, 511, 1023]) {
      const expected =
        0.7 * Math.sin((2 * Math.PI * 6 * n) / 512 + 0) +
        1.0 * Math.sin((2 * Math.PI * 10 * n) / 512 + 0.4) +
        0.4 * Math.sin((2 * Math.PI * 25 * n) / 512 + 1.1);
      expect(generated.signalMv[n]!).toBeCloseTo(expected, 12);
    }
  });

  it('adds seeded Gaussian noise from mulberry32 + Box–Muller and is reproducible per seed', () => {
    const params = singleTone(10, 1, 0, {
      amplitudesMv: [1],
      frequenciesHz: [10],
      phasesRad: [0],
      noiseLevelMv: 0.4,
      seed: 123,
      sampleRateHz: 256,
      durationS: 1,
    });
    const generated = generateSyntheticSignal(params);
    expect(generated.randomness).toBe('seeded');
    expect(generated.seedUsed).toBe(123);
    expect(generated.noiseLevelMv).toBe(0.4);

    const random = referenceMulberry32(123);
    for (let n = 0; n < 256; n += 1) {
      const deterministic = Math.sin((2 * Math.PI * 10 * n) / 256);
      const u1 = Math.max(random(), 1e-12);
      const u2 = random();
      const gaussian = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      expect(generated.signalMv[n]!).toBeCloseTo(deterministic + 0.4 * gaussian, 12);
    }

    // Same seed repeats exactly; a different seed changes the noise.
    const repeated = generateSyntheticSignal(params);
    expect(repeated.signalMv).toEqual(generated.signalMv);
    expect(repeated.timesS).toEqual(generated.timesS);
    const otherSeed = generateSyntheticSignal({ ...params, seed: 124 });
    expect(otherSeed.signalMv).not.toEqual(generated.signalMv);
    expect(otherSeed.signalMv[0]).not.toBeCloseTo(generated.signalMv[0] as number, 6);
  });

  it('keeps σ = 0 deterministic regardless of the recorded seed field', () => {
    const a = generateSyntheticSignal(singleTone(12, 1.5, 0.2, { seed: 1 }));
    const b = generateSyntheticSignal(singleTone(12, 1.5, 0.2, { seed: 999 }));
    expect(a.signalMv).toEqual(b.signalMv);
    expect(a.randomness).toBe('none');
    expect(a.seedUsed).toBeNull();
    expect(b.seedUsed).toBeNull();
  });

  it('computes mean, RMS, min, max, and peak-to-peak from the stored samples', () => {
    const stats = computeSignalStats([1, -1, 3, -3]);
    expect(stats.meanMv).toBe(0);
    expect(stats.rmsMv).toBeCloseTo(Math.sqrt(5), 12);
    expect(stats.minMv).toBe(-3);
    expect(stats.maxMv).toBe(3);
    expect(stats.peakToPeakMv).toBe(6);
    expect(computeSignalStats([])).toEqual({ meanMv: 0, rmsMv: 0, minMv: 0, maxMv: 0, peakToPeakMv: 0 });

    // Pure 1 mV, 10 Hz sine over 20 full cycles: mean ≈ 0, RMS ≈ 1/√2, p2p ≈ 2.
    const generated = generateSyntheticSignal(singleTone(10, 1, 0));
    const toneStats = computeSignalStats(generated.signalMv);
    expect(toneStats.meanMv).toBeCloseTo(0, 9);
    expect(toneStats.rmsMv).toBeCloseTo(1 / Math.SQRT2, 3);
    expect(toneStats.peakToPeakMv).toBeCloseTo(2, 2);
    expect(toneStats.maxMv).toBeCloseTo(1, 2);
    expect(toneStats.minMv).toBeCloseTo(-1, 2);
  });
});

describe('windowed spectrum and peaks', () => {
  it('reports correct bins, Δf, Nyquist, and rectangular amplitude/PSD for a bin-centred sinusoid', () => {
    const n = 1024;
    const fs = 512;
    const amplitude = 1.5;
    const signal = pureToneSamples(n, amplitude, 20, 0.7); // 10 Hz = bin 20 at Δf 0.5 Hz
    const spectrum = computeSpectrum(signal, fs, 'rectangular');

    expect(spectrum.fftSize).toBe(n);
    expect(spectrum.frequencyResolutionHz).toBe(0.5);
    expect(spectrum.nyquistHz).toBe(256);
    expect(spectrum.frequenciesHz).toHaveLength(n / 2 + 1);
    expect(spectrum.frequenciesHz[0]).toBe(0);
    expect(spectrum.frequenciesHz[20]).toBe(10);
    expect(spectrum.frequenciesHz[512]).toBe(256);
    expect(spectrum.coherentGain).toBeCloseTo(1, 12);
    expect(spectrum.windowPowerSum).toBe(n);

    expect(spectrum.amplitudeSpectrumMv[20]!).toBeCloseTo(amplitude, 9);
    for (let k = 0; k <= n / 2; k += 1) {
      if (k === 20) continue;
      expect(spectrum.amplitudeSpectrumMv[k]!).toBeLessThan(1e-9);
    }
    // PSD peak: c_k |X[k]|² / (fs Σw²) = A² T / 2 = A² for T = 2 s.
    expect(spectrum.psdMv2PerHz[20]!).toBeCloseTo((amplitude * amplitude * 2) / 2, 8);
    // Integrating the single-sided PSD gives A²/2.
    let integrated = 0;
    for (let k = 0; k <= n / 2; k += 1) {
      integrated += (spectrum.psdMv2PerHz[k] as number) * spectrum.frequencyResolutionHz;
    }
    expect(integrated).toBeCloseTo((amplitude * amplitude) / 2, 8);
  });

  it('handles DC and Nyquist bins with the single-sided scale c_k = 1', () => {
    const n = 1024;
    const fs = 512;
    const withDc = pureToneSamples(n, 1.5, 20).map((value) => value + 1.0);
    const dcSpectrum = computeSpectrum(withDc, fs, 'rectangular');
    expect(dcSpectrum.amplitudeSpectrumMv[0]!).toBeCloseTo(1.0, 9);
    expect(dcSpectrum.amplitudeSpectrumMv[20]!).toBeCloseTo(1.5, 9);
    expect(dcSpectrum.psdMv2PerHz[0]!).toBeCloseTo(2.0, 8); // DC power = 1 mV² → P[0]=1/Δf=2

    const nyquistSignal = Array.from({ length: n }, (_, index) => (index % 2 === 0 ? 1 : -1));
    const nyquistSpectrum = computeSpectrum(nyquistSignal, fs, 'rectangular');
    expect(nyquistSpectrum.amplitudeSpectrumMv[n / 2]!).toBeCloseTo(1.0, 9);
    for (let k = 0; k < n / 2; k += 1) {
      expect(nyquistSpectrum.amplitudeSpectrumMv[k]!).toBeLessThan(1e-9);
    }
    let nyquistPower = 0;
    for (let k = 0; k <= n / 2; k += 1) {
      nyquistPower += (nyquistSpectrum.psdMv2PerHz[k] as number) * nyquistSpectrum.frequencyResolutionHz;
    }
    expect(nyquistPower).toBeCloseTo(1, 9);
  });

  it('matches an independent naive DFT with Hann and rectangular windows', () => {
    const n = 256;
    const fs = 256;
    const signal = Array.from({ length: n }, (_, index) =>
      0.7 * Math.sin((2 * Math.PI * 6 * index) / n + 0.2) +
      1.1 * Math.sin((2 * Math.PI * 23 * index) / n - 0.7) +
      0.4 * Math.cos((2 * Math.PI * 40 * index) / n + 0.9) -
      0.15,
    );
    for (const windowFunction of ['rectangular', 'hann', 'hamming'] as const) {
      const actual = computeSpectrum(signal, fs, windowFunction);
      const reference = referenceSpectrum(signal, fs, windowFunction);
      expect(actual.coherentGain).toBeCloseTo(reference.coherentGain, 12);
      expect(actual.windowPowerSum).toBeCloseTo(reference.powerSum, 9);
      expect(actual.amplitudeSpectrumMv).toHaveLength(n / 2 + 1);
      for (let k = 0; k <= n / 2; k += 1) {
        expect(actual.amplitudeSpectrumMv[k]!).toBeCloseTo(reference.amplitude[k]!, 9);
        expect(actual.psdMv2PerHz[k]!).toBeCloseTo(reference.psd[k]!, 9);
      }
    }
    expect(() => computeSpectrum(new Array<number>(100).fill(0), fs, 'hann')).toThrow(RangeError);
    expect(() => computeSpectrum(new Array<number>(16).fill(0), 0, 'hann')).toThrow(RangeError);
  });

  it('uses coherent-gain correction so a Hann-windowed bin-centred sinusoid peaks at its amplitude', () => {
    const n = 1024;
    const amplitude = 1.5;
    const signal = pureToneSamples(n, amplitude, 20);
    const spectrum = computeSpectrum(signal, 512, 'hann');
    expect(spectrum.coherentGain).toBeCloseTo(0.5, 10);
    expect(spectrum.amplitudeSpectrumMv[20]!).toBeCloseTo(amplitude, 8);
    expect(spectrum.amplitudeSpectrumMv[19]!).toBeCloseTo(amplitude / 2, 8);
    expect(spectrum.amplitudeSpectrumMv[21]!).toBeCloseTo(amplitude / 2, 8);
    for (let k = 0; k <= n / 2; k += 1) {
      if (k === 19 || k === 20 || k === 21) continue;
      expect(spectrum.amplitudeSpectrumMv[k]!).toBeLessThan(1e-9);
    }
    let integrated = 0;
    for (let k = 0; k <= n / 2; k += 1) {
      integrated += (spectrum.psdMv2PerHz[k] as number) * spectrum.frequencyResolutionHz;
    }
    expect(integrated).toBeCloseTo((amplitude * amplitude) / 2, 8);
  });

  it('shows spectral leakage for off-bin tones and demonstrates Hann leakage suppression', () => {
    const n = 1024;
    const fs = 512;
    const amplitude = 1.5;
    const offBin = Array.from({ length: n }, (_, index) =>
      amplitude * Math.sin(2 * Math.PI * 10.25 * (index / fs) + 0.2),
    );
    const rectangular = computeSpectrum(offBin, fs, 'rectangular');
    const hann = computeSpectrum(offBin, fs, 'hann');

    // The nearest bin to 10.25 Hz is 10.5 Hz (bin 21). Leakage spreads for both windows
    // (peak bin < true amplitude with rectangular window).
    const rectPeak = Math.max(...rectangular.amplitudeSpectrumMv);
    expect(rectPeak).toBeLessThan(amplitude);
    const hannPeak = Math.max(...hann.amplitudeSpectrumMv);
    expect(hannPeak).toBeLessThan(amplitude);

    // Far from the tone (20 Hz = bin 40), Hann leaks far less than the rectangular window.
    const rectLeakage = rectangular.amplitudeSpectrumMv[40] as number;
    const hannLeakage = hann.amplitudeSpectrumMv[40] as number;
    expect(rectLeakage).toBeGreaterThan(1e-3);
    expect(hannLeakage).toBeLessThan(rectLeakage * 0.05);
    // The rectangular window has sidelobes at non-zero amplitude on many bins.
    const rectLeakageBins = rectangular.amplitudeSpectrumMv.filter(
      (value, k) => k > 0 && k < n / 2 && value > 1e-6,
    ).length;
    expect(rectLeakageBins).toBeGreaterThan(50);
  });

  it('identifies dominant and local-maximum peaks while excluding DC and weak lobes below 15%', () => {
    const params = makeWaves({
      frequenciesHz: [6, 10, 25],
      amplitudesMv: [0.5, 1.0, 0.4],
      phasesRad: [0, 0.4, 1.1],
      noiseLevelMv: 0,
      windowFunction: 'hann',
    });
    const generated = generateSyntheticSignal(params);
    const spectrum = computeSpectrum(generated.signalMv, params.sampleRateHz, params.windowFunction);
    const dominant = findDominantPeak(spectrum.frequenciesHz, spectrum.amplitudeSpectrumMv);
    expect(dominant.frequencyHz).toBe(10);
    expect(dominant.amplitudeMv).toBeCloseTo(1.0, 8);

    const peaks = findSpectralPeaks(spectrum.frequenciesHz, spectrum.amplitudeSpectrumMv);
    expect(peaks.map((peak) => peak.frequencyHz)).toEqual([6, 10, 25]);
    expect(peaks[0]!.amplitudeMv).toBeCloseTo(0.5, 8);
    expect(peaks[1]!.amplitudeMv).toBeCloseTo(1.0, 8);
    expect(peaks[2]!.amplitudeMv).toBeCloseTo(0.4, 8);

    // DC is excluded from peaks even when it is the largest spectral value. A rectangular
    // window keeps the DC offset in bin 0 alone (a Hann-windowed DC offset also leaks into
    // bins 1 and N−1, which is a real windowing effect and not a peak-finding issue).
    const withDc = generated.signalMv.map((value) => value + 5);
    const dcSpectrum = computeSpectrum(withDc, params.sampleRateHz, 'rectangular');
    expect(Math.max(...dcSpectrum.amplitudeSpectrumMv)).toBeCloseTo(5, 6);
    expect(dcSpectrum.amplitudeSpectrumMv[0]!).toBeCloseTo(5, 6);
    expect(findDominantPeak(dcSpectrum.frequenciesHz, dcSpectrum.amplitudeSpectrumMv).frequencyHz).toBe(10);
    expect(findDominantPeak([0, 0.5, 1], [100, 0.5, 1])).toEqual({ frequencyHz: 1, amplitudeMv: 1 });

    // A component at 10% of the strongest non-DC peak stays below the 15% threshold.
    const twoComponents = makeWaves({
      frequenciesHz: [10, 20],
      amplitudesMv: [1.0, 0.1],
      phasesRad: [0, 0],
      noiseLevelMv: 0,
      windowFunction: 'rectangular',
    });
    const twoSignal = generateSyntheticSignal(twoComponents);
    const twoSpectrum = computeSpectrum(twoSignal.signalMv, twoComponents.sampleRateHz, 'rectangular');
    expect(findSpectralPeaks(twoSpectrum.frequenciesHz, twoSpectrum.amplitudeSpectrumMv).map((peak) => peak.frequencyHz)).toEqual([10]);

    expect(findDominantPeak([0], [1])).toEqual({ frequencyHz: 0, amplitudeMv: 0 });
    expect(findSpectralPeaks([0, 1], [0, 1])).toEqual([]);
    expect(findSpectralPeaks([0, 1, 2], [0, 0, 0])).toEqual([]);
  });
});

describe('band analysis', () => {
  it('assigns half-open bins [low, high) to the conventional bands and leaves DC–0.5 Hz unassigned', () => {
    const analysis = computeBandPowers([0, 4, 8, 13], [1, 1, 1, 1], 4);
    const byBand = new Map(analysis.bands.map((band) => [band.band, band]));
    expect(analysis.bands.map((band) => band.band)).toEqual(NEURAL_BANDS.map((band) => band.id));
    expect(analysis.totalPowerMv2).toBeCloseTo(16, 12);
    expect(byBand.get('delta')?.powerMv2).toBe(0);
    expect(byBand.get('theta')?.powerMv2).toBe(4);
    expect(byBand.get('alpha')?.powerMv2).toBe(4);
    expect(byBand.get('beta')?.powerMv2).toBe(4);
    expect(byBand.get('gamma')?.powerMv2).toBe(0);
    expect(byBand.get('theta')?.relativePower).toBeCloseTo(0.25, 12);
    expect(byBand.get('alpha')?.relativePower).toBeCloseTo(0.25, 12);
    expect(byBand.get('beta')?.relativePower).toBeCloseTo(0.25, 12);
    expect(analysis.unassignedPowerMv2).toBeCloseTo(4, 12); // DC bin 0
    expect(NEURAL_BANDS.map((band) => [band.id, band.lowHz, band.highHz])).toEqual([
      ['delta', 0.5, 4],
      ['theta', 4, 8],
      ['alpha', 8, 13],
      ['beta', 13, 30],
      ['gamma', 30, 100],
    ]);
  });

  it('places a 10 Hz sinusoid’s power entirely in the alpha band', () => {
    const generated = generateSyntheticSignal(singleTone(10, 1.0, 0));
    const spectrum = computeSpectrum(generated.signalMv, 512, 'rectangular');
    const analysis = computeBandPowers(spectrum.frequenciesHz, spectrum.psdMv2PerHz, spectrum.frequencyResolutionHz);
    const byBand = new Map(analysis.bands.map((band) => [band.band, band]));
    expect(analysis.totalPowerMv2).toBeCloseTo(0.5, 8);
    expect(byBand.get('alpha')?.powerMv2).toBeCloseTo(0.5, 8);
    expect(byBand.get('alpha')?.relativePower).toBeCloseTo(1, 8);
    for (const id of ['delta', 'theta', 'beta', 'gamma'] as const) {
      expect(byBand.get(id)?.powerMv2).toBeLessThan(1e-9);
    }
    expect(analysis.unassignedPowerMv2).toBeLessThan(1e-9);
  });
});

describe('spectrogram (STFT)', () => {
  it('uses a 0.5 s Hann window, 0.125 s hop, 2 Hz spacing, and full frames only', () => {
    const generated = generateSyntheticSignal(singleTone(10, 1.0, 0, { sampleRateHz: 512, durationS: 1 }));
    const spectrogram = computeSpectrogram(generated.signalMv, 512);
    expect(spectrogram.windowFunction).toBe('hann');
    expect(spectrogram.windowLength).toBe(256);
    expect(spectrogram.hopLength).toBe(64);
    expect(spectrogram.windowDurationS).toBeCloseTo(0.5, 12);
    expect(spectrogram.timeStepS).toBeCloseTo(0.125, 12);
    expect(spectrogram.frequencyResolutionHz).toBe(2);
    expect(spectrogram.frameCount).toBe(5);
    expect(spectrogram.timesS).toEqual([0.25, 0.375, 0.5, 0.625, 0.75]);
    expect(spectrogram.frequenciesHz).toHaveLength(129);
    expect(spectrogram.frequenciesHz[5]).toBe(10);
    expect(spectrogram.frequenciesHz[128]).toBe(256);
    expect(spectrogram.amplitudesMv).toHaveLength(5);
    for (const frame of spectrogram.amplitudesMv) {
      expect(frame).toHaveLength(129);
      // A bin-centred Hann-windowed tone has support only on k−1, k, k+1:
      // peak amplitude A at the tone bin and A/2 at its two neighbours.
      expect(frame[5]!).toBeCloseTo(1.0, 8);
      expect(frame[4]!).toBeCloseTo(0.5, 8);
      expect(frame[6]!).toBeCloseTo(0.5, 8);
      const maxOther = Math.max(...frame.filter((_, k) => k !== 4 && k !== 5 && k !== 6));
      expect(maxOther).toBeLessThan(1e-9);
    }
    expect(spectrogram.maxAmplitudeMv).toBeCloseTo(1.0, 8);

    // Same time/frequency grid at another supported sample rate (0.5 s window, 0.125 s hop, 2 Hz bins).
    const lowRate = computeSpectrogram(new Array<number>(512).fill(0), 256);
    expect(lowRate.windowLength).toBe(128);
    expect(lowRate.hopLength).toBe(32);
    expect(lowRate.frequencyResolutionHz).toBe(2);
    expect(lowRate.frameCount).toBe(13);
    expect(lowRate.timeStepS).toBeCloseTo(0.125, 12);
    expect(lowRate.windowDurationS).toBeCloseTo(0.5, 12);
  });

  it('returns an honest empty spectrogram for signals shorter than one window', () => {
    const short = computeSpectrogram(new Array<number>(64).fill(1), 512);
    expect(short.frameCount).toBe(0);
    expect(short.timesS).toEqual([]);
    expect(short.amplitudesMv).toEqual([]);
    expect(short.maxAmplitudeMv).toBe(0);
    expect(short.windowLength).toBe(256);
    expect(() => computeSpectrogram([1, 2, 3], 0)).toThrow(RangeError);
  });
});

describe('optional zero-phase filter', () => {
  it('has the documented raised-cosine response with gain 0.5 at the cutoffs', () => {
    const pass = (frequency: number) => filterGainAt(frequency, 'bandpass', 8, 13);
    expect(pass(0)).toBe(0);
    expect(pass(6)).toBe(0);
    expect(pass(7)).toBe(0);
    expect(pass(8)).toBeCloseTo(0.5, 12);
    expect(pass(8.5)).toBeCloseTo(0.5 * (1 + Math.sin(Math.PI / 4)), 12);
    expect(pass(9)).toBe(1);
    expect(pass(10)).toBe(1);
    expect(pass(12)).toBe(1);
    expect(pass(13)).toBeCloseTo(0.5, 12);
    expect(pass(13.5)).toBeCloseTo(0.5 * (1 - Math.sin(Math.PI / 4)), 12);
    expect(pass(14)).toBe(0);
    expect(pass(25)).toBe(0);

    for (const frequency of [-2, 0, 6, 7.5, 8, 8.5, 9, 10.5, 12.5, 13, 14, 30]) {
      expect(filterGainAt(frequency, 'bandstop', 8, 13)).toBeCloseTo(1 - pass(frequency), 12);
    }
    // Different band: 10–20 Hz has a 1 Hz transition on each side and passband 11–19 Hz.
    expect(filterGainAt(9, 'bandpass', 10, 20)).toBe(0);
    expect(filterGainAt(10, 'bandpass', 10, 20)).toBeCloseTo(0.5, 12);
    expect(filterGainAt(11, 'bandpass', 10, 20)).toBe(1);
    expect(filterGainAt(19, 'bandpass', 10, 20)).toBe(1);
    expect(filterGainAt(20, 'bandpass', 10, 20)).toBeCloseTo(0.5, 12);
    expect(filterGainAt(21, 'bandpass', 10, 20)).toBe(0);
  });

  it('acts as zero phase with passband gain 1 and cutoff gain 0.5 on bin-centred tones', () => {
    const passTone = runWavesSimulation(
      singleTone(10, 1.0, 0.3, { filterMode: 'bandpass', filterLowHz: 8, filterHighHz: 13 }),
    );
    expect(passTone.data.filtered).toBe(true);
    expect(passTone.data.filter).toEqual({
      mode: 'bandpass',
      lowHz: 8,
      highHz: 13,
      transitionHalfWidthHz: 1,
      zeroPhase: true,
      circular: true,
    });
    expect(maxDifference(passTone.data.signalMv, passTone.data.rawSignalMv)).toBeLessThan(1e-9);
    const passSpectrum = computeSpectrum(passTone.data.signalMv, 512, 'rectangular');
    expect(passSpectrum.amplitudeSpectrumMv[20]!).toBeCloseTo(1.0, 8);

    // 8 Hz lies exactly on the lower cutoff: gain 0.5, no phase shift (samplewise half amplitude).
    const cutoffTone = runWavesSimulation(
      singleTone(8, 1.0, 0.3, { filterMode: 'bandpass', filterLowHz: 8, filterHighHz: 13 }),
    );
    for (const index of [0, 1, 10, 50, 200, 511]) {
      expect(cutoffTone.data.signalMv[index]!).toBeCloseTo(
        0.5 * (cutoffTone.data.rawSignalMv[index] as number),
        9,
      );
    }
    const cutoffSpectrum = computeSpectrum(cutoffTone.data.signalMv, 512, 'rectangular');
    expect(cutoffSpectrum.amplitudeSpectrumMv[16]!).toBeCloseTo(0.5, 8);

    const stoppedTone = runWavesSimulation(
      singleTone(6, 1.0, 0, { filterMode: 'bandpass', filterLowHz: 8, filterHighHz: 13 }),
    );
    const stoppedSpectrum = computeSpectrum(stoppedTone.data.signalMv, 512, 'rectangular');
    expect(Math.max(...stoppedSpectrum.amplitudeSpectrumMv)).toBeLessThan(1e-9);
  });

  it('modifies both the analysed signal and the band analysis for a three-component mixture', () => {
    const base = makeWaves({
      frequenciesHz: [6, 10, 25],
      amplitudesMv: [0.7, 1.0, 0.4],
      phasesRad: [0, 0, 0],
      noiseLevelMv: 0,
      windowFunction: 'rectangular',
      filterMode: 'none',
    });
    const unfiltered = runWavesSimulation(base);
    const unfilteredAlpha = unfiltered.data.bands.find((band) => band.band === 'alpha')!;
    expect(unfiltered.data.filtered).toBe(false);
    expect(unfiltered.data.filter).toBeNull();
    expect(unfilteredAlpha.relativePower).toBeLessThan(0.7);
    expect(unfiltered.data.amplitudeSpectrumMv[12]!).toBeCloseTo(0.7, 8); // 6 Hz bin
    expect(unfiltered.data.amplitudeSpectrumMv[20]!).toBeCloseTo(1.0, 8); // 10 Hz bin
    expect(unfiltered.data.amplitudeSpectrumMv[50]!).toBeCloseTo(0.4, 8); // 25 Hz bin

    const bandpass = runWavesSimulation({ ...base, filterMode: 'bandpass', filterLowHz: 8, filterHighHz: 13 });
    expect(bandpass.data.filtered).toBe(true);
    expect(bandpass.data.filter?.mode).toBe('bandpass');
    expect(bandpass.data.signalMv).not.toEqual(bandpass.data.rawSignalMv);
    expect(bandpass.data.rawSignalMv).toEqual(unfiltered.data.rawSignalMv);
    expect(bandpass.data.amplitudeSpectrumMv[12]!).toBeLessThan(1e-9);
    expect(bandpass.data.amplitudeSpectrumMv[20]!).toBeCloseTo(1.0, 8);
    expect(bandpass.data.amplitudeSpectrumMv[50]!).toBeLessThan(1e-9);
    const passedAlpha = bandpass.data.bands.find((band) => band.band === 'alpha')!;
    expect(passedAlpha.powerMv2).toBeCloseTo(0.5, 6);
    expect(passedAlpha.relativePower).toBeCloseTo(1, 6);
    const passedTotal = bandpass.data.bands.reduce((sum, band) => sum + band.powerMv2, 0);
    expect(passedTotal).toBeCloseTo(0.5, 6);

    const bandstop = runWavesSimulation({ ...base, filterMode: 'bandstop', filterLowHz: 8, filterHighHz: 13 });
    expect(bandstop.data.filtered).toBe(true);
    expect(bandstop.data.filter?.mode).toBe('bandstop');
    expect(bandstop.data.amplitudeSpectrumMv[20]!).toBeLessThan(1e-9);
    expect(bandstop.data.amplitudeSpectrumMv[12]!).toBeCloseTo(0.7, 8);
    expect(bandstop.data.amplitudeSpectrumMv[50]!).toBeCloseTo(0.4, 8);
    const stoppedAlpha = bandstop.data.bands.find((band) => band.band === 'alpha')!;
    expect(stoppedAlpha.powerMv2).toBeLessThan(1e-12);
    const stoppedTheta = bandstop.data.bands.find((band) => band.band === 'theta')!;
    expect(stoppedTheta.powerMv2).toBeCloseTo((0.7 * 0.7) / 2, 6);
    const stoppedBeta = bandstop.data.bands.find((band) => band.band === 'beta')!;
    expect(stoppedBeta.powerMv2).toBeCloseTo((0.4 * 0.4) / 2, 6);
  });

  it('returns an unchanged copy for mode "none" and rejects non-power-of-two signals', () => {
    const signal = [1, -1, 2, -2, 0.5];
    const unfiltered = applyFrequencyFilter(signal, 512, 'none', 8, 13);
    expect(unfiltered.filtered).toBe(false);
    expect(unfiltered.mode).toBe('none');
    expect(unfiltered.signalMv).toEqual(signal);
    expect(unfiltered.signalMv).not.toBe(signal);
    expect(() => applyFrequencyFilter(signal, 512, 'bandpass', 8, 13)).toThrow(RangeError);
  });
});

describe('WAVES model, validation, and reproducibility', () => {
  it('runs the default synthetic mixture, detects 6, 10, and 25 Hz, and populates every derived view', () => {
    const params = makeWaves();
    const result = runWavesSimulation(params);
    const data = result.data;

    expect(result.modelId).toBe(WAVES_MODEL_ID);
    expect(result.modelVersion).toBe('1.0.0');
    expect(result.completed).toBe(true);
    expect(result.seed).toBe(7);
    expect(result.settings).toEqual({ dt: 1 / 512, duration: 2, unit: 's' });
    expect(data.sampleCount).toBe(1024);
    expect(data.sampleIntervalS).toBeCloseTo(1 / 512, 12);
    expect(data.nyquistHz).toBe(256);
    expect(data.frequencyResolutionHz).toBe(0.5);
    expect(data.fftSize).toBe(1024);
    expect(data.windowFunction).toBe('hann');
    expect(data.randomness).toBe('seeded');
    expect(data.seedUsed).toBe(7);
    expect(data.filtered).toBe(false);
    expect(data.filter).toBeNull();

    expect(data.timesS).toHaveLength(1024);
    expect(data.signalMv).toHaveLength(1024);
    expect(data.signalMv).toEqual(data.rawSignalMv);
    expect(data.timesS[1023]).toBeCloseTo(1023 / 512, 12);

    expect(data.peakFrequencyHz).toBe(10);
    expect(data.peakAmplitudeMv).toBeCloseTo(1.0, 1);
    expect(data.peaks.map((peak) => peak.frequencyHz)).toEqual([6, 10, 25]);
    expect(data.peaks[0]!.amplitudeMv).toBeCloseTo(0.7, 1);
    expect(data.peaks[2]!.amplitudeMv).toBeCloseTo(0.4, 1);

    const byBand = new Map(data.bands.map((band) => [band.band, band]));
    expect(byBand.get('alpha')!.relativePower).toBeGreaterThan(byBand.get('theta')!.relativePower);
    expect(byBand.get('alpha')!.relativePower).toBeGreaterThan(byBand.get('beta')!.relativePower);
    expect(data.bands.reduce((sum, band) => sum + band.relativePower, 0)).toBeLessThanOrEqual(1 + 1e-9);
    expect(data.totalPowerMv2).toBeGreaterThan(0);
    expect(data.unassignedPowerMv2).toBeLessThan(data.totalPowerMv2);

    expect(data.spectrogram.windowLength).toBe(256);
    expect(data.spectrogram.hopLength).toBe(64);
    expect(data.spectrogram.frequencyResolutionHz).toBe(2);
    expect(data.spectrogram.frameCount).toBe(13);
    expect(data.spectrogram.timesS[0]).toBeCloseTo(0.25, 12);
    expect(data.spectrogram.timesS[12]).toBeCloseTo(1.75, 12);
    expect(data.spectrogram.maxAmplitudeMv).toBeGreaterThan(0.8);

    // Time statistics are computed from the stored samples.
    const recomputed = computeSignalStats(data.signalMv);
    expect(data.meanMv).toBeCloseTo(recomputed.meanMv, 12);
    expect(data.rmsMv).toBeCloseTo(recomputed.rmsMv, 12);
    expect(data.peakToPeakMv).toBeCloseTo(recomputed.peakToPeakMv, 12);
    expect(data.rmsMv).toBeGreaterThan(0.5);
  });

  it('summarizes the analysis into a compact record that matches the result', () => {
    const result = runWavesSimulation(makeWaves());
    const data = result.data;
    const summary = summarizeWavesResult(result);
    expect(summary.sampleRateHz).toBe(512);
    expect(summary.durationS).toBe(2);
    expect(summary.sampleCount).toBe(1024);
    expect(summary.frequencyResolutionHz).toBe(0.5);
    expect(summary.nyquistHz).toBe(256);
    expect(summary.windowFunction).toBe('hann');
    expect(summary.filtered).toBe(false);
    expect(summary.filterMode).toBe('none');
    expect(summary.noiseLevelMv).toBe(0.15);
    expect(summary.seedUsed).toBe(7);
    expect(summary.randomness).toBe('seeded');
    expect(summary.peakFrequencyHz).toBe(10);
    expect(summary.peakAmplitudeMv).toBe(data.peakAmplitudeMv);
    expect(summary.peakCount).toBe(3);
    expect(summary.rmsMv).toBe(data.rmsMv);
    expect(summary.peakToPeakMv).toBe(data.peakToPeakMv);
    expect(summary.meanMv).toBe(data.meanMv);
    expect(summary.bandPowerMv2).toEqual(data.bands.map((band) => band.powerMv2));
    expect(summary.bandRelativePower).toEqual(data.bands.map((band) => band.relativePower));
    expect(summary.bandPowerMv2).toHaveLength(5);
    expect(summary.spectrogramFrames).toBe(13);
    expect(JSON.parse(JSON.stringify(summary))).toEqual(summary);

    const filtered = summarizeWavesResult(
      runWavesSimulation({ ...makeWaves(), filterMode: 'bandpass', filterLowHz: 8, filterHighHz: 13 }),
    );
    expect(filtered.filtered).toBe(true);
    expect(filtered.filterMode).toBe('bandpass');
    expect(WAVES_EXPERIMENT_ID).toBe('waves-n01-synthetic-spectrum');
  });

  it('repeats exactly with the same seed and declares deterministic execution when σ = 0', () => {
    const first = runWavesSimulation(makeWaves());
    const second = runWavesSimulation(makeWaves());
    expect(second).toEqual(first);
    const otherSeed = runWavesSimulation(makeWaves({ seed: 8 }));
    expect(otherSeed.data.signalMv).not.toEqual(first.data.signalMv);
    expect(otherSeed.data.seedUsed).toBe(8);

    const deterministicParams = makeWaves({ noiseLevelMv: 0, seed: 12, filterMode: 'bandpass', filterLowHz: 8, filterHighHz: 13 });
    const deterministicA = runWavesSimulation(deterministicParams);
    const deterministicB = runWavesSimulation({ ...deterministicParams, seed: 999 });
    expect(deterministicA.data.randomness).toBe('none');
    expect(deterministicA.data.seedUsed).toBeNull();
    expect(deterministicA.seed).toBe(0); // no seed used → recorded seed field is 0
    expect(deterministicA.data.signalMv).toEqual(deterministicB.data.signalMv);
    expect(deterministicA.data.amplitudeSpectrumMv).toEqual(deterministicB.data.amplitudeSpectrumMv);
    expect(deterministicA.seed).toBe(0);
    expect(deterministicB.seed).toBe(0);
    expect(deterministicB.data.seedUsed).toBeNull();
    expect(summarizeWavesResult(deterministicA).randomness).toBe('none');
    expect(summarizeWavesResult(deterministicA).seedUsed).toBeNull();
  });

  it('updates the sample count, Nyquist limit, and bin coverage when the sample rate changes', () => {
    const low = runWavesSimulation(singleTone(10, 1.0, 0, { sampleRateHz: 256, durationS: 2 }));
    const high = runWavesSimulation(singleTone(10, 1.0, 0, { sampleRateHz: 512, durationS: 2 }));

    // Δf = fs / N = 1 / T depends on duration, not on sample rate: both runs have T = 2 s.
    expect(low.data.sampleCount).toBe(512);
    expect(high.data.sampleCount).toBe(1024);
    expect(low.data.frequencyResolutionHz).toBeCloseTo(1 / 2, 12);
    expect(high.data.frequencyResolutionHz).toBeCloseTo(1 / 2, 12);
    expect(high.data.frequencyResolutionHz).toBeCloseTo(
      high.data.sampleRateHz / high.data.sampleCount,
      12,
    );
    expect(low.data.nyquistHz).toBe(128);
    expect(high.data.nyquistHz).toBe(256);
    expect(low.data.frequenciesHz).toHaveLength(257);
    expect(high.data.frequenciesHz).toHaveLength(513);
    expect(low.data.frequenciesHz[low.data.frequenciesHz.length - 1]).toBe(128);
    expect(high.data.frequenciesHz[high.data.frequenciesHz.length - 1]).toBe(256);
    expect(low.data.peakFrequencyHz).toBe(10);
    expect(high.data.peakFrequencyHz).toBe(10);
    expect(low.data.peakAmplitudeMv).toBeCloseTo(1.0, 8);
    expect(high.data.peakAmplitudeMv).toBeCloseTo(1.0, 8);
    // At T = 2 s the 10 Hz bin is index 20 in both spectra (10 Hz / 0.5 Hz).
    expect(low.data.spectrogram.windowLength).toBe(128);
    expect(high.data.spectrogram.windowLength).toBe(256);
    expect(low.data.spectrogram.frequencyResolutionHz).toBe(2);
    expect(high.data.spectrogram.frequencyResolutionHz).toBe(2);
    expect(low.data.amplitudeSpectrumMv[20]!).toBeCloseTo(1.0, 8);
    expect(high.data.amplitudeSpectrumMv[20]!).toBeCloseTo(1.0, 8);

    // Changing duration changes the frequency resolution: T = 1 s gives Δf = 1 Hz.
    const short = runWavesSimulation(singleTone(10, 1.0, 0, { sampleRateHz: 512, durationS: 1 }));
    expect(short.data.sampleCount).toBe(512);
    expect(short.data.frequencyResolutionHz).toBe(1);
    expect(short.data.nyquistHz).toBe(256);
    expect(short.data.frequenciesHz).toHaveLength(257);
    expect(short.data.peakFrequencyHz).toBe(10);
    expect(short.data.amplitudeSpectrumMv[10]!).toBeCloseTo(1.0, 8);

    // 25 Hz tone at 256 Hz: bin index = 25 / 0.5 = 50.
    const midTone = runWavesSimulation(singleTone(25, 0.6, 0, { sampleRateHz: 256, durationS: 2 }));
    expect(midTone.data.peakFrequencyHz).toBe(25);
    expect(midTone.data.amplitudeSpectrumMv[50]!).toBeCloseTo(0.6, 8);

    // A 200 Hz component is representable at 512 Hz but above Nyquist at 256 Hz.
    const fast = singleTone(200, 1.0, 0, { sampleRateHz: 512 });
    expect(runWavesSimulation(fast).data.peakFrequencyHz).toBe(200);
    const rejected = validateWavesParameters({ ...fast, sampleRateHz: 256 });
    expect(rejected.valid).toBe(false);
    expect(rejected.issues[0]?.path).toBe('frequenciesHz.0');
    expect(rejected.issues[0]?.message).toMatch(/Nyquist/);
  });

  it('reports updated peaks and band content when signal components change', () => {
    const a = runWavesSimulation(singleTone(6, 0.5, 0, { windowFunction: 'hann' }));
    expect(a.data.peaks.map((peak) => peak.frequencyHz)).toEqual([6]);
    expect(a.data.peakFrequencyHz).toBe(6);
    expect(a.data.peakAmplitudeMv).toBeCloseTo(0.5, 8);
    const theta = a.data.bands.find((band) => band.band === 'theta')!;
    expect(theta.relativePower).toBeCloseTo(1, 8);

    const b = runWavesSimulation(
      singleTone(18, 0.5, 0, {
        windowFunction: 'hann',
        frequenciesHz: [18, 40],
        amplitudesMv: [0.5, 0.9],
        phasesRad: [0, 0.2],
      }),
    );
    expect(b.data.peaks.map((peak) => peak.frequencyHz)).toEqual([18, 40]);
    expect(b.data.peakFrequencyHz).toBe(40);
    expect(b.data.peakAmplitudeMv).toBeCloseTo(0.9, 8);
    // 18 Hz (β, 0.5 mV → 0.125 mV²) and 40 Hz (γ, 0.9 mV → 0.405 mV²): total 0.53 mV².
    const beta = b.data.bands.find((band) => band.band === 'beta')!;
    const gamma = b.data.bands.find((band) => band.band === 'gamma')!;
    expect(gamma.powerMv2).toBeCloseTo((0.9 * 0.9) / 2, 6);
    expect(beta.powerMv2).toBeCloseTo((0.5 * 0.5) / 2, 6);
    expect(beta.relativePower).toBeGreaterThan(0.1);
    expect(gamma.relativePower).toBeGreaterThan(beta.relativePower);
    expect(gamma.relativePower).toBeGreaterThan(0.5);
  });

  it('rejects invalid sampling, component, window, noise, filter, and settings configurations', () => {
    const pathsFor = (overrides: Partial<WavesParameters>) =>
      validateWavesParameters(makeWaves(overrides)).issues.map((issue) => issue.path);

    expect(validateWavesParameters(makeWaves()).valid).toBe(true);
    expect(pathsFor({ sampleRateHz: 500 })).toContain('sampleRateHz');
    expect(pathsFor({ durationS: 3 })).toContain('durationS');
    expect(pathsFor({ sampleRateHz: Number.NaN })).toContain('sampleRateHz');
    expect(pathsFor({ frequenciesHz: [256], amplitudesMv: [1], phasesRad: [0] })).toContain('frequenciesHz.0');
    expect(pathsFor({ frequenciesHz: [0], amplitudesMv: [1], phasesRad: [0] })).toContain('frequenciesHz.0');
    expect(pathsFor({ frequenciesHz: [-5], amplitudesMv: [1], phasesRad: [0] })).toContain('frequenciesHz.0');
    expect(pathsFor({ frequenciesHz: [6, 10], amplitudesMv: [1], phasesRad: [0, 0] })).toContain('frequenciesHz');
    expect(
      pathsFor({
        frequenciesHz: [5, 10, 15, 20, 25],
        amplitudesMv: [1, 1, 1, 1, 1],
        phasesRad: [0, 0, 0, 0, 0],
      }),
    ).toContain('frequenciesHz');
    expect(pathsFor({ amplitudesMv: [0], frequenciesHz: [10], phasesRad: [0] })).toContain('amplitudesMv.0');
    expect(pathsFor({ amplitudesMv: [11], frequenciesHz: [10], phasesRad: [0] })).toContain('amplitudesMv.0');
    expect(pathsFor({ amplitudesMv: [Number.NaN], frequenciesHz: [10], phasesRad: [0] })).toContain('amplitudesMv');
    expect(pathsFor({ phasesRad: [Number.POSITIVE_INFINITY], frequenciesHz: [10], amplitudesMv: [1] })).toContain('phasesRad');
    expect(pathsFor({ noiseLevelMv: -0.1 })).toContain('noiseLevelMv');
    expect(pathsFor({ noiseLevelMv: 11 })).toContain('noiseLevelMv');
    expect(pathsFor({ seed: -1 })).toContain('seed');
    expect(pathsFor({ seed: 1.5 })).toContain('seed');
    expect(
      pathsFor({ windowFunction: 'blackman' as unknown as WavesParameters['windowFunction'] }),
    ).toContain('windowFunction');
    expect(pathsFor({ filterMode: 'lowpass' as unknown as WavesParameters['filterMode'] })).toContain('filterMode');

    expect(pathsFor({ filterMode: 'bandpass', filterLowHz: 0, filterHighHz: 13 })).toContain('filterLowHz');
    expect(pathsFor({ filterMode: 'bandpass', filterLowHz: 10, filterHighHz: 9 })).toContain('filterHighHz');
    expect(pathsFor({ filterMode: 'bandpass', filterLowHz: 10, filterHighHz: 256 })).toContain('filterHighHz');
    expect(pathsFor({ filterMode: 'bandpass', filterLowHz: 8, filterHighHz: 9.5 })).toContain('filterHighHz');
    expect(pathsFor({ filterMode: 'bandstop', filterLowHz: 8, filterHighHz: 13 })).toEqual([]);
    // Cutoffs are only range-checked when a filter is active.
    expect(pathsFor({ filterMode: 'none', filterLowHz: 10, filterHighHz: 5 })).toEqual([]);

    const settingsPaths = (settings: SimulationSettings) =>
      validateWavesSettings(makeWaves(), settings).issues.map((issue) => issue.path);
    expect(settingsPaths(wavesSettingsFor(makeWaves()))).toEqual([]);
    expect(settingsPaths({ dt: 1 / 256, duration: 2, unit: 's' })).toContain('dt');
    expect(settingsPaths({ dt: 1 / 512, duration: 3, unit: 's' })).toContain('duration');
    expect(settingsPaths({ dt: 1 / 512, duration: 2, unit: 'ms' })).toContain('unit');
    expect(settingsPaths({ dt: 0, duration: 2, unit: 's' })).toContain('dt');
    expect(settingsPaths({ dt: 1 / 512, duration: 0, unit: 's' })).toContain('duration');

    expect(validateWavesConfiguration(makeWaves({ sampleRateHz: 500 })).valid).toBe(false);
    expect(() => runWavesSimulation(makeWaves({ sampleRateHz: 500 }))).toThrow(
      /Invalid WAVES configuration/,
    );
    expect(() =>
      runWavesSimulation(makeWaves(), { dt: 1, duration: 2, unit: 's' }),
    ).toThrow(/Invalid WAVES configuration/);
  });

  it('implements the SimulationModel contract as a pure batch model', () => {
    const params = makeWaves();
    expect(wavesModel.id).toBe(WAVES_MODEL_ID);
    expect(wavesModel.validate(params).valid).toBe(true);
    expect(wavesModel.references.length).toBeGreaterThan(0);
    expect(wavesModel.limitations.length).toBeGreaterThan(0);
    expect(wavesSettingsFor(params)).toEqual({ dt: 1 / 512, duration: 2, unit: 's' });
    expect(wavesSampleCount(params)).toBe(1024);
    expect(wavesSampleCount(singleTone(10, 1, 0, { sampleRateHz: 2048, durationS: 8 }))).toBe(16384);
    for (const rate of WAVES_SAMPLE_RATES_HZ) {
      for (const duration of [1, 2, 4, 8]) {
        const count = wavesSampleCount({ sampleRateHz: rate, durationS: duration });
        expect(isPowerOfTwo(count)).toBe(true);
      }
    }

    const state = initializeWavesSimulation(params);
    expect(state.step).toBe(0);
    expect(state.time).toBe(0);
    expect(state.data.result.data.sampleCount).toBe(1024);
    const stepped = stepWaves(state, 0.5, params);
    expect(stepped).toBe(state);
    expect(getWavesResults(state)).toBe(state.data.result);
    expect(() => stepWaves(state, 0, params)).toThrow(RangeError);
    expect(() => initializeWavesSimulation(makeWaves({ durationS: 3 }))).toThrow(
      /Invalid WAVES configuration/,
    );
    // The contract initialize path and runWavesSimulation agree.
    const viaContract = wavesModel.getResults(wavesModel.initialize(params, 0));
    expect(viaContract.data.signalMv).toEqual(runWavesSimulation(params).data.signalMv);
  });
});
