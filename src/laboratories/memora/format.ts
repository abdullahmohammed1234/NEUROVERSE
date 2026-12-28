import type {
  HopfieldParameters,
  HopfieldRunSummary,
  StdpParameters,
  StdpRunSummary,
} from '@/engine';

/** Formatting and comparison helpers for the MEMORA workspace. Pure functions only. */

export function formatDecimal(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  const safe = Object.is(rounded, -0) ? 0 : rounded;
  return String(safe);
}

export function formatSigned(value: number, digits = 2): string {
  const text = formatDecimal(value, digits);
  return value > 0 ? `+${text}` : text;
}

export function formatPercent(fraction: number, digits = 1): string {
  return `${formatDecimal(fraction * 100, digits)}%`;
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

function nearlyEqual(a: number, b: number, tolerance = 1e-9): boolean {
  return Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(a), Math.abs(b));
}

/* ------------------------------------------------------------------- STDP */

export const STDP_PARAMETER_LABELS: Record<keyof StdpParameters, string> = {
  aPlus: 'Potentiation amplitude A+',
  aMinus: 'Depression amplitude A−',
  tauPlusMs: 'Potentiation time constant τ+',
  tauMinusMs: 'Depression time constant τ−',
  initialWeight: 'Initial weight',
  minWeight: 'Minimum weight',
  maxWeight: 'Maximum weight',
  preSpikeMs: 'Presynaptic spike time',
  postSpikeMs: 'Postsynaptic spike time',
  preTrainMs: 'Presynaptic spike train',
  postTrainMs: 'Postsynaptic spike train',
};

/** True when the scalar learning-rule parameters are finite and usable for live evaluation. */
export function isStdpRuleSane(params: StdpParameters): boolean {
  const scalars = [
    params.aPlus,
    params.aMinus,
    params.tauPlusMs,
    params.tauMinusMs,
    params.initialWeight,
    params.minWeight,
    params.maxWeight,
    params.preSpikeMs,
    params.postSpikeMs,
  ];
  if (scalars.some((value) => !Number.isFinite(value))) return false;
  if (!(params.aPlus > 0) || !(params.aMinus > 0)) return false;
  if (!(params.tauPlusMs > 0) || !(params.tauMinusMs > 0)) return false;
  if (params.minWeight < 0 || !(params.maxWeight > params.minWeight)) return false;
  return true;
}

export function createStdpConfigKey(params: StdpParameters): string {
  return JSON.stringify({
    aPlus: params.aPlus,
    aMinus: params.aMinus,
    tauPlusMs: params.tauPlusMs,
    tauMinusMs: params.tauMinusMs,
    initialWeight: params.initialWeight,
    minWeight: params.minWeight,
    maxWeight: params.maxWeight,
    preSpikeMs: params.preSpikeMs,
    postSpikeMs: params.postSpikeMs,
    preTrainMs: [...params.preTrainMs],
    postTrainMs: [...params.postTrainMs],
  });
}

export function formatStdpParameter(key: keyof StdpParameters, params: StdpParameters): string {
  if (key === 'preTrainMs' || key === 'postTrainMs') {
    const list = key === 'preTrainMs' ? params.preTrainMs : params.postTrainMs;
    return `[${list.join(', ')}] ms`;
  }
  const value =
    key === 'aPlus'
      ? params.aPlus
      : key === 'aMinus'
        ? params.aMinus
        : key === 'tauPlusMs'
          ? params.tauPlusMs
          : key === 'tauMinusMs'
            ? params.tauMinusMs
            : key === 'initialWeight'
              ? params.initialWeight
              : key === 'minWeight'
                ? params.minWeight
                : key === 'maxWeight'
                  ? params.maxWeight
                  : key === 'preSpikeMs'
                    ? params.preSpikeMs
                    : params.postSpikeMs;
  if (key === 'tauPlusMs' || key === 'tauMinusMs' || key === 'preSpikeMs' || key === 'postSpikeMs') {
    return `${formatDecimal(value, 2)} ms`;
  }
  if (key === 'aPlus' || key === 'aMinus') return formatDecimal(value, 4);
  return formatDecimal(value, 3);
}

export function describeStdpRule(params: StdpParameters): string {
  return `A+ ${formatDecimal(params.aPlus, 3)} · A− ${formatDecimal(params.aMinus, 3)} · τ+ ${formatDecimal(params.tauPlusMs, 1)} ms · τ− ${formatDecimal(params.tauMinusMs, 1)} ms · w_init ${formatDecimal(params.initialWeight, 3)} · bounds [${formatDecimal(params.minWeight, 3)}, ${formatDecimal(params.maxWeight, 3)}]`;
}

export function stdpSummariesMatch(recomputed: StdpRunSummary, stored: StdpRunSummary): boolean {
  return (
    nearlyEqual(recomputed.deltaTMs, stored.deltaTMs) &&
    recomputed.classification === stored.classification &&
    nearlyEqual(recomputed.pairDeltaWeight, stored.pairDeltaWeight) &&
    nearlyEqual(recomputed.pairWeightBefore, stored.pairWeightBefore) &&
    nearlyEqual(recomputed.pairWeightAfter, stored.pairWeightAfter) &&
    recomputed.pairClipped === stored.pairClipped &&
    recomputed.pairCount === stored.pairCount &&
    recomputed.potentiationPairs === stored.potentiationPairs &&
    recomputed.depressionPairs === stored.depressionPairs &&
    recomputed.zeroPairs === stored.zeroPairs &&
    recomputed.clippedPairs === stored.clippedPairs &&
    nearlyEqual(recomputed.protocolWeightBefore, stored.protocolWeightBefore) &&
    nearlyEqual(recomputed.protocolWeightAfter, stored.protocolWeightAfter) &&
    nearlyEqual(recomputed.protocolWeightChange, stored.protocolWeightChange) &&
    recomputed.randomness === stored.randomness
  );
}

/* --------------------------------------------------------------- Hopfield */

export const HOPFIELD_PARAMETER_LABELS: Record<keyof HopfieldParameters, string> = {
  gridSize: 'Grid size',
  patternsEncoded: 'Stored patterns',
  targetIndex: 'Target pattern',
  noiseProbability: 'Flip probability',
  seed: 'Noise seed',
  initMode: 'Retrieval initialization',
  updateMode: 'Update mode',
};

export function createHopfieldConfigKey(params: HopfieldParameters, iterationLimit: number): string {
  return JSON.stringify({
    gridSize: params.gridSize,
    patternsEncoded: params.patternsEncoded,
    targetIndex: params.targetIndex,
    noiseProbability: params.noiseProbability,
    seed: params.seed,
    initMode: params.initMode,
    updateMode: params.updateMode,
    iterationLimit,
  });
}

export function formatHopfieldParameter(key: keyof HopfieldParameters, params: HopfieldParameters): string {
  if (key === 'patternsEncoded') {
    const patterns = params.patternsEncoded.split('/');
    const plusCells = params.patternsEncoded.replace(/[^+]/g, '').length;
    return `${patterns.length} ${patterns.length === 1 ? 'pattern' : 'patterns'} · ${plusCells} + cells`;
  }
  if (key === 'gridSize') return `${params.gridSize}×${params.gridSize}`;
  if (key === 'targetIndex') return `#${params.targetIndex + 1}`;
  if (key === 'noiseProbability') return formatDecimal(params.noiseProbability, 3);
  if (key === 'seed') return String(params.seed);
  if (key === 'initMode') return params.initMode === 'cue' ? 'Corrupted cue' : 'Inverted cue';
  return params.updateMode === 'asynchronous' ? 'Asynchronous' : 'Synchronous';
}

export function hopfieldSummariesMatch(
  recomputed: HopfieldRunSummary,
  stored: HopfieldRunSummary,
): boolean {
  return (
    recomputed.gridSize === stored.gridSize &&
    recomputed.neuronCount === stored.neuronCount &&
    recomputed.patternCount === stored.patternCount &&
    recomputed.targetIndex === stored.targetIndex &&
    nearlyEqual(recomputed.noiseProbability, stored.noiseProbability) &&
    recomputed.seedUsed === stored.seedUsed &&
    recomputed.randomness === stored.randomness &&
    recomputed.initMode === stored.initMode &&
    recomputed.updateMode === stored.updateMode &&
    recomputed.iterationLimit === stored.iterationLimit &&
    recomputed.cueBitErrors === stored.cueBitErrors &&
    recomputed.bitErrorsAfter === stored.bitErrorsAfter &&
    nearlyEqual(recomputed.retrievalAccuracy, stored.retrievalAccuracy) &&
    recomputed.iterations === stored.iterations &&
    recomputed.converged === stored.converged &&
    recomputed.exactRecall === stored.exactRecall &&
    nearlyEqual(recomputed.energyFinal, stored.energyFinal)
  );
}

export function plusCellsOf(pattern: readonly number[]): number {
  return pattern.reduce((count, bit) => count + (bit > 0 ? 1 : 0), 0);
}
