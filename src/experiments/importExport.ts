import { APP_VERSION } from '@/config/app';
import { ENGINE_SPEC_VERSION, isValidParameterValue } from '@/engine/core';
import type { SimulationParameterValue, SimulationSettings } from '@/engine/core';
import { getExperimentAdapter } from './catalog';
import {
  EXPERIMENT_EXPORT_FORMAT,
  EXPERIMENT_SCHEMA_VERSION,
  type ExperimentExecution,
  type ExperimentExportFile,
  type ExperimentOrigin,
  type ExperimentOutput,
  type ExperimentRecord,
  type ExperimentSummary,
  type ImportResult,
} from './types';

/** DISCOVERY library storage key. Deliberately separate from `neuroverse.history`. */
export const EXPERIMENT_LIBRARY_STORAGE_KEY = 'neuroverse.experiments';
/** DISCOVERY library schema version. */
export const EXPERIMENT_LIBRARY_SCHEMA_VERSION = 1;
/** Separate experiment-library retention cap (the per-model run history cap stays 12/model, 36 total). */
export const MAX_SAVED_EXPERIMENTS = 24;
/** Import size guard: files larger than this are rejected before parsing. */
export const MAX_IMPORT_CHARS = 2_000_000;

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RECORD_KEYS = [
  'schemaVersion',
  'id',
  'title',
  'researchQuestion',
  'description',
  'modelId',
  'modelVersion',
  'laboratoryId',
  'parameters',
  'settings',
  'initialConditions',
  'seed',
  'randomness',
  'execution',
  'summary',
  'output',
  'references',
  'limitations',
  'createdAt',
  'updatedAt',
  'origin',
] as const;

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

function isJsonSafe(value: unknown, depth = 0): boolean {
  if (depth > 12) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 100000 && value.every((item) => isJsonSafe(item, depth + 1));
  if (isObject(value)) {
    const entries = Object.entries(value);
    return entries.length <= 500 && entries.every(([key, item]) => key.length <= 200 && isJsonSafe(item, depth + 1));
  }
  return false;
}

function isParameterMap(value: unknown): value is Record<string, SimulationParameterValue> {
  if (!isObject(value)) return false;
  return Object.entries(value).every(([key, item]) => key.length <= 200 && isValidParameterValue(item));
}

function parseSettings(value: unknown): SimulationSettings | null {
  if (!isObject(value)) return null;
  const { dt, duration, unit, recordInterval } = value;
  if (!isFiniteNumber(dt) || !isFiniteNumber(duration)) return null;
  if (unit !== 'ms' && unit !== 's' && unit !== 'steps') return null;
  if (recordInterval !== undefined && (!isFiniteNumber(recordInterval) || recordInterval <= 0)) return null;
  return {
    dt,
    duration,
    unit,
    ...(recordInterval !== undefined ? { recordInterval } : {}),
  };
}

function parseExecution(value: unknown): ExperimentExecution | null {
  if (!isObject(value)) return null;
  const { status, executedAt, computeTimeMs, stepCount, appVersion, engineVersion } = value;
  if (status !== 'completed' && status !== 'archived') return null;
  if (!(executedAt === null || isIsoTimestamp(executedAt))) return null;
  if (!(computeTimeMs === null || (isFiniteNumber(computeTimeMs) && computeTimeMs >= 0))) return null;
  if (!(stepCount === null || (typeof stepCount === 'number' && Number.isInteger(stepCount) && stepCount >= 0))) return null;
  if (!(appVersion === null || (typeof appVersion === 'string' && appVersion.length <= 40))) return null;
  if (!(engineVersion === null || (typeof engineVersion === 'string' && engineVersion.length <= 40))) return null;
  return { status, executedAt, computeTimeMs, stepCount, appVersion, engineVersion };
}

function stringArray(value: unknown, maxItems = 100): string[] | null {
  if (!Array.isArray(value) || value.length > maxItems) return null;
  if (!value.every((item) => typeof item === 'string' && item.length <= 2000)) return null;
  return [...value];
}

function parseOrigin(value: unknown): ExperimentOrigin {
  return value === 'imported' || value === 'recomputed' ? value : 'local';
}

function archiveReasonFor(modelId: string, modelVersion: string): string | null {
  const adapter = getExperimentAdapter(modelId);
  if (!adapter) return `Model "${modelId}" is not available in this build, so the record is archived and cannot be recomputed.`;
  if (adapter.modelVersion !== modelVersion) {
    return `Model ${modelId} v${modelVersion} is not installed in this build (installed v${adapter.modelVersion}). The record is archived as imported data and cannot be recomputed.`;
  }
  return null;
}

interface RecordValidation {
  readonly record: ExperimentRecord | null;
  readonly errors: string[];
  readonly warnings: string[];
}

/**
 * Validate and normalize a record from untrusted JSON or storage. Structural
 * checks always apply; model-specific validation runs only when the current
 * model and version match. Unavailable versions are preserved as archived
 * records when structurally safe. This function NEVER executes a model.
 */
function validateExperimentRecord(
  value: unknown,
  options: { readonly forceOrigin?: ExperimentOrigin; readonly importedAt?: string; readonly exportedAt?: string },
): RecordValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isObject(value)) return { record: null, errors: ['The experiment record must be a JSON object.'], warnings };

  const missing = RECORD_KEYS.filter((key) => !(key in value));
  if (missing.length > 0) {
    return { record: null, errors: [`Missing required field${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}.`], warnings };
  }

  if (value.schemaVersion !== EXPERIMENT_SCHEMA_VERSION) {
    return { record: null, errors: [`Unsupported experiment schema version: ${String(value.schemaVersion)}. Expected ${EXPERIMENT_SCHEMA_VERSION}.`], warnings };
  }
  if (!isNonEmptyString(value.id, 200) || !/^[A-Za-z0-9._:-]+$/.test(value.id)) {
    return { record: null, errors: ['Experiment ID must be a non-empty identifier using letters, digits, dot, colon, underscore or hyphen.'], warnings };
  }
  if (!isNonEmptyString(value.title, 300)) errors.push('Title is required and must be at most 300 characters.');
  if (!isNonEmptyString(value.researchQuestion, 5000)) errors.push('Research question or hypothesis is required and must be at most 5000 characters.');
  if (typeof value.description !== 'string' || value.description.length > 10000) errors.push('Description must be a string of at most 10,000 characters.');
  if (!isNonEmptyString(value.modelId, 100) || !ID_PATTERN.test(value.modelId)) errors.push('Model ID must be a kebab-case identifier.');
  if (!isNonEmptyString(value.modelVersion, 40) || !/^\d+\.\d+\.\d+$/.test(value.modelVersion)) errors.push('Model version must use semantic versioning (for example 1.0.0).');
  if (!isNonEmptyString(value.laboratoryId, 100) || !ID_PATTERN.test(value.laboratoryId)) errors.push('Laboratory ID must be a kebab-case identifier.');
  if (!isIsoTimestamp(value.createdAt)) errors.push('createdAt must be an ISO-8601 timestamp.');
  if (!isIsoTimestamp(value.updatedAt)) errors.push('updatedAt must be an ISO-8601 timestamp.');
  if (typeof value.seed !== 'number' || !Number.isInteger(value.seed) || value.seed < 0) errors.push('Seed must be a non-negative integer.');
  if (value.randomness !== 'deterministic' && value.randomness !== 'seeded') errors.push('Randomness must be "deterministic" or "seeded".');
  if (!isParameterMap(value.parameters)) errors.push('Parameters must map names to finite numbers, strings, booleans, or lists of finite numbers.');
  if (!isParameterMap(value.initialConditions)) errors.push('Initial conditions must map names to valid parameter values.');
  const settings = parseSettings(value.settings);
  if (!settings) errors.push('Settings must contain finite dt and duration and a unit of ms, s, or steps.');
  const execution = parseExecution(value.execution);
  if (!execution) errors.push('Execution metadata is malformed.');
  const summary = value.summary;
  if (!isObject(summary) || !isJsonSafe(summary)) errors.push('Summary must be a JSON-safe object with finite numbers only.');
  if (value.output !== null && (!isObject(value.output) || !isJsonSafe(value.output))) errors.push('Result output must be null or a JSON-safe object with finite numbers only.');
  const references = stringArray(value.references, 100);
  if (!references) errors.push('References must be a list of at most 100 reference IDs.');
  const limitations = stringArray(value.limitations, 100);
  if (!limitations) errors.push('Limitations must be a list of at most 100 strings.');
  if (value.importedAt !== undefined && !isIsoTimestamp(value.importedAt)) errors.push('importedAt must be an ISO-8601 timestamp when present.');
  if (value.exportedAt !== undefined && !isIsoTimestamp(value.exportedAt)) errors.push('exportedAt must be an ISO-8601 timestamp when present.');
  if (value.archivedReason !== undefined && (typeof value.archivedReason !== 'string' || value.archivedReason.length > 1000)) errors.push('archivedReason must be a short string when present.');
  if (value.origin !== 'local' && value.origin !== 'imported' && value.origin !== 'recomputed') errors.push('origin must be "local", "imported", or "recomputed".');

  if (errors.length > 0) return { record: null, errors, warnings };

  const modelId = value.modelId as string;
  const modelVersion = value.modelVersion as string;
  const labId = value.laboratoryId as string;
  const originalOrigin = parseOrigin(value.origin);

  const seed = value.seed as number;
  const randomness = value.randomness as 'deterministic' | 'seeded';
  const output = value.output as ExperimentOutput | null;
  const archivedReason = archiveReasonFor(modelId, modelVersion);

  const makeRecord = (
    finalExecution: ExperimentExecution,
    finalSummary: ExperimentSummary,
    finalReferences: readonly string[],
    finalLimitations: readonly string[],
    finalOrigin: ExperimentOrigin,
    finalOutput: ExperimentOutput | null,
    reason?: string,
  ): ExperimentRecord => ({
    schemaVersion: 1,
    id: value.id as string,
    title: (value.title as string).trim(),
    researchQuestion: (value.researchQuestion as string).trim(),
    description: (value.description as string).trim(),
    modelId,
    modelVersion,
    laboratoryId: labId,
    parameters: { ...(value.parameters as Record<string, SimulationParameterValue>) },
    settings: settings as SimulationSettings,
    initialConditions: { ...(value.initialConditions as Record<string, SimulationParameterValue>) },
    seed,
    randomness,
    execution: finalExecution,
    summary: finalSummary,
    output: finalOutput,
    references: [...finalReferences],
    limitations: [...finalLimitations],
    createdAt: value.createdAt as string,
    updatedAt: value.updatedAt as string,
    origin: finalOrigin,
    ...((options.importedAt ?? value.importedAt) ? { importedAt: options.importedAt ?? (value.importedAt as string) } : {}),
    ...((options.exportedAt ?? value.exportedAt) ? { exportedAt: options.exportedAt ?? (value.exportedAt as string) } : {}),
    ...(reason ? { archivedReason: reason } : {}),
  });

  /* Unsupported model or model version: preserve as archived when structurally safe. */
  if (archivedReason) {
    warnings.push(archivedReason);
    const archivedExecution: ExperimentExecution = {
      ...(execution as ExperimentExecution),
      status: 'archived',
    };
    const record = makeRecord(
      archivedExecution,
      summary as ExperimentSummary,
      references ?? [],
      limitations ?? [],
      options.forceOrigin ?? originalOrigin,
      output,
      archivedReason,
    );
    return { record, errors: [], warnings };
  }

  const adapter = getExperimentAdapter(modelId)!;
  if (labId !== adapter.laboratoryId) {
    return { record: null, errors: [`Laboratory ID "${labId}" does not match model ${modelId} owned by ${adapter.laboratoryId}.`], warnings };
  }
  if ((execution as ExperimentExecution).status === 'archived') {
    return { record: null, errors: ['Only imports of unavailable model versions may be archived.'], warnings };
  }
  if ((execution as ExperimentExecution).status !== 'completed') {
    return { record: null, errors: ['Imported experiments must contain completed results.'], warnings };
  }

  const initialField = adapter.initialCondition;
  let initialValue: number | null = null;
  if (initialField) {
    const rawInitial = (value.initialConditions as Record<string, SimulationParameterValue>)[initialField.key];
    if (!isFiniteNumber(rawInitial)) {
      return { record: null, errors: [`Initial condition "${initialField.key}" must be a finite number.`], warnings };
    }
    initialValue = rawInitial;
  }
  const validation = adapter.validate(
    value.parameters as Record<string, SimulationParameterValue>,
    settings as SimulationSettings,
    initialValue,
  );
  if (!validation.valid) {
    const messages = validation.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message);
    return { record: null, errors: ['Parameters, settings or initial conditions fail the current model validation:', ...messages], warnings };
  }
  if (!adapter.validateSummary(summary)) {
    return { record: null, errors: ['The stored result summary does not match this model version’s result schema or contains inconsistent values.'], warnings };
  }
  if (!adapter.validateOutput(output, value.parameters as Record<string, SimulationParameterValue>, settings as SimulationSettings)) {
    return { record: null, errors: ['The stored output data does not match this model version’s output schema or contains invalid points.'], warnings };
  }
  const summaryRandomness = (summary as Record<string, unknown>).randomness;
  if ((summaryRandomness === 'seeded') !== (randomness === 'seeded')) {
    return { record: null, errors: ['Randomness metadata does not agree with the stored result summary.'], warnings };
  }
  const configuredSeedConsumed =
    adapter.seed.mode === 'parameter' && adapter.seed.isSeeded(value.parameters as Record<string, SimulationParameterValue>);
  if (configuredSeedConsumed !== (randomness === 'seeded')) {
    return {
      record: null,
      errors: ['Randomness metadata does not agree with whether the configured seed is consumed by this configuration.'],
      warnings,
    };
  }
  if (randomness === 'seeded') {
    const seedParameter = adapter.seed.parameterKey ? (value.parameters as Record<string, SimulationParameterValue>)[adapter.seed.parameterKey] : undefined;
    if (seedParameter !== seed) {
      return { record: null, errors: ['Seed does not agree with the seeded parameter recorded in the configuration.'], warnings };
    }
  } else if (seed !== 0) {
    return { record: null, errors: ['Deterministic records must store seed 0 (the seed is unused).'], warnings };
  }

  if (options.forceOrigin === 'imported') {
    warnings.push('Imported results are stored data. They are not recomputed on import; use Recompute to re-run the current model and compare.');
    const storedApp = (execution as ExperimentExecution).appVersion;
    const storedEngine = (execution as ExperimentExecution).engineVersion;
    if (storedApp && storedApp !== APP_VERSION) {
      warnings.push(`Exported by application version ${storedApp}; this build is ${APP_VERSION}. Configuration is validated, but bit-identical output is not guaranteed.`);
    }
    if (storedEngine && storedEngine !== ENGINE_SPEC_VERSION) {
      warnings.push(`Exported with engine spec ${storedEngine}; this build uses engine spec ${ENGINE_SPEC_VERSION}.`);
    }
  }

  const record = makeRecord(
    execution as ExperimentExecution,
    summary as ExperimentSummary,
    adapter.references,
    adapter.limitations,
    options.forceOrigin ?? originalOrigin,
    output,
  );
  return { record, errors: [], warnings };
}

/** Build a versioned, self-describing export envelope and pretty-print it. */
export function exportExperimentJson(record: ExperimentRecord, exportedAt = new Date().toISOString()): string {
  const exportedRecord: ExperimentRecord = { ...record, exportedAt };
  const file: ExperimentExportFile = {
    format: EXPERIMENT_EXPORT_FORMAT,
    exportSchemaVersion: EXPERIMENT_SCHEMA_VERSION,
    exportedAt,
    application: { name: 'NEUROVERSE', version: APP_VERSION },
    engineSpecVersion: ENGINE_SPEC_VERSION,
    experiment: exportedRecord,
  };
  return JSON.stringify(file, null, 2);
}

/**
 * Parse and validate a portable experiment file. Rejects malformed or
 * tampered records. Never executes imported data.
 */
export function parseExperimentImport(text: string, importedAt = new Date().toISOString()): ImportResult {
  if (typeof text !== 'string' || text.trim() === '') {
    return { ok: false, errors: ['The selected file is empty.'], warnings: [] };
  }
  if (text.length > MAX_IMPORT_CHARS) {
    return { ok: false, errors: [`The file is larger than the ${MAX_IMPORT_CHARS.toLocaleString('en-US')} character import limit.`], warnings: [] };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['The file is not valid JSON.'], warnings: [] };
  }
  if (!isObject(parsed)) {
    return { ok: false, errors: ['The file must contain a JSON object.'], warnings: [] };
  }
  if (parsed.format !== EXPERIMENT_EXPORT_FORMAT) {
    return { ok: false, errors: ['Not a NEUROVERSE experiment export: "format" must be "neuroverse.experiment".'], warnings: [] };
  }
  if (parsed.exportSchemaVersion !== EXPERIMENT_SCHEMA_VERSION) {
    return { ok: false, errors: [`Unsupported export schema version: ${String(parsed.exportSchemaVersion)}. This build reads version ${EXPERIMENT_SCHEMA_VERSION}.`], warnings: [] };
  }
  if (!isIsoTimestamp(parsed.exportedAt)) {
    return { ok: false, errors: ['The export timestamp is missing or malformed.'], warnings: [] };
  }
  if (!isObject(parsed.application) || parsed.application.name !== 'NEUROVERSE' || typeof parsed.application.version !== 'string') {
    return { ok: false, errors: ['Application compatibility metadata is missing or malformed.'], warnings: [] };
  }
  if (typeof parsed.engineSpecVersion !== 'string' || !/^\d+\.\d+\.\d+$/.test(parsed.engineSpecVersion)) {
    return { ok: false, errors: ['Engine specification version is missing or malformed.'], warnings: [] };
  }
  const result = validateExperimentRecord(parsed.experiment, {
    forceOrigin: 'imported',
    importedAt,
    exportedAt: parsed.exportedAt,
  });
  if (!result.record) return { ok: false, errors: result.errors, warnings: result.warnings };
  const warnings = [...result.warnings];
  if (parsed.application.version !== APP_VERSION) {
    warnings.push(`File declares application version ${parsed.application.version}; this build is ${APP_VERSION}.`);
  }
  if (parsed.engineSpecVersion !== ENGINE_SPEC_VERSION) {
    warnings.push(`File declares engine spec ${parsed.engineSpecVersion}; this build uses ${ENGINE_SPEC_VERSION}.`);
  }
  return { ok: true, record: result.record, errors: [], warnings };
}

/** Validate a stored library array defensively during hydration. Drops invalid entries and re-archives unavailable versions. */
export function sanitizeStoredExperiments(raw: unknown): ExperimentRecord[] {
  if (!Array.isArray(raw)) return [];
  const kept: ExperimentRecord[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (kept.length >= MAX_SAVED_EXPERIMENTS) break;
    const result = validateExperimentRecord(item, {});
    if (!result.record || result.errors.length > 0) continue;
    if (seen.has(result.record.id)) continue;
    seen.add(result.record.id);
    kept.push(result.record);
  }
  return kept;
}

/**
 * Re-validate an untrusted experiment record payload with the same rules used
 * by the experiment library and file import. Never executes a model. Used by
 * the research-package layer so validation is not duplicated.
 */
export function validateExperimentRecordPayload(
  value: unknown,
  options: { readonly forceOrigin?: ExperimentOrigin; readonly importedAt?: string; readonly exportedAt?: string } = {},
): { readonly record: ExperimentRecord | null; readonly errors: string[]; readonly warnings: string[] } {
  return validateExperimentRecord(value, options);
}

export function createExperimentId(existing: readonly ExperimentRecord[]): string {
  const stamp = Date.now().toString(36);
  let id = `exp-${stamp}`;
  let suffix = 1;
  while (existing.some((item) => item.id === id)) {
    id = `exp-${stamp}-${suffix}`;
    suffix += 1;
  }
  return id;
}
