/**
 * PARAMETER LAB (M6) — one-dimensional controlled parameter sweeps.
 *
 * This module is a separate, versioned experiment layer over the existing
 * scientific engines. It does not implement model equations. Every sweep point
 * calls the same DISCOVERY experiment adapters (`executeExperiment`) that the
 * M5 Experiment Studio uses.
 *
 * Storage is separate from both per-lab run history (`neuroverse.history`) and
 * the experiment library (`neuroverse.experiments`): saved sweeps live in
 * `neuroverse.sweeps` (schema 1, at most 24 records).
 */
import { APP_VERSION } from '@/config/app';
import {
  ENGINE_SPEC_VERSION,
  isValidParameterValue,
  type RandomnessMode,
  type SimulationParameterValue,
  type SimulationParameters,
  type SimulationSettings,
  type ValidationIssue,
  type ValidationResult,
} from '@/engine/core';
import { validationIssue, validationResult } from '@/engine/core';
import {
  executeExperiment,
  getExperimentAdapter,
  listRunnableModels,
  requireExperimentAdapter,
} from './catalog';
import type { ExperimentModelAdapter, ExperimentSummary, JsonValue } from './types';

export const SWEEP_SCHEMA_VERSION = 1;
export const SWEEP_EXPORT_FORMAT = 'neuroverse.sweep';
export const SWEEP_LIBRARY_STORAGE_KEY = 'neuroverse.sweeps';
export const SWEEP_LIBRARY_SCHEMA_VERSION = 1;
export const MAX_SAVED_SWEEPS = 24;
export const MAX_SWEEP_POINTS = 25;
export const MIN_SWEEP_POINTS = 2;
export const MAX_SWEEP_IMPORT_CHARS = 2_000_000;
export const PARAMETER_LAB_NAME = 'PARAMETER LAB';

export type SweepPointStatus = 'completed' | 'failed';
export type SweepOrigin = 'local' | 'imported';
export type SweepSeedMode = 'fixed' | 'increment';

export const MIN_SWEEP_REPLICATES = 1;
export const MAX_SWEEP_REPLICATES = 5;
export const SWEEP_REPLICATE_POLICY_NOTE =
  'Multi-seed replicates are supported only for stochastic models that consume a seed. For each point, replicate r uses a deterministically derived seed: fixed policy → baseSeed + r; increment policy → baseSeed + pointIndex × replicateCount + r (r = 0 … replicateCount − 1). This keeps seeds explicit and reproducible. A deterministic model is rejected if more than one replicate is requested, because repeated runs at the same configuration are identical and are not independent samples.';

export interface SweepMetricDefinition {
  /** Stable metric identifier used in stored point results and sensitivity output. */
  readonly id: string;
  readonly label: string;
  readonly unit: string;
  readonly description: string;
  /** Top-level key in the model's actual run summary. */
  readonly summaryKey: string;
  /** Optional array index for summaries that store per-population or per-neuron values. */
  readonly arrayIndex?: number;
}

export interface SweepParameterMetadata {
  readonly modelId: string;
  readonly modelVersion: string;
  readonly parameterKey: string;
  readonly displayName: string;
  readonly description: string;
  readonly unit: string;
  readonly min: number;
  readonly max: number;
  readonly defaultValue: number;
  /** Display/input step hint in parameter units. */
  readonly step: number;
  /** Decimal places used when generating evenly spaced point values. */
  readonly precision: number;
  readonly integer: boolean;
  readonly constraints: readonly string[];
  readonly metrics: readonly SweepMetricDefinition[];
  readonly interpretationNotes: readonly string[];
}

export interface SweepSeedPolicy {
  readonly mode: SweepSeedMode;
  /** Base seed for seeded models. Unused (and stored as 0) for deterministic models. */
  readonly baseSeed: number;
  /** Independent seeded runs per sweep point (1–5). Omitted means 1. Seeded models only. */
  readonly replicateCount?: number;
}

export interface SweepConfig {
  readonly title: string;
  readonly researchQuestion: string;
  readonly modelId: string;
  readonly parameterKey: string;
  readonly min: number;
  readonly max: number;
  readonly pointCount: number;
  readonly seedPolicy: SweepSeedPolicy;
  /** Optional caller-supplied fixed overrides. Normally omitted, so model defaults stay fixed. */
  readonly fixedParameterOverrides?: SimulationParameters;
}

export interface SweepPointExecution {
  readonly executedAt: string;
  readonly computeTimeMs: number;
  readonly stepCount: number;
}

export interface SweepSummaryStatistics {
  readonly metricId: string;
  /** Number of completed replicates with a finite value for this metric. */
  readonly n: number;
  readonly mean: number | null;
  /** Sample standard deviation (denominator n − 1); null when n < 2. */
  readonly sampleStandardDeviation: number | null;
  readonly standardError: number | null;
  readonly median: number | null;
  readonly min: number | null;
  readonly max: number | null;
  /** Descriptive 95% t-interval for the mean of the simulated runs; null when n < 2. */
  readonly interval: SweepInterval | null;
  readonly note: string;
}

export interface SweepInterval {
  readonly method: 't-interval';
  readonly confidenceLevel: 0.95;
  readonly df: number;
  readonly lower: number;
  readonly upper: number;
  readonly note: string;
}

export interface SweepReplicateResult {
  readonly replicateIndex: number;
  readonly seedApplied: number;
  readonly seedUsed: number | null;
  readonly randomness: RandomnessMode | null;
  readonly status: SweepPointStatus;
  readonly error: string | null;
  readonly metrics: Readonly<Record<string, number | null>>;
  readonly summary: ExperimentSummary | null;
  readonly execution: SweepPointExecution | null;
}

export interface SweepPointResult {
  readonly index: number;
  readonly parameterValue: number;
  /** First replicate's seed passed in the model's seed parameter (or 0 for deterministic models). */
  readonly seedApplied: number;
  /** Seed actually consumed and reported by the first completed replicate; null when none was consumed. */
  readonly seedUsed: number | null;
  readonly randomness: RandomnessMode | null;
  readonly status: SweepPointStatus;
  readonly error: string | null;
  readonly parameters: Record<string, SimulationParameterValue>;
  readonly settings: SimulationSettings;
  readonly initialCondition: number | null;
  /** Mean across completed replicates for multi-seed points; the single run's metric otherwise. */
  readonly metrics: Readonly<Record<string, number | null>>;
  /** Actual compact engine summary of the first completed replicate; null for a failed point. */
  readonly summary: ExperimentSummary | null;
  readonly execution: SweepPointExecution | null;
  /** Per-seed replicate runs; present only when replicateCount > 1. */
  readonly replicates?: readonly SweepReplicateResult[];
  /** Per-metric summary statistics; present only when replicateCount > 1. */
  readonly statistics?: Readonly<Record<string, SweepSummaryStatistics | null>>;
}

export interface SweepSensitivitySegment {
  readonly segmentIndex: number;
  readonly fromIndex: number;
  readonly toIndex: number;
  readonly parameterFrom: number;
  readonly parameterTo: number;
  readonly metricFrom: number | null;
  readonly metricTo: number | null;
  readonly deltaParameter: number;
  readonly deltaMetric: number | null;
  readonly absoluteSensitivity: number | null;
  /** (Δy / y_left) / (Δx / x_left), only when both left-hand reference values are nonzero. */
  readonly normalizedSensitivity: number | null;
  readonly direction: 'increases' | 'decreases' | 'no change' | 'not available';
  readonly note: string;
}

export interface SweepMetricSensitivity {
  readonly metricId: string;
  readonly label: string;
  readonly unit: string;
  readonly segments: readonly SweepSensitivitySegment[];
  readonly overallDirection: 'increases' | 'decreases' | 'no change' | 'not available';
  readonly finitePointCount: number;
  readonly failedPointCount: number;
  readonly note: string;
}

export interface SweepExecutionRecord {
  readonly startedAt: string;
  readonly completedAt: string;
  readonly computeTimeMs: number;
  readonly appVersion: string;
  readonly engineVersion: string;
}

export interface SweepRecord {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly title: string;
  readonly researchQuestion: string;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly laboratoryId: string;
  readonly sweepParameter: {
    readonly key: string;
    readonly displayName: string;
    readonly description: string;
    readonly unit: string;
    readonly min: number;
    readonly max: number;
    readonly defaultValue: number;
    readonly step: number;
    readonly precision: number;
    readonly constraints: readonly string[];
    readonly interpretationNotes: readonly string[];
  };
  readonly range: {
    readonly min: number;
    readonly max: number;
    readonly pointCount: number;
  };
  readonly parameterValues: readonly number[];
  readonly fixedParameters: Record<string, SimulationParameterValue>;
  readonly settings: SimulationSettings;
  /** Seed parameter key for seeded models; null for deterministic models. */
  readonly seedParameterKey: string | null;
  readonly seedPolicy: SweepSeedPolicy;
  readonly metrics: readonly SweepMetricDefinition[];
  readonly points: readonly SweepPointResult[];
  readonly sensitivity: readonly SweepMetricSensitivity[];
  readonly execution: SweepExecutionRecord;
  readonly references: readonly string[];
  readonly limitations: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly origin: SweepOrigin;
  readonly importedAt?: string;
}

export interface SweepExportFile {
  readonly format: typeof SWEEP_EXPORT_FORMAT;
  readonly exportSchemaVersion: 1;
  readonly exportedAt: string;
  readonly application: { readonly name: 'NEUROVERSE'; readonly version: string };
  readonly engineSpecVersion: string;
  readonly sweep: SweepRecord;
}

export interface SweepImportResult {
  readonly ok: boolean;
  readonly record?: SweepRecord;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

export interface SweepRunOptions {
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: {
    readonly completed: number;
    readonly total: number;
    readonly index: number;
    readonly parameterValue: number;
  }) => void;
  readonly now?: () => Date;
  /** Monotonic clock in milliseconds, injectable for deterministic timing tests. */
  readonly clock?: () => number;
  readonly appVersion?: string;
}

/* ------------------------------------------------------------------ helpers */

function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => cloneValue(item)) as unknown as T;
  if (value !== null && typeof value === 'object') {
    const copy: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      copy[key] = cloneValue(item);
    }
    return copy as T;
  }
  return value;
}

function cloneParameters(params: SimulationParameters): SimulationParameters {
  return cloneValue(params);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value: unknown, max = 10000): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}

function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && !Number.isNaN(Date.parse(value));
}

function roundTo(value: number, precision: number): number {
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
}

function metric(
  id: string,
  label: string,
  unit: string,
  description: string,
  summaryKey: string,
  arrayIndex?: number,
): SweepMetricDefinition {
  return {
    id,
    label,
    unit,
    description,
    summaryKey,
    ...(arrayIndex !== undefined ? { arrayIndex } : {}),
  };
}

const LIF_METRICS: readonly SweepMetricDefinition[] = [
  metric('spikeCount', 'Spike count', 'spikes', 'Number of threshold crossings recorded in the simulated window.', 'spikeCount'),
  metric('firingRateHz', 'Firing rate', 'Hz', 'Spike count divided by the simulated duration in seconds.', 'firingRateHz'),
  metric('meanInterspikeIntervalMs', 'Mean interspike interval', 'ms', 'Mean interval between consecutive spikes. Null when fewer than two spikes occur.', 'meanInterspikeIntervalMs'),
  metric('finalVoltageMv', 'Final membrane potential', 'mV', 'Membrane potential at the end of the simulated window.', 'finalVoltageMv'),
];

const STDP_METRICS: readonly SweepMetricDefinition[] = [
  metric('pairDeltaWeight', 'Single-pair weight change', 'weight', 'Δw of the single evaluated pre/post pair, before clipping.', 'pairDeltaWeight'),
  metric('protocolWeightAfter', 'Protocol final weight', 'weight', 'Weight after every all-to-all pair update and clipping.', 'protocolWeightAfter'),
  metric('protocolWeightChange', 'Protocol net weight change', 'weight', 'Final minus initial protocol weight after clipping.', 'protocolWeightChange'),
  metric('clippedPairs', 'Clipped pairs', 'pairs', 'Number of pair updates that reached a weight bound.', 'clippedPairs'),
];

const HOPFIELD_METRICS: readonly SweepMetricDefinition[] = [
  metric('cueBitErrors', 'Cue bit errors', 'bits', 'Bits flipped in the corrupted cue before retrieval.', 'cueBitErrors'),
  metric('bitErrorsAfter', 'Retrieved bit errors', 'bits', 'Bits differing from the target after retrieval.', 'bitErrorsAfter'),
  metric('retrievalAccuracy', 'Retrieval accuracy', 'fraction', 'Fraction of bits matching the target pattern after retrieval (0–1).', 'retrievalAccuracy'),
  metric('energyFinal', 'Final energy', 'energy units', 'Energy of the final network state in this simplified binary model.', 'energyFinal'),
];

const ARTIFICIAL_METRICS: readonly SweepMetricDefinition[] = [
  metric('initialLoss', 'Initial MSE loss', 'MSE', 'Mean squared error on the four teaching samples before training.', 'initialLoss'),
  metric('finalLoss', 'Final MSE loss', 'MSE', 'Mean squared error on the same four teaching samples after training.', 'finalLoss'),
  metric('accuracy', 'Teaching accuracy', 'fraction', 'Fraction of the four teaching samples classified correctly (0–1).', 'accuracy'),
];

const SPIKING_METRICS: readonly SweepMetricDefinition[] = [
  metric('output1Spikes', 'Output 1 spike count', 'spikes', 'Spikes emitted by output neuron 1 in the simulated window.', 'outputSpikeCounts', 0),
  metric('output2Spikes', 'Output 2 spike count', 'spikes', 'Spikes emitted by output neuron 2 in the simulated window.', 'outputSpikeCounts', 1),
  metric('output1RateHz', 'Output 1 firing rate', 'Hz', 'Firing rate of output neuron 1 over the simulated window.', 'outputRatesHz', 0),
  metric('output2RateHz', 'Output 2 firing rate', 'Hz', 'Firing rate of output neuron 2 over the simulated window.', 'outputRatesHz', 1),
];

const RATE_TIMING_METRICS: readonly SweepMetricDefinition[] = [
  metric('regularCountInWindow', 'Regular train spikes in window', 'spikes', 'Spikes from the constructed regular train inside the half-open observation window.', 'regularCountInWindow'),
  metric('burstyCountInWindow', 'Bursty train spikes in window', 'spikes', 'Spikes from the constructed bursty train inside the half-open observation window.', 'burstyCountInWindow'),
  metric('regularRateHz', 'Regular train rate', 'Hz', 'Spikes in the window divided by the window duration.', 'regularRateHz'),
  metric('burstyRateHz', 'Bursty train rate', 'Hz', 'Spikes in the window divided by the window duration.', 'burstyRateHz'),
];

const DDM_METRICS: readonly SweepMetricDefinition[] = [
  metric('upperProportion', 'Upper-choice proportion', 'fraction', 'Fraction of all simulated trials choosing the upper boundary (0–1).', 'upperProportion'),
  metric('timeoutProportion', 'Timeout proportion', 'fraction', 'Fraction of all simulated trials that reached neither boundary (0–1).', 'timeoutProportion'),
  metric('meanDecisionTimeMs', 'Mean decision time', 'ms', 'Mean decision time over completed trials only. Null when no trial completed.', 'meanDecisionTimeMs'),
  metric('meanReactionTimeMs', 'Mean reaction time', 'ms', 'Mean reaction time over completed trials only. Null when no trial completed.', 'meanReactionTimeMs'),
];

const WAVES_METRICS: readonly SweepMetricDefinition[] = [
  metric('peakFrequencyHz', 'Dominant peak frequency', 'Hz', 'Frequency bin of the largest non-DC amplitude-spectrum peak.', 'peakFrequencyHz'),
  metric('peakAmplitudeMv', 'Peak amplitude', 'mV', 'Coherent-gain-corrected amplitude at the dominant bin.', 'peakAmplitudeMv'),
  metric('rmsMv', 'RMS amplitude', 'mV', 'Root mean square of the analysed synthetic signal.', 'rmsMv'),
];

const BASAL_GANGLIA_METRICS: readonly SweepMetricDefinition[] = [
  metric('finalOutputActivity', 'Final GPi/SNr output', 'a.u.', 'Final activity of the GPi/SNr output population (index 5).', 'finalActivities', 5),
  metric('finalThalamusActivity', 'Final thalamus activity', 'a.u.', 'Final activity of the thalamus population (index 6).', 'finalActivities', 6),
  metric('meanOutputActivity', 'Mean GPi/SNr output', 'a.u.', 'Mean output activity over all recorded steps (index 5).', 'meanActivities', 5),
];

const NEUROCHEM_METRICS: readonly SweepMetricDefinition[] = [
  metric('peakConcentration', 'Peak concentration', 'a.u.', 'Maximum modelled concentration in the window.', 'peakConcentration'),
  metric('peakOccupancy', 'Peak receptor occupancy', 'fraction', 'Maximum equilibrium occupancy θ = C/(K_d + C) (0–1).', 'peakOccupancy'),
  metric('halfRecoveryMs', 'Half-recovery time', 'ms', 'Time after peak to fall to half the peak concentration. Null if not reached.', 'halfRecoveryMs'),
  metric('finalConcentration', 'Final concentration', 'a.u.', 'Modelled concentration at the end of the simulated window.', 'finalConcentration'),
];

const COMMON_CONSTRAINTS = [
  'Only finite numeric values are accepted.',
  'Generated sweep points must stay inside the parameter bounds declared by the registered model schema.',
  'All non-swept parameters stay fixed at the model defaults (or explicit fixed overrides) for every point.',
] as const;

/* ------------------------------------------------- parameter allowlist */

/**
 * Explicit allowlist of scientifically meaningful sweep parameters. Seed
 * parameters, counters, identifiers, text fields, arrays, option fields, and
 * internal configuration are intentionally excluded. Bounds and defaults must
 * match the actual parameter schemas; unit tests check this alignment.
 */
export const SWEEP_PARAMETER_METADATA: readonly SweepParameterMetadata[] = [
  {
    modelId: 'neurogenesis-lif',
    modelVersion: '1.0.0',
    parameterKey: 'currentAmplitude',
    displayName: 'Current amplitude',
    description: 'Constant current, step level, or pulse amplitude injected into the LIF membrane.',
    unit: 'nA',
    min: -5,
    max: 10,
    defaultValue: 2,
    step: 0.1,
    precision: 3,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Negative values are inhibitory; positive values drive the membrane toward threshold.'],
    metrics: LIF_METRICS,
    interpretationNotes: [
      'In the LIF rule, injected current shifts the steady-state voltage to V_rest + R·I; a larger current can shorten the time to threshold or produce more spikes within the window.',
      'Whether a spike occurs also depends on threshold, reset, refractory period, membrane time constant, and the protocol timing, which are held fixed here.',
    ],
  },
  {
    modelId: 'neurogenesis-lif',
    modelVersion: '1.0.0',
    parameterKey: 'membraneResistance',
    displayName: 'Membrane resistance',
    description: 'Input resistance R that converts injected current into a steady-state voltage shift.',
    unit: 'MΩ',
    min: 1,
    max: 100,
    defaultValue: 10,
    step: 1,
    precision: 2,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must be greater than zero.'],
    metrics: LIF_METRICS,
    interpretationNotes: [
      'For a fixed injected current, larger resistance gives a larger steady-state depolarization R·I and therefore a stronger drive toward threshold.',
      'Resistance alone does not set response speed in this model; membrane time constant is a separate fixed parameter.',
    ],
  },
  {
    modelId: 'neurogenesis-lif',
    modelVersion: '1.0.0',
    parameterKey: 'membraneTimeConstant',
    displayName: 'Membrane time constant',
    description: 'Leak time constant τ_m = R·C that sets how quickly the passive membrane relaxes.',
    unit: 'ms',
    min: 1,
    max: 100,
    defaultValue: 20,
    step: 1,
    precision: 2,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must be greater than zero.'],
    metrics: LIF_METRICS,
    interpretationNotes: [
      'A longer time constant makes the membrane integrate current over a longer window, slowing both charging and relaxation.',
      'The effect on spike count depends on the injected-current protocol and duration held fixed in the sweep.',
    ],
  },
  {
    modelId: 'memora-stdp',
    modelVersion: '1.0.0',
    parameterKey: 'aPlus',
    displayName: 'Potentiation amplitude A+',
    description: 'Weight increment for a pre-before-post spike pair at Δt → 0+.',
    unit: 'weight',
    min: 0.001,
    max: 0.5,
    defaultValue: 0.05,
    step: 0.005,
    precision: 4,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must be greater than zero.'],
    metrics: STDP_METRICS,
    interpretationNotes: [
      'A+ scales the exponential potentiation branch; larger A+ increases positive pair updates until clipping at w_max limits the observed change.',
      'In the all-to-all protocol, clipping after each pair means changes in A+ can interact with depression and weight bounds.',
    ],
  },
  {
    modelId: 'memora-stdp',
    modelVersion: '1.0.0',
    parameterKey: 'aMinus',
    displayName: 'Depression amplitude A−',
    description: 'Weight decrement for a post-before-pre spike pair at Δt → 0−.',
    unit: 'weight',
    min: 0.001,
    max: 0.5,
    defaultValue: 0.05,
    step: 0.005,
    precision: 4,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must be greater than zero.'],
    metrics: STDP_METRICS,
    interpretationNotes: [
      'A− scales the exponential depression branch; larger A− makes post-before-pre updates more negative until w_min clips them.',
      'The single-pair change uses only aPlus or aMinus depending on the sign of Δt; the multi-pair protocol mixes both branches.',
    ],
  },
  {
    modelId: 'memora-stdp',
    modelVersion: '1.0.0',
    parameterKey: 'tauPlusMs',
    displayName: 'Potentiation time constant τ+',
    description: 'Decay time constant of the potentiation branch for Δt > 0.',
    unit: 'ms',
    min: 1,
    max: 100,
    defaultValue: 20,
    step: 1,
    precision: 2,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must be greater than zero.'],
    metrics: STDP_METRICS,
    interpretationNotes: [
      'A larger τ+ widens the potentiation window, so pre-before-post pairs at a given positive Δt receive a larger update.',
      'Changing τ+ does not affect depressing pairs (Δt < 0), which use the fixed τ−.',
    ],
  },
  {
    modelId: 'memora-hopfield',
    modelVersion: '1.0.0',
    parameterKey: 'noiseProbability',
    displayName: 'Cue flip probability',
    description: 'Independent per-neuron probability that a cue bit is flipped before retrieval.',
    unit: 'probability',
    min: 0,
    max: 0.5,
    defaultValue: 0.2,
    step: 0.01,
    precision: 3,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between 0 and 0.5.', 'At 0 no random numbers are drawn and the seed is unused; above 0 each point uses the seeded mulberry32 stream.'],
    metrics: HOPFIELD_METRICS,
    interpretationNotes: [
      'Larger flip probability produces more corrupted cues and usually more retrieval errors, but a single run per condition is not a statistical estimate of recall probability.',
      'With the seed policy fixed, every point starts from the same seeded corruption stream; incrementing the seed changes random draws across points as well as noise level.',
      'This is a simplified binary associative memory with a capacity limit, not a model of human memory.',
    ],
  },
  {
    modelId: 'neurosynth-artificial-network',
    modelVersion: '1.0.0',
    parameterKey: 'learningRate',
    displayName: 'Learning rate η',
    description: 'Step size of full-batch gradient descent on the mean squared error loss.',
    unit: 'dimensionless',
    min: 0.001,
    max: 1,
    defaultValue: 0.5,
    step: 0.01,
    precision: 4,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between 0.001 and 1.'],
    metrics: ARTIFICIAL_METRICS,
    interpretationNotes: [
      'The learning rate scales each full-batch weight update; too small can leave high loss after the fixed epoch budget, while too large can make training unstable in this small network.',
      'Loss and accuracy are measured only on the fixed four-sample teaching set, not on held-out data, and initial weights use the fixed default seed.',
    ],
  },
  {
    modelId: 'neurosynth-artificial-network',
    modelVersion: '1.0.0',
    parameterKey: 'epochs',
    displayName: 'Training epochs',
    description: 'Number of full-batch gradient-descent updates applied to the network.',
    unit: 'epochs',
    min: 1,
    max: 2000,
    defaultValue: 800,
    step: 10,
    precision: 0,
    integer: true,
    constraints: [...COMMON_CONSTRAINTS, 'Must be an integer between 1 and 2000.', 'Integer sweep points must be unique; reduce the point count if the range is narrow.'],
    metrics: ARTIFICIAL_METRICS,
    interpretationNotes: [
      'More epochs apply more weight updates with the same teaching set and learning rate; loss can fall, plateau, or fluctuate depending on the learning rate.',
      'Training longer does not change the four-sample evaluation set and is not evidence of generalisation.',
    ],
  },
  {
    modelId: 'neurosynth-spiking-network',
    modelVersion: '1.0.0',
    parameterKey: 'rate1Hz',
    displayName: 'Input 1 firing rate',
    description: 'Mean firing rate of presynaptic input train 1 driving the spiking network.',
    unit: 'Hz',
    min: 5,
    max: 200,
    defaultValue: 40,
    step: 1,
    precision: 1,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between 5 and 200 Hz.'],
    metrics: SPIKING_METRICS,
    interpretationNotes: [
      'In regular mode, higher input rate delivers more presynaptic spikes (spaced closer together) and therefore more synaptic current events per unit time.',
      'Output firing depends on all six weights, the LIF threshold rule, and the dt-dependent synaptic current approximation; the default input mode is regular and deterministic.',
    ],
  },
  {
    modelId: 'neurosynth-spiking-network',
    modelVersion: '1.0.0',
    parameterKey: 'w11',
    displayName: 'Weight input 1 → output 1',
    description: 'Current-based synaptic weight from input 1 to output neuron 1.',
    unit: 'nA',
    min: -10,
    max: 10,
    defaultValue: 1,
    step: 0.1,
    precision: 2,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between −10 and 10 nA. Positive is excitatory; negative is inhibitory.'],
    metrics: SPIKING_METRICS,
    interpretationNotes: [
      'Each spike from input 1 adds w11 to a current-based synapse that decays with the fixed 10 ms time constant; the summed current drives the LIF output neuron.',
      'Because current is held constant within each LIF timestep, the exact spike pattern can depend on dt; dt is held fixed in the sweep.',
    ],
  },
  {
    modelId: 'neurosynth-spiking-network',
    modelVersion: '1.0.0',
    parameterKey: 'w21',
    displayName: 'Weight input 2 → output 1',
    description: 'Current-based synaptic weight from input 2 to output neuron 1.',
    unit: 'nA',
    min: -10,
    max: 10,
    defaultValue: 1.5,
    step: 0.1,
    precision: 2,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between −10 and 10 nA. Positive is excitatory; negative is inhibitory.'],
    metrics: SPIKING_METRICS,
    interpretationNotes: [
      'w21 scales the current contributed by each spike in input train 2; linear summation with the other inputs happens before the LIF threshold rule.',
      'A single parameter change alters output firing through a nonlinear threshold and reset process, so the response need not be proportional to weight.',
    ],
  },
  {
    modelId: 'neurosynth-rate-vs-timing',
    modelVersion: '1.0.0',
    parameterKey: 'windowDurationMs',
    displayName: 'Observation window length',
    description: 'Length T of the half-open observation window over constructed spike trains.',
    unit: 'ms',
    min: 10,
    max: 400,
    defaultValue: 400,
    step: 5,
    precision: 1,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between 10 and 400 ms and end at or before 400 ms; window start is fixed at 0 ms.'],
    metrics: RATE_TIMING_METRICS,
    interpretationNotes: [
      'Both constructed trains contain 8 spikes in 400 ms, but shortening the window changes how many spikes each train contributes and therefore their firing-rate estimates.',
      'This is a deterministic demonstration with hand-constructed spike trains; equal or unequal windowed rates do not prove how any real neuron encodes information.',
    ],
  },
  {
    modelId: 'cognition-ddm',
    modelVersion: '1.0.0',
    parameterKey: 'driftRate',
    displayName: 'Drift rate',
    description: 'Mean evidence-accumulation rate v toward the upper boundary.',
    unit: 'ev/s',
    min: -10,
    max: 10,
    defaultValue: 1.2,
    step: 0.1,
    precision: 2,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between −10 and +10 evidence per second.'],
    metrics: DDM_METRICS,
    interpretationNotes: [
      'In dx = v dt + σ dW, a larger positive drift moves evidence toward the upper boundary faster on average; negative drift favours the lower boundary.',
      'Each point runs the configured number of seeded trials. The observed proportions carry Monte Carlo variability and are not participant data or a psychological trait estimate.',
    ],
  },
  {
    modelId: 'cognition-ddm',
    modelVersion: '1.0.0',
    parameterKey: 'noiseSigma',
    displayName: 'Noise magnitude',
    description: 'Diffusion magnitude σ of the stochastic evidence process.',
    unit: 'ev/√s',
    min: 0,
    max: 10,
    defaultValue: 1.5,
    step: 0.1,
    precision: 2,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between 0 and 10. At σ = 0 no random numbers are drawn and the seed is unused.'],
    metrics: DDM_METRICS,
    interpretationNotes: [
      'Larger σ adds more trial-to-trial variability and can increase timeouts, but with a finite trial count the observed proportions fluctuate.',
      'With a fixed seed, random increments share the same underlying stream across sweep points; changing σ scales noise rather than making trials independent across points.',
    ],
  },
  {
    modelId: 'cognition-ddm',
    modelVersion: '1.0.0',
    parameterKey: 'boundarySeparation',
    displayName: 'Boundary separation',
    description: 'Half-separation a of the symmetric decision boundaries ±a.',
    unit: 'ev',
    min: 0.1,
    max: 5,
    defaultValue: 1.2,
    step: 0.05,
    precision: 2,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between 0.1 and 5. Changing a also changes starting evidence because x(0) = (2z − 1)·a at fixed z.'],
    metrics: DDM_METRICS,
    interpretationNotes: [
      'Wider boundaries generally lengthen decisions and can increase timeouts; completed-trial proportions and mean times reflect both the boundary and the fixed drift/noise.',
      'Because the starting point is relative (z fixed at 0.5 by default), changing a rescales starting evidence; this is part of the implemented model.',
    ],
  },
  {
    modelId: 'waves-synthetic-spectrum',
    modelVersion: '1.0.0',
    parameterKey: 'noiseLevelMv',
    displayName: 'Noise level σ',
    description: 'Standard deviation of additive seeded Gaussian noise in the synthetic signal.',
    unit: 'mV',
    min: 0,
    max: 10,
    defaultValue: 0.15,
    step: 0.05,
    precision: 3,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between 0 and 10 mV. At σ = 0 no random numbers are drawn and the seed is unused.'],
    metrics: WAVES_METRICS,
    interpretationNotes: [
      'Higher noise adds variance to the synthetic signal and raises the broadband spectral floor, which can shift the detected dominant peak when a sinusoid is weak.',
      'The underlying sinusoids, sample rate, window, and filter stay fixed. All signals are synthetic and are not clinical EEG or patient recordings.',
    ],
  },
  {
    modelId: 'neuropath-basal-ganglia',
    modelVersion: '1.0.0',
    parameterKey: 'corticalInput',
    displayName: 'Cortical input',
    description: 'Normalised excitatory input u to the cortical population.',
    unit: 'a.u.',
    min: 0,
    max: 2,
    defaultValue: 1,
    step: 0.05,
    precision: 2,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between 0 and 2 arbitrary units.'],
    metrics: BASAL_GANGLIA_METRICS,
    interpretationNotes: [
      'Cortical input drives the cortex, direct, indirect, and STN routes with different fixed weights; because populations use rectified rates max(0, net), responses are piecewise nonlinear.',
      'This reduced educational rate circuit is not a model of Parkinson’s disease and has no clinical or diagnostic meaning.',
    ],
  },
  {
    modelId: 'neuropath-basal-ganglia',
    modelVersion: '1.0.0',
    parameterKey: 'directPathwayGain',
    displayName: 'Direct-pathway gain',
    description: 'Multiplier on cortical drive to direct-pathway striatal neurons.',
    unit: '×',
    min: 0,
    max: 2,
    defaultValue: 1,
    step: 0.05,
    precision: 2,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between 0 and 2.'],
    metrics: BASAL_GANGLIA_METRICS,
    interpretationNotes: [
      'The direct pathway inhibits GPi/SNr output; stronger direct-pathway gain tends to lower output activity and release thalamus, subject to rectification and the rest of the loop.',
      'This is one parameter in a simplified seven-population rate circuit, not a treatment target or clinical prediction.',
    ],
  },
  {
    modelId: 'neuropath-basal-ganglia',
    modelVersion: '1.0.0',
    parameterKey: 'dopamineModulation',
    displayName: 'Effective dopamine modulation',
    description: 'Effective modulation d scaling direct drive by d and indirect drive by (1.5 − 0.5·d).',
    unit: 'a.u.',
    min: 0,
    max: 1.5,
    defaultValue: 1,
    step: 0.05,
    precision: 2,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between 0 and 1.5. Baseline is 1.0.'],
    metrics: BASAL_GANGLIA_METRICS,
    interpretationNotes: [
      'Lower d weakens direct-pathway cortical drive and strengthens indirect-pathway drive; in this reduced circuit that tends to raise GPi/SNr output and lower thalamus.',
      'd is one effective control in a simplified model, not a measured dopamine concentration, drug dose, or disease state.',
    ],
  },
  {
    modelId: 'neurochem-release-occupancy',
    modelVersion: '1.0.0',
    parameterKey: 'releaseMagnitude',
    displayName: 'Release magnitude',
    description: 'Release rate R during the rectangular release pulse.',
    unit: 'a.u./s',
    min: 0,
    max: 10,
    defaultValue: 2,
    step: 0.1,
    precision: 2,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between 0 and 10 a.u./s. Zero release gives zero concentration and occupancy throughout.'],
    metrics: NEUROCHEM_METRICS,
    interpretationNotes: [
      'With fixed clearance and K_d, a larger release magnitude raises concentration during the pulse and therefore occupancy θ = C/(K_d + C), which saturates below 1.',
      'Concentrations and release rates are arbitrary model units, not measured doses or neurotransmitter concentrations.',
    ],
  },
  {
    modelId: 'neurochem-release-occupancy',
    modelVersion: '1.0.0',
    parameterKey: 'clearanceRatePerS',
    displayName: 'Clearance rate k_c',
    description: 'First-order clearance rate constant in dC/dt = R(t) − k_c·C.',
    unit: '1/s',
    min: 0.1,
    max: 20,
    defaultValue: 2,
    step: 0.1,
    precision: 2,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between 0.1 and 20 /s.'],
    metrics: NEUROCHEM_METRICS,
    interpretationNotes: [
      'Larger k_c removes concentration faster after the pulse and lowers peak concentration; half-recovery may be reported as unavailable if the sampled curve never falls to half its peak inside the window.',
      'Clearance lumps diffusion, uptake, and enzymatic removal into one arbitrary-unit exponential rate; it is not a drug clearance value.',
    ],
  },
  {
    modelId: 'neurochem-release-occupancy',
    modelVersion: '1.0.0',
    parameterKey: 'receptorKd',
    displayName: 'Receptor K_d',
    description: 'Dissociation constant K_d for equilibrium occupancy θ = C/(K_d + C).',
    unit: 'a.u.',
    min: 0.05,
    max: 5,
    defaultValue: 0.5,
    step: 0.05,
    precision: 2,
    integer: false,
    constraints: [...COMMON_CONSTRAINTS, 'Must lie between 0.05 and 5 a.u. Lower K_d means higher affinity.'],
    metrics: NEUROCHEM_METRICS,
    interpretationNotes: [
      'K_d changes occupancy without changing concentration: lower K_d gives higher occupancy at the same C, and θ = 0.5 when C = K_d.',
      'Binding kinetics, cooperativity, desensitisation, and downstream currents are not modelled; occupancy is not a clinical effect.',
    ],
  },
];

const METADATA_BY_MODEL = new Map<string, SweepParameterMetadata[]>();
for (const item of SWEEP_PARAMETER_METADATA) {
  const list = METADATA_BY_MODEL.get(item.modelId) ?? [];
  list.push(item);
  METADATA_BY_MODEL.set(item.modelId, list);
}

export function listSweepModels(): readonly ExperimentModelAdapter[] {
  return listRunnableModels();
}

export function listSweepMetadataForModel(modelId: string): readonly SweepParameterMetadata[] {
  return METADATA_BY_MODEL.get(modelId) ?? [];
}

export function getSweepMetadata(modelId: string, parameterKey: string): SweepParameterMetadata | undefined {
  return SWEEP_PARAMETER_METADATA.find(
    (item) => item.modelId === modelId && item.parameterKey === parameterKey,
  );
}

/** JSON-safe metadata snapshot used by stored sweep records and research packages. */
export function sweepParameterSnapshot(metadata: SweepParameterMetadata): SweepRecord['sweepParameter'] {
  return buildFixedMetadataSnapshot(metadata);
}

/** True when a model exposes an internal seeded random stream for some configuration. */
export function modelHasSeedParameter(adapter: ExperimentModelAdapter): boolean {
  return adapter.seed.mode === 'parameter' && adapter.seed.parameterKey !== null;
}

function seedMaxForAdapter(adapter: ExperimentModelAdapter): number {
  const key = adapter.seed.parameterKey;
  const spec = key ? adapter.parameters.find((item) => item.key === key) : undefined;
  return spec?.max ?? 4294967295;
}

function defaultSeedForAdapter(adapter: ExperimentModelAdapter): number {
  if (!modelHasSeedParameter(adapter)) return 0;
  const key = adapter.seed.parameterKey as string;
  const value = adapter.defaults[key];
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value;
  return 0;
}

function formatDefaultTitle(metadata: SweepParameterMetadata, adapter: ExperimentModelAdapter): string {
  return `${metadata.displayName} sweep · ${adapter.modelName}`;
}

function formatDefaultQuestion(metadata: SweepParameterMetadata): string {
  const range = `[${metadata.min}, ${metadata.max}] ${metadata.unit}`;
  return `How does ${metadata.displayName} (${metadata.parameterKey}) change the implemented model outputs across ${range} while all other parameters stay fixed?`;
}

/** Build a valid starting configuration for a model's first allowlisted parameter. */
export function defaultSweepConfig(modelId: string, parameterKey?: string): SweepConfig {
  const adapter = requireExperimentAdapter(modelId);
  const metadata = parameterKey
    ? getSweepMetadata(modelId, parameterKey)
    : listSweepMetadataForModel(modelId)[0];
  if (!metadata) {
    throw new Error(`No approved sweep parameters exist for model "${modelId}"${parameterKey ? ` and key "${parameterKey}"` : ''}.`);
  }
  const dataMin = metadata.min;
  const dataMax = metadata.max;
  // Use a bounded range inside the schema bounds; for possibly large ranges pick a readable subset.
  let min = dataMin;
  let max = dataMax;
  if (dataMin < 0 && dataMax > 0) {
    min = Math.max(dataMin, -Math.abs(dataMax));
    max = Math.min(dataMax, Math.abs(dataMax));
  }
  if (max - min < metadata.step * 4 && metadata.max - metadata.min >= metadata.step * 4) {
    min = metadata.min;
    max = metadata.max;
  }
  return {
    title: formatDefaultTitle(metadata, adapter),
    researchQuestion: formatDefaultQuestion(metadata),
    modelId,
    parameterKey: metadata.parameterKey,
    min: roundTo(min, metadata.precision),
    max: roundTo(max, metadata.precision),
    pointCount: 5,
    seedPolicy: {
      mode: 'fixed',
      baseSeed: defaultSeedForAdapter(adapter),
    },
  };
}

export function fixedParametersForConfig(config: SweepConfig): SimulationParameters {
  const adapter = requireExperimentAdapter(config.modelId);
  const params = cloneParameters(adapter.defaults);
  const metadata = getSweepMetadata(config.modelId, config.parameterKey);
  if (metadata && Object.prototype.hasOwnProperty.call(params, metadata.parameterKey) && isFiniteNumber(params[metadata.parameterKey])) {
    params[metadata.parameterKey] = metadata.defaultValue;
  }
  if (isObject(config.fixedParameterOverrides)) {
    const seedKey = modelHasSeedParameter(adapter) ? adapter.seed.parameterKey : null;
    for (const [key, value] of Object.entries(config.fixedParameterOverrides)) {
      if (key === config.parameterKey || key === seedKey) continue;
      if (!Object.prototype.hasOwnProperty.call(params, key)) continue;
      if (isValidParameterValue(value)) {
        params[key] = cloneValue(value);
      }
    }
  }
  if (modelHasSeedParameter(adapter)) {
    const key = adapter.seed.parameterKey as string;
    const base = config.seedPolicy.baseSeed;
    params[key] = Number.isFinite(base) ? base : defaultSeedForAdapter(adapter);
  }
  return params;
}

/** Generate evenly spaced sweep values rounded to the metadata precision. */
export function buildParameterValues(
  metadata: Pick<SweepParameterMetadata, 'min' | 'max' | 'precision' | 'integer'>,
  min: number,
  max: number,
  pointCount: number,
): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) return [];
  if (!Number.isInteger(pointCount) || pointCount < MIN_SWEEP_POINTS) return [];
  const precision = Math.max(0, Math.min(10, metadata.precision));
  const values: number[] = [];
  for (let index = 0; index < pointCount; index += 1) {
    const raw = min + ((max - min) * index) / (pointCount - 1);
    let value = roundTo(raw, precision);
    if (metadata.integer) value = Math.round(raw);
    if (index === 0) value = metadata.integer ? Math.round(min) : roundTo(min, precision);
    if (index === pointCount - 1) value = metadata.integer ? Math.round(max) : roundTo(max, precision);
    values.push(value);
  }
  return values;
}

/** Effective number of independent runs per point. Deterministic models always use 1. */
export function effectiveReplicateCount(
  seedPolicy: Pick<SweepSeedPolicy, 'replicateCount'> | undefined,
  adapter: ExperimentModelAdapter,
): number {
  if (!modelHasSeedParameter(adapter)) return 1;
  const raw = seedPolicy?.replicateCount;
  if (raw === undefined) return 1;
  if (!Number.isInteger(raw)) return 1;
  return Math.max(MIN_SWEEP_REPLICATES, Math.min(MAX_SWEEP_REPLICATES, raw));
}

/**
 * Deterministically derive the seed for one replicate. With replicateCount = 1
 * this is identical to the original single-seed policy (fixed → baseSeed;
 * increment → baseSeed + index). With R > 1: fixed → baseSeed + r;
 * increment → baseSeed + index × R + r.
 */
export function replicateSeedForPoint(
  seedPolicy: SweepSeedPolicy,
  index: number,
  replicate: number,
  adapter: ExperimentModelAdapter,
): number {
  if (!modelHasSeedParameter(adapter)) return 0;
  const count = effectiveReplicateCount(seedPolicy, adapter);
  const r = Math.max(0, Math.min(count - 1, Math.trunc(replicate)));
  const pointBase =
    seedPolicy.mode === 'increment' ? seedPolicy.baseSeed + index * count : seedPolicy.baseSeed;
  return pointBase + r;
}

export function seedForPoint(seedPolicy: SweepSeedPolicy, index: number, adapter: ExperimentModelAdapter): number {
  return replicateSeedForPoint(seedPolicy, index, 0, adapter);
}

/** Two-sided 95% t critical values for small degrees of freedom. */
const T_CRITICAL_95: Readonly<Record<number, number>> = {
  1: 12.706, 2: 4.303, 3: 3.182, 4: 2.776, 5: 2.571, 6: 2.447, 7: 2.365, 8: 2.306,
  9: 2.262, 10: 2.228, 11: 2.201, 12: 2.179, 13: 2.16, 14: 2.145, 15: 2.131, 16: 2.12,
  17: 2.11, 18: 2.101, 19: 2.093, 20: 2.086, 25: 2.06, 30: 2.042,
};

export const SWEEP_INTERVAL_NOTE =
  '95% t-interval (mean ± t(0.975, n − 1) · s/√n) for the mean of the simulated replicate runs. It describes run-to-run variation of this stochastic model only. It is not a biological, experimental, or population confidence interval and says nothing about real-world uncertainty.';

/**
 * Descriptive statistics across completed replicate values for one metric.
 * Missing/failed values are excluded and counted by n; nothing is imputed.
 * Sample SD uses n − 1. With n < 2 the SD, standard error, and interval are null.
 * Zero observed variance gives SD = 0 and an interval that collapses to the mean.
 */
export function computeMetricSummary(
  metricId: string,
  values: readonly (number | null | undefined)[],
): SweepSummaryStatistics {
  const finiteValues = values.filter(
    (value): value is number => typeof value === 'number' && Number.isFinite(value),
  );
  const n = finiteValues.length;
  if (n === 0) {
    return {
      metricId,
      n: 0,
      mean: null,
      sampleStandardDeviation: null,
      standardError: null,
      median: null,
      min: null,
      max: null,
      interval: null,
      note: 'No completed replicate produced a finite value for this metric.',
    };
  }
  const sorted = [...finiteValues].sort((a, b) => a - b);
  const mean = finiteValues.reduce((sum, value) => sum + value, 0) / n;
  const median =
    n % 2 === 1
      ? (sorted[(n - 1) / 2] as number)
      : ((sorted[n / 2 - 1] as number) + (sorted[n / 2] as number)) / 2;
  const min = sorted[0] as number;
  const max = sorted[n - 1] as number;
  if (n < 2) {
    return {
      metricId,
      n,
      mean,
      sampleStandardDeviation: null,
      standardError: null,
      median,
      min,
      max,
      interval: null,
      note: 'Only one valid run: standard deviation, standard error, and the uncertainty interval need at least two runs.',
    };
  }
  let sumSquares = 0;
  for (const value of finiteValues) sumSquares += (value - mean) * (value - mean);
  const variance = sumSquares / (n - 1);
  const sd = variance > 0 ? Math.sqrt(variance) : 0;
  const se = sd / Math.sqrt(n);
  const df = n - 1;
  const t = T_CRITICAL_95[df] ?? 1.96;
  const halfWidth = t * se;
  const zeroVariance = sd === 0;
  return {
    metricId,
    n,
    mean,
    sampleStandardDeviation: sd,
    standardError: se,
    median,
    min,
    max,
    interval: {
      method: 't-interval',
      confidenceLevel: 0.95,
      df,
      lower: mean - halfWidth,
      upper: mean + halfWidth,
      note: zeroVariance
        ? 'All completed replicates produced the same value (zero observed variance), so the 95% t-interval collapses to the mean. It does not prove the absence of variation.'
        : SWEEP_INTERVAL_NOTE,
    },
    note: zeroVariance
      ? 'Zero observed variance across completed replicates; the 95% t-interval collapses to the mean.'
      : 'Descriptive summary across completed replicate runs; missing values are excluded and nothing is imputed.',
  };
}

/** Per-metric statistics for one sweep point from its replicate runs. */
export function computePointStatistics(
  metricIds: readonly string[],
  replicates: readonly SweepReplicateResult[],
): Record<string, SweepSummaryStatistics | null> {
  const completed = replicates.filter((item) => item.status === 'completed');
  const statistics: Record<string, SweepSummaryStatistics | null> = {};
  for (const metricId of metricIds) {
    statistics[metricId] = computeMetricSummary(
      metricId,
      completed.map((replicate) => replicate.metrics[metricId] ?? null),
    );
  }
  return statistics;
}

/* ------------------------------------------------------------- validation */

function metadataIssue(path: string, message: string): ValidationIssue {
  return validationIssue(path, message);
}

/**
 * Validate a sweep configuration against allowlist metadata and every actual
 * point's model validator. This does not run any model simulation.
 */
export function validateSweepConfig(config: SweepConfig): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (!isNonEmptyString(config.title, 300)) {
    issues.push(metadataIssue('title', 'Sweep title is required and must be at most 300 characters.'));
  }
  if (typeof config.researchQuestion !== 'string' || config.researchQuestion.length > 5000) {
    issues.push(metadataIssue('researchQuestion', 'Research question must be at most 5,000 characters.'));
  }
  const adapter = getExperimentAdapter(config.modelId);
  if (!adapter) {
    issues.push(metadataIssue('modelId', 'Select one of the ten registered computational models.'));
    return validationResult(issues);
  }
  const metadata = getSweepMetadata(config.modelId, config.parameterKey);
  if (!metadata) {
    issues.push(
      metadataIssue(
        'parameterKey',
        'Select an approved numeric sweep parameter. Identifiers, seeds, counters, text fields, and array fields are excluded.',
      ),
    );
    return validationResult(issues);
  }
  if (metadata.modelVersion !== adapter.modelVersion) {
    issues.push(
      metadataIssue(
        'parameterKey',
        `The sweep metadata was written for ${config.modelId} v${metadata.modelVersion}, but the installed model is v${adapter.modelVersion}.`,
      ),
    );
  }
  if (!isFiniteNumber(config.min) || !isFiniteNumber(config.max)) {
    issues.push(metadataIssue('range', 'Minimum and maximum must be finite numbers.'));
  } else {
    if (config.min < metadata.min) {
      issues.push(metadataIssue('min', `Minimum must be at least ${metadata.min} ${metadata.unit}.`));
    }
    if (config.min > metadata.max) {
      issues.push(metadataIssue('min', `Minimum must be at most ${metadata.max} ${metadata.unit}.`));
    }
    if (config.max < metadata.min) {
      issues.push(metadataIssue('max', `Maximum must be at least ${metadata.min} ${metadata.unit}.`));
    }
    if (config.max > metadata.max) {
      issues.push(metadataIssue('max', `Maximum must be at most ${metadata.max} ${metadata.unit}.`));
    }
    if (config.min >= config.max) {
      issues.push(metadataIssue('max', 'Maximum must be greater than minimum.'));
    }
  }
  if (!Number.isInteger(config.pointCount) || config.pointCount < MIN_SWEEP_POINTS || config.pointCount > MAX_SWEEP_POINTS) {
    issues.push(
      metadataIssue(
        'pointCount',
        `Number of sweep points must be an integer from ${MIN_SWEEP_POINTS} to ${MAX_SWEEP_POINTS}.`,
      ),
    );
  }

  const hasSeed = modelHasSeedParameter(adapter);
  const rawReplicateCount = (config.seedPolicy as { replicateCount?: unknown } | undefined)?.replicateCount;
  const replicateCountValid =
    rawReplicateCount === undefined ||
    (typeof rawReplicateCount === 'number' &&
      Number.isInteger(rawReplicateCount) &&
      rawReplicateCount >= MIN_SWEEP_REPLICATES &&
      rawReplicateCount <= MAX_SWEEP_REPLICATES);
  if (!config.seedPolicy || (config.seedPolicy.mode !== 'fixed' && config.seedPolicy.mode !== 'increment')) {
    issues.push(metadataIssue('seedPolicy', 'Seed policy must be "fixed" or "increment".'));
  } else if (!Number.isInteger(config.seedPolicy.baseSeed) || config.seedPolicy.baseSeed < 0) {
    issues.push(metadataIssue('seedPolicy', 'Base seed must be a non-negative integer.'));
  } else if (!replicateCountValid) {
    issues.push(
      metadataIssue(
        'seedPolicy',
        `Replicate count must be an integer from ${MIN_SWEEP_REPLICATES} to ${MAX_SWEEP_REPLICATES}.`,
      ),
    );
  } else {
    const replicateCount = rawReplicateCount === undefined ? 1 : (rawReplicateCount as number);
    if (!hasSeed) {
      if (config.seedPolicy.mode !== 'fixed' || config.seedPolicy.baseSeed !== 0) {
        issues.push(
          metadataIssue(
            'seedPolicy',
            'This model consumes no random seed in the sweep. Use a fixed seed policy with base seed 0.',
          ),
        );
      }
      if (replicateCount !== 1) {
        issues.push(
          metadataIssue(
            'seedPolicy',
            'This model is deterministic: repeated runs at the same configuration are identical and are not independent samples. Use 1 replicate.',
          ),
        );
      }
    } else {
      const maxSeed = seedMaxForAdapter(adapter);
      const pointCountForSeeds = Number.isInteger(config.pointCount) ? Math.max(1, config.pointCount) : 1;
      const lastSeed =
        config.seedPolicy.mode === 'increment'
          ? config.seedPolicy.baseSeed + (pointCountForSeeds - 1) * replicateCount + (replicateCount - 1)
          : config.seedPolicy.baseSeed + (replicateCount - 1);
      if (config.seedPolicy.baseSeed > maxSeed || lastSeed > maxSeed) {
        issues.push(
          metadataIssue(
            'seedPolicy',
            `Seed must stay between 0 and ${maxSeed} for every sweep point and replicate under the selected seed policy.`,
          ),
        );
      }
    }
  }

  if (config.fixedParameterOverrides !== undefined) {
    const overrides: unknown = config.fixedParameterOverrides;
    if (!isObject(overrides)) {
      issues.push(
        metadataIssue(
          'fixedParameterOverrides',
          'Fixed parameter overrides must be an object keyed by model parameter name.',
        ),
      );
    } else {
      const seedKey = modelHasSeedParameter(adapter) ? adapter.seed.parameterKey : null;
      for (const [key, value] of Object.entries(overrides)) {
        const path = `fixedParameterOverrides.${key}`;
        if (!Object.prototype.hasOwnProperty.call(adapter.defaults, key)) {
          issues.push(
            metadataIssue(path, `Unknown fixed parameter override "${key}" for ${adapter.modelName}.`),
          );
          continue;
        }
        if (key === metadata.parameterKey) {
          issues.push(
            metadataIssue(
              path,
              `"${key}" is the swept parameter and cannot also be fixed by an override.`,
            ),
          );
          continue;
        }
        if (seedKey !== null && key === seedKey) {
          issues.push(
            metadataIssue(
              path,
              `"${key}" is the seed parameter and is controlled only by the seed policy.`,
            ),
          );
          continue;
        }
        if (!isValidParameterValue(value)) {
          issues.push(
            metadataIssue(
              path,
              `Fixed parameter override "${key}" must be a finite number, boolean, string, or numeric array.`,
            ),
          );
          continue;
        }
        const spec = adapter.parameters.find((candidate) => candidate.key === key);
        if (!spec) continue;
        if (spec.options) {
          if (typeof value !== 'string' || !spec.options.includes(value)) {
            issues.push(
              metadataIssue(
                path,
                `Fixed parameter override "${key}" must be one of: ${spec.options.join(', ')}.`,
              ),
            );
          }
        } else if (typeof spec.defaultValue === 'number') {
          if (typeof value !== 'number') {
            issues.push(metadataIssue(path, `Fixed parameter override "${key}" must be a number.`));
          } else {
            if (typeof spec.min === 'number' && value < spec.min) {
              issues.push(
                metadataIssue(path, `Fixed parameter override "${key}" must be at least ${spec.min} ${spec.unit ?? ''}.`.trim()),
              );
            }
            if (typeof spec.max === 'number' && value > spec.max) {
              issues.push(
                metadataIssue(path, `Fixed parameter override "${key}" must be at most ${spec.max} ${spec.unit ?? ''}.`.trim()),
              );
            }
          }
        } else if (typeof spec.defaultValue === 'boolean') {
          if (typeof value !== 'boolean') {
            issues.push(metadataIssue(path, `Fixed parameter override "${key}" must be true or false.`));
          }
        } else if (typeof spec.defaultValue === 'string') {
          if (typeof value !== 'string') {
            issues.push(metadataIssue(path, `Fixed parameter override "${key}" must be a string.`));
          }
        } else if (Array.isArray(spec.defaultValue)) {
          if (!Array.isArray(value)) {
            issues.push(metadataIssue(path, `Fixed parameter override "${key}" must be a numeric array.`));
          }
        }
      }
    }
  }

  if (issues.some((issue) => issue.severity === 'error')) return validationResult(issues);

  const values = buildParameterValues(metadata, config.min, config.max, config.pointCount);
  if (values.length !== config.pointCount) {
    issues.push(metadataIssue('range', 'Could not generate the requested sweep points.'));
  }
  if (values.some((value) => !Number.isFinite(value) || value < metadata.min || value > metadata.max)) {
    issues.push(metadataIssue('range', 'Every generated value must be finite and within the parameter bounds.'));
  }
  if (metadata.integer && values.some((value) => !Number.isInteger(value))) {
    issues.push(metadataIssue('range', `${metadata.displayName} requires integer sweep points.`));
  }
  if (new Set(values).size !== values.length) {
    issues.push(
      metadataIssue(
        'pointCount',
        'The selected range and point count produce duplicate values. Widen the range or reduce the number of points.',
      ),
    );
  }

  // Validate each proposed point against the actual model schema/validator
  // without executing anything. Use the fully overridden effective fixed
  // configuration so fixed-parameter constraints and cross-parameter rules
  // are checked before any point runs.
  const baseFixed = fixedParametersForConfig(config);
  for (let index = 0; index < values.length; index += 1) {
    const params = cloneParameters(baseFixed);
    params[metadata.parameterKey] = values[index] as number;
    if (hasSeed && config.seedPolicy) {
      const seedKey = adapter.seed.parameterKey as string;
      params[seedKey] = seedForPoint(config.seedPolicy, index, adapter);
    }
    const pointSettings = adapter.defaultSettings(params);
    const check = adapter.validate(params, pointSettings, adapter.defaultInitialValue(params));
    if (!check.valid) {
      const reasons = check.issues
        .filter((issue) => issue.severity === 'error')
        .map((issue) => issue.message)
        .join(' ');
      issues.push(metadataIssue(`points.${index}`, `Point ${index + 1} (${metadata.parameterKey} = ${values[index]}): ${reasons}`));
    }
  }

  return validationResult(issues);
}

export function firstValidationError(validation: ValidationResult): string {
  return validation.issues.find((issue) => issue.severity === 'error')?.message ?? 'Invalid sweep configuration.';
}

/* ----------------------------------------------------------- metric/sensitivity */

/** Read one numeric output metric from an actual engine summary. Missing or non-finite values return null. */
export function extractSweepMetric(
  definition: Pick<SweepMetricDefinition, 'summaryKey' | 'arrayIndex'>,
  summary: ExperimentSummary | null | undefined,
): number | null {
  if (!summary) return null;
  const raw = (summary as unknown as Record<string, unknown>)[definition.summaryKey];
  if (definition.arrayIndex !== undefined) {
    if (!Array.isArray(raw)) return null;
    const item = raw[definition.arrayIndex];
    return isFiniteNumber(item) ? item : null;
  }
  return isFiniteNumber(raw) ? raw : null;
}

function directionOf(delta: number | null, tolerance = 1e-12): 'increases' | 'decreases' | 'no change' | 'not available' {
  if (delta === null || !Number.isFinite(delta)) return 'not available';
  const scale = Math.abs(delta);
  if (scale <= tolerance) return 'no change';
  return delta > 0 ? 'increases' : 'decreases';
}

/**
 * Compute interval finite-difference sensitivities for each supported metric.
 * Absolute sensitivity is Δmetric / Δparameter between adjacent sweep points.
 * Normalized sensitivity is (Δmetric / metric_left) / (Δparameter / parameter_left)
 * and is defined only when both left-hand reference values are nonzero.
 * Missing/failed values stay missing; nothing is interpolated or imputed.
 */
export function computeSweepSensitivity(
  points: readonly SweepPointResult[],
  metrics: readonly SweepMetricDefinition[],
): SweepMetricSensitivity[] {
  return metrics.map((definition) => {
    const segments: SweepSensitivitySegment[] = [];
    for (let index = 0; index < points.length - 1; index += 1) {
      const left = points[index] as SweepPointResult;
      const right = points[index + 1] as SweepPointResult;
      const deltaParameter = right.parameterValue - left.parameterValue;
      const leftValue = left.status === 'completed' ? left.metrics[definition.id] ?? null : null;
      const rightValue = right.status === 'completed' ? right.metrics[definition.id] ?? null : null;
      const deltaMetric = leftValue !== null && rightValue !== null ? rightValue - leftValue : null;
      const usable = leftValue !== null && rightValue !== null && deltaParameter !== 0;
      const absoluteSensitivity = usable && deltaMetric !== null ? deltaMetric / deltaParameter : null;
      let normalizedSensitivity: number | null = null;
      let note = '';
      if (left.status !== 'completed' || right.status !== 'completed') {
        note = 'At least one endpoint failed; no sensitivity is calculated for this interval.';
      } else if (leftValue === null || rightValue === null) {
        note = 'The metric is unavailable or null at one endpoint; no sensitivity is calculated.';
      } else if (deltaParameter === 0) {
        note = 'Adjacent parameter values are identical; sensitivity is undefined.';
      } else if (leftValue === 0 || left.parameterValue === 0) {
        note = 'Normalized sensitivity is undefined because the left-hand metric or parameter value is zero.';
      } else {
        normalizedSensitivity = absoluteSensitivity! * (left.parameterValue / leftValue);
        note = 'Normalized at the left endpoint using (Δy/y)/(Δx/x).';
      }
      segments.push({
        segmentIndex: index,
        fromIndex: left.index,
        toIndex: right.index,
        parameterFrom: left.parameterValue,
        parameterTo: right.parameterValue,
        metricFrom: leftValue,
        metricTo: rightValue,
        deltaParameter,
        deltaMetric,
        absoluteSensitivity,
        normalizedSensitivity,
        direction: directionOf(deltaMetric),
        note,
      });
    }
    const finite = points.filter(
      (point) => point.status === 'completed' && (point.metrics[definition.id] ?? null) !== null,
    );
    const failedPointCount = points.filter((point) => point.status !== 'completed').length;
    const first = finite[0];
    const last = finite[finite.length - 1];
    const overallDirection =
      first && last
        ? directionOf((last.metrics[definition.id] as number) - (first.metrics[definition.id] as number))
        : 'not available';
    const gapNote =
      failedPointCount > 0 || finite.length < points.filter((point) => point.status === 'completed').length
        ? ' Some points are missing or failed; intervals touching them are left blank.'
        : '';
    const note = `Net direction from the first to the last finite value is descriptive, not causal. Local interval slopes are finite differences between adjacent simulated points; the sweep is global over the chosen range but does not sample between points.${gapNote}`;
    return {
      metricId: definition.id,
      label: definition.label,
      unit: definition.unit,
      segments,
      overallDirection,
      finitePointCount: finite.length,
      failedPointCount,
      note,
    };
  });
}

export const SENSITIVITY_METHOD_NOTE =
  'Absolute sensitivity is the finite difference Δmetric/Δparameter between adjacent simulated points. Normalized sensitivity divides the relative metric change by the relative parameter change, using the left endpoint as reference, and is reported only when both reference values are nonzero. For multi-seed points the metric value is the mean over completed replicate runs. These are local finite-difference slopes of the implemented model over the chosen parameter spacing; the sweep overall is a global sample of the selected range. Sensitivity is not causation and does not establish universal biological behavior.';

export interface SweepMetricRanking {
  readonly metricId: string;
  readonly label: string;
  readonly unit: string;
  readonly rank: number;
  /** Number of adjacent intervals with a defined normalized sensitivity. */
  readonly segmentsUsed: number;
  readonly meanAbsoluteNormalizedSensitivity: number | null;
  readonly maxAbsoluteNormalizedSensitivity: number | null;
  readonly meanAbsoluteSensitivity: number | null;
  readonly maxAbsoluteSensitivity: number | null;
  readonly overallDirection: SweepMetricSensitivity['overallDirection'];
  readonly note: string;
}

export const SENSITIVITY_RANKING_NOTE =
  'Metrics are ranked by the mean of |normalized sensitivity| across adjacent intervals where it is defined; ties use the maximum |normalized sensitivity| and then the metric ID. Metrics without a defined normalized sensitivity are placed last. The ranking is descriptive for this sweep only: it compares outputs of one implemented model over the chosen range and is not a causal biological ranking.';

/** Rank observed metrics by normalized finite-difference sensitivity for this sweep. */
export function rankSweepSensitivity(
  sensitivity: readonly SweepMetricSensitivity[],
): SweepMetricRanking[] {
  const scored = sensitivity.map((metric) => {
    const normalized = metric.segments
      .map((segment) => segment.normalizedSensitivity)
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    const absolute = metric.segments
      .map((segment) => segment.absoluteSensitivity)
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    const meanNormalized = normalized.length > 0 ? normalized.reduce((sum, value) => sum + Math.abs(value), 0) / normalized.length : null;
    const maxNormalized = normalized.length > 0 ? Math.max(...normalized.map((value) => Math.abs(value))) : null;
    const meanAbsolute = absolute.length > 0 ? absolute.reduce((sum, value) => sum + Math.abs(value), 0) / absolute.length : null;
    const maxAbsolute = absolute.length > 0 ? Math.max(...absolute.map((value) => Math.abs(value))) : null;
    return { metric, normalizedCount: normalized.length, meanNormalized, maxNormalized, meanAbsolute, maxAbsolute };
  });
  scored.sort((a, b) => {
    if (a.meanNormalized === null && b.meanNormalized !== null) return 1;
    if (a.meanNormalized !== null && b.meanNormalized === null) return -1;
    if (a.meanNormalized !== null && b.meanNormalized !== null && a.meanNormalized !== b.meanNormalized) {
      return b.meanNormalized - a.meanNormalized;
    }
    if (a.maxNormalized !== null && b.maxNormalized !== null && a.maxNormalized !== b.maxNormalized) {
      return b.maxNormalized - a.maxNormalized;
    }
    return a.metric.metricId.localeCompare(b.metric.metricId);
  });
  return scored.map((entry, index) => ({
    metricId: entry.metric.metricId,
    label: entry.metric.label,
    unit: entry.metric.unit,
    rank: index + 1,
    segmentsUsed: entry.normalizedCount,
    meanAbsoluteNormalizedSensitivity: entry.meanNormalized,
    maxAbsoluteNormalizedSensitivity: entry.maxNormalized,
    meanAbsoluteSensitivity: entry.meanAbsolute,
    maxAbsoluteSensitivity: entry.maxAbsolute,
    overallDirection: entry.metric.overallDirection,
    note:
      entry.normalizedCount === 0
        ? 'No interval has a defined normalized sensitivity (missing values or zero reference values); this metric is ranked last.'
        : SENSITIVITY_RANKING_NOTE,
  }));
}

/* ---------------------------------------------------------------- execution */

function nowIso(now: () => Date): string {
  return now().toISOString();
}

function elapsedMs(started: number, clock: () => number): number {
  return Math.round((clock() - started) * 100) / 100;
}

function performanceNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}

function buildFixedMetadataSnapshot(metadata: SweepParameterMetadata) {
  return {
    key: metadata.parameterKey,
    displayName: metadata.displayName,
    description: metadata.description,
    unit: metadata.unit,
    min: metadata.min,
    max: metadata.max,
    defaultValue: metadata.defaultValue,
    step: metadata.step,
    precision: metadata.precision,
    constraints: [...metadata.constraints],
    interpretationNotes: [...metadata.interpretationNotes],
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function numbersAgree(a: number | null | undefined, b: number | null | undefined): boolean {
  const left = a ?? null;
  const right = b ?? null;
  if (left === null || right === null) return left === right;
  if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
  return Math.abs(left - right) <= 1e-9 * Math.max(1, Math.abs(left), Math.abs(right));
}

export interface AdapterPointRun {
  readonly status: SweepPointStatus;
  readonly error: string | null;
  readonly randomness: RandomnessMode | null;
  readonly seedUsed: number | null;
  readonly metrics: Readonly<Record<string, number | null>>;
  readonly summary: ExperimentSummary | null;
  readonly executedAt: string;
  readonly computeTimeMs: number;
  readonly stepCount: number;
}

/**
 * Run one configuration through the existing DISCOVERY adapter and extract
 * the requested metrics. Shared by the 1-D sweep and the 2-D grid sweep so
 * both use identical execution and measurement rules.
 */
export function runAdapterExperimentPoint(input: {
  readonly adapter: ExperimentModelAdapter;
  readonly metadata: Pick<SweepParameterMetadata, 'metrics'>;
  readonly assignments: Readonly<Record<string, number>>;
  readonly seedApplied: number;
  readonly fixedParameters: SimulationParameters;
  readonly baseSettings: SimulationSettings;
  readonly timestamp: string;
  readonly clock: () => number;
  readonly title: string;
  readonly researchQuestion: string;
  readonly description: string;
  readonly pointId: string;
}): AdapterPointRun {
  const modelParams = cloneParameters(input.fixedParameters);
  for (const [key, value] of Object.entries(input.assignments)) {
    modelParams[key] = value;
  }
  if (modelHasSeedParameter(input.adapter)) {
    modelParams[input.adapter.seed.parameterKey as string] = input.seedApplied;
  }
  const settings =
    input.adapter.settingsMode === 'derived'
      ? input.adapter.defaultSettings(modelParams)
      : { ...input.baseSettings };
  const initialCondition = input.adapter.initialCondition
    ? input.adapter.defaultInitialValue(modelParams)
    : null;
  const started = input.clock();
  try {
    // The temporary experiment record is not persisted; the sweep writes the
    // real completion time measured around executeExperiment below.
    const { record } = executeExperiment(
      {
        title: input.title,
        researchQuestion: input.researchQuestion,
        description: input.description,
        modelId: input.adapter.modelId,
        parameters: cloneParameters(modelParams),
        settings,
        initialCondition,
      },
      {
        id: input.pointId,
        createdAt: input.timestamp,
        executedAt: input.timestamp,
        computeTimeMs: 0,
        appVersion: APP_VERSION,
        origin: 'local',
      },
    );
    const computeTimeMs = elapsedMs(started, input.clock);
    const metrics: Record<string, number | null> = {};
    for (const definition of input.metadata.metrics) {
      metrics[definition.id] = extractSweepMetric(definition, record.summary);
    }
    return {
      status: 'completed',
      error: null,
      randomness: record.randomness,
      seedUsed: record.randomness === 'seeded' ? record.seed : null,
      metrics,
      summary: cloneValue(record.summary),
      executedAt: record.execution.executedAt ?? input.timestamp,
      computeTimeMs,
      stepCount: record.execution.stepCount ?? 0,
    };
  } catch (error) {
    const metrics: Record<string, number | null> = {};
    for (const definition of input.metadata.metrics) metrics[definition.id] = null;
    return {
      status: 'failed',
      error: errorMessage(error),
      randomness: null,
      seedUsed: null,
      metrics,
      summary: null,
      executedAt: input.timestamp,
      computeTimeMs: 0,
      stepCount: 0,
    };
  }
}

export interface SeededPointRunsInput {
  readonly pointId: string;
  readonly title: string;
  readonly researchQuestion: string;
  readonly description: string;
  readonly metadata: Pick<SweepParameterMetadata, 'metrics'>;
  readonly assignments: Readonly<Record<string, number>>;
  readonly fixedParameters: SimulationParameters;
  readonly baseSettings: SimulationSettings;
  readonly seedPolicy: SweepSeedPolicy;
  readonly pointIndex: number;
  readonly adapter: ExperimentModelAdapter;
  readonly timestamp: string;
  readonly clock: () => number;
}

export interface SeededPointRunsOutcome {
  readonly seedApplied: number;
  readonly seedUsed: number | null;
  readonly randomness: RandomnessMode | null;
  readonly status: SweepPointStatus;
  readonly error: string | null;
  readonly parameters: Record<string, SimulationParameterValue>;
  readonly settings: SimulationSettings;
  readonly initialCondition: number | null;
  readonly metrics: Readonly<Record<string, number | null>>;
  readonly summary: ExperimentSummary | null;
  readonly execution: SweepPointExecution | null;
  readonly replicates?: readonly SweepReplicateResult[];
  readonly statistics?: Readonly<Record<string, SweepSummaryStatistics | null>>;
}

/**
 * Run one configuration (one or more parameters assigned) with the declared
 * seed policy. Shared by the 1-D sweep and the 2-D grid sweep so seed
 * derivation, replicate aggregation, and statistics follow identical rules.
 */
export function executeSeededPointRuns(input: SeededPointRunsInput): SeededPointRunsOutcome {
  const replicateCount = effectiveReplicateCount(input.seedPolicy, input.adapter);
  const firstSeed = replicateSeedForPoint(input.seedPolicy, input.pointIndex, 0, input.adapter);
  const modelParams = cloneParameters(input.fixedParameters);
  for (const [key, value] of Object.entries(input.assignments)) {
    modelParams[key] = value;
  }
  if (modelHasSeedParameter(input.adapter)) {
    modelParams[input.adapter.seed.parameterKey as string] = firstSeed;
  }
  const settings =
    input.adapter.settingsMode === 'derived'
      ? input.adapter.defaultSettings(modelParams)
      : { ...input.baseSettings };
  const initialCondition = input.adapter.initialCondition
    ? input.adapter.defaultInitialValue(modelParams)
    : null;

  const runReplicate = (replicateIndex: number, seedApplied: number): SweepReplicateResult => {
    const run = runAdapterExperimentPoint({
      adapter: input.adapter,
      metadata: input.metadata,
      assignments: input.assignments,
      seedApplied,
      fixedParameters: input.fixedParameters,
      baseSettings: input.baseSettings,
      timestamp: input.timestamp,
      clock: input.clock,
      title: replicateCount > 1 ? `${input.title} · seed replicate ${replicateIndex + 1}` : input.title,
      researchQuestion: input.researchQuestion,
      description:
        replicateCount > 1
          ? `${input.description} Seed replicate ${replicateIndex + 1} of ${replicateCount}.`
          : input.description,
      pointId: replicateCount > 1 ? `${input.pointId}-r${replicateIndex + 1}` : input.pointId,
    });
    return {
      replicateIndex,
      seedApplied,
      seedUsed: run.seedUsed,
      randomness: run.randomness,
      status: run.status,
      error: run.error,
      metrics: run.metrics,
      summary: run.summary,
      execution:
        run.status === 'completed'
          ? {
              executedAt: run.executedAt,
              computeTimeMs: run.computeTimeMs,
              stepCount: run.stepCount,
            }
          : null,
    };
  };

  if (replicateCount === 1) {
    const replicate = runReplicate(0, firstSeed);
    return {
      seedApplied: firstSeed,
      seedUsed: replicate.seedUsed,
      randomness: replicate.randomness,
      status: replicate.status,
      error: replicate.error,
      parameters: cloneParameters(modelParams),
      settings: { ...settings },
      initialCondition,
      metrics: replicate.metrics,
      summary: replicate.summary,
      execution: replicate.execution,
    };
  }

  const replicates: SweepReplicateResult[] = [];
  for (let replicateIndex = 0; replicateIndex < replicateCount; replicateIndex += 1) {
    const seedApplied = replicateSeedForPoint(input.seedPolicy, input.pointIndex, replicateIndex, input.adapter);
    replicates.push(runReplicate(replicateIndex, seedApplied));
  }
  const completedReplicates = replicates.filter((item) => item.status === 'completed');
  const metrics: Record<string, number | null> = {};
  for (const definition of input.metadata.metrics) {
    const values = completedReplicates
      .map((replicate) => replicate.metrics[definition.id] ?? null)
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    metrics[definition.id] = values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  }
  const statistics = computePointStatistics(
    input.metadata.metrics.map((definition) => definition.id),
    replicates,
  );
  if (completedReplicates.length === 0) {
    return {
      seedApplied: firstSeed,
      seedUsed: null,
      randomness: null,
      status: 'failed',
      error: replicates.find((item) => item.error)?.error ?? 'All seed replicates failed.',
      parameters: cloneParameters(modelParams),
      settings: { ...settings },
      initialCondition,
      metrics,
      summary: null,
      execution: null,
      replicates,
      statistics,
    };
  }
  const firstCompleted = completedReplicates[0] as SweepReplicateResult;
  const failedCount = replicates.length - completedReplicates.length;
  const execution = completedReplicates.reduce(
    (accumulator, replicate) => ({
      executedAt: replicate.execution?.executedAt ?? accumulator.executedAt,
      computeTimeMs: accumulator.computeTimeMs + (replicate.execution?.computeTimeMs ?? 0),
      stepCount: accumulator.stepCount + (replicate.execution?.stepCount ?? 0),
    }),
    { executedAt: input.timestamp, computeTimeMs: 0, stepCount: 0 },
  );
  return {
    seedApplied: firstSeed,
    seedUsed: firstCompleted.seedUsed,
    randomness: firstCompleted.randomness,
    status: 'completed',
    error:
      failedCount > 0
        ? `${failedCount} of ${replicateCount} seed replicates failed; statistics use the ${completedReplicates.length} completed replicate${completedReplicates.length === 1 ? '' : 's'}.`
        : null,
    parameters: cloneParameters(modelParams),
    settings: { ...settings },
    initialCondition,
    metrics,
    summary: firstCompleted.summary,
    execution,
    replicates,
    statistics,
  };
}

function executeSweepPoint(input: {
  readonly sweepId: string;
  readonly index: number;
  readonly parameterValue: number;
  readonly config: SweepConfig;
  readonly metadata: SweepParameterMetadata;
  readonly adapter: ExperimentModelAdapter;
  readonly fixedParameters: SimulationParameters;
  readonly baseSettings: SimulationSettings;
  readonly timestamp: string;
  readonly clock: () => number;
}): SweepPointResult {
  const outcome = executeSeededPointRuns({
    pointId: `${input.sweepId}-p${input.index + 1}`,
    title: `${input.config.title} · point ${input.index + 1}`,
    researchQuestion: input.config.researchQuestion,
    description: `One point of a parameter sweep over ${input.metadata.parameterKey}.`,
    metadata: input.metadata,
    assignments: { [input.metadata.parameterKey]: input.parameterValue },
    fixedParameters: input.fixedParameters,
    baseSettings: input.baseSettings,
    seedPolicy: input.config.seedPolicy,
    pointIndex: input.index,
    adapter: input.adapter,
    timestamp: input.timestamp,
    clock: input.clock,
  });
  return {
    index: input.index,
    parameterValue: input.parameterValue,
    ...outcome,
  };
}

export function createSweepId(existing: readonly { readonly id: string }[] = []): string {
  const stamp = Date.now().toString(36);
  let id = `sweep-${stamp}`;
  let suffix = 1;
  while (existing.some((item) => item.id === id)) {
    id = `sweep-${stamp}-${suffix}`;
    suffix += 1;
  }
  return id;
}

export class SweepCancelledError extends Error {
  constructor() {
    super('Sweep cancelled before completion. No sweep record was saved.');
    this.name = 'SweepCancelledError';
  }
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
      window.setTimeout(resolve, 0);
    } else {
      setTimeout(resolve, 0);
    }
  });
}

/**
 * Execute every generated point through the real existing engine adapter.
 * Each point keeps its own status, error, parameters, metrics, summary, and
 * execution metadata. A failed point never receives substituted values.
 */
export async function executeSweep(config: SweepConfig, options: SweepRunOptions = {}): Promise<SweepRecord> {
  const validation = validateSweepConfig(config);
  if (!validation.valid) throw new Error(firstValidationError(validation));
  const adapter = requireExperimentAdapter(config.modelId);
  const metadata = getSweepMetadata(config.modelId, config.parameterKey);
  if (!metadata) throw new Error('Approved sweep metadata is missing for this parameter.');
  const now = options.now ?? (() => new Date());
  const clock = options.clock ?? performanceNow;
  const appVersion = options.appVersion ?? APP_VERSION;
  const existing = useSweepIds();
  const id = createSweepId(existing);
  const startedAt = nowIso(now);
  const started = clock();
  const parameterValues = buildParameterValues(metadata, config.min, config.max, config.pointCount);
  const fixedParameters = fixedParametersForConfig(config);
  const baseSettings = adapter.defaultSettings(fixedParameters);
  const seedHas = modelHasSeedParameter(adapter);
  const points: SweepPointResult[] = [];

  for (let index = 0; index < parameterValues.length; index += 1) {
    if (options.signal?.aborted) throw new SweepCancelledError();
    const parameterValue = parameterValues[index] as number;
    const point = executeSweepPoint({
      sweepId: id,
      index,
      parameterValue,
      config,
      metadata,
      adapter,
      fixedParameters,
      baseSettings,
      timestamp: nowIso(now),
      clock,
    });
    points.push(point);
    options.onProgress?.({
      completed: index + 1,
      total: parameterValues.length,
      index,
      parameterValue,
    });
    if (index < parameterValues.length - 1) {
      await yieldToEventLoop();
      if (options.signal?.aborted) throw new SweepCancelledError();
    }
  }

  const completedAt = nowIso(now);
  const sensitivity = computeSweepSensitivity(points, metadata.metrics);
  const record: SweepRecord = {
    schemaVersion: 1,
    id,
    title: config.title.trim(),
    researchQuestion: config.researchQuestion.trim(),
    modelId: adapter.modelId,
    modelVersion: adapter.modelVersion,
    laboratoryId: adapter.laboratoryId,
    sweepParameter: buildFixedMetadataSnapshot(metadata),
    range: { min: config.min, max: config.max, pointCount: config.pointCount },
    parameterValues,
    fixedParameters,
    settings: baseSettings,
    seedParameterKey: seedHas ? adapter.seed.parameterKey : null,
    seedPolicy: { ...config.seedPolicy },
    metrics: metadata.metrics.map((item) => ({ ...item })),
    points,
    sensitivity,
    execution: {
      startedAt,
      completedAt,
      computeTimeMs: elapsedMs(started, clock),
      appVersion,
      engineVersion: ENGINE_SPEC_VERSION,
    },
    references: [...adapter.references],
    limitations: [...adapter.limitations],
    createdAt: startedAt,
    updatedAt: completedAt,
    origin: 'local',
  };
  return record;
}

/**
 * IDs of sweeps currently held in the sweep store. Kept in this module as a
 * tiny registry so executeSweep does not import a React/Zustand store.
 */
const sweepIds = new Set<string>();
export function registerSweepIds(ids: readonly string[]): void {
  sweepIds.clear();
  for (const id of ids) sweepIds.add(id);
}
function useSweepIds(): { readonly id: string }[] {
  return [...sweepIds].map((id) => ({ id }));
}

/* -------------------------------------------------------- export / import */

function sweepReference(record: SweepRecord): string | null {
  const adapter = getExperimentAdapter(record.modelId);
  if (!adapter) return `Model "${record.modelId}" is not available in this build.`;
  if (adapter.modelVersion !== record.modelVersion) {
    return `The sweep was recorded with ${record.modelId} v${record.modelVersion}, but this build installs v${adapter.modelVersion}.`;
  }
  if (!getSweepMetadata(record.modelId, record.sweepParameter.key)) {
    return `The parameter "${record.sweepParameter.key}" is not in the approved sweep allowlist for ${record.modelId}.`;
  }
  return null;
}

/** Serialize a validated sweep as a self-describing versioned JSON envelope. */
export function exportSweepJson(record: SweepRecord, exportedAt = new Date().toISOString()): string {
  const envelope: SweepExportFile = {
    format: SWEEP_EXPORT_FORMAT,
    exportSchemaVersion: 1,
    exportedAt,
    application: { name: 'NEUROVERSE', version: APP_VERSION },
    engineSpecVersion: ENGINE_SPEC_VERSION,
    sweep: record,
  };
  return JSON.stringify(envelope, null, 2);
}

interface SweepValidationOutcome {
  readonly record: SweepRecord | null;
  readonly errors: string[];
  readonly warnings: string[];
}

function validateSweepRecordInternal(
  value: unknown,
  options: { readonly forceOrigin?: SweepOrigin; readonly importedAt?: string } = {},
): SweepValidationOutcome {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isObject(value)) return { record: null, errors: ['The sweep record must be a JSON object.'], warnings };
  if (value.schemaVersion !== SWEEP_SCHEMA_VERSION) {
    return {
      record: null,
      errors: [`Unsupported sweep schema version: ${String(value.schemaVersion)}. Expected ${SWEEP_SCHEMA_VERSION}.`],
      warnings,
    };
  }
  const required = [
    'id', 'title', 'researchQuestion', 'modelId', 'modelVersion', 'laboratoryId', 'sweepParameter',
    'range', 'parameterValues', 'fixedParameters', 'settings', 'seedParameterKey', 'seedPolicy',
    'metrics', 'points', 'sensitivity', 'execution', 'references', 'limitations', 'createdAt',
    'updatedAt', 'origin',
  ];
  const missing = required.filter((key) => !(key in value));
  if (missing.length > 0) {
    return { record: null, errors: [`Missing required field${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}.`], warnings };
  }
  if (!isNonEmptyString(value.id, 200)) errors.push('Sweep ID is required.');
  if (!isNonEmptyString(value.title, 300)) errors.push('Sweep title is required and must be at most 300 characters.');
  if (typeof value.researchQuestion !== 'string' || value.researchQuestion.length > 5000) errors.push('Research question must be at most 5,000 characters.');
  if (!isNonEmptyString(value.modelId, 200) || !isNonEmptyString(value.modelVersion, 40)) errors.push('Model identity is required.');
  if (!isNonEmptyString(value.laboratoryId, 200)) errors.push('Laboratory ID is required.');
  if (value.origin !== 'local' && value.origin !== 'imported') errors.push('Sweep origin must be "local" or "imported".');
  if (!isIsoTimestamp(value.createdAt)) errors.push('createdAt must be an ISO timestamp.');
  if (!isIsoTimestamp(value.updatedAt)) errors.push('updatedAt must be an ISO timestamp.');
  if (value.importedAt !== undefined && !isIsoTimestamp(value.importedAt)) errors.push('importedAt must be an ISO timestamp when present.');
  if (!Array.isArray(value.references) || value.references.some((item) => typeof item !== 'string' || item.length > 2000)) errors.push('References must be a list of reference IDs.');
  if (!Array.isArray(value.limitations) || value.limitations.some((item) => typeof item !== 'string' || item.length > 4000)) errors.push('Limitations must be a list of strings.');
  if (!isObject(value.sweepParameter)) errors.push('Sweep parameter metadata is required.');
  if (!isObject(value.range)) errors.push('Sweep range is required.');
  if (!isObject(value.seedPolicy)) errors.push('Seed policy is required.');
  if (!isObject(value.settings) || !isFiniteNumber(value.settings.dt) || !isFiniteNumber(value.settings.duration) || !['ms', 's', 'steps'].includes(String(value.settings.unit))) {
    errors.push('Simulation settings are invalid.');
  }
  if (!isObject(value.execution) || !isIsoTimestamp(value.execution.startedAt) || !isIsoTimestamp(value.execution.completedAt) || !isFiniteNumber(value.execution.computeTimeMs) || value.execution.computeTimeMs < 0 || !isNonEmptyString(value.execution.appVersion, 40) || !isNonEmptyString(value.execution.engineVersion, 40)) {
    errors.push('Sweep execution metadata is invalid.');
  }
  if (errors.length > 0) return { record: null, errors, warnings };

  const modelId = value.modelId as string;
  const modelVersion = value.modelVersion as string;
  const adapter = getExperimentAdapter(modelId);
  const metadata = getSweepMetadata(modelId, value.sweepParameter && typeof value.sweepParameter === 'object' ? String((value.sweepParameter as Record<string, unknown>).key ?? '') : '');
  if (!adapter) {
    errors.push(`Model "${modelId}" is not available in this build, so this sweep cannot be validated or recomputed.`);
  } else if (adapter.modelVersion !== modelVersion) {
    errors.push(`The sweep targets ${modelId} v${modelVersion}, but this build installs v${adapter.modelVersion}.`);
  }
  if (!metadata) {
    errors.push('The sweep parameter is not in the approved sweep allowlist for this model.');
  }
  if (errors.length > 0 || !adapter || !metadata) return { record: null, errors, warnings };

  if (value.laboratoryId !== adapter.laboratoryId) {
    errors.push(`Laboratory "${String(value.laboratoryId)}" does not match model laboratory "${adapter.laboratoryId}".`);
  }

  const range = value.range as Record<string, unknown>;
  if (!isFiniteNumber(range.min) || !isFiniteNumber(range.max) || !Number.isInteger(range.pointCount)) {
    errors.push('Sweep range must contain finite min/max and an integer point count.');
  } else {
    const configCheck = validateSweepConfig({
      title: value.title as string,
      researchQuestion: value.researchQuestion as string,
      modelId,
      parameterKey: metadata.parameterKey,
      min: range.min,
      max: range.max,
      pointCount: range.pointCount as number,
      seedPolicy: {
        mode: (value.seedPolicy as Record<string, unknown>).mode === 'increment' ? 'increment' : 'fixed',
        baseSeed: (value.seedPolicy as Record<string, unknown>).baseSeed as number,
        ...((value.seedPolicy as Record<string, unknown>).replicateCount !== undefined
          ? { replicateCount: (value.seedPolicy as Record<string, unknown>).replicateCount as number }
          : {}),
      },
    });
    for (const issue of configCheck.issues) {
      if (issue.severity === 'error') errors.push(issue.message);
    }
  }

  const seedPolicyRaw = value.seedPolicy as Record<string, unknown>;
  if (seedPolicyRaw.mode !== 'fixed' && seedPolicyRaw.mode !== 'increment') errors.push('Seed policy mode must be "fixed" or "increment".');
  if (!Number.isInteger(seedPolicyRaw.baseSeed) || (seedPolicyRaw.baseSeed as number) < 0) errors.push('Seed policy baseSeed must be a non-negative integer.');
  const replicateRaw = seedPolicyRaw.replicateCount;
  const replicateRawValid =
    replicateRaw === undefined ||
    (typeof replicateRaw === 'number' &&
      Number.isInteger(replicateRaw) &&
      replicateRaw >= MIN_SWEEP_REPLICATES &&
      replicateRaw <= MAX_SWEEP_REPLICATES);
  if (!replicateRawValid) {
    errors.push(`Seed policy replicateCount must be an integer from ${MIN_SWEEP_REPLICATES} to ${MAX_SWEEP_REPLICATES}.`);
  }
  const resolvedReplicateCount = replicateRawValid && typeof replicateRaw === 'number' ? replicateRaw : 1;
  if (!modelHasSeedParameter(adapter) && resolvedReplicateCount !== 1) {
    errors.push('Deterministic sweeps cannot use more than one replicate because repeated runs at the same configuration are identical and are not independent samples.');
  }
  const expectedReplicateCount = modelHasSeedParameter(adapter) ? resolvedReplicateCount : 1;
  if (modelHasSeedParameter(adapter)) {
    if (value.seedParameterKey !== adapter.seed.parameterKey) errors.push(`Seed parameter key must be "${adapter.seed.parameterKey}" for this model.`);
  } else if (value.seedParameterKey !== null) {
    errors.push('Deterministic sweeps must have seedParameterKey = null.');
  }
  const pointSeedPolicy: SweepSeedPolicy | null =
    (seedPolicyRaw.mode === 'fixed' || seedPolicyRaw.mode === 'increment') &&
    Number.isInteger(seedPolicyRaw.baseSeed) &&
    (seedPolicyRaw.baseSeed as number) >= 0 &&
    replicateRawValid
      ? {
          mode: seedPolicyRaw.mode as SweepSeedMode,
          baseSeed: seedPolicyRaw.baseSeed as number,
          ...(typeof replicateRaw === 'number' ? { replicateCount: replicateRaw } : {}),
        }
      : null;

  if (!Array.isArray(value.parameterValues) || value.parameterValues.some((item) => !isFiniteNumber(item))) {
    errors.push('parameterValues must be a list of finite numbers.');
  } else if (isFiniteNumber(range.min) && isFiniteNumber(range.max) && Number.isInteger(range.pointCount) && Number(range.pointCount) >= MIN_SWEEP_POINTS) {
    const expected = buildParameterValues(metadata, range.min, range.max, range.pointCount as number);
    const stored = value.parameterValues as number[];
    if (stored.length !== expected.length || stored.some((item, index) => Math.abs(item - (expected[index] as number)) > 1e-9)) {
      errors.push('Stored parameterValues do not match the declared range and point count.');
    }
  }

  const fixedParameters = value.fixedParameters;
  if (!isObject(fixedParameters)) {
    errors.push('fixedParameters must be an object.');
  } else {
    for (const [key, item] of Object.entries(fixedParameters)) {
      if (key.length > 200 || !isValidParameterValue(item)) errors.push(`Fixed parameter "${key}" is not a valid parameter value.`);
    }
  }
  const settings = value.settings as SimulationSettings;
  if (isObject(fixedParameters) && !errors.some((item) => item.startsWith('Fixed parameter'))) {
    const paramsForCheck = { ...(fixedParameters as Record<string, SimulationParameterValue>) };
    const initial = adapter.initialCondition ? adapter.defaultInitialValue(paramsForCheck) : null;
    const check = adapter.validate(paramsForCheck, settings, initial);
    for (const issue of check.issues) {
      if (issue.severity === 'error') errors.push(`Stored fixed configuration is invalid: ${issue.message}`);
    }
  }

  if (!Array.isArray(value.sensitivity)) errors.push('Sensitivity results must be a list.');
  if (!Array.isArray(value.metrics) || value.metrics.length === 0) {
    errors.push('Sweep metrics must be listed.');
  } else {
    const storedMetricIds = value.metrics.map((item) => (isObject(item) ? String(item.id) : ''));
    const expectedIds = metadata.metrics.map((item) => item.id);
    if (storedMetricIds.length !== expectedIds.length || storedMetricIds.some((id, index) => id !== expectedIds[index])) {
      errors.push('Stored metric list does not match the approved metrics for this parameter.');
    }
  }

  const points: SweepPointResult[] = [];
  if (!Array.isArray(value.points) || value.points.length === 0) {
    errors.push('Sweep points must be a non-empty list.');
  } else {
    if (Array.isArray(value.parameterValues) && value.points.length !== value.parameterValues.length) {
      errors.push('Sweep points count does not match parameterValues.');
    }
    for (let index = 0; index < value.points.length; index += 1) {
      const raw = value.points[index];
      const label = `Point ${index + 1}`;
      if (!isObject(raw)) {
        errors.push(`${label} must be an object.`);
        continue;
      }
      if (raw.index !== index) errors.push(`${label} has an invalid index.`);
      if (!isFiniteNumber(raw.parameterValue)) {
        errors.push(`${label} parameterValue must be finite.`);
      }
      if (!isFiniteNumber(raw.seedApplied) || !Number.isInteger(raw.seedApplied) || raw.seedApplied < 0) errors.push(`${label} seedApplied must be a non-negative integer.`);
      if (!(raw.seedUsed === null || (isFiniteNumber(raw.seedUsed) && Number.isInteger(raw.seedUsed) && raw.seedUsed >= 0))) errors.push(`${label} seedUsed must be null or a non-negative integer.`);
      if (!(raw.randomness === null || raw.randomness === 'deterministic' || raw.randomness === 'seeded')) errors.push(`${label} randomness is invalid.`);
      if (raw.status !== 'completed' && raw.status !== 'failed') errors.push(`${label} status must be "completed" or "failed".`);
      if (!(raw.error === null || typeof raw.error === 'string')) errors.push(`${label} error must be null or a string.`);
      if (!isObject(raw.parameters)) errors.push(`${label} parameters are missing.`);
      if (!isObject(raw.settings) || !isFiniteNumber(raw.settings.dt) || !isFiniteNumber(raw.settings.duration) || !['ms', 's', 'steps'].includes(String(raw.settings.unit))) errors.push(`${label} settings are invalid.`);
      if (isObject(raw.settings) && adapter.settingsMode === 'editable' && JSON.stringify(raw.settings) !== JSON.stringify(settings)) {
        errors.push(`${label} settings differ from the stored sweep settings.`);
      }
      if (!(raw.initialCondition === null || isFiniteNumber(raw.initialCondition))) errors.push(`${label} initialCondition is invalid.`);
      if (!isObject(raw.metrics)) errors.push(`${label} metrics are missing.`);
      if (modelHasSeedParameter(adapter)) {
        if (pointSeedPolicy && isFiniteNumber(raw.seedApplied) && raw.seedApplied !== seedForPoint(pointSeedPolicy, index, adapter)) {
          errors.push(`${label} seedApplied does not follow the declared seed policy.`);
        }
      } else if (raw.seedApplied !== 0) {
        errors.push(`${label} seedApplied must be 0 for a deterministic sweep.`);
      }
      let parsedReplicates: SweepReplicateResult[] | null = null;
      if (raw.replicates !== undefined) {
        if (!Array.isArray(raw.replicates)) {
          errors.push(`${label} replicates must be a list.`);
        } else if (expectedReplicateCount === 1) {
          errors.push(`${label} contains replicate data but the seed policy declares one run per point.`);
        } else {
          if (raw.replicates.length !== expectedReplicateCount) {
            errors.push(`${label} must contain exactly ${expectedReplicateCount} replicate runs.`);
          }
          const parsed: SweepReplicateResult[] = [];
          raw.replicates.forEach((repRaw, rIndex) => {
            const repLabel = `${label} replicate ${rIndex + 1}`;
            if (!isObject(repRaw)) {
              errors.push(`${repLabel} must be an object.`);
              return;
            }
            if (repRaw.replicateIndex !== rIndex) errors.push(`${repLabel} has an invalid replicateIndex.`);
            const expectedSeed = pointSeedPolicy ? replicateSeedForPoint(pointSeedPolicy, index, rIndex, adapter) : 0;
            if (!isFiniteNumber(repRaw.seedApplied) || !Number.isInteger(repRaw.seedApplied) || repRaw.seedApplied < 0) {
              errors.push(`${repLabel} seedApplied must be a non-negative integer.`);
            } else if (repRaw.seedApplied !== expectedSeed) {
              errors.push(`${repLabel} seedApplied does not follow the declared seed policy.`);
            }
            if (!(repRaw.seedUsed === null || (isFiniteNumber(repRaw.seedUsed) && Number.isInteger(repRaw.seedUsed) && repRaw.seedUsed >= 0))) errors.push(`${repLabel} seedUsed must be null or a non-negative integer.`);
            if (!(repRaw.randomness === null || repRaw.randomness === 'deterministic' || repRaw.randomness === 'seeded')) errors.push(`${repLabel} randomness is invalid.`);
            if (repRaw.status !== 'completed' && repRaw.status !== 'failed') errors.push(`${repLabel} status must be "completed" or "failed".`);
            if (!(repRaw.error === null || typeof repRaw.error === 'string')) errors.push(`${repLabel} error must be null or a string.`);
            if (!isObject(repRaw.metrics)) errors.push(`${repLabel} metrics are missing.`);
            if (repRaw.status === 'completed') {
              if (repRaw.randomness !== 'seeded') errors.push(`${repLabel} must be seeded; replicate runs require a stochastic seeded model.`);
              if (repRaw.seedUsed !== repRaw.seedApplied) errors.push(`${repLabel} seedUsed must equal seedApplied when randomness is seeded.`);
              if (!isObject(repRaw.summary)) {
                errors.push(`${repLabel} needs an actual summary.`);
              } else {
                const summary = repRaw.summary as ExperimentSummary;
                if (!adapter.validateSummary(summary)) errors.push(`${repLabel} summary does not match the current model schema.`);
                if ((summary as Record<string, unknown>).randomness !== 'seeded') errors.push(`${repLabel} summary randomness disagrees with seeded randomness.`);
                if (isObject(repRaw.metrics)) {
                  for (const definition of metadata.metrics) {
                    const repMetric = repRaw.metrics[definition.id];
                    if (!(repMetric === null || isFiniteNumber(repMetric))) {
                      errors.push(`${repLabel} metric "${definition.id}" must be a finite number or null.`);
                      continue;
                    }
                    if (repMetric !== extractSweepMetric(definition, summary)) {
                      errors.push(`${repLabel} metric "${definition.id}" disagrees with the actual stored summary.`);
                    }
                  }
                }
              }
              if (!isObject(repRaw.execution) || !isIsoTimestamp(repRaw.execution.executedAt) || !isFiniteNumber(repRaw.execution.computeTimeMs) || repRaw.execution.computeTimeMs < 0 || !isFiniteNumber(repRaw.execution.stepCount)) errors.push(`${repLabel} execution metadata is missing.`);
            } else {
              if (repRaw.randomness !== null) errors.push(`${repLabel} failed run must have randomness = null.`);
              if (repRaw.seedUsed !== null) errors.push(`${repLabel} failed run must have seedUsed = null.`);
              if (repRaw.summary !== null) errors.push(`${repLabel} failed run must have summary = null.`);
              if (repRaw.execution !== null) errors.push(`${repLabel} failed run must have execution = null.`);
              if (isObject(repRaw.metrics)) {
                for (const definition of metadata.metrics) {
                  if (repRaw.metrics[definition.id] !== null) errors.push(`${repLabel} failed metric "${definition.id}" must be null.`);
                }
              }
            }
            parsed.push(repRaw as unknown as SweepReplicateResult);
          });
          parsedReplicates = parsed;
        }
      } else if (expectedReplicateCount > 1) {
        errors.push(`${label} is missing its ${expectedReplicateCount} replicate runs.`);
      }
      if (raw.status === 'completed') {
        if (raw.randomness === 'seeded') {
          if (raw.seedUsed !== raw.seedApplied) errors.push(`${label} seedUsed must equal seedApplied when randomness is seeded.`);
        } else if (raw.randomness === 'deterministic') {
          if (raw.seedUsed !== null) errors.push(`${label} deterministic point must have seedUsed = null.`);
        } else {
          errors.push(`${label} completed point must declare deterministic or seeded randomness.`);
        }
        if (!isObject(raw.summary)) errors.push(`${label} completed point needs an actual summary.`);
        else {
          const summaryRandomness = (raw.summary as Record<string, unknown>).randomness;
          if ((summaryRandomness === 'seeded') !== (raw.randomness === 'seeded')) {
            errors.push(`${label} randomness disagrees with the stored summary.`);
          }
        }
        if (!isObject(raw.execution) || !isIsoTimestamp(raw.execution.executedAt) || !isFiniteNumber(raw.execution.computeTimeMs) || !isFiniteNumber(raw.execution.stepCount)) errors.push(`${label} execution metadata is missing.`);
      } else {
        if (raw.randomness !== null) errors.push(`${label} failed point must have randomness = null.`);
        if (raw.seedUsed !== null) errors.push(`${label} failed point must have seedUsed = null.`);
        if (raw.summary !== null) errors.push(`${label} failed point must have summary = null.`);
        if (raw.execution !== null) errors.push(`${label} failed point must have execution = null.`);
      }
      if (Array.isArray(value.parameterValues) && isFiniteNumber(raw.parameterValue)) {
        const expectedValue = value.parameterValues[index];
        if (isFiniteNumber(expectedValue) && Math.abs(raw.parameterValue - expectedValue) > 1e-9) errors.push(`${label} parameterValue does not match parameterValues.`);
      }
      if (isObject(raw.parameters) && isFiniteNumber(raw.parameterValue)) {
        const p = raw.parameters;
        if (p[metadata.parameterKey] !== raw.parameterValue) errors.push(`${label} parameters do not contain the swept value.`);
        for (const [key, valueItem] of Object.entries(fixedParameters as Record<string, unknown>)) {
          if (key === metadata.parameterKey || key === adapter.seed.parameterKey) continue;
          if (JSON.stringify(p[key]) !== JSON.stringify(valueItem)) {
            errors.push(`${label} changes non-swept parameter "${key}". Only the swept parameter and seed may differ.`);
            break;
          }
        }
        const allowedKeys = new Set([
          ...Object.keys(fixedParameters as Record<string, unknown>),
          metadata.parameterKey,
          ...(adapter.seed.parameterKey ? [adapter.seed.parameterKey] : []),
        ]);
        const extraKey = Object.keys(p).find((key) => !allowedKeys.has(key));
        if (extraKey) errors.push(`${label} contains an unexpected parameter "${extraKey}".`);
        if (modelHasSeedParameter(adapter) && isFiniteNumber(raw.seedApplied) && p[adapter.seed.parameterKey as string] !== raw.seedApplied) {
          errors.push(`${label} seed parameter does not match seedApplied.`);
        }
      }
      if (
        isObject(raw.parameters) &&
        isObject(raw.settings) &&
        isFiniteNumber(raw.settings.dt) &&
        isFiniteNumber(raw.settings.duration) &&
        ['ms', 's', 'steps'].includes(String(raw.settings.unit)) &&
        (raw.initialCondition === null || isFiniteNumber(raw.initialCondition))
      ) {
        const pointParams = raw.parameters as Record<string, SimulationParameterValue>;
        const pointSettings = raw.settings as unknown as SimulationSettings;
        const pointInitial = raw.initialCondition as number | null;
        const expectedInitial = adapter.initialCondition ? adapter.defaultInitialValue(pointParams) : null;
        if (expectedInitial !== pointInitial) {
          errors.push(`${label} initialCondition does not match the model configuration.`);
        }
        const pointCheck = adapter.validate(pointParams, pointSettings, pointInitial);
        for (const issue of pointCheck.issues) {
          if (issue.severity === 'error') {
            errors.push(`${label} configuration is invalid: ${issue.message}`);
            break;
          }
        }
      }
      if (parsedReplicates) {
        const completedReps = parsedReplicates.filter((replicate) => replicate.status === 'completed');
        if (completedReps.length === 0) {
          if (raw.status !== 'failed') errors.push(`${label} must be failed because every replicate failed.`);
          if (isObject(raw.metrics)) {
            for (const definition of metadata.metrics) {
              if (raw.metrics[definition.id] !== null) errors.push(`${label} failed metric "${definition.id}" must be null.`);
            }
          }
        } else {
          if (raw.status !== 'completed') errors.push(`${label} must be completed because at least one replicate completed.`);
          const firstCompleted = completedReps[0] as SweepReplicateResult;
          if (raw.seedUsed !== firstCompleted.seedUsed) errors.push(`${label} seedUsed must equal the first completed replicate's seedUsed.`);
          if (raw.randomness !== firstCompleted.randomness) errors.push(`${label} randomness must equal the first completed replicate's randomness.`);
          if (JSON.stringify(raw.summary) !== JSON.stringify(firstCompleted.summary)) {
            errors.push(`${label} summary must equal the first completed replicate's summary.`);
          }
          if (isObject(raw.metrics)) {
            for (const definition of metadata.metrics) {
              const values = completedReps
                .map((replicate) => replicate.metrics[definition.id] ?? null)
                .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
              const expectedMean = values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
              const storedMetric = raw.metrics[definition.id];
              if (!(storedMetric === null || isFiniteNumber(storedMetric))) {
                errors.push(`${label} metric "${definition.id}" must be a finite number or null.`);
              } else if (!numbersAgree(storedMetric as number | null, expectedMean)) {
                errors.push(`${label} metric "${definition.id}" must equal the mean of the completed replicates.`);
              }
            }
          }
          if (isObject(raw.execution)) {
            const expectedCompute = completedReps.reduce((sum, replicate) => sum + (replicate.execution?.computeTimeMs ?? 0), 0);
            const expectedSteps = completedReps.reduce((sum, replicate) => sum + (replicate.execution?.stepCount ?? 0), 0);
            const lastCompleted = completedReps[completedReps.length - 1] as SweepReplicateResult;
            if (!numbersAgree(raw.execution.computeTimeMs as number, expectedCompute)) errors.push(`${label} execution computeTimeMs must equal the sum over completed replicates.`);
            if (raw.execution.stepCount !== expectedSteps) errors.push(`${label} execution stepCount must equal the sum over completed replicates.`);
            if (raw.execution.executedAt !== lastCompleted.execution?.executedAt) errors.push(`${label} execution executedAt must equal the last completed replicate's timestamp.`);
          }
        }
        const expectedStats = computePointStatistics(
          metadata.metrics.map((definition) => definition.id),
          parsedReplicates,
        );
        if (!isObject(raw.statistics)) {
          errors.push(`${label} statistics are missing for a multi-seed point.`);
        } else {
          for (const definition of metadata.metrics) {
            const storedStats = raw.statistics[definition.id];
            const expectedStatsForMetric = expectedStats[definition.id];
            if (!isObject(storedStats) || !expectedStatsForMetric) {
              errors.push(`${label} statistics for "${definition.id}" are missing or malformed.`);
              continue;
            }
            if (storedStats.n !== expectedStatsForMetric.n) {
              errors.push(`${label} statistics n for "${definition.id}" disagrees with the replicate runs.`);
              continue;
            }
            for (const field of ['mean', 'sampleStandardDeviation', 'standardError', 'median', 'min', 'max'] as const) {
              const storedValue = storedStats[field];
              if (!(storedValue === null || isFiniteNumber(storedValue))) {
                errors.push(`${label} statistic "${field}" for "${definition.id}" must be a finite number or null.`);
                continue;
              }
              if (!numbersAgree(storedValue as number | null, expectedStatsForMetric[field])) {
                errors.push(`${label} statistic "${field}" for "${definition.id}" disagrees with the replicate runs.`);
              }
            }
            const storedInterval = storedStats.interval;
            const expectedInterval = expectedStatsForMetric.interval;
            if (expectedInterval === null) {
              if (storedInterval !== null) errors.push(`${label} statistic interval for "${definition.id}" must be null.`);
            } else if (
              !isObject(storedInterval) ||
              storedInterval.method !== 't-interval' ||
              storedInterval.confidenceLevel !== 0.95 ||
              storedInterval.df !== expectedInterval.df ||
              !numbersAgree(storedInterval.lower as number, expectedInterval.lower) ||
              !numbersAgree(storedInterval.upper as number, expectedInterval.upper)
            ) {
              errors.push(`${label} statistic interval for "${definition.id}" disagrees with the replicate runs.`);
            }
          }
        }
      } else if (raw.statistics !== undefined) {
        errors.push(`${label} statistics are only valid together with replicate runs.`);
      } else if (raw.status === 'completed' && isObject(raw.summary) && isObject(raw.metrics)) {
        const summary = raw.summary as ExperimentSummary;
        if (!adapter.validateSummary(summary)) {
          errors.push(`${label} summary does not match the current model schema.`);
        }
        for (const definition of metadata.metrics) {
          const rawMetric = raw.metrics[definition.id];
          if (!(rawMetric === null || isFiniteNumber(rawMetric))) {
            errors.push(`${label} metric "${definition.id}" must be a finite number or null.`);
            continue;
          }
          const expectedMetric = extractSweepMetric(definition, summary);
          if (rawMetric !== expectedMetric) errors.push(`${label} metric "${definition.id}" disagrees with the actual stored summary.`);
        }
      } else if (raw.status === 'failed' && isObject(raw.metrics)) {
        for (const definition of metadata.metrics) {
          if (raw.metrics[definition.id] !== null) errors.push(`${label} failed metric "${definition.id}" must be null.`);
        }
      }
      points.push(raw as unknown as SweepPointResult);
    }
  }

  if (errors.length > 0) return { record: null, errors, warnings };

  const normalizedPoints = points.map((point) => ({
    ...point,
    metrics: Object.fromEntries(metadata.metrics.map((definition) => [definition.id, point.metrics[definition.id] ?? null])),
    ...(point.replicates
      ? { statistics: computePointStatistics(metadata.metrics.map((definition) => definition.id), point.replicates) }
      : {}),
  }));
  const sensitivity = computeSweepSensitivity(normalizedPoints, metadata.metrics);
  const origin: SweepOrigin = options.forceOrigin ?? (value.origin as SweepOrigin);
  const record: SweepRecord = {
    schemaVersion: 1,
    id: value.id as string,
    title: (value.title as string).trim(),
    researchQuestion: (value.researchQuestion as string).trim(),
    modelId,
    modelVersion,
    laboratoryId: adapter.laboratoryId,
    sweepParameter: buildFixedMetadataSnapshot(metadata),
    range: {
      min: (range.min as number),
      max: (range.max as number),
      pointCount: (range.pointCount as number),
    },
    parameterValues: [...(value.parameterValues as number[])],
    fixedParameters: cloneParameters(fixedParameters as Record<string, SimulationParameterValue>),
    settings: { ...settings },
    seedParameterKey: modelHasSeedParameter(adapter) ? adapter.seed.parameterKey : null,
    seedPolicy: {
      mode: seedPolicyRaw.mode as SweepSeedMode,
      baseSeed: seedPolicyRaw.baseSeed as number,
      ...(typeof replicateRaw === 'number' ? { replicateCount: replicateRaw } : {}),
    },
    metrics: metadata.metrics.map((item) => ({ ...item })),
    points: normalizedPoints,
    sensitivity,
    execution: {
      startedAt: (value.execution as Record<string, unknown>).startedAt as string,
      completedAt: (value.execution as Record<string, unknown>).completedAt as string,
      computeTimeMs: (value.execution as Record<string, unknown>).computeTimeMs as number,
      appVersion: (value.execution as Record<string, unknown>).appVersion as string,
      engineVersion: (value.execution as Record<string, unknown>).engineVersion as string,
    },
    references: [...(value.references as string[])],
    limitations: [...(value.limitations as string[])],
    createdAt: value.createdAt as string,
    updatedAt: value.updatedAt as string,
    origin,
    ...((options.importedAt ?? value.importedAt) ? { importedAt: (options.importedAt ?? value.importedAt) as string } : {}),
  };
  return { record, errors: [], warnings };
}

/** Validate an untrusted sweep record (for example from storage) without executing any model. */
export function validateSweepRecord(value: unknown): SweepValidationOutcome {
  return validateSweepRecordInternal(value);
}

/** Validate stored sweep data defensively, drop invalid records, cap at 24, and deduplicate IDs. */
export function sanitizeStoredSweeps(value: unknown): SweepRecord[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: SweepRecord[] = [];
  for (const item of value) {
    const validated = validateSweepRecord(item);
    if (!validated.record || seen.has(validated.record.id)) continue;
    seen.add(validated.record.id);
    result.push(validated.record);
    if (result.length >= MAX_SAVED_SWEEPS) break;
  }
  return result;
}

/**
 * Parse portable sweep JSON. Validation is data-only; no model executes. A
 * sweep for a model or parameter not present in this build is rejected with an
 * explicit error instead of being silently rewritten.
 */
export function parseSweepImport(text: string, importedAt = new Date().toISOString()): SweepImportResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (typeof text !== 'string' || text.trim().length === 0) {
    return { ok: false, errors: ['The sweep file is empty.'], warnings };
  }
  if (text.length > MAX_SWEEP_IMPORT_CHARS) {
    return { ok: false, errors: [`The sweep file exceeds the import limit of ${MAX_SWEEP_IMPORT_CHARS.toLocaleString('en-US')} characters.`], warnings };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['The sweep file is not valid JSON.'], warnings };
  }
  if (!isObject(parsed)) return { ok: false, errors: ['The sweep file must contain a JSON object.'], warnings };
  if (parsed.format !== SWEEP_EXPORT_FORMAT) {
    return { ok: false, errors: ['Not a NEUROVERSE sweep export. Expected format "neuroverse.sweep".'], warnings };
  }
  if (parsed.exportSchemaVersion !== 1) {
    return { ok: false, errors: [`Unsupported sweep export schema version: ${String(parsed.exportSchemaVersion)}. Expected 1.`], warnings };
  }
  if (!isIsoTimestamp(parsed.exportedAt)) errors.push('The export timestamp is missing or invalid.');
  const application = isObject(parsed.application) ? parsed.application : null;
  if (!application || application.name !== 'NEUROVERSE' || !isNonEmptyString(application.version, 40)) {
    errors.push('Application compatibility metadata is missing or invalid.');
  }
  if (!isNonEmptyString(parsed.engineSpecVersion, 40)) errors.push('Engine specification version is missing or invalid.');
  if (errors.length > 0) return { ok: false, errors, warnings };

  const recordCheck = validateSweepRecordInternal(parsed.sweep, {
    forceOrigin: 'imported',
    importedAt,
  });
  if (!recordCheck.record) return { ok: false, errors: recordCheck.errors, warnings: recordCheck.warnings };
  if (application && application.version !== APP_VERSION) {
    warnings.push(`The sweep was exported under application version ${String(application.version)}; this build is ${APP_VERSION}. Stored values are kept as imported data.`);
  }
  if (parsed.engineSpecVersion !== ENGINE_SPEC_VERSION) {
    warnings.push(`The sweep was exported under engine spec ${String(parsed.engineSpecVersion)}; this build uses ${ENGINE_SPEC_VERSION}. Results are imported stored data and are not re-executed.`);
  }
  warnings.push('Sweep imported as stored results. Nothing was executed automatically. Imported sweeps are validated data, not a recomputation.');
  return { ok: true, record: recordCheck.record, errors: [], warnings };
}

/** Practical guidance derived from the parameter metadata and sweep range. */
export function sweepInterpretation(record: SweepRecord): readonly string[] {
  const lines: string[] = [];
  const completed = record.points.filter((point) => point.status === 'completed');
  const failed = record.points.filter((point) => point.status === 'failed');
  lines.push(
    `This sweep executed ${record.points.length} proposed points of ${record.sweepParameter.displayName} (${record.sweepParameter.key}) from ${record.range.min} to ${record.range.max} ${record.sweepParameter.unit}: ${completed.length} completed and ${failed.length} failed.`,
  );
  if (failed.length > 0) {
    lines.push(
      `Point${failed.length === 1 ? '' : 's'} ${failed.map((point) => point.index + 1).join(', ')} failed and are shown as missing. No values were substituted for them, and sensitivity intervals touching them are left blank.`,
    );
  }
  lines.push(
    `Only ${record.sweepParameter.displayName} was varied; all other parameters stayed at their fixed values. The results describe this implemented ${record.modelId} model on the chosen grid and are not measurements or biological laws.`,
  );
  const replicateCount = record.seedParameterKey ? Math.max(1, record.seedPolicy.replicateCount ?? 1) : 1;
  if (record.seedParameterKey === null) {
    lines.push(
      'This model is deterministic for the swept configuration: repeated runs at the same configuration are identical and are not treated as independent samples. No multi-seed statistics are reported.',
    );
  } else if (replicateCount > 1) {
    lines.push(
      `Each point was simulated with ${replicateCount} independent seeds derived deterministically from the seed policy (${record.seedPolicy.mode}, base ${record.seedPolicy.baseSeed}). Point metrics are means over completed replicates; uncertainty bands are descriptive 95% t-intervals for the mean of those simulated runs, not biological or population confidence intervals.`,
    );
    if (replicateCount < 3) {
      lines.push(
        `Only ${replicateCount} seed replicates per point were run, so interval estimates are based on very few runs and should be treated as unstable.`,
      );
    }
  } else {
    lines.push(
      'Each point was simulated with one seed per point under the declared seed policy; no replicate-based uncertainty interval is available for this sweep.',
    );
  }
  if (record.range.pointCount < 5) {
    lines.push(
      `Only ${record.range.pointCount} parameter values were sampled, which limits assessment of curvature, thresholds, and nonlinearity.`,
    );
  }
  const supportedSpan = record.sweepParameter.max - record.sweepParameter.min;
  if (supportedSpan > 0) {
    const fraction = (record.range.max - record.range.min) / supportedSpan;
    if (fraction < 0.2) {
      lines.push(
        `The sampled range covers about ${Math.round(fraction * 100)}% of the supported parameter range (${record.sweepParameter.min} to ${record.sweepParameter.max} ${record.sweepParameter.unit}). Interpretations are local to this narrow range.`,
      );
    }
  }
  for (const metric of record.metrics) {
    const finitePoints = completed
      .filter((point) => {
        const value = point.metrics[metric.id] ?? null;
        return typeof value === 'number' && Number.isFinite(value);
      })
      .sort((a, b) => a.index - b.index);
    if (finitePoints.length === 0) {
      lines.push(`No completed point produced a finite ${metric.label} value; no sensitivity or shape statement is made for this metric.`);
      continue;
    }
    if (finitePoints.length < 2) {
      lines.push(`Only one completed point has a finite ${metric.label} value; the sample is insufficient to describe a response shape for this metric.`);
      continue;
    }
    const values = finitePoints.map((point) => point.metrics[metric.id] as number);
    const deltas: number[] = [];
    for (let index = 0; index < values.length - 1; index += 1) {
      deltas.push((values[index + 1] as number) - (values[index] as number));
    }
    const tolerance = 1e-12 * Math.max(1, ...values.map((value) => Math.abs(value)));
    const nonZeroDeltas = deltas.filter((delta) => Math.abs(delta) > tolerance);
    let shape: string;
    if (nonZeroDeltas.length === 0) {
      shape = `shows no change across the completed points`;
    } else {
      const hasIncrease = nonZeroDeltas.some((delta) => delta > 0);
      const hasDecrease = nonZeroDeltas.some((delta) => delta < 0);
      if (hasIncrease && hasDecrease) {
        shape = `is non-monotonic over the sampled points (the direction of change reverses)`;
      } else if (hasIncrease) {
        shape = `appears monotonic (non-decreasing) over the sampled points`;
      } else {
        shape = `appears monotonic (non-increasing) over the sampled points`;
      }
    }
    lines.push(`${metric.label} ${shape}.`);
    if (finitePoints.length < 3) {
      lines.push(`At least three completed points are needed to comment on curvature or nonlinearity for ${metric.label}.`);
    } else {
      const slopes: number[] = [];
      for (let index = 0; index < finitePoints.length - 1; index += 1) {
        const left = finitePoints[index] as SweepPointResult;
        const right = finitePoints[index + 1] as SweepPointResult;
        const deltaParameter = right.parameterValue - left.parameterValue;
        if (deltaParameter === 0) continue;
        const deltaMetric = (right.metrics[metric.id] as number) - (left.metrics[metric.id] as number);
        slopes.push(Math.abs(deltaMetric / deltaParameter));
      }
      const positiveSlopes = slopes.filter((slope) => slope > 0);
      if (positiveSlopes.length >= 2) {
        const maxSlope = Math.max(...positiveSlopes);
        const minSlope = Math.min(...positiveSlopes);
        if (maxSlope > 2 * minSlope) {
          lines.push(`The absolute slope of ${metric.label} varies by more than a factor of two across intervals, consistent with a nonlinear response over the sampled range.`);
        } else {
          lines.push(`The absolute slope of ${metric.label} stays within a factor of two across intervals on this grid; no strong nonlinearity is detected.`);
        }
      } else if (positiveSlopes.length === 1) {
        lines.push(`Only one interval of ${metric.label} changes; curvature is not resolved by this grid.`);
      }
    }
  }
  lines.push(
    'A one-parameter sweep cannot estimate interactions between parameters; use the two-parameter grid sweep in Parameter Lab to examine possible interactions. These shape statements are descriptive features of the implemented simulation on the sampled grid, not causal biological claims.',
  );
  for (const note of record.sweepParameter.interpretationNotes) lines.push(note);
  return lines;
}

export function sweepRecordHasModelSupport(record: SweepRecord): boolean {
  return sweepReference(record) === null;
}

export function formatSweepParameterValue(value: number, precision: number): string {
  if (!Number.isFinite(value)) return '—';
  const safe = Math.max(0, Math.min(10, precision));
  return value.toFixed(safe);
}

/** Small JSON-safe value helper for tests and UI serialization. */
export function sweepToJsonValue(record: SweepRecord): JsonValue {
  return JSON.parse(JSON.stringify(record)) as JsonValue;
}
