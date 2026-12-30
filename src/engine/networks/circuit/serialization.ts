import { APP_VERSION } from '@/config/app';
import { ENGINE_SPEC_VERSION } from '@/engine/core';
import type { SimulationSettings } from '@/engine/core';
import {
  cloneCircuitConfig,
  validateCircuitConfiguration,
  validateCircuitConfig,
  validateCircuitSettings,
} from './engine';
import {
  CIRCUIT_CONFIG_SCHEMA_VERSION,
  CIRCUIT_MAX_NAME_LENGTH,
  DEFAULT_CIRCUIT_SETTINGS,
  type CircuitConfig,
} from './types';

export const CIRCUIT_EXPORT_FORMAT = 'neuroverse.circuit';
export const CIRCUIT_EXPORT_SCHEMA_VERSION = 1;
export const CIRCUIT_LIBRARY_STORAGE_KEY = 'neuroverse.circuits';
export const CIRCUIT_LIBRARY_SCHEMA_VERSION = 1;
export const MAX_SAVED_CIRCUITS = 24;
export const MAX_CIRCUIT_IMPORT_CHARS = 500_000;

export type CircuitOrigin = 'local' | 'imported';

export interface CircuitRecord {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly description: string;
  readonly config: CircuitConfig;
  readonly settings: SimulationSettings;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly origin: CircuitOrigin;
  readonly importedAt?: string;
}

export interface CircuitExportFile {
  readonly format: typeof CIRCUIT_EXPORT_FORMAT;
  readonly exportSchemaVersion: 1;
  readonly exportedAt: string;
  readonly application: { readonly name: 'NEUROVERSE'; readonly version: string };
  readonly engineSpecVersion: string;
  readonly circuit: CircuitRecord;
}

export interface CircuitImportResult {
  readonly ok: boolean;
  readonly record?: CircuitRecord;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

const RECORD_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && !Number.isNaN(Date.parse(value));
}

function parseSettings(value: unknown): SimulationSettings | null {
  if (!isObject(value)) return null;
  const { dt, duration, unit } = value;
  if (typeof dt !== 'number' || typeof duration !== 'number') return null;
  if (unit !== 'ms') return null;
  return { dt, duration, unit };
}

export function createCircuitRecordId(existing: readonly { readonly id: string }[] = []): string {
  const stamp = Date.now().toString(36);
  let id = `circuit-${stamp}`;
  let suffix = 1;
  while (existing.some((item) => item.id === id)) {
    id = `circuit-${stamp}-${suffix}`;
    suffix += 1;
  }
  return id;
}

export function buildCircuitRecord(
  config: CircuitConfig,
  settings: SimulationSettings = DEFAULT_CIRCUIT_SETTINGS,
  options: {
    readonly id?: string;
    readonly description?: string;
    readonly createdAt?: string;
    readonly origin?: CircuitOrigin;
    readonly existing?: readonly { readonly id: string }[];
  } = {},
): CircuitRecord {
  const validation = validateCircuitConfiguration(config, settings);
  if (!validation.valid) {
    const reasons = validation.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => issue.message)
      .join(' ');
    throw new Error(`Invalid circuit configuration. ${reasons}`);
  }
  const now = options.createdAt ?? new Date().toISOString();
  return {
    schemaVersion: 1,
    id: options.id ?? createCircuitRecordId(options.existing),
    description: (options.description ?? 'Editable NEUROPATH rate-network circuit configuration. Simplified educational model, not a clinical or predictive tool.').slice(0, 2000),
    config: cloneCircuitConfig(config),
    settings: { dt: settings.dt, duration: settings.duration, unit: settings.unit },
    createdAt: now,
    updatedAt: now,
    origin: options.origin ?? 'local',
  };
}

interface CircuitRecordValidation {
  readonly record: CircuitRecord | null;
  readonly errors: string[];
  readonly warnings: string[];
}

function validateCircuitRecordInternal(
  value: unknown,
  options: { readonly forceOrigin?: CircuitOrigin; readonly importedAt?: string } = {},
): CircuitRecordValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isObject(value)) {
    return { record: null, errors: ['The circuit record must be a JSON object.'], warnings };
  }
  if (value.schemaVersion !== CIRCUIT_CONFIG_SCHEMA_VERSION) {
    return {
      record: null,
      errors: [`Unsupported circuit record schema version: ${String(value.schemaVersion)}. Expected ${CIRCUIT_CONFIG_SCHEMA_VERSION}.`],
      warnings,
    };
  }
  for (const key of ['id', 'description', 'config', 'settings', 'createdAt', 'updatedAt', 'origin']) {
    if (!(key in value)) errors.push(`Missing required field: ${key}.`);
  }
  if (typeof value.id !== 'string' || !RECORD_ID_PATTERN.test(value.id) || value.id.length > 80) {
    errors.push('Circuit record ID must be a lowercase kebab-case identifier.');
  }
  if (typeof value.description !== 'string' || value.description.length > 2000) {
    errors.push('Circuit description must be a string of at most 2,000 characters.');
  }
  if (!isIsoTimestamp(value.createdAt)) errors.push('createdAt must be an ISO-8601 timestamp.');
  if (!isIsoTimestamp(value.updatedAt)) errors.push('updatedAt must be an ISO-8601 timestamp.');
  if (value.importedAt !== undefined && !isIsoTimestamp(value.importedAt)) {
    errors.push('importedAt must be an ISO-8601 timestamp when present.');
  }
  if (value.origin !== 'local' && value.origin !== 'imported') {
    errors.push('Circuit origin must be "local" or "imported".');
  }
  const settings = parseSettings(value.settings);
  if (!settings) {
    errors.push('Circuit settings must contain finite dt and duration in ms.');
  } else {
    for (const issue of validateCircuitSettings(settings).issues) {
      if (issue.severity === 'error') errors.push(issue.message);
    }
  }
  const configRaw = value.config;
  if (!isObject(configRaw)) {
    errors.push('Circuit configuration is missing.');
  } else {
    for (const issue of validateCircuitConfig(configRaw as unknown as CircuitConfig).issues) {
      if (issue.severity === 'error') errors.push(issue.message);
    }
  }
  if (errors.length > 0 || !settings || !isObject(configRaw)) {
    return { record: null, errors, warnings };
  }
  const config = cloneCircuitConfig(configRaw as unknown as CircuitConfig);
  if (config.name.length > CIRCUIT_MAX_NAME_LENGTH) {
    return { record: null, errors: ['Circuit name is too long.'], warnings };
  }
  const origin = options.forceOrigin ?? (value.origin as CircuitOrigin);
  const record: CircuitRecord = {
    schemaVersion: 1,
    id: value.id as string,
    description: (value.description as string).trim(),
    config,
    settings,
    createdAt: value.createdAt as string,
    updatedAt: value.updatedAt as string,
    origin,
    ...((options.importedAt ?? value.importedAt)
      ? { importedAt: (options.importedAt ?? value.importedAt) as string }
      : {}),
  };
  if (options.forceOrigin === 'imported') {
    warnings.push(
      'Imported circuit configurations are stored data. Validate and run them explicitly; nothing was simulated on import.',
    );
  }
  return { record, errors: [], warnings };
}

export function validateCircuitRecord(value: unknown): CircuitRecordValidation {
  return validateCircuitRecordInternal(value);
}

/** Serialize a circuit record as a versioned, self-describing JSON envelope. */
export function exportCircuitRecordJson(
  record: CircuitRecord,
  exportedAt = new Date().toISOString(),
): string {
  const file: CircuitExportFile = {
    format: CIRCUIT_EXPORT_FORMAT,
    exportSchemaVersion: CIRCUIT_EXPORT_SCHEMA_VERSION,
    exportedAt,
    application: { name: 'NEUROVERSE', version: APP_VERSION },
    engineSpecVersion: ENGINE_SPEC_VERSION,
    circuit: record,
  };
  return JSON.stringify(file, null, 2);
}

/** Parse and validate a portable circuit file. Never executes the engine. */
export function parseCircuitImport(
  text: string,
  importedAt = new Date().toISOString(),
): CircuitImportResult {
  const warnings: string[] = [];
  if (typeof text !== 'string' || text.trim().length === 0) {
    return { ok: false, errors: ['The circuit file is empty.'], warnings };
  }
  if (text.length > MAX_CIRCUIT_IMPORT_CHARS) {
    return {
      ok: false,
      errors: [`The circuit file exceeds the import limit of ${MAX_CIRCUIT_IMPORT_CHARS.toLocaleString('en-US')} characters.`],
      warnings,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['The circuit file is not valid JSON.'], warnings };
  }
  if (!isObject(parsed)) {
    return { ok: false, errors: ['The circuit file must contain a JSON object.'], warnings };
  }
  if (parsed.format !== CIRCUIT_EXPORT_FORMAT) {
    return {
      ok: false,
      errors: ['Not a NEUROVERSE circuit export: "format" must be "neuroverse.circuit".'],
      warnings,
    };
  }
  if (parsed.exportSchemaVersion !== CIRCUIT_EXPORT_SCHEMA_VERSION) {
    return {
      ok: false,
      errors: [`Unsupported circuit export schema version: ${String(parsed.exportSchemaVersion)}. This build reads version ${CIRCUIT_EXPORT_SCHEMA_VERSION}.`],
      warnings,
    };
  }
  if (!isIsoTimestamp(parsed.exportedAt)) {
    return { ok: false, errors: ['The export timestamp is missing or malformed.'], warnings };
  }
  if (!isObject(parsed.application) || parsed.application.name !== 'NEUROVERSE' || typeof parsed.application.version !== 'string') {
    return { ok: false, errors: ['Application compatibility metadata is missing or malformed.'], warnings };
  }
  if (typeof parsed.engineSpecVersion !== 'string' || !/^\d+\.\d+\.\d+$/.test(parsed.engineSpecVersion)) {
    return { ok: false, errors: ['Engine specification version is missing or malformed.'], warnings };
  }
  const check = validateCircuitRecordInternal(parsed.circuit, {
    forceOrigin: 'imported',
    importedAt,
  });
  if (!check.record) return { ok: false, errors: check.errors, warnings: check.warnings };
  warnings.push(...check.warnings);
  if (parsed.application.version !== APP_VERSION) {
    warnings.push(`File declares application version ${parsed.application.version}; this build is ${APP_VERSION}.`);
  }
  if (parsed.engineSpecVersion !== ENGINE_SPEC_VERSION) {
    warnings.push(`File declares engine spec ${parsed.engineSpecVersion}; this build uses ${ENGINE_SPEC_VERSION}. The circuit configuration is re-validated before any run.`);
  }
  return { ok: true, record: check.record, errors: [], warnings };
}

/** Validate stored circuits defensively, drop invalid entries, deduplicate IDs, and cap the list. */
export function sanitizeStoredCircuits(raw: unknown): CircuitRecord[] {
  if (!Array.isArray(raw)) return [];
  const kept: CircuitRecord[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (kept.length >= MAX_SAVED_CIRCUITS) break;
    const check = validateCircuitRecordInternal(item);
    if (!check.record) continue;
    if (seen.has(check.record.id)) continue;
    seen.add(check.record.id);
    kept.push(check.record);
  }
  return kept;
}
