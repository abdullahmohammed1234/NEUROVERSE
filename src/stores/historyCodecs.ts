import type {
  ReproducibilityRecord,
  SimulationParameterValue,
  SimulationSettings,
} from '@/engine/core';
// Import each model's parameter module directly instead of the root `@/engine`
// barrel. The codecs are shared by every laboratory chunk; pulling the barrel
// here would bundle all simulation engines into one shared chunk.
import {
  LIF_MODEL_ID,
  LIF_MODEL_VERSION,
  validateLifParameters,
  validateLifSettings,
} from '@/engine/neurons/lif/parameters';
import type { LifParameters, LifRunSummary } from '@/engine/neurons/lif';
import {
  STDP_EXPERIMENT_ID,
  STDP_MODEL_ID,
  STDP_MODEL_VERSION,
  validateStdpParameters,
  validateStdpSettings,
} from '@/engine/synapses/stdp/parameters';
import type {
  StdpClassification,
  StdpParameters,
  StdpRunSummary,
} from '@/engine/synapses/stdp';
import {
  HOPFIELD_EXPERIMENT_ID,
  HOPFIELD_MAX_ITERATIONS,
  HOPFIELD_MAX_SEED,
  HOPFIELD_MODEL_ID,
  HOPFIELD_MODEL_VERSION,
  validateHopfieldParameters,
  validateHopfieldSettings,
} from '@/engine/networks/hopfield/parameters';
import type {
  HopfieldInitMode,
  HopfieldParameters,
  HopfieldRunSummary,
  HopfieldUpdateMode,
} from '@/engine/networks/hopfield';
import {
  WAVES_DURATIONS_S,
  WAVES_EXPERIMENT_ID,
  WAVES_FILTER_MODES,
  WAVES_MAX_NOISE_MV,
  WAVES_MAX_SEED,
  WAVES_MODEL_ID,
  WAVES_MODEL_VERSION,
  WAVES_SAMPLE_RATES_HZ,
  WAVES_WINDOW_OPTIONS,
  validateWavesParameters,
  validateWavesSettings,
} from '@/engine/signals/waves/parameters';
import type {
  NeuralBandId,
  WavesFilterMode,
  WavesParameters,
  WavesRunSummary,
  WavesWindowFunction,
} from '@/engine/signals/waves';
import {
  ARTIFICIAL_EXPERIMENT_ID,
  ARTIFICIAL_MODEL_ID,
  ARTIFICIAL_MODEL_VERSION,
  validateArtificialParameters,
  validateArtificialSettings,
} from '@/engine/learning/artificial/parameters';
import type {
  ArtificialActivation,
  ArtificialDataset,
  ArtificialNetworkParameters,
  ArtificialNetworkRunSummary,
} from '@/engine/learning/artificial';
import {
  SPIKING_EXPERIMENT_ID,
  SPIKING_MODEL_ID,
  SPIKING_MODEL_VERSION,
  validateSpikingNetworkParameters,
  validateSpikingNetworkSettings,
} from '@/engine/networks/spiking/parameters';
import type {
  SpikingInputMode,
  SpikingNetworkParameters,
  SpikingNetworkRunSummary,
} from '@/engine/networks/spiking';
import {
  RATE_TIMING_EXPERIMENT_ID,
  RATE_TIMING_MODEL_ID,
  RATE_TIMING_MODEL_VERSION,
  validateRateTimingParameters,
  validateRateTimingSettings,
} from '@/engine/networks/rate-coding/parameters';
import type {
  RateTimingParameters,
  RateTimingRunSummary,
} from '@/engine/networks/rate-coding';
import {
  DDM_EXPERIMENT_ID,
  DDM_MODEL_ID,
  DDM_MODEL_VERSION,
  validateDdmParameters,
  validateDdmSettings,
} from '@/engine/cognition/ddm/parameters';
import type { DdmChoice, DdmParameters, DdmRunSummary } from '@/engine/cognition/ddm';
import {
  BASAL_GANGLIA_EXPERIMENT_ID,
  BASAL_GANGLIA_MODEL_ID,
  BASAL_GANGLIA_MODEL_VERSION,
  basalGangliaSteps,
  validateBasalGangliaParameters,
  validateBasalGangliaSettings,
} from '@/engine/networks/basal-ganglia/parameters';
import type {
  BasalGangliaParameters,
  BasalGangliaRunSummary,
} from '@/engine/networks/basal-ganglia';
import {
  NEUROCHEM_EXPERIMENT_ID,
  NEUROCHEM_MODEL_ID,
  NEUROCHEM_MODEL_VERSION,
  neurochemSteps,
  validateNeurochemParameters,
  validateNeurochemSettings,
} from '@/engine/synapses/neurochem/parameters';
import type { NeurochemParameters, NeurochemRunSummary } from '@/engine/synapses/neurochem';

/**
 * Multi-laboratory experiment history codecs.
 *
 * Every entry stores a frozen reproducibility record (compact summary only, no
 * sample arrays) plus display metadata. The record is the source of truth:
 * persistence code validates each record against its model's own validators
 * and summary sanitizer, checks randomness consistency, and drops entries that
 * fail instead of trusting them.
 *
 * Union entries carry top-level `modelId` and `laboratoryId` discriminants.
 * Legacy LIF entries that lack them are recognized from `record.modelId` and
 * rebuilt with the discriminants present.
 *
 * Caps: at most 12 entries per model and 36 in total.
 */

export const LIF_LABORATORY_ID = 'neurogenesis';
export const MEMORA_LABORATORY_ID = 'memora';
export const WAVES_LABORATORY_ID = 'waves';
export const NEUROSYNTH_LABORATORY_ID = 'neurosynth';
export const COGNITION_LABORATORY_ID = 'cognition';
export const NEUROPATH_LABORATORY_ID = 'neuropath';
export const NEUROCHEM_LABORATORY_ID = 'neurochem';

export const LIF_EXPERIMENT_ID = 'neurogenesis-n01-lif';

export const HISTORY_MODEL_IDS = [
  LIF_MODEL_ID,
  STDP_MODEL_ID,
  HOPFIELD_MODEL_ID,
  WAVES_MODEL_ID,
  ARTIFICIAL_MODEL_ID,
  SPIKING_MODEL_ID,
  RATE_TIMING_MODEL_ID,
  DDM_MODEL_ID,
  BASAL_GANGLIA_MODEL_ID,
  NEUROCHEM_MODEL_ID,
] as const;
export type HistoryModelId = (typeof HISTORY_MODEL_IDS)[number];
export type HistoryLaboratoryId =
  | 'neurogenesis'
  | 'memora'
  | 'waves'
  | 'neurosynth'
  | 'cognition'
  | 'neuropath'
  | 'neurochem';

export interface HistoryExecution {
  /** Wall-clock computation time measured in the browser, ms. */
  readonly computeTimeMs: number;
  /** Number of integration steps performed (0 for batch models). */
  readonly stepCount: number;
}

interface HistoryEntryBase {
  readonly id: string;
  readonly label: string;
  readonly recordedAt: string;
  readonly execution: HistoryExecution;
}

export interface LifHistoryEntry extends HistoryEntryBase {
  readonly modelId: typeof LIF_MODEL_ID;
  readonly laboratoryId: 'neurogenesis';
  readonly record: ReproducibilityRecord<LifParameters>;
  readonly summary: LifRunSummary;
}

export interface StdpHistoryEntry extends HistoryEntryBase {
  readonly modelId: typeof STDP_MODEL_ID;
  readonly laboratoryId: 'memora';
  readonly record: ReproducibilityRecord<StdpParameters>;
  readonly summary: StdpRunSummary;
}

export interface HopfieldHistoryEntry extends HistoryEntryBase {
  readonly modelId: typeof HOPFIELD_MODEL_ID;
  readonly laboratoryId: 'memora';
  readonly record: ReproducibilityRecord<HopfieldParameters>;
  readonly summary: HopfieldRunSummary;
}

export interface WavesHistoryEntry extends HistoryEntryBase {
  readonly modelId: typeof WAVES_MODEL_ID;
  readonly laboratoryId: 'waves';
  readonly record: ReproducibilityRecord<WavesParameters>;
  readonly summary: WavesRunSummary;
}

export interface ArtificialHistoryEntry extends HistoryEntryBase {
  readonly modelId: typeof ARTIFICIAL_MODEL_ID;
  readonly laboratoryId: 'neurosynth';
  readonly record: ReproducibilityRecord<ArtificialNetworkParameters>;
  readonly summary: ArtificialNetworkRunSummary;
}

export interface SpikingHistoryEntry extends HistoryEntryBase {
  readonly modelId: typeof SPIKING_MODEL_ID;
  readonly laboratoryId: 'neurosynth';
  readonly record: ReproducibilityRecord<SpikingNetworkParameters>;
  readonly summary: SpikingNetworkRunSummary;
}

export interface RateTimingHistoryEntry extends HistoryEntryBase {
  readonly modelId: typeof RATE_TIMING_MODEL_ID;
  readonly laboratoryId: 'neurosynth';
  readonly record: ReproducibilityRecord<RateTimingParameters>;
  readonly summary: RateTimingRunSummary;
}

export interface DdmHistoryEntry extends HistoryEntryBase {
  readonly modelId: typeof DDM_MODEL_ID;
  readonly laboratoryId: 'cognition';
  readonly record: ReproducibilityRecord<DdmParameters>;
  readonly summary: DdmRunSummary;
}

export interface BasalGangliaHistoryEntry extends HistoryEntryBase {
  readonly modelId: typeof BASAL_GANGLIA_MODEL_ID;
  readonly laboratoryId: 'neuropath';
  readonly record: ReproducibilityRecord<BasalGangliaParameters>;
  readonly summary: BasalGangliaRunSummary;
}

export interface NeurochemHistoryEntry extends HistoryEntryBase {
  readonly modelId: typeof NEUROCHEM_MODEL_ID;
  readonly laboratoryId: 'neurochem';
  readonly record: ReproducibilityRecord<NeurochemParameters>;
  readonly summary: NeurochemRunSummary;
}

export type ExperimentHistoryEntry =
  | LifHistoryEntry
  | StdpHistoryEntry
  | HopfieldHistoryEntry
  | WavesHistoryEntry
  | ArtificialHistoryEntry
  | SpikingHistoryEntry
  | RateTimingHistoryEntry
  | DdmHistoryEntry
  | BasalGangliaHistoryEntry
  | NeurochemHistoryEntry;

export type AddHistoryEntryInput =
  | {
      readonly record: ReproducibilityRecord<LifParameters>;
      readonly summary: LifRunSummary;
      readonly execution: HistoryExecution;
    }
  | {
      readonly record: ReproducibilityRecord<StdpParameters>;
      readonly summary: StdpRunSummary;
      readonly execution: HistoryExecution;
    }
  | {
      readonly record: ReproducibilityRecord<HopfieldParameters>;
      readonly summary: HopfieldRunSummary;
      readonly execution: HistoryExecution;
    }
  | {
      readonly record: ReproducibilityRecord<WavesParameters>;
      readonly summary: WavesRunSummary;
      readonly execution: HistoryExecution;
    }
  | {
      readonly record: ReproducibilityRecord<ArtificialNetworkParameters>;
      readonly summary: ArtificialNetworkRunSummary;
      readonly execution: HistoryExecution;
    }
  | {
      readonly record: ReproducibilityRecord<SpikingNetworkParameters>;
      readonly summary: SpikingNetworkRunSummary;
      readonly execution: HistoryExecution;
    }
  | {
      readonly record: ReproducibilityRecord<RateTimingParameters>;
      readonly summary: RateTimingRunSummary;
      readonly execution: HistoryExecution;
    }
  | {
      readonly record: ReproducibilityRecord<DdmParameters>;
      readonly summary: DdmRunSummary;
      readonly execution: HistoryExecution;
    }
  | {
      readonly record: ReproducibilityRecord<BasalGangliaParameters>;
      readonly summary: BasalGangliaRunSummary;
      readonly execution: HistoryExecution;
    }
  | {
      readonly record: ReproducibilityRecord<NeurochemParameters>;
      readonly summary: NeurochemRunSummary;
      readonly execution: HistoryExecution;
    };

export function isLifHistoryEntry(entry: ExperimentHistoryEntry): entry is LifHistoryEntry {
  return entry.modelId === LIF_MODEL_ID;
}

export function isStdpHistoryEntry(entry: ExperimentHistoryEntry): entry is StdpHistoryEntry {
  return entry.modelId === STDP_MODEL_ID;
}

export function isHopfieldHistoryEntry(entry: ExperimentHistoryEntry): entry is HopfieldHistoryEntry {
  return entry.modelId === HOPFIELD_MODEL_ID;
}

export function isWavesHistoryEntry(entry: ExperimentHistoryEntry): entry is WavesHistoryEntry {
  return entry.modelId === WAVES_MODEL_ID;
}

export function isArtificialHistoryEntry(entry: ExperimentHistoryEntry): entry is ArtificialHistoryEntry {
  return entry.modelId === ARTIFICIAL_MODEL_ID;
}

export function isSpikingHistoryEntry(entry: ExperimentHistoryEntry): entry is SpikingHistoryEntry {
  return entry.modelId === SPIKING_MODEL_ID;
}

export function isRateTimingHistoryEntry(entry: ExperimentHistoryEntry): entry is RateTimingHistoryEntry {
  return entry.modelId === RATE_TIMING_MODEL_ID;
}

export function isDdmHistoryEntry(entry: ExperimentHistoryEntry): entry is DdmHistoryEntry {
  return entry.modelId === DDM_MODEL_ID;
}

export function isBasalGangliaHistoryEntry(entry: ExperimentHistoryEntry): entry is BasalGangliaHistoryEntry {
  return entry.modelId === BASAL_GANGLIA_MODEL_ID;
}

export function isNeurochemHistoryEntry(entry: ExperimentHistoryEntry): entry is NeurochemHistoryEntry {
  return entry.modelId === NEUROCHEM_MODEL_ID;
}

/* ------------------------------------------------------------ guards/utils */

export function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isFiniteNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((item) => isFiniteNumber(item));
}

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function compactNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '0';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function signedNumber(value: number, digits = 2): string {
  const text = compactNumber(value, digits);
  return value > 0 ? `+${text}` : text;
}

/* -------------------------------------------------------------- LIF codec */

/** Human-readable LIF configuration label, for example "Step · 2 nA · 500 ms". */
export function buildLifRunLabel(entry: {
  readonly record: { readonly parameters: LifParameters; readonly settings: SimulationSettings };
}): string {
  const { parameters, settings } = entry.record;
  const protocol =
    parameters.inputProtocol === 'constant'
      ? 'Constant'
      : parameters.inputProtocol === 'step'
        ? 'Step'
        : 'Pulse';
  return `${protocol} · ${compactNumber(parameters.currentAmplitude)} nA · ${compactNumber(settings.duration)} ms`;
}

function sanitizeLifSummary(value: unknown): LifRunSummary | null {
  if (!isRecordObject(value)) return null;
  const {
    spikeCount,
    firingRateHz,
    meanInterspikeIntervalMs,
    interspikeIntervalsMs,
    spikeTimesMs,
    finalVoltageMv,
    sampleCount,
    randomness,
  } = value;
  if (!Number.isInteger(spikeCount) || (spikeCount as number) < 0) return null;
  if (!isFiniteNumber(firingRateHz) || firingRateHz < 0) return null;
  if (
    !(
      meanInterspikeIntervalMs === null ||
      (isFiniteNumber(meanInterspikeIntervalMs) && meanInterspikeIntervalMs >= 0)
    )
  ) {
    return null;
  }
  if (!isFiniteNumberArray(interspikeIntervalsMs) || !isFiniteNumberArray(spikeTimesMs)) return null;
  if (!isFiniteNumber(finalVoltageMv)) return null;
  if (!Number.isInteger(sampleCount) || (sampleCount as number) < 1) return null;
  if (randomness !== 'none') return null;
  return {
    spikeCount: spikeCount as number,
    firingRateHz,
    meanInterspikeIntervalMs: meanInterspikeIntervalMs as number | null,
    interspikeIntervalsMs: [...interspikeIntervalsMs],
    spikeTimesMs: [...spikeTimesMs],
    finalVoltageMv,
    sampleCount: sampleCount as number,
    randomness: 'none',
  };
}

function sanitizeLifParameters(value: unknown): LifParameters | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as LifParameters;
  if (!validateLifParameters(candidate).valid) return null;
  return { ...candidate };
}

function sanitizeLifSettings(value: unknown): SimulationSettings | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as SimulationSettings;
  if (!validateLifSettings(candidate).valid) return null;
  return { ...candidate };
}

function parseLifRecord(
  value: unknown,
  env: RecordEnvelope,
): { readonly record: ReproducibilityRecord<LifParameters>; readonly summary: LifRunSummary } | null {
  const raw = value as Record<string, unknown>;
  const summary = sanitizeLifSummary(env.output);
  if (!summary) return null;
  if (!randomnessAgrees(env.randomness, summary.randomness)) return null;
  const parameters = sanitizeLifParameters(raw.parameters);
  const settings = sanitizeLifSettings(raw.settings);
  if (!parameters || !settings) return null;
  if (!isRecordObject(raw.initialConditions)) return null;
  const initialVoltage = raw.initialConditions.voltage;
  if (!isFiniteNumber(initialVoltage) || initialVoltage >= parameters.threshold) return null;
  const initialConditions: Record<string, SimulationParameterValue> = { voltage: initialVoltage };
  return {
    record: buildRecord(env, parameters, initialConditions, settings, summary),
    summary,
  };
}

/* ------------------------------------------------------------- STDP codec */

const STDP_CLASSIFICATIONS: readonly StdpClassification[] = ['potentiation', 'depression', 'none'];

function sanitizeStdpSummary(value: unknown): StdpRunSummary | null {
  if (!isRecordObject(value)) return null;
  const {
    deltaTMs,
    classification,
    pairDeltaWeight,
    pairWeightBefore,
    pairWeightAfter,
    pairClipped,
    pairCount,
    potentiationPairs,
    depressionPairs,
    zeroPairs,
    clippedPairs,
    protocolWeightBefore,
    protocolWeightAfter,
    protocolWeightChange,
    randomness,
  } = value;
  if (!isFiniteNumber(deltaTMs)) return null;
  if (!STDP_CLASSIFICATIONS.includes(classification as StdpClassification)) return null;
  if (!isFiniteNumber(pairDeltaWeight)) return null;
  if (!isFiniteNumber(pairWeightBefore) || !isFiniteNumber(pairWeightAfter)) return null;
  if (typeof pairClipped !== 'boolean') return null;
  if (!isIntegerInRange(pairCount, 0, 64)) return null;
  if (
    !isIntegerInRange(potentiationPairs, 0, pairCount) ||
    !isIntegerInRange(depressionPairs, 0, pairCount) ||
    !isIntegerInRange(zeroPairs, 0, pairCount) ||
    !isIntegerInRange(clippedPairs, 0, pairCount)
  ) {
    return null;
  }
  if (potentiationPairs + depressionPairs + zeroPairs !== pairCount) return null;
  if (
    !isFiniteNumber(protocolWeightBefore) ||
    !isFiniteNumber(protocolWeightAfter) ||
    !isFiniteNumber(protocolWeightChange)
  ) {
    return null;
  }
  if (Math.abs(protocolWeightChange - (protocolWeightAfter - protocolWeightBefore)) > 1e-9) return null;
  if (randomness !== 'none') return null;
  const expectedClass = deltaTMs > 0 ? 'potentiation' : deltaTMs < 0 ? 'depression' : 'none';
  if (classification !== expectedClass) return null;
  if (pairWeightBefore !== protocolWeightBefore) return null;
  return {
    deltaTMs,
    classification: classification as StdpClassification,
    pairDeltaWeight,
    pairWeightBefore,
    pairWeightAfter,
    pairClipped,
    pairCount,
    potentiationPairs,
    depressionPairs,
    zeroPairs,
    clippedPairs,
    protocolWeightBefore,
    protocolWeightAfter,
    protocolWeightChange,
    randomness: 'none',
  };
}

function sanitizeStdpParameters(value: unknown): StdpParameters | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as StdpParameters;
  if (!validateStdpParameters(candidate).valid) return null;
  return {
    ...candidate,
    preTrainMs: [...candidate.preTrainMs],
    postTrainMs: [...candidate.postTrainMs],
  };
}

function sanitizeStdpSettings(value: unknown): SimulationSettings | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as SimulationSettings;
  if (!validateStdpSettings(candidate).valid) return null;
  return { ...candidate };
}

function parseStdpRecord(
  value: unknown,
  env: RecordEnvelope,
): { readonly record: ReproducibilityRecord<StdpParameters>; readonly summary: StdpRunSummary } | null {
  const raw = value as Record<string, unknown>;
  const summary = sanitizeStdpSummary(env.output);
  if (!summary) return null;
  if (!randomnessAgrees(env.randomness, summary.randomness)) return null;
  const parameters = sanitizeStdpParameters(raw.parameters);
  const settings = sanitizeStdpSettings(raw.settings);
  if (!parameters || !settings) return null;
  if (!isRecordObject(raw.initialConditions)) return null;
  const initialWeight = raw.initialConditions.initialWeight;
  if (!isFiniteNumber(initialWeight)) return null;
  if (initialWeight !== parameters.initialWeight) return null;
  if (summary.protocolWeightBefore !== parameters.initialWeight) return null;
  if (Math.abs(summary.deltaTMs - (parameters.postSpikeMs - parameters.preSpikeMs)) > 1e-9) return null;
  if (
    summary.protocolWeightAfter < parameters.minWeight - 1e-12 ||
    summary.protocolWeightAfter > parameters.maxWeight + 1e-12
  ) {
    return null;
  }
  if (summary.pairCount !== parameters.preTrainMs.length * parameters.postTrainMs.length) return null;
  const initialConditions: Record<string, SimulationParameterValue> = { initialWeight };
  return {
    record: buildRecord(env, parameters, initialConditions, settings, summary),
    summary,
  };
}

function buildStdpLabel(record: { readonly parameters: StdpParameters }, summary: StdpRunSummary): string {
  void record;
  return `Single pair Δt ${signedNumber(summary.deltaTMs)} ms · w ${compactNumber(summary.pairWeightBefore)} → ${compactNumber(summary.pairWeightAfter)}`;
}

/* --------------------------------------------------------- Hopfield codec */

const HOPFIELD_INIT_MODES: readonly HopfieldInitMode[] = ['cue', 'inverted'];
const HOPFIELD_UPDATE_MODES: readonly HopfieldUpdateMode[] = ['asynchronous', 'synchronous'];

function sanitizeHopfieldSummary(value: unknown): HopfieldRunSummary | null {
  if (!isRecordObject(value)) return null;
  const {
    gridSize,
    neuronCount,
    patternCount,
    targetIndex,
    noiseProbability,
    seedUsed,
    randomness,
    initMode,
    updateMode,
    iterationLimit,
    cueBitErrors,
    bitErrorsAfter,
    retrievalAccuracy,
    iterations,
    converged,
    exactRecall,
    energyFinal,
  } = value;
  if (!isIntegerInRange(gridSize, 4, 12) || gridSize % 2 !== 0) return null;
  const n = gridSize * gridSize;
  if (neuronCount !== n) return null;
  if (!isIntegerInRange(patternCount, 1, 6)) return null;
  if (!isIntegerInRange(targetIndex, 0, patternCount - 1)) return null;
  if (!isFiniteNumber(noiseProbability) || noiseProbability < 0 || noiseProbability > 0.5) return null;
  if (!(seedUsed === null || isIntegerInRange(seedUsed, 0, HOPFIELD_MAX_SEED))) return null;
  if (noiseProbability === 0) {
    if (randomness !== 'none' || seedUsed !== null) return null;
  } else if (randomness !== 'seeded' || seedUsed === null) {
    return null;
  }
  if (!HOPFIELD_INIT_MODES.includes(initMode as HopfieldInitMode)) return null;
  if (!HOPFIELD_UPDATE_MODES.includes(updateMode as HopfieldUpdateMode)) return null;
  if (!isIntegerInRange(iterationLimit, 1, HOPFIELD_MAX_ITERATIONS)) return null;
  if (!isIntegerInRange(cueBitErrors, 0, n) || !isIntegerInRange(bitErrorsAfter, 0, n)) return null;
  if (
    !isFiniteNumber(retrievalAccuracy) ||
    Math.abs(retrievalAccuracy - (1 - bitErrorsAfter / n)) > 1e-9
  ) {
    return null;
  }
  if (!isIntegerInRange(iterations, 0, iterationLimit)) return null;
  if (typeof converged !== 'boolean' || typeof exactRecall !== 'boolean') return null;
  if (exactRecall !== (bitErrorsAfter === 0)) return null;
  if (!isFiniteNumber(energyFinal)) return null;
  return {
    gridSize,
    neuronCount: neuronCount as number,
    patternCount: patternCount as number,
    targetIndex,
    noiseProbability,
    seedUsed: seedUsed as number | null,
    randomness: randomness as 'none' | 'seeded',
    initMode: initMode as HopfieldInitMode,
    updateMode: updateMode as HopfieldUpdateMode,
    iterationLimit,
    cueBitErrors,
    bitErrorsAfter,
    retrievalAccuracy,
    iterations,
    converged,
    exactRecall,
    energyFinal,
  };
}

function sanitizeHopfieldParameters(value: unknown): HopfieldParameters | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as HopfieldParameters;
  if (!validateHopfieldParameters(candidate).valid) return null;
  return { ...candidate };
}

function sanitizeHopfieldSettings(value: unknown): SimulationSettings | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as SimulationSettings;
  if (!validateHopfieldSettings(candidate).valid) return null;
  return { ...candidate };
}

function parseHopfieldRecord(
  value: unknown,
  env: RecordEnvelope,
): { readonly record: ReproducibilityRecord<HopfieldParameters>; readonly summary: HopfieldRunSummary } | null {
  const raw = value as Record<string, unknown>;
  const summary = sanitizeHopfieldSummary(env.output);
  if (!summary) return null;
  if (!randomnessAgrees(env.randomness, summary.randomness)) return null;
  const parameters = sanitizeHopfieldParameters(raw.parameters);
  const settings = sanitizeHopfieldSettings(raw.settings);
  if (!parameters || !settings) return null;
  if (!isRecordObject(raw.initialConditions)) return null;
  const initPattern = raw.initialConditions.initPattern;
  if (initPattern !== parameters.initMode) return null;
  if (summary.initMode !== parameters.initMode || summary.updateMode !== parameters.updateMode) return null;
  if (summary.gridSize !== parameters.gridSize) return null;
  if (summary.targetIndex !== parameters.targetIndex) return null;
  if (summary.noiseProbability !== parameters.noiseProbability) return null;
  if (settings.duration !== summary.iterationLimit) return null;
  if (summary.randomness === 'seeded' && summary.seedUsed !== parameters.seed) return null;
  const initialConditions: Record<string, SimulationParameterValue> = { initPattern: parameters.initMode };
  return {
    record: buildRecord(env, parameters, initialConditions, settings, summary),
    summary,
  };
}

function buildHopfieldLabel(summary: HopfieldRunSummary): string {
  const patternNoun = summary.patternCount === 1 ? 'pattern' : 'patterns';
  return `${summary.gridSize}×${summary.gridSize} grid · ${summary.patternCount} ${patternNoun} · ${compactNumber(summary.noiseProbability * 100, 0)}% flips`;
}

/* ------------------------------------------------------------ WAVES codec */

const NEURAL_BAND_IDS: readonly NeuralBandId[] = ['delta', 'theta', 'alpha', 'beta', 'gamma'];

function sanitizeWavesSummary(value: unknown): WavesRunSummary | null {
  if (!isRecordObject(value)) return null;
  const {
    sampleRateHz,
    durationS,
    sampleCount,
    frequencyResolutionHz,
    nyquistHz,
    windowFunction,
    filtered,
    filterMode,
    noiseLevelMv,
    seedUsed,
    randomness,
    peakFrequencyHz,
    peakAmplitudeMv,
    peakCount,
    rmsMv,
    peakToPeakMv,
    meanMv,
    bandPowerMv2,
    bandRelativePower,
    spectrogramFrames,
  } = value;
  if (!(WAVES_SAMPLE_RATES_HZ as readonly number[]).includes(sampleRateHz as number)) return null;
  if (!(WAVES_DURATIONS_S as readonly number[]).includes(durationS as number)) return null;
  const fs = sampleRateHz as number;
  const duration = durationS as number;
  const expectedSamples = fs * duration;
  if (sampleCount !== expectedSamples) return null;
  if (!isFiniteNumber(frequencyResolutionHz) || Math.abs(frequencyResolutionHz - fs / expectedSamples) > 1e-9) {
    return null;
  }
  if (nyquistHz !== fs / 2) return null;
  if (!(WAVES_WINDOW_OPTIONS as readonly string[]).includes(windowFunction as string)) return null;
  if (typeof filtered !== 'boolean') return null;
  if (!(WAVES_FILTER_MODES as readonly string[]).includes(filterMode as string)) return null;
  if (filtered !== (filterMode !== 'none')) return null;
  if (!isFiniteNumber(noiseLevelMv) || noiseLevelMv < 0 || noiseLevelMv > WAVES_MAX_NOISE_MV) return null;
  if (!(seedUsed === null || isIntegerInRange(seedUsed, 0, WAVES_MAX_SEED))) return null;
  if (noiseLevelMv === 0) {
    if (randomness !== 'none' || seedUsed !== null) return null;
  } else if (randomness !== 'seeded' || seedUsed === null) {
    return null;
  }
  if (!isFiniteNumber(peakFrequencyHz) || peakFrequencyHz < 0 || peakFrequencyHz > fs / 2 + 1e-9) return null;
  if (!isFiniteNumber(peakAmplitudeMv) || peakAmplitudeMv < 0) return null;
  if (!isIntegerInRange(peakCount, 0, 6)) return null;
  if (!isFiniteNumber(rmsMv) || rmsMv < 0) return null;
  if (!isFiniteNumber(peakToPeakMv) || peakToPeakMv < 0) return null;
  if (!isFiniteNumber(meanMv)) return null;
  if (!isFiniteNumberArray(bandPowerMv2) || bandPowerMv2.length !== 5) return null;
  if (bandPowerMv2.some((power) => power < 0)) return null;
  if (!isFiniteNumberArray(bandRelativePower) || bandRelativePower.length !== 5) return null;
  if (bandRelativePower.some((share) => share < 0 || share > 1 + 1e-9)) return null;
  if (!isIntegerInRange(spectrogramFrames, 0, 100000)) return null;
  return {
    sampleRateHz: fs,
    durationS: duration,
    sampleCount: expectedSamples,
    frequencyResolutionHz,
    nyquistHz: fs / 2,
    windowFunction: windowFunction as WavesWindowFunction,
    filtered,
    filterMode: filterMode as WavesFilterMode,
    noiseLevelMv,
    seedUsed: seedUsed as number | null,
    randomness: randomness as 'none' | 'seeded',
    peakFrequencyHz,
    peakAmplitudeMv,
    peakCount: peakCount as number,
    rmsMv,
    peakToPeakMv,
    meanMv,
    bandPowerMv2: [...bandPowerMv2],
    bandRelativePower: [...bandRelativePower],
    spectrogramFrames,
  };
}

function sanitizeWavesParameters(value: unknown): WavesParameters | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as WavesParameters;
  if (!validateWavesParameters(candidate).valid) return null;
  return {
    ...candidate,
    frequenciesHz: [...candidate.frequenciesHz],
    amplitudesMv: [...candidate.amplitudesMv],
    phasesRad: [...candidate.phasesRad],
  };
}

function sanitizeWavesSettings(value: unknown, parameters: WavesParameters): SimulationSettings | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as SimulationSettings;
  if (!validateWavesSettings(parameters, candidate).valid) return null;
  return { ...candidate };
}

function parseWavesRecord(
  value: unknown,
  env: RecordEnvelope,
): { readonly record: ReproducibilityRecord<WavesParameters>; readonly summary: WavesRunSummary } | null {
  const raw = value as Record<string, unknown>;
  const summary = sanitizeWavesSummary(env.output);
  if (!summary) return null;
  if (!randomnessAgrees(env.randomness, summary.randomness)) return null;
  const parameters = sanitizeWavesParameters(raw.parameters);
  if (!parameters) return null;
  const settings = sanitizeWavesSettings(raw.settings, parameters);
  if (!settings) return null;
  if (!isRecordObject(raw.initialConditions)) return null;
  const startTimeS = raw.initialConditions.startTimeS;
  if (startTimeS !== 0) return null;
  if (summary.sampleRateHz !== parameters.sampleRateHz) return null;
  if (summary.durationS !== parameters.durationS) return null;
  if (summary.windowFunction !== parameters.windowFunction) return null;
  if (summary.filterMode !== parameters.filterMode) return null;
  if (summary.noiseLevelMv !== parameters.noiseLevelMv) return null;
  if (summary.randomness === 'seeded' && summary.seedUsed !== parameters.seed) return null;
  const initialConditions: Record<string, SimulationParameterValue> = { startTimeS: 0 };
  return {
    record: buildRecord(env, parameters, initialConditions, settings, summary),
    summary,
  };
}

const WINDOW_LABELS: Record<WavesWindowFunction, string> = {
  hann: 'Hann',
  hamming: 'Hamming',
  rectangular: 'rectangular',
};

function buildWavesLabel(
  record: { readonly parameters: WavesParameters; readonly settings: SimulationSettings },
  summary: WavesRunSummary,
): string {
  const base = `${compactNumber(summary.sampleRateHz)} Hz · ${compactNumber(summary.durationS)} s · ${WINDOW_LABELS[summary.windowFunction]} window`;
  if (summary.filterMode === 'none') return base;
  const low = compactNumber(record.parameters.filterLowHz, 2);
  const high = compactNumber(record.parameters.filterHighHz, 2);
  return `${base} · ${summary.filterMode === 'bandpass' ? 'band-pass' : 'band-stop'} ${low}–${high} Hz`;
}

/* -------------------------------------------------- NEUROSYNTH AI codec */

const ARTIFICIAL_ACTIVATION_VALUES: readonly ArtificialActivation[] = ['sigmoid', 'tanh'];
const ARTIFICIAL_DATASET_VALUES: readonly ArtificialDataset[] = ['xor', 'two-cluster'];
const SPIKING_MODE_VALUES: readonly SpikingInputMode[] = ['regular', 'poisson'];
const DDM_CHOICE_VALUES: readonly DdmChoice[] = ['upper', 'lower', 'timeout'];
const RATE_TIMING_SPIKE_SET = 'constructed-regular-bursty-8';

function isFiniteNumberOrNull(value: unknown): value is number | null {
  return value === null || isFiniteNumber(value);
}

function sanitizeArtificialSummary(value: unknown): ArtificialNetworkRunSummary | null {
  if (!isRecordObject(value)) return null;
  const {
    inputDim,
    hiddenDim,
    outputDim,
    activation,
    dataset,
    learningRate,
    epochs,
    initSeed,
    seedUsed,
    randomness,
    parameterCount,
    sampleCount,
    initialLoss,
    finalLoss,
    accuracy,
    predictions,
    errors,
    decisions,
  } = value;
  if (!isIntegerInRange(inputDim, 1, 4) || !isIntegerInRange(hiddenDim, 1, 8) || !isIntegerInRange(outputDim, 1, 4)) {
    return null;
  }
  if (!ARTIFICIAL_ACTIVATION_VALUES.includes(activation as ArtificialActivation)) return null;
  if (!ARTIFICIAL_DATASET_VALUES.includes(dataset as ArtificialDataset)) return null;
  if (dataset === 'xor' && (inputDim !== 2 || outputDim !== 1)) return null;
  if (!isFiniteNumber(learningRate) || learningRate < 0.001 || learningRate > 1) return null;
  if (!isIntegerInRange(epochs, 1, 2000)) return null;
  if (!isIntegerInRange(initSeed, 0, 4294967295)) return null;
  if (seedUsed !== initSeed || randomness !== 'seeded') return null;
  const expectedParameterCount = inputDim * hiddenDim + hiddenDim + hiddenDim * outputDim + outputDim;
  if (parameterCount !== expectedParameterCount) return null;
  if (sampleCount !== 4) return null;
  if (!isFiniteNumber(initialLoss) || initialLoss < 0 || initialLoss > 1e9) return null;
  if (!isFiniteNumber(finalLoss) || finalLoss < 0 || finalLoss > 1e9) return null;
  if (!Array.isArray(predictions) || predictions.length !== 4) return null;
  if (!isFiniteNumberArray(errors) || errors.length !== 4 || errors.some((item) => item < 0)) return null;
  if (!Array.isArray(decisions) || decisions.length !== 4 || decisions.some((item) => typeof item !== 'boolean')) {
    return null;
  }
  const normalizedPredictions: { output: number[]; prediction: number }[] = [];
  const maxPrediction = outputDim === 1 ? 2 : outputDim;
  for (const item of predictions) {
    if (!isRecordObject(item)) return null;
    if (!isFiniteNumberArray(item.output) || item.output.length !== outputDim) return null;
    if (!isIntegerInRange(item.prediction, 0, maxPrediction - 1)) return null;
    normalizedPredictions.push({ output: [...item.output], prediction: item.prediction });
  }
  const correctCount = decisions.filter((item) => item === true).length;
  if (!isFiniteNumber(accuracy) || Math.abs(accuracy - correctCount / 4) > 1e-9) return null;
  return {
    inputDim,
    hiddenDim,
    outputDim,
    activation: activation as ArtificialActivation,
    dataset: dataset as ArtificialDataset,
    learningRate,
    epochs,
    initSeed,
    seedUsed,
    randomness: 'seeded',
    parameterCount: expectedParameterCount,
    sampleCount: 4,
    initialLoss,
    finalLoss,
    accuracy,
    predictions: normalizedPredictions,
    errors: [...errors],
    decisions: [...decisions] as boolean[],
  };
}

function sanitizeArtificialParameters(value: unknown): ArtificialNetworkParameters | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as ArtificialNetworkParameters;
  if (!validateArtificialParameters(candidate).valid) return null;
  return { ...candidate };
}

function sanitizeArtificialSettings(
  value: unknown,
  parameters: ArtificialNetworkParameters,
): SimulationSettings | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as SimulationSettings;
  if (!validateArtificialSettings(parameters, candidate).valid) return null;
  return { ...candidate };
}

function parseArtificialRecord(
  value: unknown,
  env: RecordEnvelope,
): { readonly record: ReproducibilityRecord<ArtificialNetworkParameters>; readonly summary: ArtificialNetworkRunSummary } | null {
  const raw = value as Record<string, unknown>;
  const summary = sanitizeArtificialSummary(env.output);
  if (!summary) return null;
  if (!randomnessAgrees(env.randomness, summary.randomness)) return null;
  const parameters = sanitizeArtificialParameters(raw.parameters);
  if (!parameters) return null;
  const settings = sanitizeArtificialSettings(raw.settings, parameters);
  if (!settings) return null;
  if (!isRecordObject(raw.initialConditions)) return null;
  if (raw.initialConditions.initialization !== 'xavier-uniform') return null;
  if (raw.initialConditions.initSeed !== parameters.initSeed) return null;
  if (env.seed !== parameters.initSeed) return null;
  if (summary.seedUsed !== parameters.initSeed || summary.initSeed !== parameters.initSeed) return null;
  if (
    summary.inputDim !== parameters.inputDim ||
    summary.hiddenDim !== parameters.hiddenDim ||
    summary.outputDim !== parameters.outputDim ||
    summary.activation !== parameters.activation ||
    summary.dataset !== parameters.dataset ||
    summary.learningRate !== parameters.learningRate ||
    summary.epochs !== parameters.epochs
  ) {
    return null;
  }
  const initialConditions: Record<string, SimulationParameterValue> = {
    initialization: 'xavier-uniform',
    initSeed: parameters.initSeed,
  };
  return { record: buildRecord(env, parameters, initialConditions, settings, summary), summary };
}

function buildArtificialLabel(summary: ArtificialNetworkRunSummary): string {
  const datasetLabel = summary.dataset === 'xor' ? 'XOR' : 'two clusters';
  return `${summary.inputDim}→${summary.hiddenDim}→${summary.outputDim} · ${summary.activation} · ${datasetLabel} · loss ${compactNumber(summary.initialLoss, 3)} → ${compactNumber(summary.finalLoss, 4)}`;
}

/* ----------------------------------------------- NEUROSYNTH spiking codec */

function sanitizeSpikingSummary(value: unknown): SpikingNetworkRunSummary | null {
  if (!isRecordObject(value)) return null;
  const {
    inputMode,
    ratesHz,
    weightsNa,
    seedUsed,
    randomness,
    dtMs,
    durationMs,
    tauSynMs,
    inputSpikeCounts,
    outputSpikeCounts,
    outputRatesHz,
    firstOutputSpikeMs,
  } = value;
  if (!SPIKING_MODE_VALUES.includes(inputMode as SpikingInputMode)) return null;
  if (!isFiniteNumberArray(ratesHz) || ratesHz.length !== 3 || ratesHz.some((rate) => rate < 5 || rate > 200)) {
    return null;
  }
  if (!isFiniteNumberArray(weightsNa) || weightsNa.length !== 6 || weightsNa.some((weight) => weight < -10 || weight > 10)) {
    return null;
  }
  if (inputMode === 'regular') {
    if (randomness !== 'none' || seedUsed !== null) return null;
  } else if (randomness !== 'seeded' || !isIntegerInRange(seedUsed, 0, 4294967295)) {
    return null;
  }
  if (!isFiniteNumber(dtMs) || dtMs < 0.25 || dtMs > 2) return null;
  if (!isFiniteNumber(durationMs) || durationMs < 20 || durationMs > 1000) return null;
  const steps = Math.round(durationMs / dtMs);
  if (Math.abs(steps - durationMs / dtMs) > 1e-9 || steps > 4000) return null;
  if (tauSynMs !== 10) return null;
  if (!isFiniteNumberArray(inputSpikeCounts) || inputSpikeCounts.length !== 3) return null;
  if (inputSpikeCounts.some((count) => !Number.isInteger(count) || count < 0 || count > 200000)) return null;
  if (!isFiniteNumberArray(outputSpikeCounts) || outputSpikeCounts.length !== 2) return null;
  if (outputSpikeCounts.some((count) => !Number.isInteger(count) || count < 0 || count > 100000)) return null;
  if (!isFiniteNumberArray(outputRatesHz) || outputRatesHz.length !== 2) return null;
  for (let index = 0; index < 2; index += 1) {
    const expectedRate = (outputSpikeCounts[index] as number) / (durationMs / 1000);
    if (Math.abs((outputRatesHz[index] as number) - expectedRate) > 1e-9) return null;
  }
  if (!Array.isArray(firstOutputSpikeMs) || firstOutputSpikeMs.length !== 2) return null;
  for (let index = 0; index < 2; index += 1) {
    const firstSpike = firstOutputSpikeMs[index];
    const count = outputSpikeCounts[index] as number;
    if (count === 0) {
      if (firstSpike !== null) return null;
    } else if (!isFiniteNumber(firstSpike) || firstSpike <= 0 || firstSpike > durationMs + 1e-9) {
      return null;
    }
  }
  return {
    inputMode: inputMode as SpikingInputMode,
    ratesHz: [...ratesHz],
    weightsNa: [...weightsNa],
    seedUsed: seedUsed as number | null,
    randomness: randomness as 'none' | 'seeded',
    dtMs,
    durationMs,
    tauSynMs: 10,
    inputSpikeCounts: [...inputSpikeCounts],
    outputSpikeCounts: [...outputSpikeCounts],
    outputRatesHz: [...outputRatesHz],
    firstOutputSpikeMs: [...firstOutputSpikeMs] as (number | null)[],
  };
}

function sanitizeSpikingParameters(value: unknown): SpikingNetworkParameters | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as SpikingNetworkParameters;
  if (!validateSpikingNetworkParameters(candidate).valid) return null;
  return { ...candidate };
}

function sanitizeSpikingSettings(value: unknown): SimulationSettings | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as SimulationSettings;
  if (!validateSpikingNetworkSettings(candidate).valid) return null;
  return { ...candidate };
}

function parseSpikingRecord(
  value: unknown,
  env: RecordEnvelope,
): { readonly record: ReproducibilityRecord<SpikingNetworkParameters>; readonly summary: SpikingNetworkRunSummary } | null {
  const raw = value as Record<string, unknown>;
  const summary = sanitizeSpikingSummary(env.output);
  if (!summary) return null;
  if (!randomnessAgrees(env.randomness, summary.randomness)) return null;
  const parameters = sanitizeSpikingParameters(raw.parameters);
  if (!parameters) return null;
  const settings = sanitizeSpikingSettings(raw.settings);
  if (!settings) return null;
  if (!isRecordObject(raw.initialConditions)) return null;
  if (raw.initialConditions.inputMode !== parameters.inputMode) return null;
  const seeded = parameters.inputMode === 'poisson';
  if (env.seed !== (seeded ? parameters.seed : 0)) return null;
  if (summary.seedUsed !== (seeded ? parameters.seed : null)) return null;
  if (summary.inputMode !== parameters.inputMode) return null;
  if (summary.dtMs !== settings.dt || summary.durationMs !== settings.duration) return null;
  const expectedRates = [parameters.rate1Hz, parameters.rate2Hz, parameters.rate3Hz];
  if (expectedRates.some((rate, index) => summary.ratesHz[index] !== rate)) return null;
  const expectedWeights = [parameters.w11, parameters.w21, parameters.w31, parameters.w12, parameters.w22, parameters.w32];
  if (expectedWeights.some((weight, index) => summary.weightsNa[index] !== weight)) return null;
  const initialConditions: Record<string, SimulationParameterValue> = { inputMode: parameters.inputMode };
  return { record: buildRecord(env, parameters, initialConditions, settings, summary), summary };
}

function buildSpikingLabel(summary: SpikingNetworkRunSummary): string {
  const modeLabel = summary.inputMode === 'regular' ? 'Regular' : 'Poisson';
  return `${modeLabel} input · ${compactNumber(summary.ratesHz[0] ?? 0, 1)}/${compactNumber(summary.ratesHz[1] ?? 0, 1)}/${compactNumber(summary.ratesHz[2] ?? 0, 1)} Hz · ${compactNumber(summary.durationMs, 0)} ms · output spikes ${summary.outputSpikeCounts[0] ?? 0} / ${summary.outputSpikeCounts[1] ?? 0}`;
}

/* -------------------------------------------- NEUROSYNTH rate-timing codec */

function sanitizeRateTimingSummary(value: unknown): RateTimingRunSummary | null {
  if (!isRecordObject(value)) return null;
  const {
    windowStartMs,
    windowDurationMs,
    windowEndMs,
    regularCountInWindow,
    burstyCountInWindow,
    regularRateHz: regularRate,
    burstyRateHz: burstyRate,
    regularTotalCount,
    burstyTotalCount,
    regularWholeRateHz,
    burstyWholeRateHz,
    equalCountInWindow,
    equalRateInWindow,
    randomness,
  } = value;
  if (!isFiniteNumber(windowStartMs) || windowStartMs < 0 || windowStartMs > 390) return null;
  if (!isFiniteNumber(windowDurationMs) || windowDurationMs < 10 || windowDurationMs > 400) return null;
  if (!isFiniteNumber(windowEndMs) || Math.abs(windowEndMs - (windowStartMs + windowDurationMs)) > 1e-9) return null;
  if (windowEndMs > 400 + 1e-9) return null;
  if (!isIntegerInRange(regularCountInWindow, 0, 8) || !isIntegerInRange(burstyCountInWindow, 0, 8)) return null;
  if (!isFiniteNumber(regularRate) || !isFiniteNumber(burstyRate)) return null;
  if (Math.abs(regularRate - regularCountInWindow / (windowDurationMs / 1000)) > 1e-9) return null;
  if (Math.abs(burstyRate - burstyCountInWindow / (windowDurationMs / 1000)) > 1e-9) return null;
  if (regularTotalCount !== 8 || burstyTotalCount !== 8) return null;
  if (!isFiniteNumber(regularWholeRateHz) || !isFiniteNumber(burstyWholeRateHz)) return null;
  if (Math.abs(regularWholeRateHz - 20) > 1e-9 || Math.abs(burstyWholeRateHz - 20) > 1e-9) return null;
  if (typeof equalCountInWindow !== 'boolean' || typeof equalRateInWindow !== 'boolean') return null;
  if (equalCountInWindow !== (regularCountInWindow === burstyCountInWindow)) return null;
  if (equalRateInWindow !== (Math.abs(regularRate - burstyRate) < 1e-9)) return null;
  if (randomness !== 'none') return null;
  return {
    windowStartMs,
    windowDurationMs,
    windowEndMs,
    regularCountInWindow,
    burstyCountInWindow,
    regularRateHz: regularRate,
    burstyRateHz: burstyRate,
    regularTotalCount: 8,
    burstyTotalCount: 8,
    regularWholeRateHz,
    burstyWholeRateHz,
    equalCountInWindow,
    equalRateInWindow,
    randomness: 'none',
  };
}

function sanitizeRateTimingParameters(value: unknown): RateTimingParameters | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as RateTimingParameters;
  if (!validateRateTimingParameters(candidate).valid) return null;
  return { windowStartMs: candidate.windowStartMs, windowDurationMs: candidate.windowDurationMs };
}

function sanitizeRateTimingSettings(value: unknown): SimulationSettings | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as SimulationSettings;
  if (!validateRateTimingSettings(candidate).valid) return null;
  return { ...candidate };
}

function parseRateTimingRecord(
  value: unknown,
  env: RecordEnvelope,
): { readonly record: ReproducibilityRecord<RateTimingParameters>; readonly summary: RateTimingRunSummary } | null {
  const raw = value as Record<string, unknown>;
  const summary = sanitizeRateTimingSummary(env.output);
  if (!summary) return null;
  if (!randomnessAgrees(env.randomness, summary.randomness)) return null;
  const parameters = sanitizeRateTimingParameters(raw.parameters);
  if (!parameters) return null;
  const settings = sanitizeRateTimingSettings(raw.settings);
  if (!settings) return null;
  if (env.seed !== 0) return null;
  if (summary.windowStartMs !== parameters.windowStartMs || summary.windowDurationMs !== parameters.windowDurationMs) {
    return null;
  }
  if (!isRecordObject(raw.initialConditions)) return null;
  if (raw.initialConditions.spikeSet !== RATE_TIMING_SPIKE_SET) return null;
  const initialConditions: Record<string, SimulationParameterValue> = { spikeSet: RATE_TIMING_SPIKE_SET };
  return { record: buildRecord(env, parameters, initialConditions, settings, summary), summary };
}

function buildRateTimingLabel(summary: RateTimingRunSummary): string {
  return `Window ${compactNumber(summary.windowStartMs, 1)}–${compactNumber(summary.windowEndMs, 1)} ms · r ${compactNumber(summary.regularRateHz, 2)} vs ${compactNumber(summary.burstyRateHz, 2)} Hz`;
}

/* ----------------------------------------------------- COGNITION DDM codec */

function sanitizeDdmSummary(value: unknown): DdmRunSummary | null {
  if (!isRecordObject(value)) return null;
  const {
    trialCount,
    driftRate,
    noiseSigma,
    boundarySeparation,
    startingPoint,
    startingEvidence,
    nonDecisionTimeMs,
    dtMs,
    maxDurationMs,
    seedUsed,
    randomness,
    completedCount,
    upperCount,
    lowerCount,
    timeoutCount,
    upperProportion,
    lowerProportion,
    timeoutProportion,
    upperProportionOfCompleted,
    meanDecisionTimeMs,
    medianDecisionTimeMs,
    meanReactionTimeMs,
    medianReactionTimeMs,
    firstTrialChoice,
    firstTrialDecisionTimeMs,
    firstTrialReactionTimeMs,
    firstTrialSteps,
  } = value;
  if (!isIntegerInRange(trialCount, 1, 500)) return null;
  if (!isFiniteNumber(driftRate) || driftRate < -10 || driftRate > 10) return null;
  if (!isFiniteNumber(noiseSigma) || noiseSigma < 0 || noiseSigma > 10) return null;
  if (!isFiniteNumber(boundarySeparation) || boundarySeparation < 0.1 || boundarySeparation > 5) return null;
  if (!isFiniteNumber(startingPoint) || startingPoint < 0.05 || startingPoint > 0.95) return null;
  const expectedStartingEvidence = (2 * startingPoint - 1) * boundarySeparation;
  if (!isFiniteNumber(startingEvidence) || Math.abs(startingEvidence - expectedStartingEvidence) > 1e-9) return null;
  if (!isFiniteNumber(nonDecisionTimeMs) || nonDecisionTimeMs < 0 || nonDecisionTimeMs > 1000) return null;
  if (!isFiniteNumber(dtMs) || dtMs < 0.1 || dtMs > 5) return null;
  if (!isFiniteNumber(maxDurationMs) || maxDurationMs < 100 || maxDurationMs > 10000) return null;
  const stepsPerTrial = Math.round(maxDurationMs / dtMs);
  if (Math.abs(stepsPerTrial - maxDurationMs / dtMs) > 1e-9 || stepsPerTrial > 100000) return null;
  if (noiseSigma === 0) {
    if (randomness !== 'none' || seedUsed !== null) return null;
  } else if (randomness !== 'seeded' || !isIntegerInRange(seedUsed, 0, 4294967295)) {
    return null;
  }
  if (!isIntegerInRange(upperCount, 0, trialCount) || !isIntegerInRange(lowerCount, 0, trialCount)) return null;
  if (!isIntegerInRange(timeoutCount, 0, trialCount)) return null;
  if (upperCount + lowerCount + timeoutCount !== trialCount) return null;
  if (completedCount !== upperCount + lowerCount) return null;
  for (const [proportion, count] of [
    [upperProportion, upperCount],
    [lowerProportion, lowerCount],
    [timeoutProportion, timeoutCount],
  ] as const) {
    if (!isFiniteNumber(proportion) || proportion < 0 || proportion > 1) return null;
    if (Math.abs(proportion - count / trialCount) > 1e-9) return null;
  }
  const completed = completedCount > 0;
  if (completed) {
    if (
      !isFiniteNumber(upperProportionOfCompleted) ||
      Math.abs(upperProportionOfCompleted - upperCount / completedCount) > 1e-9
    ) {
      return null;
    }
  } else if (upperProportionOfCompleted !== null) {
    return null;
  }
  const timeFields = [meanDecisionTimeMs, medianDecisionTimeMs, meanReactionTimeMs, medianReactionTimeMs];
  if (!timeFields.every(isFiniteNumberOrNull)) return null;
  if (completed) {
    if (!timeFields.every(isFiniteNumber)) return null;
    const meanDt = meanDecisionTimeMs as number;
    const medianDt = medianDecisionTimeMs as number;
    const meanRt = meanReactionTimeMs as number;
    const medianRt = medianReactionTimeMs as number;
    for (const value of [meanDt, medianDt]) {
      if (value < dtMs - 1e-9 || value > maxDurationMs + 1e-9) return null;
    }
    if (Math.abs(meanRt - (meanDt + nonDecisionTimeMs)) > 1e-6) return null;
    if (Math.abs(medianRt - (medianDt + nonDecisionTimeMs)) > 1e-6) return null;
  } else if (!timeFields.every((field) => field === null)) {
    return null;
  }
  if (!DDM_CHOICE_VALUES.includes(firstTrialChoice as DdmChoice)) return null;
  if (!isIntegerInRange(firstTrialSteps, 1, stepsPerTrial)) return null;
  if (firstTrialChoice === 'timeout') {
    if (firstTrialSteps !== stepsPerTrial) return null;
    if (firstTrialDecisionTimeMs !== null || firstTrialReactionTimeMs !== null) return null;
    if (timeoutCount < 1) return null;
  } else {
    if (!isFiniteNumber(firstTrialDecisionTimeMs) || firstTrialDecisionTimeMs <= 0) return null;
    if (Math.abs(firstTrialDecisionTimeMs - firstTrialSteps * dtMs) > 1e-9) return null;
    if (firstTrialDecisionTimeMs > maxDurationMs + 1e-9) return null;
    if (
      !isFiniteNumber(firstTrialReactionTimeMs) ||
      Math.abs(firstTrialReactionTimeMs - (firstTrialDecisionTimeMs + nonDecisionTimeMs)) > 1e-9
    ) {
      return null;
    }
    if (firstTrialChoice === 'upper' && upperCount < 1) return null;
    if (firstTrialChoice === 'lower' && lowerCount < 1) return null;
  }
  return {
    trialCount,
    driftRate,
    noiseSigma,
    boundarySeparation,
    startingPoint,
    startingEvidence,
    nonDecisionTimeMs,
    dtMs,
    maxDurationMs,
    seedUsed: seedUsed as number | null,
    randomness: randomness as 'none' | 'seeded',
    completedCount: completedCount as number,
    upperCount: upperCount as number,
    lowerCount: lowerCount as number,
    timeoutCount: timeoutCount as number,
    upperProportion: upperProportion as number,
    lowerProportion: lowerProportion as number,
    timeoutProportion: timeoutProportion as number,
    upperProportionOfCompleted: upperProportionOfCompleted as number | null,
    meanDecisionTimeMs: meanDecisionTimeMs as number | null,
    medianDecisionTimeMs: medianDecisionTimeMs as number | null,
    meanReactionTimeMs: meanReactionTimeMs as number | null,
    medianReactionTimeMs: medianReactionTimeMs as number | null,
    firstTrialChoice: firstTrialChoice as DdmChoice,
    firstTrialDecisionTimeMs: firstTrialDecisionTimeMs as number | null,
    firstTrialReactionTimeMs: firstTrialReactionTimeMs as number | null,
    firstTrialSteps,
  };
}

function sanitizeDdmParameters(value: unknown): DdmParameters | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as DdmParameters;
  if (!validateDdmParameters(candidate).valid) return null;
  return { ...candidate };
}

function sanitizeDdmSettings(value: unknown, parameters: DdmParameters): SimulationSettings | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as SimulationSettings;
  if (!validateDdmSettings(parameters, candidate).valid) return null;
  return { ...candidate };
}

function parseDdmRecord(
  value: unknown,
  env: RecordEnvelope,
): { readonly record: ReproducibilityRecord<DdmParameters>; readonly summary: DdmRunSummary } | null {
  const raw = value as Record<string, unknown>;
  const summary = sanitizeDdmSummary(env.output);
  if (!summary) return null;
  if (!randomnessAgrees(env.randomness, summary.randomness)) return null;
  const parameters = sanitizeDdmParameters(raw.parameters);
  if (!parameters) return null;
  const settings = sanitizeDdmSettings(raw.settings, parameters);
  if (!settings) return null;
  if (
    summary.trialCount !== parameters.trialCount ||
    summary.driftRate !== parameters.driftRate ||
    summary.noiseSigma !== parameters.noiseSigma ||
    summary.boundarySeparation !== parameters.boundarySeparation ||
    summary.startingPoint !== parameters.startingPoint ||
    summary.nonDecisionTimeMs !== parameters.nonDecisionTimeMs ||
    summary.dtMs !== settings.dt ||
    summary.maxDurationMs !== settings.duration
  ) {
    return null;
  }
  const seeded = parameters.noiseSigma > 0;
  if (env.seed !== (seeded ? parameters.seed : 0)) return null;
  if (summary.seedUsed !== (seeded ? parameters.seed : null)) return null;
  if (!isRecordObject(raw.initialConditions)) return null;
  const initialEvidence = raw.initialConditions.startingEvidence;
  if (!isFiniteNumber(initialEvidence) || Math.abs(initialEvidence - summary.startingEvidence) > 1e-9) {
    return null;
  }
  if (raw.initialConditions.startingPoint !== parameters.startingPoint) return null;
  const initialConditions: Record<string, SimulationParameterValue> = {
    startingEvidence: summary.startingEvidence,
    startingPoint: parameters.startingPoint,
  };
  return { record: buildRecord(env, parameters, initialConditions, settings, summary), summary };
}

function buildDdmLabel(summary: DdmRunSummary): string {
  const head = `${summary.trialCount === 1 ? 'Single trial' : `${summary.trialCount} trials`} · v ${signedNumber(summary.driftRate, 2)} · a ${compactNumber(summary.boundarySeparation, 2)} · z ${compactNumber(summary.startingPoint, 2)}`;
  if (summary.trialCount === 1) {
    const outcome =
      summary.firstTrialChoice === 'timeout'
        ? 'timeout'
        : `${summary.firstTrialChoice} · RT ${compactNumber(summary.firstTrialReactionTimeMs ?? 0, 0)} ms`;
    return `${head} · ${outcome}`;
  }
  if (summary.completedCount === 0) return `${head} · no completed trials`;
  return `${head} · upper ${compactNumber(summary.upperProportion * 100, 0)}% · mean RT ${compactNumber(summary.meanReactionTimeMs ?? 0, 0)} ms`;
}

/* --------------------------------------------- NEUROPATH basal ganglia codec */

const BASAL_GANGLIA_POPULATION_COUNT = 7;
const BASAL_GANGLIA_ACTIVITY_LIMIT = 100;

function sanitizeBasalGangliaSummary(value: unknown): BasalGangliaRunSummary | null {
  if (!isRecordObject(value)) return null;
  const {
    corticalInput,
    directPathwayGain,
    indirectPathwayGain,
    subthalamicDrive,
    dopamineModulation,
    dtMs,
    durationMs,
    stepCount,
    finalActivities,
    meanActivities,
    peakActivities,
    randomness,
  } = value;
  if (!isFiniteNumber(corticalInput) || corticalInput < 0 || corticalInput > 2) return null;
  if (!isFiniteNumber(directPathwayGain) || directPathwayGain < 0 || directPathwayGain > 2) return null;
  if (!isFiniteNumber(indirectPathwayGain) || indirectPathwayGain < 0 || indirectPathwayGain > 2) return null;
  if (!isFiniteNumber(subthalamicDrive) || subthalamicDrive < 0 || subthalamicDrive > 2) return null;
  if (!isFiniteNumber(dopamineModulation) || dopamineModulation < 0 || dopamineModulation > 1.5) return null;
  if (!isFiniteNumber(dtMs) || dtMs < 0.25 || dtMs > 2) return null;
  if (!isFiniteNumber(durationMs) || durationMs < 100 || durationMs > 5000) return null;
  const expectedSteps = basalGangliaSteps({ dt: dtMs, duration: durationMs, unit: 'ms' });
  if (Math.abs(expectedSteps - durationMs / dtMs) > 1e-9) return null;
  if (!isIntegerInRange(stepCount, 1, 20000) || stepCount !== expectedSteps) return null;
  if (!isFiniteNumberArray(finalActivities) || !isFiniteNumberArray(meanActivities) || !isFiniteNumberArray(peakActivities)) {
    return null;
  }
  if (
    finalActivities.length !== BASAL_GANGLIA_POPULATION_COUNT ||
    meanActivities.length !== BASAL_GANGLIA_POPULATION_COUNT ||
    peakActivities.length !== BASAL_GANGLIA_POPULATION_COUNT
  ) {
    return null;
  }
  for (let index = 0; index < BASAL_GANGLIA_POPULATION_COUNT; index += 1) {
    const finalValue = finalActivities[index] as number;
    const meanValue = meanActivities[index] as number;
    const peakValue = peakActivities[index] as number;
    if (finalValue < 0 || meanValue < 0 || peakValue < 0) return null;
    if (finalValue > BASAL_GANGLIA_ACTIVITY_LIMIT || meanValue > BASAL_GANGLIA_ACTIVITY_LIMIT || peakValue > BASAL_GANGLIA_ACTIVITY_LIMIT) {
      return null;
    }
    if (finalValue > peakValue + 1e-9 || meanValue > peakValue + 1e-9) return null;
  }
  if (randomness !== 'none') return null;
  return {
    corticalInput,
    directPathwayGain,
    indirectPathwayGain,
    subthalamicDrive,
    dopamineModulation,
    dtMs,
    durationMs,
    stepCount,
    finalActivities: [...finalActivities],
    meanActivities: [...meanActivities],
    peakActivities: [...peakActivities],
    randomness: 'none',
  };
}

function sanitizeBasalGangliaParameters(value: unknown): BasalGangliaParameters | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as BasalGangliaParameters;
  if (!validateBasalGangliaParameters(candidate).valid) return null;
  return {
    corticalInput: candidate.corticalInput,
    directPathwayGain: candidate.directPathwayGain,
    indirectPathwayGain: candidate.indirectPathwayGain,
    subthalamicDrive: candidate.subthalamicDrive,
    dopamineModulation: candidate.dopamineModulation,
  };
}

function sanitizeBasalGangliaSettings(
  value: unknown,
  parameters: BasalGangliaParameters,
): SimulationSettings | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as SimulationSettings;
  if (!validateBasalGangliaSettings(parameters, candidate).valid) return null;
  return { ...candidate };
}

function parseBasalGangliaRecord(
  value: unknown,
  env: RecordEnvelope,
): { readonly record: ReproducibilityRecord<BasalGangliaParameters>; readonly summary: BasalGangliaRunSummary } | null {
  const raw = value as Record<string, unknown>;
  const summary = sanitizeBasalGangliaSummary(env.output);
  if (!summary) return null;
  if (!randomnessAgrees(env.randomness, summary.randomness)) return null;
  const parameters = sanitizeBasalGangliaParameters(raw.parameters);
  if (!parameters) return null;
  const settings = sanitizeBasalGangliaSettings(raw.settings, parameters);
  if (!settings) return null;
  if (
    summary.corticalInput !== parameters.corticalInput ||
    summary.directPathwayGain !== parameters.directPathwayGain ||
    summary.indirectPathwayGain !== parameters.indirectPathwayGain ||
    summary.subthalamicDrive !== parameters.subthalamicDrive ||
    summary.dopamineModulation !== parameters.dopamineModulation ||
    summary.dtMs !== settings.dt ||
    summary.durationMs !== settings.duration
  ) {
    return null;
  }
  if (env.seed !== 0) return null;
  if (!isRecordObject(raw.initialConditions)) return null;
  if (raw.initialConditions.restingActivity !== 0) return null;
  const initialConditions: Record<string, SimulationParameterValue> = { restingActivity: 0 };
  return { record: buildRecord(env, parameters, initialConditions, settings, summary), summary };
}

function buildBasalGangliaLabel(summary: BasalGangliaRunSummary): string {
  const gpi = summary.finalActivities[5] ?? 0;
  return `BG circuit · u ${compactNumber(summary.corticalInput, 2)} · d ${compactNumber(summary.dopamineModulation, 2)} · gD1 ${compactNumber(summary.directPathwayGain, 2)}× · gD2 ${compactNumber(summary.indirectPathwayGain, 2)}× · GPi ${compactNumber(gpi, 2)}`;
}

/* ----------------------------------------------------- NEUROCHEM codec */

const NEUROCHEM_CONCENTRATION_LIMIT = 1000;

function occupancyFor(summaryConcentration: number, kd: number): number {
  return summaryConcentration > 0 ? summaryConcentration / (kd + summaryConcentration) : 0;
}

function sanitizeNeurochemSummary(value: unknown): NeurochemRunSummary | null {
  if (!isRecordObject(value)) return null;
  const {
    releaseMagnitude,
    releaseStartMs,
    releaseDurationMs,
    releaseEndMs: releaseEndValue,
    clearanceRatePerS,
    receptorKd,
    dtMs,
    durationMs,
    stepCount,
    peakConcentration,
    timeToPeakMs,
    halfRecoveryMs,
    peakOccupancy,
    finalConcentration,
    finalOccupancy,
    randomness,
  } = value;
  if (!isFiniteNumber(releaseMagnitude) || releaseMagnitude < 0 || releaseMagnitude > 10) return null;
  if (!isFiniteNumber(releaseStartMs) || releaseStartMs < 0 || releaseStartMs > 5000) return null;
  if (!isFiniteNumber(releaseDurationMs) || releaseDurationMs < 5 || releaseDurationMs > 500) return null;
  if (!isFiniteNumber(releaseEndValue) || Math.abs(releaseEndValue - (releaseStartMs + releaseDurationMs)) > 1e-9) {
    return null;
  }
  if (!isFiniteNumber(clearanceRatePerS) || clearanceRatePerS < 0.1 || clearanceRatePerS > 20) return null;
  if (!isFiniteNumber(receptorKd) || receptorKd < 0.05 || receptorKd > 5) return null;
  if (!isFiniteNumber(dtMs) || dtMs < 0.1 || dtMs > 2) return null;
  if (!isFiniteNumber(durationMs) || durationMs < 100 || durationMs > 5000) return null;
  const expectedSteps = neurochemSteps({ dt: dtMs, duration: durationMs, unit: 'ms' });
  if (Math.abs(expectedSteps - durationMs / dtMs) > 1e-9) return null;
  if (!isIntegerInRange(stepCount, 1, 25000) || stepCount !== expectedSteps) return null;
  if (releaseEndValue > durationMs + 1e-9) return null;
  if (!isFiniteNumber(peakConcentration) || peakConcentration < 0 || peakConcentration > NEUROCHEM_CONCENTRATION_LIMIT) {
    return null;
  }
  if (!isFiniteNumber(finalConcentration) || finalConcentration < 0 || finalConcentration > peakConcentration + 1e-9) {
    return null;
  }
  if (!isFiniteNumber(timeToPeakMs) || timeToPeakMs < 0 || timeToPeakMs > durationMs + 1e-9) return null;
  if (!isFiniteNumber(peakOccupancy) || peakOccupancy < 0 || peakOccupancy >= 1) return null;
  if (!isFiniteNumber(finalOccupancy) || finalOccupancy < 0 || finalOccupancy >= 1) return null;
  if (Math.abs(peakOccupancy - occupancyFor(peakConcentration, receptorKd)) > 1e-9) return null;
  if (Math.abs(finalOccupancy - occupancyFor(finalConcentration, receptorKd)) > 1e-9) return null;
  if (halfRecoveryMs !== null && !isFiniteNumber(halfRecoveryMs)) return null;
  if (peakConcentration === 0) {
    if (finalConcentration !== 0 || timeToPeakMs !== 0 || peakOccupancy !== 0 || finalOccupancy !== 0) return null;
    if (halfRecoveryMs !== null) return null;
  } else {
    if (timeToPeakMs < releaseStartMs - 1e-9) return null;
    if (halfRecoveryMs !== null) {
      if (halfRecoveryMs <= timeToPeakMs || halfRecoveryMs > durationMs + 1e-9) return null;
      if (finalConcentration > 0.5 * peakConcentration + 1e-9) return null;
    }
  }
  if (randomness !== 'none') return null;
  return {
    releaseMagnitude,
    releaseStartMs,
    releaseDurationMs,
    releaseEndMs: releaseEndValue,
    clearanceRatePerS,
    receptorKd,
    dtMs,
    durationMs,
    stepCount,
    peakConcentration,
    timeToPeakMs,
    halfRecoveryMs: halfRecoveryMs as number | null,
    peakOccupancy,
    finalConcentration,
    finalOccupancy,
    randomness: 'none',
  };
}

function sanitizeNeurochemParameters(value: unknown): NeurochemParameters | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as NeurochemParameters;
  if (!validateNeurochemParameters(candidate).valid) return null;
  return {
    releaseMagnitude: candidate.releaseMagnitude,
    releaseStartMs: candidate.releaseStartMs,
    releaseDurationMs: candidate.releaseDurationMs,
    clearanceRatePerS: candidate.clearanceRatePerS,
    receptorKd: candidate.receptorKd,
  };
}

function sanitizeNeurochemSettings(
  value: unknown,
  parameters: NeurochemParameters,
): SimulationSettings | null {
  if (!isRecordObject(value)) return null;
  const candidate = value as unknown as SimulationSettings;
  if (!validateNeurochemSettings(parameters, candidate).valid) return null;
  return { ...candidate };
}

function parseNeurochemRecord(
  value: unknown,
  env: RecordEnvelope,
): { readonly record: ReproducibilityRecord<NeurochemParameters>; readonly summary: NeurochemRunSummary } | null {
  const raw = value as Record<string, unknown>;
  const summary = sanitizeNeurochemSummary(env.output);
  if (!summary) return null;
  if (!randomnessAgrees(env.randomness, summary.randomness)) return null;
  const parameters = sanitizeNeurochemParameters(raw.parameters);
  if (!parameters) return null;
  const settings = sanitizeNeurochemSettings(raw.settings, parameters);
  if (!settings) return null;
  if (
    summary.releaseMagnitude !== parameters.releaseMagnitude ||
    summary.releaseStartMs !== parameters.releaseStartMs ||
    summary.releaseDurationMs !== parameters.releaseDurationMs ||
    summary.clearanceRatePerS !== parameters.clearanceRatePerS ||
    summary.receptorKd !== parameters.receptorKd ||
    summary.dtMs !== settings.dt ||
    summary.durationMs !== settings.duration
  ) {
    return null;
  }
  if (env.seed !== 0) return null;
  if (!isRecordObject(raw.initialConditions)) return null;
  if (raw.initialConditions.initialConcentration !== 0) return null;
  const initialConditions: Record<string, SimulationParameterValue> = { initialConcentration: 0 };
  return { record: buildRecord(env, parameters, initialConditions, settings, summary), summary };
}

function buildNeurochemLabel(summary: NeurochemRunSummary): string {
  return `Release ${compactNumber(summary.releaseMagnitude, 2)} a.u./s × ${compactNumber(summary.releaseDurationMs, 0)} ms · k ${compactNumber(summary.clearanceRatePerS, 2)}/s · Kd ${compactNumber(summary.receptorKd, 2)} · peak ${compactNumber(summary.peakConcentration, 3)} a.u.`;
}

/* ------------------------------------------------------- shared record I/O */

interface RecordEnvelope {
  readonly schemaVersion: 1;
  readonly recordedAt: string;
  readonly appVersion: string;
  readonly engineVersion: string;
  readonly experimentId: string;
  readonly laboratoryId: string;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly seed: number;
  /** 'deterministic' when the record omitted the optional field. */
  readonly randomness: 'deterministic' | 'seeded';
  readonly references: string[];
  readonly limitations: string[];
  readonly output: unknown;
}

interface ExpectedEnvelope {
  readonly experimentId: string;
  readonly laboratoryId: HistoryLaboratoryId;
  readonly modelId: HistoryModelId;
  readonly modelVersion: string;
}

function randomnessAgrees(
  recordRandomness: 'deterministic' | 'seeded',
  summaryRandomness: 'none' | 'seeded',
): boolean {
  if (summaryRandomness === 'seeded') return recordRandomness === 'seeded';
  return recordRandomness !== 'seeded';
}

/**
 * Validate the shared reproducibility-record envelope. Returns null when any
 * field is missing, malformed, or belongs to a different model/laboratory.
 */
function readEnvelope(value: unknown, expected: ExpectedEnvelope): RecordEnvelope | null {
  if (!isRecordObject(value)) return null;
  const { schemaVersion, recordedAt, appVersion, engineVersion } = value;
  if (schemaVersion !== 1) return null;
  if (typeof recordedAt !== 'string' || Number.isNaN(Date.parse(recordedAt))) return null;
  if (typeof appVersion !== 'string' || appVersion.trim() === '') return null;
  if (typeof engineVersion !== 'string' || engineVersion.trim() === '') return null;
  if (value.experimentId !== expected.experimentId) return null;
  if (value.laboratoryId !== expected.laboratoryId) return null;
  if (value.modelId !== expected.modelId) return null;
  if (value.modelVersion !== expected.modelVersion) return null;
  if (!Number.isInteger(value.seed) || (value.seed as number) < 0) return null;
  if (value.randomness !== undefined && value.randomness !== 'deterministic' && value.randomness !== 'seeded') {
    return null;
  }
  if (!isStringArray(value.references) || value.references.length === 0) return null;
  if (!isStringArray(value.limitations) || value.limitations.length === 0) return null;
  if (!isRecordObject(value.results) || value.results.completed !== true) return null;
  return {
    schemaVersion: 1,
    recordedAt,
    appVersion,
    engineVersion,
    experimentId: expected.experimentId,
    laboratoryId: expected.laboratoryId,
    modelId: expected.modelId,
    modelVersion: value.modelVersion,
    seed: value.seed as number,
    randomness: value.randomness === 'seeded' ? 'seeded' : 'deterministic',
    references: [...value.references],
    limitations: [...value.limitations],
    output: value.results.output,
  };
}

function buildRecord<
  TParams extends
    | StdpParameters
    | HopfieldParameters
    | WavesParameters
    | LifParameters
    | ArtificialNetworkParameters
    | SpikingNetworkParameters
    | RateTimingParameters
    | DdmParameters
    | BasalGangliaParameters
    | NeurochemParameters,
>(
  env: RecordEnvelope,
  parameters: TParams,
  initialConditions: Record<string, SimulationParameterValue>,
  settings: SimulationSettings,
  output: unknown,
): ReproducibilityRecord<TParams> {
  return {
    schemaVersion: 1,
    recordedAt: env.recordedAt,
    appVersion: env.appVersion,
    engineVersion: env.engineVersion,
    experimentId: env.experimentId,
    laboratoryId: env.laboratoryId,
    modelId: env.modelId,
    modelVersion: env.modelVersion,
    parameters,
    initialConditions,
    seed: env.seed,
    randomness: env.randomness,
    settings,
    results: { completed: true, output },
    references: env.references,
    limitations: env.limitations,
  };
}

type ParsedRecord =
  | { readonly kind: 'lif'; readonly record: ReproducibilityRecord<LifParameters>; readonly summary: LifRunSummary; readonly label: string }
  | { readonly kind: 'stdp'; readonly record: ReproducibilityRecord<StdpParameters>; readonly summary: StdpRunSummary; readonly label: string }
  | { readonly kind: 'hopfield'; readonly record: ReproducibilityRecord<HopfieldParameters>; readonly summary: HopfieldRunSummary; readonly label: string }
  | { readonly kind: 'waves'; readonly record: ReproducibilityRecord<WavesParameters>; readonly summary: WavesRunSummary; readonly label: string }
  | { readonly kind: 'artificial'; readonly record: ReproducibilityRecord<ArtificialNetworkParameters>; readonly summary: ArtificialNetworkRunSummary; readonly label: string }
  | { readonly kind: 'spiking'; readonly record: ReproducibilityRecord<SpikingNetworkParameters>; readonly summary: SpikingNetworkRunSummary; readonly label: string }
  | { readonly kind: 'rate-timing'; readonly record: ReproducibilityRecord<RateTimingParameters>; readonly summary: RateTimingRunSummary; readonly label: string }
  | { readonly kind: 'ddm'; readonly record: ReproducibilityRecord<DdmParameters>; readonly summary: DdmRunSummary; readonly label: string }
  | { readonly kind: 'basal-ganglia'; readonly record: ReproducibilityRecord<BasalGangliaParameters>; readonly summary: BasalGangliaRunSummary; readonly label: string }
  | { readonly kind: 'neurochem'; readonly record: ReproducibilityRecord<NeurochemParameters>; readonly summary: NeurochemRunSummary; readonly label: string };

function parseRecordForModel(modelId: HistoryModelId, rawRecord: unknown): ParsedRecord | null {
  if (modelId === LIF_MODEL_ID) {
    const env = readEnvelope(rawRecord, {
      experimentId: LIF_EXPERIMENT_ID,
      laboratoryId: 'neurogenesis',
      modelId: LIF_MODEL_ID,
      modelVersion: LIF_MODEL_VERSION,
    });
    if (!env) return null;
    const parsed = parseLifRecord(rawRecord, env);
    if (!parsed) return null;
    return { kind: 'lif', record: parsed.record, summary: parsed.summary, label: buildLifRunLabel({ record: parsed.record }) };
  }
  if (modelId === STDP_MODEL_ID) {
    const env = readEnvelope(rawRecord, {
      experimentId: STDP_EXPERIMENT_ID,
      laboratoryId: 'memora',
      modelId: STDP_MODEL_ID,
      modelVersion: STDP_MODEL_VERSION,
    });
    if (!env) return null;
    const parsed = parseStdpRecord(rawRecord, env);
    if (!parsed) return null;
    return {
      kind: 'stdp',
      record: parsed.record,
      summary: parsed.summary,
      label: buildStdpLabel(parsed.record, parsed.summary),
    };
  }
  if (modelId === HOPFIELD_MODEL_ID) {
    const env = readEnvelope(rawRecord, {
      experimentId: HOPFIELD_EXPERIMENT_ID,
      laboratoryId: 'memora',
      modelId: HOPFIELD_MODEL_ID,
      modelVersion: HOPFIELD_MODEL_VERSION,
    });
    if (!env) return null;
    const parsed = parseHopfieldRecord(rawRecord, env);
    if (!parsed) return null;
    return {
      kind: 'hopfield',
      record: parsed.record,
      summary: parsed.summary,
      label: buildHopfieldLabel(parsed.summary),
    };
  }
  if (modelId === WAVES_MODEL_ID) {
    const env = readEnvelope(rawRecord, {
      experimentId: WAVES_EXPERIMENT_ID,
      laboratoryId: 'waves',
      modelId: WAVES_MODEL_ID,
      modelVersion: WAVES_MODEL_VERSION,
    });
    if (!env) return null;
    const parsed = parseWavesRecord(rawRecord, env);
    if (!parsed) return null;
    return {
      kind: 'waves',
      record: parsed.record,
      summary: parsed.summary,
      label: buildWavesLabel(parsed.record, parsed.summary),
    };
  }
  if (modelId === ARTIFICIAL_MODEL_ID) {
    const env = readEnvelope(rawRecord, {
      experimentId: ARTIFICIAL_EXPERIMENT_ID,
      laboratoryId: 'neurosynth',
      modelId: ARTIFICIAL_MODEL_ID,
      modelVersion: ARTIFICIAL_MODEL_VERSION,
    });
    if (!env) return null;
    const parsed = parseArtificialRecord(rawRecord, env);
    if (!parsed) return null;
    return {
      kind: 'artificial',
      record: parsed.record,
      summary: parsed.summary,
      label: buildArtificialLabel(parsed.summary),
    };
  }
  if (modelId === SPIKING_MODEL_ID) {
    const env = readEnvelope(rawRecord, {
      experimentId: SPIKING_EXPERIMENT_ID,
      laboratoryId: 'neurosynth',
      modelId: SPIKING_MODEL_ID,
      modelVersion: SPIKING_MODEL_VERSION,
    });
    if (!env) return null;
    const parsed = parseSpikingRecord(rawRecord, env);
    if (!parsed) return null;
    return {
      kind: 'spiking',
      record: parsed.record,
      summary: parsed.summary,
      label: buildSpikingLabel(parsed.summary),
    };
  }
  if (modelId === RATE_TIMING_MODEL_ID) {
    const env = readEnvelope(rawRecord, {
      experimentId: RATE_TIMING_EXPERIMENT_ID,
      laboratoryId: 'neurosynth',
      modelId: RATE_TIMING_MODEL_ID,
      modelVersion: RATE_TIMING_MODEL_VERSION,
    });
    if (!env) return null;
    const parsed = parseRateTimingRecord(rawRecord, env);
    if (!parsed) return null;
    return {
      kind: 'rate-timing',
      record: parsed.record,
      summary: parsed.summary,
      label: buildRateTimingLabel(parsed.summary),
    };
  }
  if (modelId === DDM_MODEL_ID) {
    const env = readEnvelope(rawRecord, {
      experimentId: DDM_EXPERIMENT_ID,
      laboratoryId: 'cognition',
      modelId: DDM_MODEL_ID,
      modelVersion: DDM_MODEL_VERSION,
    });
    if (!env) return null;
    const parsed = parseDdmRecord(rawRecord, env);
    if (!parsed) return null;
    return {
      kind: 'ddm',
      record: parsed.record,
      summary: parsed.summary,
      label: buildDdmLabel(parsed.summary),
    };
  }
  if (modelId === BASAL_GANGLIA_MODEL_ID) {
    const env = readEnvelope(rawRecord, {
      experimentId: BASAL_GANGLIA_EXPERIMENT_ID,
      laboratoryId: 'neuropath',
      modelId: BASAL_GANGLIA_MODEL_ID,
      modelVersion: BASAL_GANGLIA_MODEL_VERSION,
    });
    if (!env) return null;
    const parsed = parseBasalGangliaRecord(rawRecord, env);
    if (!parsed) return null;
    return {
      kind: 'basal-ganglia',
      record: parsed.record,
      summary: parsed.summary,
      label: buildBasalGangliaLabel(parsed.summary),
    };
  }
  if (modelId === NEUROCHEM_MODEL_ID) {
    const env = readEnvelope(rawRecord, {
      experimentId: NEUROCHEM_EXPERIMENT_ID,
      laboratoryId: 'neurochem',
      modelId: NEUROCHEM_MODEL_ID,
      modelVersion: NEUROCHEM_MODEL_VERSION,
    });
    if (!env) return null;
    const parsed = parseNeurochemRecord(rawRecord, env);
    if (!parsed) return null;
    return {
      kind: 'neurochem',
      record: parsed.record,
      summary: parsed.summary,
      label: buildNeurochemLabel(parsed.summary),
    };
  }
  return null;
}

/** Sanitize an entry-level summary against its model codec. */
function parseEntrySummary(kind: ParsedRecord['kind'], value: unknown): unknown | null {
  if (kind === 'lif') return sanitizeLifSummary(value);
  if (kind === 'stdp') return sanitizeStdpSummary(value);
  if (kind === 'hopfield') return sanitizeHopfieldSummary(value);
  if (kind === 'waves') return sanitizeWavesSummary(value);
  if (kind === 'artificial') return sanitizeArtificialSummary(value);
  if (kind === 'spiking') return sanitizeSpikingSummary(value);
  if (kind === 'rate-timing') return sanitizeRateTimingSummary(value);
  if (kind === 'ddm') return sanitizeDdmSummary(value);
  if (kind === 'basal-ganglia') return sanitizeBasalGangliaSummary(value);
  return sanitizeNeurochemSummary(value);
}

function entryFromParsed(parsed: ParsedRecord, id: string, label: string, execution: HistoryExecution): ExperimentHistoryEntry {
  if (parsed.kind === 'lif') {
    return { modelId: LIF_MODEL_ID, laboratoryId: 'neurogenesis', id, label, recordedAt: parsed.record.recordedAt, record: parsed.record, summary: parsed.summary, execution };
  }
  if (parsed.kind === 'stdp') {
    return { modelId: STDP_MODEL_ID, laboratoryId: 'memora', id, label, recordedAt: parsed.record.recordedAt, record: parsed.record, summary: parsed.summary, execution };
  }
  if (parsed.kind === 'hopfield') {
    return { modelId: HOPFIELD_MODEL_ID, laboratoryId: 'memora', id, label, recordedAt: parsed.record.recordedAt, record: parsed.record, summary: parsed.summary, execution };
  }
  if (parsed.kind === 'waves') {
    return { modelId: WAVES_MODEL_ID, laboratoryId: 'waves', id, label, recordedAt: parsed.record.recordedAt, record: parsed.record, summary: parsed.summary, execution };
  }
  if (parsed.kind === 'artificial') {
    return { modelId: ARTIFICIAL_MODEL_ID, laboratoryId: 'neurosynth', id, label, recordedAt: parsed.record.recordedAt, record: parsed.record, summary: parsed.summary, execution };
  }
  if (parsed.kind === 'spiking') {
    return { modelId: SPIKING_MODEL_ID, laboratoryId: 'neurosynth', id, label, recordedAt: parsed.record.recordedAt, record: parsed.record, summary: parsed.summary, execution };
  }
  if (parsed.kind === 'rate-timing') {
    return { modelId: RATE_TIMING_MODEL_ID, laboratoryId: 'neurosynth', id, label, recordedAt: parsed.record.recordedAt, record: parsed.record, summary: parsed.summary, execution };
  }
  if (parsed.kind === 'ddm') {
    return { modelId: DDM_MODEL_ID, laboratoryId: 'cognition', id, label, recordedAt: parsed.record.recordedAt, record: parsed.record, summary: parsed.summary, execution };
  }
  if (parsed.kind === 'basal-ganglia') {
    return { modelId: BASAL_GANGLIA_MODEL_ID, laboratoryId: 'neuropath', id, label, recordedAt: parsed.record.recordedAt, record: parsed.record, summary: parsed.summary, execution };
  }
  return { modelId: NEUROCHEM_MODEL_ID, laboratoryId: 'neurochem', id, label, recordedAt: parsed.record.recordedAt, record: parsed.record, summary: parsed.summary, execution };
}

/* -------------------------------------------------------------- public API */

/** At most this many entries are kept per model. */
export const MAX_HISTORY_ENTRIES_PER_MODEL = 12;
/** At most this many entries are kept across all models. */
export const MAX_TOTAL_HISTORY_ENTRIES = 36;

export function sanitizeExecution(value: unknown): HistoryExecution {
  if (isRecordObject(value)) {
    const computeTimeMs = isFiniteNumber(value.computeTimeMs) && value.computeTimeMs >= 0 ? value.computeTimeMs : 0;
    const stepCount = Number.isInteger(value.stepCount) && (value.stepCount as number) >= 0 ? (value.stepCount as number) : 0;
    return { computeTimeMs, stepCount };
  }
  return { computeTimeMs: 0, stepCount: 0 };
}

/**
 * Validate persisted entries defensively. Invalid entries (from older
 * schemas, edited storage, or another model) are dropped, never trusted.
 * Keeps up to 12 entries per model and 36 in total, in stored order.
 */
export function sanitizeHistoryEntries(raw: unknown): ExperimentHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const perModel = new Map<HistoryModelId, number>();
  const entries: ExperimentHistoryEntry[] = [];
  for (const item of raw) {
    if (!isRecordObject(item)) continue;
    if (typeof item.id !== 'string' || item.id.trim() === '' || seenIds.has(item.id)) continue;
    const recordCandidate = isRecordObject(item.record) ? item.record : null;
    if (!recordCandidate) continue;
    const modelId = (typeof item.modelId === 'string' ? item.modelId : recordCandidate.modelId) as HistoryModelId;
    if (!HISTORY_MODEL_IDS.includes(modelId)) continue;
    const parsed = parseRecordForModel(modelId, item.record);
    if (!parsed) continue;
    if (item.modelId !== undefined && item.modelId !== parsed.record.modelId) continue;
    if (item.laboratoryId !== undefined && item.laboratoryId !== parsed.record.laboratoryId) continue;

    // The record is the source of truth; entry.summary must agree with it.
    if (item.summary !== undefined) {
      const entrySummary = parseEntrySummary(parsed.kind, item.summary);
      if (!entrySummary) continue;
      if (JSON.stringify(entrySummary) !== JSON.stringify(parsed.summary)) continue;
    }

    const modelCount = perModel.get(modelId) ?? 0;
    if (modelCount >= MAX_HISTORY_ENTRIES_PER_MODEL) continue;
    if (entries.length >= MAX_TOTAL_HISTORY_ENTRIES) break;

    const label =
      typeof item.label === 'string' && item.label.trim() !== ''
        ? item.label
        : parsed.label;
    seenIds.add(item.id);
    perModel.set(modelId, modelCount + 1);
    entries.push(entryFromParsed(parsed, item.id, label, sanitizeExecution(item.execution)));
  }
  return entries;
}

/** Count entries per model (for per-model caps). */
export function countEntriesByModel(entries: readonly ExperimentHistoryEntry[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    counts.set(entry.modelId, (counts.get(entry.modelId) ?? 0) + 1);
  }
  return counts;
}

function withDefaultRandomness<TParams extends Parameters<typeof buildRecord>[1]>(
  record: ReproducibilityRecord<TParams>,
): ReproducibilityRecord<TParams> {
  if (record.randomness !== undefined) return record;
  return { ...record, randomness: 'deterministic' };
}

/** Build a new history entry (without persistence) from a finished run. */
export function createHistoryEntry(input: AddHistoryEntryInput, id: string): ExperimentHistoryEntry {
  const modelId = input.record.modelId;
  if (modelId === LIF_MODEL_ID) {
    const record = withDefaultRandomness(input.record as ReproducibilityRecord<LifParameters>);
    return {
      modelId: LIF_MODEL_ID,
      laboratoryId: 'neurogenesis',
      id,
      label: buildLifRunLabel({ record }),
      recordedAt: record.recordedAt,
      record,
      summary: input.summary as LifRunSummary,
      execution: input.execution,
    };
  }
  if (modelId === STDP_MODEL_ID) {
    const record = withDefaultRandomness(input.record as ReproducibilityRecord<StdpParameters>);
    const summary = input.summary as StdpRunSummary;
    return {
      modelId: STDP_MODEL_ID,
      laboratoryId: 'memora',
      id,
      label: buildStdpLabel(record, summary),
      recordedAt: record.recordedAt,
      record,
      summary,
      execution: input.execution,
    };
  }
  if (modelId === HOPFIELD_MODEL_ID) {
    const record = withDefaultRandomness(input.record as ReproducibilityRecord<HopfieldParameters>);
    const summary = input.summary as HopfieldRunSummary;
    return {
      modelId: HOPFIELD_MODEL_ID,
      laboratoryId: 'memora',
      id,
      label: buildHopfieldLabel(summary),
      recordedAt: record.recordedAt,
      record,
      summary,
      execution: input.execution,
    };
  }
  if (modelId === WAVES_MODEL_ID) {
    const record = withDefaultRandomness(input.record as ReproducibilityRecord<WavesParameters>);
    const summary = input.summary as WavesRunSummary;
    return {
      modelId: WAVES_MODEL_ID,
      laboratoryId: 'waves',
      id,
      label: buildWavesLabel(record, summary),
      recordedAt: record.recordedAt,
      record,
      summary,
      execution: input.execution,
    };
  }
  if (modelId === ARTIFICIAL_MODEL_ID) {
    const record = withDefaultRandomness(input.record as ReproducibilityRecord<ArtificialNetworkParameters>);
    const summary = input.summary as ArtificialNetworkRunSummary;
    return {
      modelId: ARTIFICIAL_MODEL_ID,
      laboratoryId: 'neurosynth',
      id,
      label: buildArtificialLabel(summary),
      recordedAt: record.recordedAt,
      record,
      summary,
      execution: input.execution,
    };
  }
  if (modelId === SPIKING_MODEL_ID) {
    const record = withDefaultRandomness(input.record as ReproducibilityRecord<SpikingNetworkParameters>);
    const summary = input.summary as SpikingNetworkRunSummary;
    return {
      modelId: SPIKING_MODEL_ID,
      laboratoryId: 'neurosynth',
      id,
      label: buildSpikingLabel(summary),
      recordedAt: record.recordedAt,
      record,
      summary,
      execution: input.execution,
    };
  }
  if (modelId === RATE_TIMING_MODEL_ID) {
    const record = withDefaultRandomness(input.record as ReproducibilityRecord<RateTimingParameters>);
    const summary = input.summary as RateTimingRunSummary;
    return {
      modelId: RATE_TIMING_MODEL_ID,
      laboratoryId: 'neurosynth',
      id,
      label: buildRateTimingLabel(summary),
      recordedAt: record.recordedAt,
      record,
      summary,
      execution: input.execution,
    };
  }
  if (modelId === DDM_MODEL_ID) {
    const record = withDefaultRandomness(input.record as ReproducibilityRecord<DdmParameters>);
    const summary = input.summary as DdmRunSummary;
    return {
      modelId: DDM_MODEL_ID,
      laboratoryId: 'cognition',
      id,
      label: buildDdmLabel(summary),
      recordedAt: record.recordedAt,
      record,
      summary,
      execution: input.execution,
    };
  }
  if (modelId === BASAL_GANGLIA_MODEL_ID) {
    const record = withDefaultRandomness(input.record as ReproducibilityRecord<BasalGangliaParameters>);
    const summary = input.summary as BasalGangliaRunSummary;
    return {
      modelId: BASAL_GANGLIA_MODEL_ID,
      laboratoryId: 'neuropath',
      id,
      label: buildBasalGangliaLabel(summary),
      recordedAt: record.recordedAt,
      record,
      summary,
      execution: input.execution,
    };
  }
  if (modelId === NEUROCHEM_MODEL_ID) {
    const record = withDefaultRandomness(input.record as ReproducibilityRecord<NeurochemParameters>);
    const summary = input.summary as NeurochemRunSummary;
    return {
      modelId: NEUROCHEM_MODEL_ID,
      laboratoryId: 'neurochem',
      id,
      label: buildNeurochemLabel(summary),
      recordedAt: record.recordedAt,
      record,
      summary,
      execution: input.execution,
    };
  }
  throw new Error(`Unsupported history model "${String(modelId)}".`);
}

/** Trim entries to the per-model and total caps, keeping stored order. */
export function capHistoryEntries(entries: readonly ExperimentHistoryEntry[]): ExperimentHistoryEntry[] {
  const counts = new Map<string, number>();
  const kept: ExperimentHistoryEntry[] = [];
  for (const entry of entries) {
    const count = counts.get(entry.modelId) ?? 0;
    if (count >= MAX_HISTORY_ENTRIES_PER_MODEL) continue;
    if (kept.length >= MAX_TOTAL_HISTORY_ENTRIES) break;
    counts.set(entry.modelId, count + 1);
    kept.push(entry);
  }
  return kept;
}

export { NEURAL_BAND_IDS };
