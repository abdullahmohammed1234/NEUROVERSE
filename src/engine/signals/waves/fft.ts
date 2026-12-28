/**
 * Iterative radix-2 Cooley–Tukey FFT. Pure functions; no React or DOM.
 *
 * Convention: X[k] = Σ_{n=0}^{N−1} x[n] exp(−i 2π k n / N), k = 0..N−1.
 * The inverse uses exp(+i 2π k n / N) and divides by N.
 * Input lengths must be powers of two, including 1.
 */

export interface ComplexSpectrum {
  readonly re: Float64Array;
  readonly im: Float64Array;
}

export function isPowerOfTwo(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && (value & (value - 1)) === 0;
}

export function nextPowerOfTwo(value: number): number {
  if (!Number.isFinite(value) || value <= 1) return 1;
  let power = 1;
  while (power < value) power *= 2;
  return power;
}

function assertSpectrumInput(real: ArrayLike<number>, imag?: ArrayLike<number>): number {
  const n = real.length;
  if (!isPowerOfTwo(n)) {
    throw new RangeError(`FFT length must be a power of two (received ${n}).`);
  }
  if (imag !== undefined && imag.length !== n) {
    throw new RangeError('Real and imaginary input arrays must have the same length.');
  }
  return n;
}

function transform(
  real: ArrayLike<number>,
  imag: ArrayLike<number> | undefined,
  inverse: boolean,
): ComplexSpectrum {
  const n = assertSpectrumInput(real, imag);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let index = 0; index < n; index += 1) {
    re[index] = real[index] as number;
    im[index] = imag ? (imag[index] as number) : 0;
  }

  // Bit-reversal permutation.
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tempRe = re[i] as number;
      re[i] = re[j] as number;
      re[j] = tempRe;
      const tempIm = im[i] as number;
      im[i] = im[j] as number;
      im[j] = tempIm;
    }
  }

  // Butterfly stages.
  for (let length = 2; length <= n; length <<= 1) {
    const angle = ((inverse ? 2 : -2) * Math.PI) / length;
    const wRe = Math.cos(angle);
    const wIm = Math.sin(angle);
    const half = length >> 1;
    for (let start = 0; start < n; start += length) {
      let curRe = 1;
      let curIm = 0;
      for (let k = 0; k < half; k += 1) {
        const a = start + k;
        const b = a + half;
        const bRe = re[b] as number;
        const bIm = im[b] as number;
        const tRe = bRe * curRe - bIm * curIm;
        const tIm = bRe * curIm + bIm * curRe;
        const aRe = re[a] as number;
        const aIm = im[a] as number;
        re[b] = aRe - tRe;
        im[b] = aIm - tIm;
        re[a] = aRe + tRe;
        im[a] = aIm + tIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }

  if (inverse) {
    for (let index = 0; index < n; index += 1) {
      re[index] = (re[index] as number) / n;
      im[index] = (im[index] as number) / n;
    }
  }

  return { re, im };
}

/** Forward FFT of a real (or complex) sequence whose length is a power of two. */
export function fftRadix2(real: ArrayLike<number>, imag?: ArrayLike<number>): ComplexSpectrum {
  return transform(real, imag, false);
}

/** Inverse FFT; divides by N. Length must be a power of two. */
export function ifftRadix2(real: ArrayLike<number>, imag: ArrayLike<number>): ComplexSpectrum {
  return transform(real, imag, true);
}
