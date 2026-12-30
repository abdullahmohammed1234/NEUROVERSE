/**
 * NEUROVERSE Reproducible Research Packages (Phase 2, Track A).
 *
 * A portable, versioned `neuroverse.research-package` document that bundles
 * the identity, configuration, configuration hash, provenance, methods,
 * limitations, references, stored actual outputs, and a human-readable report
 * for one of three supported subjects:
 *   - an experiment record from DISCOVERY (validated by the existing adapter),
 *   - a multichannel Signal Lab configuration with its summary and compact samples,
 *   - a NEUROPATH circuit configuration with its summary and compact series.
 *
 * Import validation is strict and data-only: it NEVER executes a model,
 * generator, or simulator. Imported stored results are labelled as imported
 * and are not presented as independently reproduced until an explicit
 * `recomputeResearchPackage` call succeeds (summary agreement within tolerance).
 * Unsupported model versions (existing archive behaviour) and unsupported
 * engine specification versions are preserved as archived packages that cannot
 * be recomputed in this build.
 */
import { APP_VERSION } from '@/config/app';
import { ENGINE_SPEC_VERSION, type SimulationSettings } from '@/engine/core';
import {
  CIRCUIT_LIMITATIONS,
  CIRCUIT_METHOD_NOTE,
  CIRCUIT_REFERENCES,
  CIRCUIT_MAX_STEPS,
  cloneCircuitConfig,
  runCircuitSimulation,
  summarizeCircuitResult,
  validateCircuitConfig,
  validateCircuitConfiguration,
  validateCircuitSettings,
  type CircuitConfig,
  type CircuitRunSummary,
  type CircuitSimulationResult,
} from '@/engine/networks/circuit';
import {
  cloneSignalLabConfig,
  runSignalLab,
  validateSignalLabConfig,
  type SignalLabConfig,
  type SignalLabResult,
} from '@/engine/signals/waves/signalLab';
import {
  SIGNAL_LAB_FREQUENCY_ASSUMPTIONS,
  parseSignalLabConfigCandidate,
  summarizeSignalLabResult,
  type SignalLabAnalysisSummary,
} from '@/engine/signals/waves/signalLabExport';
import { CANONICAL_HASH_NOTE, canonicalHash } from '@/utils/canonicalHash';
import { getExperimentAdapter, recomputeExperiment, summariesAgree } from './catalog';
import { validateExperimentRecordPayload } from './importExport';
import type { ExperimentRecord } from './types';

export const RESEARCH_PACKAGE_FORMAT = 'neuroverse.research-package';
export const RESEARCH_PACKAGE_SCHEMA_VERSION = 1;
export const RESEARCH_PACKAGE_LIBRARY_STORAGE_KEY = 'neuroverse.research-packages';
export const RESEARCH_PACKAGE_LIBRARY_SCHEMA_VERSION = 1;
export const MAX_SAVED_RESEARCH_PACKAGES = 16;
export const MAX_RESEARCH_PACKAGE_CHARS = 1_500_000;
export const MAX_PACKAGE_COMPACT_POINTS = 240;
export const MAX_PACKAGE_REPORT_CHARS = 200_000;

export type ResearchPackageOrigin = 'original' | 'imported' | 'recomputed' | 'archived';
export type ResearchPackageSubjectKind = 'experiment' | 'signal-lab' | 'circuit';

export interface ResearchPackageProvenance {
  readonly origin: ResearchPackageOrigin;
  readonly exportedAt?: string;
  readonly importedAt?: string;
  readonly recomputedAt?: string;
  /** True when an explicit recomputation agreed with the stored summary; false when it differed; null/omitted when not recomputed. */
  readonly recomputeMatchesStored?: boolean | null;
  readonly notes: readonly string[];
}

export interface SignalLabCompactSamples {
  readonly timesS: readonly number[];
  readonly channelIds: readonly string[];
  readonly channelSignalsMv: readonly (readonly number[])[];
  readonly mixSignalMv: readonly number[];
}

export interface SignalLabPackageOutput {
  readonly summary: SignalLabAnalysisSummary;
  readonly compact: SignalLabCompactSamples;
}

export interface CircuitCompactSamples {
  readonly timesMs: readonly number[];
  readonly nodeIds: readonly string[];
  readonly activities: readonly (readonly number[])[];
}

export interface CircuitPackageOutput {
  readonly summary: CircuitRunSummary;
  readonly compact: CircuitCompactSamples;
}

export type ResearchPackageSubject =
  | { readonly kind: 'experiment'; readonly experiment: ExperimentRecord }
  | { readonly kind: 'signal-lab'; readonly config: SignalLabConfig; readonly output: SignalLabPackageOutput }
  | {
      readonly kind: 'circuit';
      readonly config: CircuitConfig;
      readonly settings: SimulationSettings;
      readonly output: CircuitPackageOutput;
    };

export interface ResearchPackage {
  readonly format: typeof RESEARCH_PACKAGE_FORMAT;
  readonly schemaVersion: 1;
  readonly packageId: string;
  readonly createdAt: string;
  readonly exportedAt?: string;
  readonly application: { readonly name: 'NEUROVERSE'; readonly version: string };
  /** Engine specification version under which the stored outputs were produced. */
  readonly engineSpecVersion: string;
  readonly subjectType: ResearchPackageSubjectKind;
  readonly title: string;
  readonly description: string;
  readonly researchQuestion: string;
  /** Optional hypothesis; empty string when none was supplied. */
  readonly hypothesis: string;
  /** Integrity checksum of the canonical configuration only (see CANONICAL_HASH_NOTE). */
  readonly configurationHash: string;
  readonly subject: ResearchPackageSubject;
  readonly provenance: ResearchPackageProvenance;
  readonly methods: readonly string[];
  readonly limitations: readonly string[];
  readonly references: readonly string[];
  /** Optional stored human-readable Markdown report. */
  readonly reportMarkdown?: string;
}

export interface ResearchPackageImportResult {
  readonly ok: boolean;
  readonly pkg?: ResearchPackage;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

export interface ResearchPackageValidationOutcome {
  readonly pkg: ResearchPackage | null;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

export interface ResearchPackageRecomputeResult {
  readonly ok: boolean;
  readonly package: ResearchPackage;
  readonly matchesStored: boolean | null;
  readonly warnings: readonly string[];
  readonly errors: readonly string[];
}

/* ------------------------------------------------------------------ helpers */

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

function isStringArray(value: unknown, maxItems: number, maxLength: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= maxItems &&
    value.every((item) => typeof item === 'string' && item.length <= maxLength)
  );
}

function isJsonSafe(value: unknown, depth = 0): boolean {
  if (depth > 14) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) {
    return value.length <= 100000 && value.every((item) => isJsonSafe(item, depth + 1));
  }
  if (isObject(value)) {
    const entries = Object.entries(value);
    return entries.length <= 600 && entries.every(([key, item]) => key.length <= 200 && isJsonSafe(item, depth + 1));
  }
  return false;
}

function numbersClose(a: unknown, b: number, tolerance = 1e-9): boolean {
  return isFiniteNumber(a) && Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(a), Math.abs(b));
}

/** Deterministic compact sample indices: first and last included, at most maxPoints entries. */
export function compactSampleIndices(length: number, maxPoints = MAX_PACKAGE_COMPACT_POINTS): number[] {
  if (!Number.isInteger(length) || length <= 0) return [];
  if (length <= maxPoints) return Array.from({ length }, (_, index) => index);
  const indices: number[] = [];
  const step = (length - 1) / (maxPoints - 1);
  for (let index = 0; index < maxPoints; index += 1) indices.push(Math.round(index * step));
  return [...new Set(indices)];
}

/* ----------------------------------------------------------- config hashes */

export function experimentConfigurationHash(
  record: Pick<
    ExperimentRecord,
    'modelId' | 'modelVersion' | 'parameters' | 'settings' | 'initialConditions' | 'seed' | 'randomness'
  >,
): string {
  return canonicalHash(
    {
      modelId: record.modelId,
      modelVersion: record.modelVersion,
      parameters: record.parameters,
      settings: record.settings,
      initialConditions: record.initialConditions,
      seed: record.seed,
      randomness: record.randomness,
    },
    'neuroverse.research-package.experiment-config',
  );
}

export function signalLabConfigurationHash(config: SignalLabConfig): string {
  const normalized = cloneSignalLabConfig(config);
  const channels = normalized.channels.map((channel) => ({
    id: channel.id,
    name: channel.name,
    ...(channel.metadata !== undefined ? { metadata: channel.metadata } : {}),
    components: channel.components.map((component) => ({
      frequencyHz: component.frequencyHz,
      amplitudeMv: component.amplitudeMv,
      phaseRad: component.phaseRad,
    })),
    noiseLevelMv: channel.noiseLevelMv,
    seed: channel.seed,
  }));
  return canonicalHash(
    {
      sampleRateHz: normalized.sampleRateHz,
      durationS: normalized.durationS,
      windowFunction: normalized.windowFunction,
      filterMode: normalized.filterMode,
      filterLowHz: normalized.filterLowHz,
      filterHighHz: normalized.filterHighHz,
      channels,
      mixWeights: normalized.mixWeights,
      event: normalized.event,
    },
    'neuroverse.research-package.signal-lab-config',
  );
}

export function circuitConfigurationHash(config: CircuitConfig, settings: SimulationSettings): string {
  const normalizedConfig = cloneCircuitConfig(config);
  return canonicalHash(
    {
      config: normalizedConfig,
      settings: { dt: settings.dt, duration: settings.duration, unit: settings.unit },
    },
    'neuroverse.research-package.circuit-config',
  );
}

export function researchPackageConfigurationHash(subject: ResearchPackageSubject): string {
  if (subject.kind === 'experiment') return experimentConfigurationHash(subject.experiment);
  if (subject.kind === 'signal-lab') return signalLabConfigurationHash(subject.config);
  return circuitConfigurationHash(subject.config, subject.settings);
}

/* ---------------------------------------------------------- output builders */

function compactFromIndices<T>(values: readonly T[], indices: readonly number[]): T[] {
  return indices.map((index) => values[index] as T);
}

export function buildSignalLabPackageOutput(config: SignalLabConfig, result: SignalLabResult): SignalLabPackageOutput {
  const indices = compactSampleIndices(result.timesS.length);
  return {
    summary: summarizeSignalLabResult(result),
    compact: {
      timesS: compactFromIndices(result.timesS, indices),
      channelIds: config.channels.map((channel) => channel.id),
      channelSignalsMv: result.channels.map((channel) => compactFromIndices(channel.signalMv, indices)),
      mixSignalMv: compactFromIndices(result.mix.signalMv, indices),
    },
  };
}

export function buildCircuitPackageOutput(result: CircuitSimulationResult): CircuitPackageOutput {
  const indices = compactSampleIndices(result.data.timesMs.length);
  return {
    summary: summarizeCircuitResult(result),
    compact: {
      timesMs: compactFromIndices(result.data.timesMs, indices),
      nodeIds: result.data.config.populations.map((population) => population.id),
      activities: result.data.config.populations.map((population) =>
        compactFromIndices(result.data.activities[population.id] ?? [], indices),
      ),
    },
  };
}

/* ------------------------------------------------------ output validation */

/** Structural validation of a stored Signal Lab output block. Never runs the generator. */
export function validateSignalLabPackageOutput(output: unknown, config: SignalLabConfig): string[] {
  const errors: string[] = [];
  if (!isObject(output)) return ['Signal Lab output must be an object.'];
  const summary = output.summary;
  const compact = output.compact;
  if (!isObject(summary)) errors.push('Signal Lab output summary is missing.');
  if (!isObject(compact)) errors.push('Signal Lab compact sample block is missing.');
  if (errors.length > 0 || !isObject(summary) || !isObject(compact)) return errors;
  if (!isJsonSafe(output)) errors.push('Signal Lab output must contain only finite numbers and JSON-safe values.');

  const sampleCount = Math.round(config.sampleRateHz * config.durationS);
  if (typeof summary.label !== 'string' || summary.label.length > 200) errors.push('Signal Lab summary label is malformed.');
  if (summary.sampleRateHz !== config.sampleRateHz) errors.push('Signal Lab summary sampleRateHz does not match the configuration.');
  if (summary.durationS !== config.durationS) errors.push('Signal Lab summary durationS does not match the configuration.');
  if (summary.sampleCount !== sampleCount) errors.push('Signal Lab summary sampleCount does not match the configuration.');
  if (!numbersClose(summary.frequencyResolutionHz, config.sampleRateHz / sampleCount)) errors.push('Signal Lab summary frequencyResolutionHz is inconsistent.');
  if (summary.nyquistHz !== config.sampleRateHz / 2) errors.push('Signal Lab summary nyquistHz does not match the configuration.');
  if (summary.filtered !== (config.filterMode !== 'none')) errors.push('Signal Lab summary filtered flag does not match the configuration.');

  const summaryChannels = Array.isArray(summary.channels) ? summary.channels : null;
  if (!summaryChannels || summaryChannels.length !== config.channels.length) {
    errors.push('Signal Lab summary channel list does not match the configuration.');
  } else {
    summaryChannels.forEach((rawChannel, index) => {
      const channelConfig = config.channels[index] as SignalLabConfig['channels'][number];
      const label = `Signal Lab summary channel ${index + 1}`;
      if (!isObject(rawChannel)) {
        errors.push(`${label} must be an object.`);
        return;
      }
      if (rawChannel.id !== channelConfig.id) errors.push(`${label} id does not match the configuration.`);
      if (rawChannel.name !== channelConfig.name) errors.push(`${label} name does not match the configuration.`);
      if (typeof rawChannel.metadata !== 'string' || rawChannel.metadata.length > 160) errors.push(`${label} metadata is malformed.`);
      const expectedRandomness = channelConfig.noiseLevelMv > 0 ? 'seeded' : 'none';
      if (rawChannel.randomness !== expectedRandomness) errors.push(`${label} randomness does not match its noise setting.`);
      if (expectedRandomness === 'seeded') {
        if (rawChannel.seedUsed !== channelConfig.seed) errors.push(`${label} seedUsed does not match the configured seed.`);
      } else if (rawChannel.seedUsed !== null) {
        errors.push(`${label} seedUsed must be null when noise is zero.`);
      }
      if (rawChannel.sampleCount !== sampleCount) errors.push(`${label} sampleCount is inconsistent.`);
      for (const field of ['rmsMv', 'meanMv', 'minMv', 'maxMv', 'peakToPeakMv', 'dominantFrequencyHz', 'dominantAmplitudeMv'] as const) {
        if (!isFiniteNumber(rawChannel[field])) errors.push(`${label} ${field} must be a finite number.`);
      }
      if (isFiniteNumber(rawChannel.rmsMv) && rawChannel.rmsMv < 0) errors.push(`${label} rmsMv cannot be negative.`);
      if (isFiniteNumber(rawChannel.peakToPeakMv) && rawChannel.peakToPeakMv < 0) errors.push(`${label} peakToPeakMv cannot be negative.`);
      const bands = Array.isArray(rawChannel.bands) ? rawChannel.bands : null;
      if (!bands || bands.length === 0 || bands.length > 16) {
        errors.push(`${label} band list is malformed.`);
      } else {
        for (const rawBand of bands) {
          if (!isObject(rawBand)) {
            errors.push(`${label} band entries must be objects.`);
            continue;
          }
          if (typeof rawBand.band !== 'string' || typeof rawBand.label !== 'string') errors.push(`${label} band identity is malformed.`);
          for (const field of ['lowHz', 'highHz', 'powerMv2', 'relativePower'] as const) {
            if (!isFiniteNumber(rawBand[field])) errors.push(`${label} band ${field} must be finite.`);
          }
          if (isFiniteNumber(rawBand.relativePower) && (rawBand.relativePower < -1e-9 || rawBand.relativePower > 1 + 1e-9)) {
            errors.push(`${label} band relativePower must lie between 0 and 1.`);
          }
        }
      }
    });
  }

  if (!isObject(summary.mix)) {
    errors.push('Signal Lab summary mix block is malformed.');
  } else {
    for (const field of ['rmsMv', 'dominantFrequencyHz', 'dominantAmplitudeMv'] as const) {
      if (!isFiniteNumber(summary.mix[field])) errors.push(`Signal Lab summary mix ${field} must be finite.`);
    }
  }
  const pairCount = (config.channels.length * (config.channels.length - 1)) / 2;
  const comparisons = Array.isArray(summary.comparisons) ? summary.comparisons : null;
  if (!comparisons || comparisons.length !== pairCount) {
    errors.push('Signal Lab summary comparison list is malformed.');
  } else {
    for (const rawComparison of comparisons) {
      if (!isObject(rawComparison)) {
        errors.push('Signal Lab comparison entries must be objects.');
        continue;
      }
      if (!(rawComparison.correlation === null || (isFiniteNumber(rawComparison.correlation) && rawComparison.correlation >= -1.000001 && rawComparison.correlation <= 1.000001))) {
        errors.push('Signal Lab comparison correlation must be null or within [-1, 1].');
      }
      if (!isFiniteNumber(rawComparison.rmsDifferenceMv) || rawComparison.rmsDifferenceMv < 0) errors.push('Signal Lab comparison rmsDifferenceMv is invalid.');
      if (!isFiniteNumber(rawComparison.maxAbsDifferenceMv) || rawComparison.maxAbsDifferenceMv < 0) errors.push('Signal Lab comparison maxAbsDifferenceMv is invalid.');
    }
  }
  const crossCorrelations = Array.isArray(summary.crossCorrelations) ? summary.crossCorrelations : null;
  if (!crossCorrelations || crossCorrelations.length !== pairCount) {
    errors.push('Signal Lab summary cross-correlation list is malformed.');
  } else {
    for (const rawItem of crossCorrelations) {
      if (!isObject(rawItem)) {
        errors.push('Signal Lab cross-correlation entries must be objects.');
        continue;
      }
      if (typeof rawItem.aId !== 'string' || typeof rawItem.bId !== 'string') errors.push('Signal Lab cross-correlation identities are malformed.');
      if (!Number.isInteger(rawItem.maxLagSamples) || (rawItem.maxLagSamples as number) < 0) errors.push('Signal Lab cross-correlation maxLagSamples is invalid.');
      if (!Number.isInteger(rawItem.bestLagSamples) || !isFiniteNumber(rawItem.bestLagS) || !isFiniteNumber(rawItem.bestLagS)) errors.push('Signal Lab cross-correlation lag fields are invalid.');
      if (isFiniteNumber(rawItem.maxLagSamples) && isFiniteNumber(rawItem.bestLagSamples) && Math.abs(rawItem.bestLagSamples) > rawItem.maxLagSamples) {
        errors.push('Signal Lab cross-correlation best lag exceeds the evaluated lag range.');
      }
      for (const field of ['coefficientAtBestLag', 'zeroLagCoefficient'] as const) {
        const value = rawItem[field];
        if (!(value === null || (isFiniteNumber(value) && value >= -1.000001 && value <= 1.000001))) {
          errors.push(`Signal Lab cross-correlation ${field} must be null or within [-1, 1].`);
        }
      }
      if (typeof rawItem.method !== 'string' || typeof rawItem.note !== 'string') errors.push('Signal Lab cross-correlation notes are malformed.');
    }
  }
  if (!isObject(summary.eventRelated)) {
    errors.push('Signal Lab summary event-related block is malformed.');
  } else {
    const event = summary.eventRelated;
    for (const field of [
      'eventTimeS',
      'responseLatencyS',
      'responseDurationS',
      'responseFrequencyHz',
      'responseAmplitudeMv',
      'trialCount',
      'baselineRmsMv',
      'responseWindowRmsMv',
    ] as const) {
      if (!isFiniteNumber(event[field])) errors.push(`Signal Lab event-related ${field} must be finite.`);
    }
    for (const windowField of ['baselineWindowS', 'responseWindowS'] as const) {
      const windowValue = event[windowField];
      if (!Array.isArray(windowValue) || windowValue.length !== 2 || !windowValue.every((item) => isFiniteNumber(item))) {
        errors.push(`Signal Lab event-related ${windowField} must be a pair of finite times.`);
      }
    }
  }

  // Compact samples.
  const timesS = Array.isArray(compact.timesS) ? compact.timesS : null;
  if (!timesS || timesS.length < 2 || timesS.length > MAX_PACKAGE_COMPACT_POINTS) {
    errors.push(`Signal Lab compact timesS must contain between 2 and ${MAX_PACKAGE_COMPACT_POINTS} samples.`);
  } else {
    let previous = -Infinity;
    for (const time of timesS) {
      if (!isFiniteNumber(time) || time < 0 || time > config.durationS + 1e-9) {
        errors.push('Signal Lab compact timesS contains an invalid time.');
        break;
      }
      if (time <= previous) {
        errors.push('Signal Lab compact timesS must be strictly increasing.');
        break;
      }
      previous = time;
    }
    if (typeof timesS[0] !== 'number' || typeof timesS[timesS.length - 1] !== 'number') {
      errors.push('Signal Lab compact timesS endpoints are invalid.');
    }
  }
  const compactLength = timesS ? timesS.length : 0;
  if (!Array.isArray(compact.channelIds) || compact.channelIds.length !== config.channels.length || compact.channelIds.some((id, index) => id !== config.channels[index]?.id)) {
    errors.push('Signal Lab compact channelIds do not match the configuration.');
  }
  const channelSignals = Array.isArray(compact.channelSignalsMv) ? compact.channelSignalsMv : null;
  if (!channelSignals || channelSignals.length !== config.channels.length) {
    errors.push('Signal Lab compact channelSignalsMv does not match the configuration.');
  } else {
    for (const signal of channelSignals) {
      if (!Array.isArray(signal) || signal.length !== compactLength || !signal.every((value) => isFiniteNumber(value))) {
        errors.push('Signal Lab compact channel signal arrays must match the time axis and contain finite values.');
        break;
      }
    }
  }
  if (!Array.isArray(compact.mixSignalMv) || compact.mixSignalMv.length !== compactLength || !compact.mixSignalMv.every((value) => isFiniteNumber(value))) {
    errors.push('Signal Lab compact mixSignalMv must match the time axis and contain finite values.');
  }
  return errors;
}

/** Structural validation of a stored circuit output block. Never runs the integrator. */
export function validateCircuitPackageOutput(
  output: unknown,
  config: CircuitConfig,
  settings: SimulationSettings,
): string[] {
  const errors: string[] = [];
  if (!isObject(output)) return ['Circuit output must be an object.'];
  const summary = output.summary;
  const compact = output.compact;
  if (!isObject(summary)) errors.push('Circuit output summary is missing.');
  if (!isObject(compact)) errors.push('Circuit compact sample block is missing.');
  if (errors.length > 0 || !isObject(summary) || !isObject(compact)) return errors;
  if (!isJsonSafe(output)) errors.push('Circuit output must contain only finite numbers and JSON-safe values.');
  const nodeIds = config.populations.map((population) => population.id);
  const nodeNames = config.populations.map((population) => population.name);
  const expectedStepCount = Math.round(settings.duration / settings.dt);

  if (!Array.isArray(summary.nodeIds) || summary.nodeIds.length !== nodeIds.length || summary.nodeIds.some((id, index) => id !== nodeIds[index])) {
    errors.push('Circuit summary nodeIds do not match the configuration.');
  }
  if (!Array.isArray(summary.nodeNames) || summary.nodeNames.length !== nodeNames.length || summary.nodeNames.some((name, index) => name !== nodeNames[index])) {
    errors.push('Circuit summary nodeNames do not match the configuration.');
  }
  for (const field of ['finalActivities', 'meanActivities', 'peakActivities'] as const) {
    const values = summary[field];
    if (!Array.isArray(values) || values.length !== nodeIds.length || !values.every((value) => isFiniteNumber(value) && value >= -1e-9)) {
      errors.push(`Circuit summary ${field} must be a list of ${nodeIds.length} non-negative finite values.`);
    }
  }
  if (summary.nodeCount !== nodeIds.length) errors.push('Circuit summary nodeCount does not match the configuration.');
  if (summary.edgeCount !== config.connections.length) errors.push('Circuit summary edgeCount does not match the configuration.');
  if (summary.dtMs !== settings.dt) errors.push('Circuit summary dtMs does not match the settings.');
  if (summary.durationMs !== settings.duration) errors.push('Circuit summary durationMs does not match the settings.');
  if (summary.stepCount !== expectedStepCount) errors.push('Circuit summary stepCount does not match the settings.');
  if (summary.randomness !== 'none') errors.push('Circuit summary randomness must be "none".');

  const timesMs = Array.isArray(compact.timesMs) ? compact.timesMs : null;
  if (!timesMs || timesMs.length < 2 || timesMs.length > MAX_PACKAGE_COMPACT_POINTS) {
    errors.push(`Circuit compact timesMs must contain between 2 and ${MAX_PACKAGE_COMPACT_POINTS} samples.`);
  } else {
    let previous = -Infinity;
    for (const time of timesMs) {
      if (!isFiniteNumber(time) || time < 0 || time > settings.duration + 1e-9) {
        errors.push('Circuit compact timesMs contains an invalid time.');
        break;
      }
      if (time <= previous) {
        errors.push('Circuit compact timesMs must be strictly increasing.');
        break;
      }
      previous = time;
    }
  }
  const compactLength = timesMs ? timesMs.length : 0;
  if (!Array.isArray(compact.nodeIds) || compact.nodeIds.length !== nodeIds.length || compact.nodeIds.some((id, index) => id !== nodeIds[index])) {
    errors.push('Circuit compact nodeIds do not match the configuration.');
  }
  const activities = Array.isArray(compact.activities) ? compact.activities : null;
  if (!activities || activities.length !== nodeIds.length) {
    errors.push('Circuit compact activities do not match the configuration.');
  } else {
    for (const series of activities) {
      if (!Array.isArray(series) || series.length !== compactLength || !series.every((value) => isFiniteNumber(value) && value >= -1e-9)) {
        errors.push('Circuit compact activity series must match the time axis and contain non-negative finite values.');
        break;
      }
    }
  }
  return errors;
}

/* ------------------------------------------------------ package validation */

interface PackageValidationOptions {
  readonly forceOrigin?: 'imported';
  readonly importedAt?: string;
  readonly exportedAt?: string;
}

function parseCircuitSettings(value: unknown): SimulationSettings | null {
  if (!isObject(value)) return null;
  const { dt, duration, unit } = value;
  if (typeof dt !== 'number' || typeof duration !== 'number' || unit !== 'ms') return null;
  return { dt, duration, unit: 'ms' };
}

function validateResearchPackageInternal(
  value: unknown,
  options: PackageValidationOptions = {},
): ResearchPackageValidationOutcome {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isObject(value)) {
    return { pkg: null, errors: ['The research package must be a JSON object.'], warnings };
  }
  const required = [
    'format', 'schemaVersion', 'packageId', 'createdAt', 'application', 'engineSpecVersion', 'subjectType',
    'title', 'description', 'researchQuestion', 'hypothesis', 'configurationHash', 'subject', 'provenance',
    'methods', 'limitations', 'references',
  ];
  const missing = required.filter((key) => !(key in value));
  if (missing.length > 0) {
    return { pkg: null, errors: [`Missing required field${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}.`], warnings };
  }
  if (value.format !== RESEARCH_PACKAGE_FORMAT) {
    return { pkg: null, errors: ['Not a NEUROVERSE research package: "format" must be "neuroverse.research-package".'], warnings };
  }
  if (value.schemaVersion !== RESEARCH_PACKAGE_SCHEMA_VERSION) {
    return {
      pkg: null,
      errors: [`Unsupported research package schema version: ${String(value.schemaVersion)}. This build reads version ${RESEARCH_PACKAGE_SCHEMA_VERSION}.`],
      warnings,
    };
  }
  if (typeof value.packageId !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.packageId) || value.packageId.length > 80) {
    errors.push('packageId must be a lowercase kebab-case identifier.');
  }
  if (!isIsoTimestamp(value.createdAt)) errors.push('createdAt must be an ISO-8601 timestamp.');
  if (value.exportedAt !== undefined && !isIsoTimestamp(value.exportedAt)) errors.push('exportedAt must be an ISO-8601 timestamp when present.');
  if (!isObject(value.application) || value.application.name !== 'NEUROVERSE' || typeof value.application.version !== 'string' || value.application.version.length > 40) {
    errors.push('Application compatibility metadata is missing or malformed.');
  }
  if (typeof value.engineSpecVersion !== 'string' || !/^\d+\.\d+\.\d+$/.test(value.engineSpecVersion)) {
    errors.push('engineSpecVersion must use semantic versioning (for example 0.2.0).');
  }
  if (value.subjectType !== 'experiment' && value.subjectType !== 'signal-lab' && value.subjectType !== 'circuit') {
    errors.push('subjectType must be "experiment", "signal-lab", or "circuit".');
  }
  if (!isNonEmptyString(value.title, 300)) errors.push('Title is required and must be at most 300 characters.');
  if (typeof value.description !== 'string' || value.description.length > 10000) errors.push('Description must be a string of at most 10,000 characters.');
  if (!isNonEmptyString(value.researchQuestion, 5000)) errors.push('Research question is required and must be at most 5,000 characters.');
  if (typeof value.hypothesis !== 'string' || value.hypothesis.length > 5000) errors.push('Hypothesis must be a string of at most 5,000 characters.');
  if (typeof value.configurationHash !== 'string' || !/^[0-9a-f]{16}$/.test(value.configurationHash)) {
    errors.push('configurationHash must be a 16-character lowercase hexadecimal checksum.');
  }
  if (!isStringArray(value.methods, 60, 5000) || value.methods.length === 0) errors.push('Methods must be a non-empty list of at most 60 strings.');
  if (!isStringArray(value.limitations, 100, 6000)) errors.push('Limitations must be a list of at most 100 strings.');
  if (!isStringArray(value.references, 100, 2000)) errors.push('References must be a list of at most 100 reference IDs.');
  if (value.reportMarkdown !== undefined && (typeof value.reportMarkdown !== 'string' || value.reportMarkdown.length > MAX_PACKAGE_REPORT_CHARS)) {
    errors.push('reportMarkdown must be a string of at most 200,000 characters when present.');
  }

  // Provenance.
  const rawProvenance = value.provenance;
  if (!isObject(rawProvenance)) {
    errors.push('Provenance metadata is required.');
  } else {
    if (rawProvenance.origin !== 'original' && rawProvenance.origin !== 'imported' && rawProvenance.origin !== 'recomputed' && rawProvenance.origin !== 'archived') {
      errors.push('Provenance origin must be "original", "imported", "recomputed", or "archived".');
    }
    if (!isStringArray(rawProvenance.notes, 100, 2000)) errors.push('Provenance notes must be a list of at most 100 strings.');
    if (rawProvenance.exportedAt !== undefined && !isIsoTimestamp(rawProvenance.exportedAt)) errors.push('Provenance exportedAt must be an ISO timestamp when present.');
    if (rawProvenance.importedAt !== undefined && !isIsoTimestamp(rawProvenance.importedAt)) errors.push('Provenance importedAt must be an ISO timestamp when present.');
    if (rawProvenance.recomputedAt !== undefined && !isIsoTimestamp(rawProvenance.recomputedAt)) errors.push('Provenance recomputedAt must be an ISO timestamp when present.');
    if (rawProvenance.recomputeMatchesStored !== undefined && rawProvenance.recomputeMatchesStored !== null && typeof rawProvenance.recomputeMatchesStored !== 'boolean') {
      errors.push('Provenance recomputeMatchesStored must be true, false, or null when present.');
    }
  }

  const rawSubject = value.subject;
  if (!isObject(rawSubject)) {
    errors.push('Research package subject is required.');
  } else if (rawSubject.kind !== value.subjectType) {
    errors.push('subject.kind must match subjectType.');
  }
  if (errors.length > 0 || !isObject(rawSubject) || !isObject(rawProvenance)) {
    return { pkg: null, errors, warnings };
  }

  const engineSpecVersion = value.engineSpecVersion as string;
  const engineMismatch = engineSpecVersion !== ENGINE_SPEC_VERSION;
  const provenanceOrigin = rawProvenance.origin as ResearchPackageOrigin;
  let normalizedSubject: ResearchPackageSubject | null = null;
  let archivedBySubject = false;

  if (rawSubject.kind === 'experiment') {
    const experimentCheck = validateExperimentRecordPayload(rawSubject.experiment, {
      ...(options.forceOrigin === 'imported' ? { forceOrigin: 'imported' as const } : {}),
      ...(options.importedAt ? { importedAt: options.importedAt } : {}),
      ...(options.exportedAt ? { exportedAt: options.exportedAt } : {}),
    });
    warnings.push(...experimentCheck.warnings);
    if (!experimentCheck.record) {
      errors.push(...experimentCheck.errors.map((message) => `Experiment: ${message}`));
    } else {
      const experiment = experimentCheck.record;
      if (experiment.execution.engineVersion && experiment.execution.engineVersion !== engineSpecVersion) {
        errors.push(
          `Inconsistent engine versions: the experiment was executed with engine spec ${experiment.execution.engineVersion}, but the package declares ${engineSpecVersion}.`,
        );
      }
      const expectedHash = experimentConfigurationHash(experiment);
      if (expectedHash !== value.configurationHash) {
        errors.push(
          'Configuration hash does not match the stored experiment configuration. The package may have been modified, or its parameters, settings, initial conditions, seed, or randomness metadata are inconsistent.',
        );
      }
      if (experiment.execution.status === 'archived') archivedBySubject = true;
      normalizedSubject = { kind: 'experiment', experiment };
    }
  } else if (rawSubject.kind === 'signal-lab') {
    const parsedConfig = parseSignalLabConfigCandidate(rawSubject.config);
    if (!parsedConfig.config) {
      errors.push(...parsedConfig.errors.map((message) => `Signal Lab configuration: ${message}`));
    } else {
      const outputErrors = validateSignalLabPackageOutput(rawSubject.output, parsedConfig.config);
      errors.push(...outputErrors);
      const expectedHash = signalLabConfigurationHash(parsedConfig.config);
      if (expectedHash !== value.configurationHash) {
        errors.push('Configuration hash does not match the stored Signal Lab configuration.');
      }
      if (outputErrors.length === 0 && isObject(rawSubject.output)) {
        const rawCompact = rawSubject.output.compact as Record<string, unknown>;
        const timesS = [...(rawCompact.timesS as number[])];
        const channelSignalsMv = (rawCompact.channelSignalsMv as number[][]).map((series) => [...series]);
        const mixSignalMv = [...(rawCompact.mixSignalMv as number[])];
        normalizedSubject = {
          kind: 'signal-lab',
          config: parsedConfig.config,
          output: {
            summary: JSON.parse(JSON.stringify(rawSubject.output.summary)) as SignalLabAnalysisSummary,
            compact: {
              timesS,
              channelIds: parsedConfig.config.channels.map((channel) => channel.id),
              channelSignalsMv,
              mixSignalMv,
            },
          },
        };
      }
    }
  } else if (rawSubject.kind === 'circuit') {
    const settings = parseCircuitSettings(rawSubject.settings);
    const configCheck = validateCircuitConfig(rawSubject.config as CircuitConfig);
    if (!settings || !validateCircuitSettings(settings).valid) {
      errors.push('Circuit settings must contain valid dt and duration in ms.');
    }
    for (const issue of configCheck.issues) {
      if (issue.severity === 'error') errors.push(`Circuit configuration: ${issue.message}`);
    }
    if (settings) {
      const combined = validateCircuitConfiguration(rawSubject.config as CircuitConfig, settings);
      for (const issue of combined.issues) {
        if (issue.severity === 'error' && !errors.includes(`Circuit configuration: ${issue.message}`)) {
          errors.push(`Circuit configuration: ${issue.message}`);
        }
      }
      if (combined.valid) {
        const config = cloneCircuitConfig(rawSubject.config as CircuitConfig);
        const outputErrors = validateCircuitPackageOutput(rawSubject.output, config, settings);
        errors.push(...outputErrors);
        const expectedHash = circuitConfigurationHash(config, settings);
        if (expectedHash !== value.configurationHash) {
          errors.push('Configuration hash does not match the stored circuit configuration and settings.');
        }
        if (outputErrors.length === 0 && isObject(rawSubject.output)) {
          const rawCompact = rawSubject.output.compact as Record<string, unknown>;
          normalizedSubject = {
            kind: 'circuit',
            config,
            settings,
            output: {
              summary: JSON.parse(JSON.stringify(rawSubject.output.summary)) as CircuitRunSummary,
              compact: {
                timesMs: [...(rawCompact.timesMs as number[])],
                nodeIds: config.populations.map((population) => population.id),
                activities: (rawCompact.activities as number[][]).map((series) => [...series]),
              },
            },
          };
        }
      }
    }
  }

  if (errors.length > 0 || !normalizedSubject) {
    return { pkg: null, errors, warnings };
  }

  // Compatibility and origin resolution.
  let origin: ResearchPackageOrigin = options.forceOrigin === 'imported' ? 'imported' : provenanceOrigin;
  if (archivedBySubject) {
    origin = 'archived';
    warnings.push('The packaged experiment is archived in this build because its model or model version is unavailable. Stored results can be inspected but cannot be recomputed.');
  }
  if (engineMismatch) {
    origin = 'archived';
    warnings.push(
      `Package engine specification ${engineSpecVersion} is not supported by this build (installed engine spec ${ENGINE_SPEC_VERSION}). Stored outputs are kept as archived data and cannot be recomputed.`,
    );
  }
  const forcingImport = options.forceOrigin === 'imported';
  const priorRecomputeDeclared =
    forcingImport &&
    (rawProvenance.recomputedAt !== undefined ||
      (rawProvenance.recomputeMatchesStored !== undefined && rawProvenance.recomputeMatchesStored !== null));
  const notes = [...(rawProvenance.notes as string[])];
  if (engineMismatch) notes.push(`Archived on load: package engine spec ${engineSpecVersion}, installed engine spec ${ENGINE_SPEC_VERSION}.`);
  if (forcingImport) {
    notes.push('Imported from a portable research package file. Stored results were not executed or independently reproduced on import.');
    if (priorRecomputeDeclared) {
      notes.push('The file declared a prior recomputation or a stored-result match. That claim was not verified on import and is not treated as a reproduction in this build.');
    }
    warnings.push('Imported research packages are stored data. Nothing was executed automatically. Stored results are not presented as independently reproduced until Recompute is run and succeeds.');
  }
  const rawApplication = value.application as { readonly name: 'NEUROVERSE'; readonly version: string };
  const normalizedApplication = {
    name: 'NEUROVERSE' as const,
    version: rawApplication.version,
  };
  if (normalizedApplication.version !== APP_VERSION) {
    warnings.push(`File declares application version ${normalizedApplication.version}; this build is ${APP_VERSION}.`);
  }
  const exportedAt = options.exportedAt ?? (value.exportedAt as string | undefined) ?? (rawProvenance.exportedAt as string | undefined);
  const importedAt = options.importedAt ?? (rawProvenance.importedAt as string | undefined);
  // A recomputation claim belongs to the build that ran it. On import it is
  // cleared, so an imported file can never present stored results as already
  // reproduced in this build. The claim is kept as a note for provenance history.
  const recomputedAt = forcingImport ? undefined : (rawProvenance.recomputedAt as string | undefined);
  const recomputeMatchesStored = forcingImport
    ? undefined
    : (rawProvenance.recomputeMatchesStored as boolean | null | undefined);
  const provenance: ResearchPackageProvenance = {
    origin,
    ...(exportedAt ? { exportedAt } : {}),
    ...(importedAt ? { importedAt } : {}),
    ...(recomputedAt ? { recomputedAt } : {}),
    ...(recomputeMatchesStored === undefined ? {} : { recomputeMatchesStored }),
    notes: [...new Set(notes)].slice(-100),
  };
  const normalizedBase: ResearchPackage = {
    format: RESEARCH_PACKAGE_FORMAT,
    schemaVersion: 1,
    packageId: value.packageId as string,
    createdAt: value.createdAt as string,
    ...(exportedAt ? { exportedAt } : {}),
    application: normalizedApplication,
    engineSpecVersion,
    subjectType: normalizedSubject.kind,
    title: (value.title as string).trim(),
    description: (value.description as string).trim(),
    researchQuestion: (value.researchQuestion as string).trim(),
    hypothesis: (value.hypothesis as string).trim(),
    configurationHash: value.configurationHash as string,
    subject: normalizedSubject,
    provenance,
    methods: [...(value.methods as string[])],
    limitations: [...(value.limitations as string[])],
    references: [...(value.references as string[])],
  };
  // A report carried by an imported file is regenerated from the normalized
  // imported provenance so it cannot keep a stale "recomputed in this build"
  // status. Packages that carry no report stay without one.
  const normalized: ResearchPackage =
    forcingImport && value.reportMarkdown !== undefined
      ? { ...normalizedBase, reportMarkdown: buildResearchPackageReport(normalizedBase) }
      : value.reportMarkdown !== undefined
        ? { ...normalizedBase, reportMarkdown: value.reportMarkdown as string }
        : normalizedBase;
  return { pkg: normalized, errors: [], warnings };
}

/** Validate an untrusted or stored research package. Never executes anything. */
export function validateResearchPackage(
  value: unknown,
  options: { readonly importedAt?: string } = {},
): ResearchPackageValidationOutcome {
  return validateResearchPackageInternal(value, options);
}

/** Validate stored package data defensively, drop invalid entries, deduplicate IDs, and cap the list. */
export function sanitizeStoredResearchPackages(raw: unknown): ResearchPackage[] {
  if (!Array.isArray(raw)) return [];
  const kept: ResearchPackage[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (kept.length >= MAX_SAVED_RESEARCH_PACKAGES) break;
    const check = validateResearchPackageInternal(item);
    if (!check.pkg) continue;
    if (seen.has(check.pkg.packageId)) continue;
    seen.add(check.pkg.packageId);
    kept.push(check.pkg);
  }
  return kept;
}

/** Serialize a research package as pretty-printed JSON with an explicit export timestamp. */
export function exportResearchPackageJson(pkg: ResearchPackage, exportedAt = new Date().toISOString()): string {
  const exported: ResearchPackage = {
    ...pkg,
    exportedAt,
    provenance: { ...pkg.provenance, exportedAt },
  };
  return JSON.stringify(exported, null, 2);
}

/**
 * Parse portable research-package JSON. Rejects oversized files before
 * parsing, validates structure, configuration hash, model/engine compatibility
 * and stored outputs. Never executes any model or generator.
 */
export function parseResearchPackageImport(
  text: string,
  importedAt = new Date().toISOString(),
): ResearchPackageImportResult {
  if (typeof text !== 'string' || text.trim().length === 0) {
    return { ok: false, errors: ['The research package file is empty.'], warnings: [] };
  }
  if (text.length > MAX_RESEARCH_PACKAGE_CHARS) {
    return {
      ok: false,
      errors: [`The research package exceeds the ${MAX_RESEARCH_PACKAGE_CHARS.toLocaleString('en-US')} character import limit. Reduce stored outputs or split the study.`],
      warnings: [],
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['The research package file is not valid JSON.'], warnings: [] };
  }
  if (!isObject(parsed)) {
    return { ok: false, errors: ['The research package file must contain a JSON object.'], warnings: [] };
  }
  const check = validateResearchPackageInternal(parsed, {
    forceOrigin: 'imported',
    importedAt,
    exportedAt: parsed.exportedAt as string | undefined,
  });
  if (!check.pkg) {
    return { ok: false, errors: [...check.errors], warnings: [...check.warnings] };
  }
  return { ok: true, pkg: check.pkg, errors: [], warnings: [...check.warnings] };
}

/* ---------------------------------------------------------------- creation */

export function createResearchPackageId(existing: readonly { readonly packageId: string }[] = []): string {
  const stamp = Date.now().toString(36);
  let id = `pkg-${stamp}`;
  let suffix = 1;
  while (existing.some((item) => item.packageId === id)) {
    id = `pkg-${stamp}-${suffix}`;
    suffix += 1;
  }
  return id;
}

export interface CreatePackageOptions {
  readonly packageId?: string;
  readonly createdAt?: string;
  readonly hypothesis?: string;
  readonly title?: string;
  readonly description?: string;
  readonly researchQuestion?: string;
  readonly existing?: readonly { readonly packageId: string }[];
}

function withGeneratedReport(pkg: ResearchPackage): ResearchPackage {
  return { ...pkg, reportMarkdown: buildResearchPackageReport(pkg) };
}

function basePackageFields(options: CreatePackageOptions, fallbackTitle: string, fallbackDescription: string, fallbackQuestion: string) {
  const now = options.createdAt ?? new Date().toISOString();
  return {
    format: RESEARCH_PACKAGE_FORMAT as typeof RESEARCH_PACKAGE_FORMAT,
    schemaVersion: 1 as const,
    packageId: options.packageId ?? createResearchPackageId(options.existing ?? []),
    createdAt: now,
    application: { name: 'NEUROVERSE' as const, version: APP_VERSION },
    title: (options.title ?? fallbackTitle).trim().slice(0, 300),
    description: (options.description ?? fallbackDescription).trim().slice(0, 10000),
    researchQuestion: (options.researchQuestion ?? fallbackQuestion).trim().slice(0, 5000),
    hypothesis: (options.hypothesis ?? '').trim().slice(0, 5000),
  };
}

/** Build a research package from a validated experiment record (no model execution). */
export function createExperimentResearchPackage(
  record: ExperimentRecord,
  options: CreatePackageOptions = {},
): ResearchPackage {
  const check = validateExperimentRecordPayload(record, {});
  if (!check.record) {
    throw new Error(`Cannot package an invalid experiment record. ${check.errors.join(' ')}`);
  }
  const experiment = check.record;
  const adapter = getExperimentAdapter(experiment.modelId);
  const archived = experiment.execution.status === 'archived';
  const origin: ResearchPackageOrigin = archived
    ? 'archived'
    : experiment.origin === 'recomputed'
      ? 'recomputed'
      : experiment.origin === 'imported'
        ? 'imported'
        : 'original';
  const settings = experiment.settings;
  const methods: string[] = [];
  if (adapter && adapter.modelVersion === experiment.modelVersion) {
    methods.push(
      `Model: ${adapter.modelName} (${experiment.modelId} v${experiment.modelVersion}, laboratory ${adapter.laboratoryId}), executed by the existing NEUROVERSE engine through the DISCOVERY experiment adapter.`,
    );
  } else {
    methods.push(
      `Model ${experiment.modelId} v${experiment.modelVersion} is not installed in this build; stored results are archived and cannot be recomputed here.`,
    );
  }
  methods.push(
    `Execution: settings dt=${settings.dt}, duration=${settings.duration}, unit=${settings.unit}; ${experiment.execution.stepCount ?? 'unknown'} steps; randomness ${experiment.randomness}; recorded seed ${experiment.seed}. Initial conditions: ${JSON.stringify(experiment.initialConditions)}.`,
  );
  methods.push(
    'Stored results are the actual compact engine summary and display-downsampled output series. Missing values are not imputed and no values are synthesised.',
  );
  methods.push(CANONICAL_HASH_NOTE);
  const notes: string[] = [];
  if (origin === 'recomputed') notes.push('Built from an experiment record marked recomputed in this browser.');
  if (origin === 'imported') notes.push('Built from an imported experiment record; stored results were not executed by the package builder.');
  if (archived) notes.push(`Archived: ${experiment.archivedReason ?? 'the model version is unavailable in this build.'}`);
  const base: Omit<ResearchPackage, 'reportMarkdown'> = {
    ...basePackageFields(options, experiment.title, experiment.description, experiment.researchQuestion),
    engineSpecVersion: experiment.execution.engineVersion ?? ENGINE_SPEC_VERSION,
    subjectType: 'experiment',
    configurationHash: experimentConfigurationHash(experiment),
    subject: { kind: 'experiment', experiment },
    provenance: { origin, notes },
    methods,
    limitations: [...experiment.limitations],
    references: [...experiment.references],
  };
  return withGeneratedReport(base);
}

const SIGNAL_LAB_DEFAULT_QUESTION =
  'How do the configured synthetic components, noise levels, filter settings, and channel relationships appear in the generated multichannel signal and its spectral and correlation summaries?';

/** Build a research package directly from a Signal Lab configuration, running the generator explicitly. */
export function createSignalLabResearchPackage(
  config: SignalLabConfig,
  options: CreatePackageOptions = {},
): ResearchPackage {
  const validation = validateSignalLabConfig(config);
  if (!validation.valid) {
    throw new Error(`Cannot package an invalid Signal Lab configuration. ${validation.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message).join(' ')}`);
  }
  const snapshot = cloneSignalLabConfig(config);
  const result = runSignalLab(snapshot);
  const output = buildSignalLabPackageOutput(snapshot, result);
  const adapter = getExperimentAdapter('waves-synthetic-spectrum');
  const references = adapter ? [...adapter.references] : [];
  const methods = [
    `Signal generation: ${SIGNAL_LAB_FREQUENCY_ASSUMPTIONS[2] as string}`,
    'Analysis pipeline: radix-2 FFT with the selected window; single-sided amplitude spectrum and PSD; fixed-band power integration; zero-phase raised-cosine frequency filter applied to every channel and the weighted mix when active; STFT spectrogram; seeded noise sweep; synthetic event-related averaging demo.',
    'Channel relationship measures: pairwise Pearson correlation of analysed signals; mean-centred normalized cross-correlation at integer lags with at least 50% overlap (positive lag means channel B follows channel A).',
    ...SIGNAL_LAB_FREQUENCY_ASSUMPTIONS.slice(3),
    CANONICAL_HASH_NOTE,
  ];
  const limitations = [
    'All channels are synthetic signals generated by the WAVES generator. They are not patient recordings, clinical EEG, or human event-related potentials.',
    'Each channel is a sum of 1–3 sinusoids plus optional seeded Gaussian noise; it does not model nonlinear physiology, artefacts, or real brain sources.',
    'The PSD is a single-sided periodogram without Welch averaging; peak frequencies are limited by the FFT bin spacing.',
    'Correlation and cross-correlation describe similarity of these synthetic signals only and are not evidence of anatomical or functional connectivity.',
    ...(adapter ? adapter.limitations.filter((item) => !/clinical|synthetic|patient/i.test(item)).slice(0, 4) : []),
  ];
  const base: Omit<ResearchPackage, 'reportMarkdown'> = {
    ...basePackageFields(
      options,
      `Signal Lab · ${snapshot.channels.length}-channel synthetic signal`,
      'Multichannel synthetic Signal Lab configuration with stored analysis summary, compact analysed samples, and provenance. Educational model, not clinical EEG.',
      SIGNAL_LAB_DEFAULT_QUESTION,
    ),
    engineSpecVersion: ENGINE_SPEC_VERSION,
    subjectType: 'signal-lab',
    configurationHash: signalLabConfigurationHash(snapshot),
    subject: { kind: 'signal-lab', config: snapshot, output },
    provenance: { origin: 'original', notes: ['Built by explicitly running the Signal Lab generator on the configuration; stored outputs are actual computed results.'] },
    methods,
    limitations,
    references,
  };
  return withGeneratedReport(base);
}

const CIRCUIT_DEFAULT_QUESTION =
  'How do the configured population activities evolve under the declared external inputs, initial activities, and signed connections?';

/** Build a research package directly from a circuit configuration, running the integrator explicitly. */
export function createCircuitResearchPackage(
  config: CircuitConfig,
  settings: SimulationSettings,
  options: CreatePackageOptions = {},
): ResearchPackage {
  const validation = validateCircuitConfiguration(config, settings);
  if (!validation.valid) {
    throw new Error(`Cannot package an invalid circuit configuration. ${validation.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message).join(' ')}`);
  }
  const snapshot = cloneCircuitConfig(config);
  const settingsSnapshot: SimulationSettings = { dt: settings.dt, duration: settings.duration, unit: settings.unit };
  const result = runCircuitSimulation(snapshot, settingsSnapshot);
  const output = buildCircuitPackageOutput(result);
  const methods = [
    CIRCUIT_METHOD_NOTE,
    `Initial condition: each population starts at its configured initial activity r_i(0). External inputs I_i are constant. Settings: dt=${settingsSnapshot.dt} ms, duration=${settingsSnapshot.duration} ms, ${result.data.stepCount} explicit Euler steps.`,
    'Signed weights: excitatory connections are +w, inhibitory connections are −w (w is the stored positive magnitude). After each step activity is clamped at zero.',
    'The model is deterministic: seed field 0 and no random numbers are drawn.',
    CANONICAL_HASH_NOTE,
  ];
  const base: Omit<ResearchPackage, 'reportMarkdown'> = {
    ...basePackageFields(
      options,
      snapshot.name,
      'Editable NEUROPATH rate-network circuit configuration with stored summary, compact activity series, and provenance. Simplified educational model, not a clinical or predictive tool.',
      CIRCUIT_DEFAULT_QUESTION,
    ),
    engineSpecVersion: ENGINE_SPEC_VERSION,
    subjectType: 'circuit',
    configurationHash: circuitConfigurationHash(snapshot, settingsSnapshot),
    subject: { kind: 'circuit', config: snapshot, settings: settingsSnapshot, output },
    provenance: { origin: 'original', notes: ['Built by explicitly running the circuit engine on the configuration; stored outputs are actual computed results.'] },
    methods,
    limitations: [...CIRCUIT_LIMITATIONS],
    references: [...CIRCUIT_REFERENCES],
  };
  return withGeneratedReport(base);
}

/* --------------------------------------------------------------- recompute */

/** True when this build can explicitly recompute the package's stored outputs. */
export function canRecomputeResearchPackage(pkg: ResearchPackage): { supported: boolean; reason: string | null } {
  if (pkg.provenance.origin === 'archived') {
    return {
      supported: false,
      reason: 'This package is archived because its engine or model version is unsupported in this build. Stored results are kept for inspection only.',
    };
  }
  if (pkg.engineSpecVersion !== ENGINE_SPEC_VERSION) {
    return {
      supported: false,
      reason: `The package was produced with engine spec ${pkg.engineSpecVersion}; this build uses ${ENGINE_SPEC_VERSION}.`,
    };
  }
  if (pkg.subject.kind === 'experiment') {
    const record = pkg.subject.experiment;
    if (record.execution.status === 'archived') {
      return { supported: false, reason: 'The packaged experiment is archived because its model version is unavailable.' };
    }
    const adapter = getExperimentAdapter(record.modelId);
    if (!adapter) {
      return { supported: false, reason: `Model "${record.modelId}" is not available in this build.` };
    }
    if (adapter.modelVersion !== record.modelVersion) {
      return {
        supported: false,
        reason: `Model ${record.modelId} v${record.modelVersion} is not installed in this build (installed v${adapter.modelVersion}).`,
      };
    }
  }
  return { supported: true, reason: null };
}

function performanceNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}

/**
 * Explicitly recompute a package with the current engine and compare the new
 * actual outputs with the stored outputs. Nothing here is called automatically
 * on import. Only a successful recomputation whose summary agrees within
 * tolerance marks the package as reproduced (`recomputeMatchesStored = true`).
 */
export function recomputeResearchPackage(
  pkg: ResearchPackage,
  options: { readonly now?: Date; readonly computeTimeMs?: number; readonly appVersion?: string } = {},
): ResearchPackageRecomputeResult {
  const support = canRecomputeResearchPackage(pkg);
  if (!support.supported) {
    return { ok: false, package: pkg, matchesStored: null, warnings: [], errors: [support.reason ?? 'Recomputation is not supported for this package.'] };
  }
  const computedAt = (options.now ?? new Date()).toISOString();
  const appVersion = options.appVersion ?? APP_VERSION;
  const warnings: string[] = [];
  const started = performanceNow();
  let subject: ResearchPackageSubject;
  let matchesStored = false;
  try {
    if (pkg.subject.kind === 'experiment') {
      const outcome = recomputeExperiment(pkg.subject.experiment, computedAt, 0, appVersion);
      const computeTimeMs = options.computeTimeMs ?? Math.round((performanceNow() - started) * 100) / 100;
      const updatedExperiment: ExperimentRecord = {
        ...outcome.record,
        execution: { ...outcome.record.execution, computeTimeMs },
      };
      matchesStored = outcome.matchesStoredSummary;
      warnings.push(...outcome.warnings);
      subject = { kind: 'experiment', experiment: updatedExperiment };
    } else if (pkg.subject.kind === 'signal-lab') {
      const result = runSignalLab(pkg.subject.config);
      const summary = summarizeSignalLabResult(result);
      matchesStored = summariesAgree(summary, pkg.subject.output.summary);
      subject = {
        kind: 'signal-lab',
        config: cloneSignalLabConfig(pkg.subject.config),
        output: buildSignalLabPackageOutput(pkg.subject.config, result),
      };
      if (!matchesStored) {
        warnings.push('Recomputed Signal Lab summary differs from the stored summary. The configuration was re-run, but the recomputed numbers do not match the stored numbers.');
      }
    } else {
      const result = runCircuitSimulation(pkg.subject.config, pkg.subject.settings);
      const summary = summarizeCircuitResult(result);
      matchesStored = summariesAgree(summary, pkg.subject.output.summary);
      subject = {
        kind: 'circuit',
        config: cloneCircuitConfig(pkg.subject.config),
        settings: { ...pkg.subject.settings },
        output: buildCircuitPackageOutput(result),
      };
      if (!matchesStored) {
        warnings.push('Recomputed circuit summary differs from the stored summary. The configuration was re-run, but the recomputed numbers do not match the stored numbers.');
      }
    }
  } catch (error) {
    return {
      ok: false,
      package: pkg,
      matchesStored: null,
      warnings,
      errors: [error instanceof Error ? error.message : String(error)],
    };
  }
  const configurationHash = researchPackageConfigurationHash(subject);
  if (configurationHash !== pkg.configurationHash) {
    return {
      ok: false,
      package: pkg,
      matchesStored: null,
      warnings,
      errors: ['Recomputation produced a configuration hash that differs from the stored package. The package configuration is inconsistent; the recomputed result was not saved.'],
    };
  }
  const note = matchesStored
    ? `Explicitly recomputed in this build (engine spec ${ENGINE_SPEC_VERSION}); the recomputed summary agrees with the stored summary within tolerance.`
    : `Explicitly recomputed in this build (engine spec ${ENGINE_SPEC_VERSION}); the recomputed summary differs from the stored summary. The configuration was reproduced, but the stored result was not.`;
  const updated: ResearchPackage = {
    ...pkg,
    application: { name: 'NEUROVERSE', version: appVersion },
    engineSpecVersion: ENGINE_SPEC_VERSION,
    subject,
    provenance: {
      ...pkg.provenance,
      origin: 'recomputed',
      recomputedAt: computedAt,
      recomputeMatchesStored: matchesStored,
      notes: [...pkg.provenance.notes, note].slice(-100),
    },
  };
  return {
    ok: true,
    package: withGeneratedReport(updated),
    matchesStored,
    warnings,
    errors: [],
  };
}

/* ----------------------------------------------------------- Markdown report */

function mdCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function num(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Number.isInteger(value)) return String(value);
  return Number(value.toPrecision(6)).toString();
}

function mdTable(headers: readonly string[], rows: readonly (readonly string[])[]): string[] {
  const lines = [`| ${headers.map(mdCell).join(' | ')} |`, `| ${headers.map(() => '---').join(' | ')} |`];
  for (const row of rows) lines.push(`| ${row.map(mdCell).join(' | ')} |`);
  return lines;
}

export const ORIGIN_LABELS: Readonly<Record<ResearchPackageOrigin, string>> = {
  original: 'Original stored results',
  imported: 'Imported stored results',
  recomputed: 'Recomputed results',
  archived: 'Archived / unsupported stored results',
};

export function originDescription(pkg: Pick<ResearchPackage, 'provenance'>): string {
  const { origin, recomputeMatchesStored } = pkg.provenance;
  if (origin === 'original') return 'Original stored results computed locally when this package was created.';
  if (origin === 'imported') {
    return 'Imported stored results. They were not executed or independently reproduced on import; run Recompute to test them in this build.';
  }
  if (origin === 'recomputed') {
    if (recomputeMatchesStored === true) return 'Recomputed in this build. The recomputed summary agrees with the stored summary within tolerance.';
    if (recomputeMatchesStored === false) return 'Recomputed in this build, but the recomputed summary differs from the stored summary. The configuration was reproduced; the stored result was not.';
    return 'Recomputed in this build.';
  }
  return 'Archived or unsupported stored results. This package cannot be recomputed in this build; outputs are shown for inspection only.';
}

/** Generate a human-readable Markdown report entirely from stored package data (no execution). */
export function buildResearchPackageReport(pkg: ResearchPackage): string {
  const lines: string[] = [];
  lines.push(`# NEUROVERSE research package — ${pkg.title}`, '');
  lines.push(
    '> Generated from the stored package data only. No model, signal generator, or integrator was executed to produce this report.',
    '',
  );
  lines.push('## Identity', '');
  lines.push(`- **Package ID:** ${pkg.packageId}`);
  lines.push(`- **Created:** ${pkg.createdAt}`);
  if (pkg.exportedAt) lines.push(`- **Exported:** ${pkg.exportedAt}`);
  lines.push(`- **Application version:** NEUROVERSE ${pkg.application.version}`);
  lines.push(`- **Engine specification:** ${pkg.engineSpecVersion}`);
  lines.push(`- **Subject type:** ${pkg.subjectType}`);
  lines.push(`- **Status:** ${ORIGIN_LABELS[pkg.provenance.origin]}`);
  lines.push(`- **Status meaning:** ${originDescription(pkg)}`);
  lines.push(`- **Configuration hash (FNV-1a 64-bit integrity checksum of configuration only):** \`${pkg.configurationHash}\``);
  if (pkg.provenance.importedAt) lines.push(`- **Imported:** ${pkg.provenance.importedAt}`);
  if (pkg.provenance.recomputedAt) lines.push(`- **Recomputed:** ${pkg.provenance.recomputedAt}`);
  if (pkg.provenance.recomputeMatchesStored !== undefined && pkg.provenance.recomputeMatchesStored !== null) {
    lines.push(`- **Recomputed summary matches stored summary:** ${pkg.provenance.recomputeMatchesStored ? 'yes (within tolerance)' : 'no'}`);
  }
  if (pkg.provenance.notes.length > 0) {
    lines.push('- **Provenance notes:**');
    for (const note of pkg.provenance.notes) lines.push(`  - ${note}`);
  }
  lines.push('');

  lines.push('## Research question and hypothesis', '');
  lines.push(`**Research question:** ${pkg.researchQuestion}`);
  lines.push('');
  lines.push(`**Hypothesis:** ${pkg.hypothesis.trim() ? pkg.hypothesis : 'Not specified.'}`);
  lines.push('');
  if (pkg.description.trim()) {
    lines.push('## Description', '', pkg.description, '');
  }

  lines.push('## Model and configuration', '');
  if (pkg.subject.kind === 'experiment') {
    const experiment = pkg.subject.experiment;
    lines.push(`- **Model:** \`${experiment.modelId}\` v${experiment.modelVersion}`);
    lines.push(`- **Laboratory:** ${experiment.laboratoryId}`);
    lines.push(`- **Experiment record origin:** ${experiment.origin}`);
    lines.push(`- **Execution status:** ${experiment.execution.status}`);
    lines.push(`- **Recorded seed:** ${experiment.seed}`);
    lines.push(`- **Randomness:** ${experiment.randomness}`);
    lines.push(`- **Execution:** ${experiment.execution.executedAt ?? 'unknown time'}${experiment.execution.computeTimeMs !== null ? `, ${num(experiment.execution.computeTimeMs)} ms` : ''}${experiment.execution.stepCount !== null ? `, ${experiment.execution.stepCount} steps` : ''}`);
    lines.push(`- **Settings:** dt = ${experiment.settings.dt}, duration = ${experiment.settings.duration}, unit = ${experiment.settings.unit}`);
    lines.push('');
    const paramRows = Object.entries(experiment.parameters).map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)]);
    lines.push('### Parameters', '', ...mdTable(['Parameter', 'Value'], paramRows), '');
    const initialRows = Object.entries(experiment.initialConditions).map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)]);
    lines.push('### Initial conditions', '', ...mdTable(['Initial condition', 'Value'], initialRows), '');
  } else if (pkg.subject.kind === 'signal-lab') {
    const config = pkg.subject.config;
    lines.push(`- **Channels:** ${config.channels.length} (synthetic; not clinical EEG)`);
    lines.push(`- **Sample rate:** ${config.sampleRateHz} Hz; **Nyquist:** ${config.sampleRateHz / 2} Hz; **duration:** ${config.durationS} s`);
    lines.push(`- **Window:** ${config.windowFunction}; **filter:** ${config.filterMode}${config.filterMode === 'none' ? '' : ` (${config.filterLowHz}–${config.filterHighHz} Hz)`}`);
    lines.push(`- **Weighted mix weights:** ${config.mixWeights.join(', ')}`);
    lines.push(`- **Synthetic event demo:** event at ${config.event.eventTimeS} s, latency ${config.event.responseLatencyS} s, response duration ${config.event.responseDurationS} s, ${config.event.responseFrequencyHz} Hz, amplitude ${config.event.responseAmplitudeMv} mV, ${config.event.trialCount} trials`);
    lines.push('');
    lines.push('### Channels', '');
    const channelRows = config.channels.map((channel) => [
      channel.id,
      channel.name,
      channel.metadata ?? '',
      channel.components.map((component) => `${component.frequencyHz} Hz × ${component.amplitudeMv} mV, phase ${component.phaseRad} rad`).join('; '),
      `${channel.noiseLevelMv} mV`,
      String(channel.seed),
    ]);
    lines.push(...mdTable(['ID', 'Name', 'Metadata', 'Components', 'Noise SD', 'Seed'], channelRows), '');
  } else {
    const { config, settings } = pkg.subject;
    lines.push(`- **Circuit name:** ${config.name}`);
    lines.push(`- **Populations:** ${config.populations.length}; **connections:** ${config.connections.length}`);
    lines.push(`- **Settings:** dt = ${settings.dt} ms, duration = ${settings.duration} ms, ${Math.round(settings.duration / settings.dt)} Euler steps`);
    lines.push('- **Randomness:** deterministic (seed field 0, no random numbers drawn)');
    lines.push('');
    lines.push('### Populations', '');
    lines.push(
      ...mdTable(
        ['ID', 'Name', 'Type', 'τ (ms)', 'External input (a.u.)', 'Initial activity (a.u.)'],
        config.populations.map((population) => [
          population.id,
          population.name,
          population.type,
          num(population.timeConstantMs),
          num(population.externalInput),
          num(population.initialActivity),
        ]),
      ),
      '',
    );
    lines.push('### Connections', '');
    lines.push(
      ...mdTable(
        ['ID', 'From', 'To', 'Sign', 'Weight (a.u.)', 'Signed weight (a.u.)'],
        config.connections.map((connection) => [
          connection.id,
          connection.from,
          connection.to,
          connection.sign,
          num(connection.weight),
          num(connection.sign === 'inhibitory' ? -Math.abs(connection.weight) : Math.abs(connection.weight)),
        ]),
      ),
      '',
    );
  }

  lines.push('## Methods', '');
  for (const method of pkg.methods) lines.push(`- ${method}`);
  lines.push('');

  lines.push('## Stored results', '');
  if (pkg.subject.kind === 'experiment') {
    const { experiment } = pkg.subject;
    const numericSummary = Object.entries(experiment.summary).filter(([, value]) => typeof value === 'number') as [string, number][];
    if (numericSummary.length > 0) {
      lines.push(...mdTable(['Summary metric', 'Value'], numericSummary.map(([key, value]) => [key, num(value)])), '');
    }
    const arraySummary = Object.entries(experiment.summary).filter(
      ([, value]) => Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'number'),
    ) as [string, number[]][];
    if (arraySummary.length > 0) {
      for (const [key, values] of arraySummary) {
        if (values.length <= 32) lines.push(`- **${key}:** ${values.map((value) => num(value)).join(', ')}`);
      }
      lines.push('');
    }
    if (experiment.output) {
      const outputKeys = Object.entries(experiment.output).map(
        ([key, value]) => `${key} (${Array.isArray(value) ? `${value.length} values` : typeof value})`,
      );
      lines.push(`Compact stored output fields: ${outputKeys.join(', ')}. Full compact series remain in the package JSON.`, '');
    }
    if (experiment.execution.status === 'archived') {
      lines.push(`**Archived reason:** ${experiment.archivedReason ?? 'model version unavailable in this build.'}`, '');
    }
  } else if (pkg.subject.kind === 'signal-lab') {
    const { summary, compact } = pkg.subject.output;
    lines.push(
      `Stored analysis summary: ${summary.sampleCount} samples at ${summary.sampleRateHz} Hz (${summary.durationS} s), resolution ${num(summary.frequencyResolutionHz)} Hz, Nyquist ${summary.nyquistHz} Hz, filtered: ${summary.filtered ? 'yes' : 'no'}. Compact analysed samples: ${compact.timesS.length} time points per channel and for the weighted mix.`,
      '',
    );
    lines.push(
      ...mdTable(
        ['Channel', 'Name', 'RMS (mV)', 'Mean (mV)', 'Min (mV)', 'Max (mV)', 'Dominant (Hz)', 'Dominant amplitude (mV)'],
        summary.channels.map((channel) => [
          channel.id,
          channel.name,
          num(channel.rmsMv),
          num(channel.meanMv),
          num(channel.minMv),
          num(channel.maxMv),
          num(channel.dominantFrequencyHz),
          num(channel.dominantAmplitudeMv),
        ]),
      ),
      '',
    );
    if (summary.crossCorrelations.length > 0) {
      lines.push('### Cross-correlation', '');
      lines.push(
        ...mdTable(
          ['Channel A', 'Channel B', 'Best lag (samples)', 'Best lag (s)', 'Coefficient at best lag', 'Zero-lag coefficient'],
          summary.crossCorrelations.map((item) => [
            item.aId,
            item.bId,
            String(item.bestLagSamples),
            num(item.bestLagS),
            item.coefficientAtBestLag === null ? '—' : num(item.coefficientAtBestLag),
            item.zeroLagCoefficient === null ? '—' : num(item.zeroLagCoefficient),
          ]),
        ),
        '',
      );
    }
  } else {
    const { config, output } = pkg.subject;
    const { summary, compact } = output;
    lines.push(
      `Stored run summary: ${summary.nodeCount} populations, ${summary.edgeCount} connections, dt ${num(summary.dtMs)} ms, duration ${num(summary.durationMs)} ms, ${summary.stepCount} Euler steps. Compact activity series: ${compact.timesMs.length} time points per population.`,
      '',
    );
    lines.push(
      ...mdTable(
        ['Population', 'Name', 'Final (a.u.)', 'Mean (a.u.)', 'Peak (a.u.)'],
        config.populations.map((population, index) => [
          population.id,
          population.name,
          num(summary.finalActivities[index] ?? Number.NaN),
          num(summary.meanActivities[index] ?? Number.NaN),
          num(summary.peakActivities[index] ?? Number.NaN),
        ]),
      ),
      '',
    );
  }

  lines.push('## Limitations', '');
  for (const limitation of pkg.limitations) lines.push(`- ${limitation}`);
  lines.push('');
  lines.push('## References', '');
  if (pkg.references.length === 0) lines.push('- No references are attached to this package.');
  else for (const reference of pkg.references) lines.push(`- ${reference}`);
  lines.push('');
  lines.push('## Reproducibility notes', '');
  lines.push(`- ${CANONICAL_HASH_NOTE}`);
  lines.push('- The configuration hash covers only the configuration (model identity, parameters, settings, initial conditions, seed/randomness, or subject configuration and settings). It does not authenticate stored outputs or package authorship.');
  lines.push('- Recompute the package explicitly in the same NEUROVERSE build to test the stored results. Imported packages are not independently reproduced until recomputation succeeds.');
  lines.push('');
  return lines.join('\n');
}

/** Download-ready filename for a package report or JSON export. */
export function researchPackageFilename(pkg: Pick<ResearchPackage, 'packageId' | 'title'>, extension: 'json' | 'md'): string {
  const slug = pkg.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'research-package';
  return `${pkg.packageId}-${slug}.${extension}`;
}

/** Exposed for tests: check that the engine limits used by circuit package validation are consistent. */
export const RESEARCH_PACKAGE_CIRCUIT_MAX_STEPS = CIRCUIT_MAX_STEPS;
