import type { WavesParameters, WavesRunSummary } from '@/engine';

/** Formatting and comparison helpers for the WAVES workspace. Pure functions only. */

export function formatDecimal(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  const safe = Object.is(rounded, -0) ? 0 : rounded;
  return String(safe);
}

export function formatMetric(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  }).format(value);
}

export function formatSci(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const magnitude = Math.abs(value);
  if (magnitude >= 0.01 && magnitude < 1000) return formatDecimal(value, 3);
  return value.toExponential(1).replace('e+', 'e');
}

export function formatRecordTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function formatRecordDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function windowLabel(windowFunction: string): string {
  if (windowFunction === 'hann') return 'Hann';
  if (windowFunction === 'hamming') return 'Hamming';
  if (windowFunction === 'rectangular') return 'Rectangular';
  return windowFunction;
}

export function filterLabel(params: Pick<WavesParameters, 'filterMode' | 'filterLowHz' | 'filterHighHz'>): string {
  if (params.filterMode === 'none') return 'no filter';
  const name = params.filterMode === 'bandpass' ? 'band-pass' : 'band-stop';
  return `${name} ${formatDecimal(params.filterLowHz, 2)}–${formatDecimal(params.filterHighHz, 2)} Hz`;
}

export function filterLabelFromSummary(summary: WavesRunSummary): string {
  if (summary.filterMode === 'none') return 'No filter';
  const name = summary.filterMode === 'bandpass' ? 'Band-pass' : 'Band-stop';
  return `${name} · ${summary.filterMode === 'bandpass' ? 'zero-phase' : 'zero-phase'}`;
}

export function describeComponents(params: WavesParameters): string {
  return params.frequenciesHz
    .map(
      (frequency, index) =>
        `${formatDecimal(frequency, 2)} Hz · ${formatDecimal(params.amplitudesMv[index] ?? 0, 2)} mV · φ ${formatDecimal(params.phasesRad[index] ?? 0, 2)} rad`,
    )
    .join('  +  ');
}

export const WAVES_PARAMETER_LABELS: Record<keyof WavesParameters, string> = {
  frequenciesHz: 'Component frequencies',
  amplitudesMv: 'Component amplitudes',
  phasesRad: 'Component phases',
  noiseLevelMv: 'Noise level σ',
  seed: 'Noise seed',
  durationS: 'Duration',
  sampleRateHz: 'Sample rate',
  windowFunction: 'Analysis window',
  filterMode: 'Filter mode',
  filterLowHz: 'Lower cutoff',
  filterHighHz: 'Upper cutoff',
};

const ARRAY_KEYS: readonly (keyof WavesParameters)[] = ['frequenciesHz', 'amplitudesMv', 'phasesRad'];

export function formatWavesParameter(key: keyof WavesParameters, params: WavesParameters): string {
  switch (key) {
    case 'frequenciesHz':
      return `[${params.frequenciesHz.map((item) => formatDecimal(item, 2)).join(', ')}] Hz`;
    case 'amplitudesMv':
      return `[${params.amplitudesMv.map((item) => formatDecimal(item, 2)).join(', ')}] mV`;
    case 'phasesRad':
      return `[${params.phasesRad.map((item) => formatDecimal(item, 2)).join(', ')}] rad`;
    case 'noiseLevelMv':
      return `${formatDecimal(params.noiseLevelMv, 3)} mV`;
    case 'seed':
      return String(params.seed);
    case 'durationS':
      return `${formatDecimal(params.durationS, 2)} s`;
    case 'sampleRateHz':
      return `${formatDecimal(params.sampleRateHz, 0)} Hz`;
    case 'windowFunction':
      return `${windowLabel(params.windowFunction)} window`;
    case 'filterMode':
      return params.filterMode === 'none' ? 'None' : params.filterMode === 'bandpass' ? 'Band-pass' : 'Band-stop';
    case 'filterLowHz':
    case 'filterHighHz':
      return `${formatDecimal(params[key], 2)} Hz`;
    default:
      return String(params[key]);
  }
}

export function createWavesConfigKey(params: WavesParameters): string {
  return JSON.stringify({
    frequenciesHz: [...params.frequenciesHz],
    amplitudesMv: [...params.amplitudesMv],
    phasesRad: [...params.phasesRad],
    noiseLevelMv: params.noiseLevelMv,
    seed: params.seed,
    durationS: params.durationS,
    sampleRateHz: params.sampleRateHz,
    windowFunction: params.windowFunction,
    filterMode: params.filterMode,
    filterLowHz: params.filterLowHz,
    filterHighHz: params.filterHighHz,
  });
}

function nearlyEqual(a: number, b: number, tolerance = 1e-9): boolean {
  return Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(a), Math.abs(b));
}

function arraysNearlyEqual(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((value, index) => nearlyEqual(value, b[index] as number));
}

export function wavesSummariesMatch(recomputed: WavesRunSummary, stored: WavesRunSummary): boolean {
  return (
    recomputed.sampleRateHz === stored.sampleRateHz &&
    recomputed.durationS === stored.durationS &&
    recomputed.sampleCount === stored.sampleCount &&
    nearlyEqual(recomputed.frequencyResolutionHz, stored.frequencyResolutionHz) &&
    nearlyEqual(recomputed.nyquistHz, stored.nyquistHz) &&
    recomputed.windowFunction === stored.windowFunction &&
    recomputed.filtered === stored.filtered &&
    recomputed.filterMode === stored.filterMode &&
    nearlyEqual(recomputed.noiseLevelMv, stored.noiseLevelMv) &&
    recomputed.seedUsed === stored.seedUsed &&
    recomputed.randomness === stored.randomness &&
    nearlyEqual(recomputed.peakFrequencyHz, stored.peakFrequencyHz) &&
    nearlyEqual(recomputed.peakAmplitudeMv, stored.peakAmplitudeMv) &&
    recomputed.peakCount === stored.peakCount &&
    nearlyEqual(recomputed.rmsMv, stored.rmsMv) &&
    nearlyEqual(recomputed.peakToPeakMv, stored.peakToPeakMv) &&
    nearlyEqual(recomputed.meanMv, stored.meanMv) &&
    arraysNearlyEqual(recomputed.bandPowerMv2, stored.bandPowerMv2) &&
    arraysNearlyEqual(recomputed.bandRelativePower, stored.bandRelativePower) &&
    recomputed.spectrogramFrames === stored.spectrogramFrames
  );
}

/** True when a key's value differs between two configurations (arrays compared element-wise). */
export function wavesParametersDiffer(key: keyof WavesParameters, a: WavesParameters, b: WavesParameters): boolean {
  if (ARRAY_KEYS.includes(key)) {
    const valueA = a[key] as readonly number[];
    const valueB = b[key] as readonly number[];
    return valueA.length !== valueB.length || valueA.some((item, index) => item !== valueB[index]);
  }
  return a[key] !== b[key];
}
