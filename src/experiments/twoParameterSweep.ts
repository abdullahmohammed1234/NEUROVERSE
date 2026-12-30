/**
 * PARAMETER LAB (M6 extension) — two-parameter grid sweeps.
 *
 * Builds on the existing 1-D sweep module: the same allowlisted parameter
 * metadata, the same DISCOVERY experiment adapters, the same deterministic
 * seed derivation and replicate statistics, and the same execution point
 * helper. No model equations are implemented here.
 *
 * Grid cells are executed in row-major order (x outer, y inner) with cell
 * index = xIndex × pointCountY + yIndex. Marginal means, main-effect ranges,
 * and additive-model residuals are descriptive summaries of the sampled grid;
 * they are not statistical tests of interaction or causal effects.
 */
import { APP_VERSION } from '@/config/app';
import {
  ENGINE_SPEC_VERSION,
  isValidParameterValue,
  validationIssue,
  validationResult,
  type RandomnessMode,
  type SimulationParameterValue,
  type SimulationParameters,
  type SimulationSettings,
  type ValidationIssue,
  type ValidationResult,
} from '@/engine/core';
import { getExperimentAdapter, requireExperimentAdapter, summariesAgree } from './catalog';
import {
  MAX_SWEEP_REPLICATES,
  MIN_SWEEP_REPLICATES,
  SweepCancelledError,
  buildParameterValues,
  computePointStatistics,
  effectiveReplicateCount,
  executeSeededPointRuns,
  extractSweepMetric,
  firstValidationError,
  getSweepMetadata,
  listSweepMetadataForModel,
  modelHasSeedParameter,
  replicateSeedForPoint,
  sweepParameterSnapshot,
  type SweepExecutionRecord,
  type SweepMetricDefinition,
  type SweepOrigin,
  type SweepPointExecution,
  type SweepPointStatus,
  type SweepReplicateResult,
  type SweepSeedMode,
  type SweepSeedPolicy,
  type SweepSummaryStatistics,
  type SweepParameterMetadata,
} from './sweep';
import type { ExperimentModelAdapter, ExperimentSummary } from './types';

export const TWO_PARAMETER_SWEEP_SCHEMA_VERSION = 1;
export const TWO_PARAMETER_SWEEP_EXPORT_FORMAT = 'neuroverse.two-parameter-sweep';
export const MAX_TWO_PARAMETER_CELLS = 25;
export const MIN_TWO_PARAMETER_AXIS_POINTS = 2;
export const MAX_TWO_PARAMETER_AXIS_POINTS = 8;
export const MAX_TWO_PARAMETER_IMPORT_CHARS = 2_000_000;

export interface TwoParameterSweepConfig {
  readonly title: string;
  readonly researchQuestion: string;
  readonly modelId: string;
  readonly parameterKeyX: string;
  readonly parameterKeyY: string;
  readonly minX: number;
  readonly maxX: number;
  readonly pointCountX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly pointCountY: number;
  readonly seedPolicy: SweepSeedPolicy;
  readonly fixedParameterOverrides?: SimulationParameters;
}

export interface TwoParameterCell {
  readonly cellIndex: number;
  readonly xIndex: number;
  readonly yIndex: number;
  readonly xValue: number;
  readonly yValue: number;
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

export interface TwoParameterMarginalPoint {
  readonly index: number;
  readonly value: number;
  /** Number of completed cells with a finite metric value in this row/column. */
  readonly n: number;
  readonly mean: number | null;
}

export interface TwoParameterMetricSensitivity {
  readonly metricId: string;
  readonly label: string;
  readonly unit: string;
  /** Marginal mean of the metric at each X value (averaged over Y). */
  readonly xMarginal: readonly TwoParameterMarginalPoint[];
  /** Marginal mean of the metric at each Y value (averaged over X). */
  readonly yMarginal: readonly TwoParameterMarginalPoint[];
  /** max − min of the finite X marginal means; null when fewer than two are finite. */
  readonly xMainEffectRange: number | null;
  readonly yMainEffectRange: number | null;
  /** Largest |cell − (grand + xEffect + yEffect)| when the grid is complete; null otherwise. */
  readonly maxAbsInteractionResidual: number | null;
  readonly completeGrid: boolean;
  readonly missingCellCount: number;
  readonly finiteCellCount: number;
  readonly dominantParameter: 'x' | 'y' | 'similar' | 'not available';
  readonly note: string;
}

export interface TwoParameterSweepRecord {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly title: string;
  readonly researchQuestion: string;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly laboratoryId: string;
  readonly parameterX: SweepRecordParameterSnapshot;
  readonly parameterY: SweepRecordParameterSnapshot;
  readonly rangeX: { readonly min: number; readonly max: number; readonly pointCount: number };
  readonly rangeY: { readonly min: number; readonly max: number; readonly pointCount: number };
  readonly xValues: readonly number[];
  readonly yValues: readonly number[];
  readonly fixedParameters: Record<string, SimulationParameterValue>;
  readonly settings: SimulationSettings;
  readonly seedParameterKey: string | null;
  readonly seedPolicy: SweepSeedPolicy;
  readonly metrics: readonly SweepMetricDefinition[];
  readonly cells: readonly TwoParameterCell[];
  readonly sensitivity: readonly TwoParameterMetricSensitivity[];
  readonly execution: SweepExecutionRecord;
  readonly references: readonly string[];
  readonly limitations: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly origin: SweepOrigin;
  readonly importedAt?: string;
}

type SweepRecordParameterSnapshot = ReturnType<typeof sweepParameterSnapshot>;

export interface TwoParameterSweepExportFile {
  readonly format: typeof TWO_PARAMETER_SWEEP_EXPORT_FORMAT;
  readonly exportSchemaVersion: 1;
  readonly exportedAt: string;
  readonly application: { readonly name: 'NEUROVERSE'; readonly version: string };
  readonly engineSpecVersion: string;
  readonly twoParameterSweep: TwoParameterSweepRecord;
}

export interface TwoParameterSweepImportResult {
  readonly ok: boolean;
  readonly record?: TwoParameterSweepRecord;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

export interface TwoParameterSweepRunOptions {
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: {
    readonly completed: number;
    readonly total: number;
    readonly cellIndex: number;
  }) => void;
  readonly now?: () => Date;
  readonly clock?: () => number;
  readonly appVersion?: string;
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

function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => cloneValue(item)) as unknown as T;
  if (value !== null && typeof value === 'object') {
    const copy: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) copy[key] = cloneValue(item);
    return copy as T;
  }
  return value;
}

function cloneParameters(params: SimulationParameters): SimulationParameters {
  return cloneValue(params);
}

function maxSeedFor(adapter: ExperimentModelAdapter): number {
  const key = adapter.seed.parameterKey;
  const spec = key ? adapter.parameters.find((item) => item.key === key) : undefined;
  return spec?.max ?? 4294967295;
}

function defaultSeedFor(adapter: ExperimentModelAdapter): number {
  if (!modelHasSeedParameter(adapter)) return 0;
  const value = adapter.defaults[adapter.seed.parameterKey as string];
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value;
  return 0;
}

function formatDefaultTitle(x: SweepParameterMetadata, y: SweepParameterMetadata, adapter: ExperimentModelAdapter): string {
  return `${x.displayName} × ${y.displayName} grid · ${adapter.modelName}`;
}

function formatDefaultQuestion(x: SweepParameterMetadata, y: SweepParameterMetadata): string {
  return `How do ${x.displayName} (${x.parameterKey}, ${x.unit}) and ${y.displayName} (${y.parameterKey}, ${y.unit}) jointly change the implemented model outputs across the selected grid while all other parameters stay fixed?`;
}

/** Build a valid starting configuration for two allowlisted parameters of a model. */
export function defaultTwoParameterSweepConfig(modelId: string, keyX?: string, keyY?: string): TwoParameterSweepConfig {
  const adapter = requireExperimentAdapter(modelId);
  const all = listSweepMetadataForModel(modelId);
  const metadataX = keyX ? getSweepMetadata(modelId, keyX) : all[0];
  const metadataY = keyY
    ? getSweepMetadata(modelId, keyY)
    : all.find((item) => item.parameterKey !== metadataX?.parameterKey);
  if (!metadataX || !metadataY) {
    throw new Error(`Model "${modelId}" needs at least two approved sweep parameters for a two-parameter grid.`);
  }
  const bounds = (metadata: SweepParameterMetadata) => {
    let min = metadata.min;
    let max = metadata.max;
    if (metadata.min < 0 && metadata.max > 0) {
      min = Math.max(metadata.min, -Math.abs(metadata.max));
      max = Math.min(metadata.max, Math.abs(metadata.max));
    }
    return { min, max };
  };
  const bx = bounds(metadataX);
  const by = bounds(metadataY);
  return {
    title: formatDefaultTitle(metadataX, metadataY, adapter),
    researchQuestion: formatDefaultQuestion(metadataX, metadataY),
    modelId,
    parameterKeyX: metadataX.parameterKey,
    parameterKeyY: metadataY.parameterKey,
    minX: bx.min,
    maxX: bx.max,
    pointCountX: 5,
    minY: by.min,
    maxY: by.max,
    pointCountY: 5,
    seedPolicy: { mode: 'fixed', baseSeed: defaultSeedFor(adapter) },
  };
}

/** Effective fixed parameters for a two-parameter grid (both swept keys at their defaults). */
export function fixedParametersForTwoParameterConfig(config: TwoParameterSweepConfig): SimulationParameters {
  const adapter = requireExperimentAdapter(config.modelId);
  const params = cloneParameters(adapter.defaults);
  const metadataX = getSweepMetadata(config.modelId, config.parameterKeyX);
  const metadataY = getSweepMetadata(config.modelId, config.parameterKeyY);
  if (metadataX && Object.prototype.hasOwnProperty.call(params, metadataX.parameterKey) && isFiniteNumber(params[metadataX.parameterKey])) {
    params[metadataX.parameterKey] = metadataX.defaultValue;
  }
  if (metadataY && Object.prototype.hasOwnProperty.call(params, metadataY.parameterKey) && isFiniteNumber(params[metadataY.parameterKey])) {
    params[metadataY.parameterKey] = metadataY.defaultValue;
  }
  const seedKey = modelHasSeedParameter(adapter) ? adapter.seed.parameterKey : null;
  if (isObject(config.fixedParameterOverrides)) {
    for (const [key, value] of Object.entries(config.fixedParameterOverrides)) {
      if (key === config.parameterKeyX || key === config.parameterKeyY || key === seedKey) continue;
      if (!Object.prototype.hasOwnProperty.call(params, key)) continue;
      if (isValidParameterValue(value)) params[key] = cloneValue(value);
    }
  }
  if (seedKey) {
    const base = config.seedPolicy.baseSeed;
    params[seedKey] = Number.isFinite(base) ? base : defaultSeedFor(adapter);
  }
  return params;
}

/* --------------------------------------------------------------- validation */

export function validateTwoParameterSweepConfig(config: TwoParameterSweepConfig): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (!isObject(config)) {
    return validationResult([validationIssue('config', 'Grid sweep configuration must be an object.')]);
  }
  if (!isNonEmptyString(config.title, 300)) {
    issues.push(validationIssue('title', 'Grid sweep title is required and must be at most 300 characters.'));
  }
  if (typeof config.researchQuestion !== 'string' || config.researchQuestion.length > 5000) {
    issues.push(validationIssue('researchQuestion', 'Research question must be at most 5,000 characters.'));
  }
  const adapter = getExperimentAdapter(config.modelId);
  if (!adapter) {
    issues.push(validationIssue('modelId', 'Select one of the ten registered computational models.'));
    return validationResult(issues);
  }
  const metadataX = getSweepMetadata(config.modelId, config.parameterKeyX);
  const metadataY = getSweepMetadata(config.modelId, config.parameterKeyY);
  if (!metadataX) {
    issues.push(validationIssue('parameterKeyX', 'Select an approved numeric parameter for the X axis.'));
  }
  if (!metadataY) {
    issues.push(validationIssue('parameterKeyY', 'Select an approved numeric parameter for the Y axis.'));
  }
  if (!metadataX || !metadataY) return validationResult(issues);
  if (metadataX.parameterKey === metadataY.parameterKey) {
    issues.push(validationIssue('parameterKeyY', 'Choose two different parameters for the X and Y axes.'));
  }
  if (metadataX.modelVersion !== adapter.modelVersion || metadataY.modelVersion !== adapter.modelVersion) {
    issues.push(validationIssue('modelId', `Grid metadata was written for a different version of ${config.modelId} (installed v${adapter.modelVersion}).`));
  }

  const checkAxis = (
    metadata: SweepParameterMetadata,
    min: number,
    max: number,
    pointCount: number,
    axis: 'X' | 'Y',
  ): number[] => {
    const prefix = axis === 'X' ? 'x' : 'y';
    if (!isFiniteNumber(min) || !isFiniteNumber(max)) {
      issues.push(validationIssue(`${prefix}Range`, `${axis}-axis minimum and maximum must be finite numbers.`));
      return [];
    }
    if (min < metadata.min || min > metadata.max) {
      issues.push(validationIssue(`${prefix}Min`, `${axis}-axis minimum must lie between ${metadata.min} and ${metadata.max} ${metadata.unit}.`));
    }
    if (max < metadata.min || max > metadata.max) {
      issues.push(validationIssue(`${prefix}Max`, `${axis}-axis maximum must lie between ${metadata.min} and ${metadata.max} ${metadata.unit}.`));
    }
    if (min >= max) {
      issues.push(validationIssue(`${prefix}Max`, `${axis}-axis maximum must be greater than its minimum.`));
    }
    if (
      !Number.isInteger(pointCount) ||
      pointCount < MIN_TWO_PARAMETER_AXIS_POINTS ||
      pointCount > MAX_TWO_PARAMETER_AXIS_POINTS
    ) {
      issues.push(
        validationIssue(
          `${prefix}PointCount`,
          `${axis}-axis point count must be an integer from ${MIN_TWO_PARAMETER_AXIS_POINTS} to ${MAX_TWO_PARAMETER_AXIS_POINTS}.`,
        ),
      );
      return [];
    }
    if (min >= max) return [];
    const values = buildParameterValues(metadata, min, max, pointCount);
    if (values.length !== pointCount) {
      issues.push(validationIssue(`${prefix}Range`, `Could not generate ${axis}-axis grid values.`));
    }
    if (values.some((value) => !Number.isFinite(value) || value < metadata.min || value > metadata.max)) {
      issues.push(validationIssue(`${prefix}Range`, `Every ${axis}-axis value must be finite and within the parameter bounds.`));
    }
    if (new Set(values).size !== values.length) {
      issues.push(
        validationIssue(
          `${prefix}PointCount`,
          `The ${axis}-axis range and point count produce duplicate values. Widen the range or reduce the point count.`,
        ),
      );
    }
    return values;
  };
  const xValues = checkAxis(metadataX, config.minX, config.maxX, config.pointCountX, 'X');
  const yValues = checkAxis(metadataY, config.minY, config.maxY, config.pointCountY, 'Y');
  if (xValues.length > 0 && yValues.length > 0 && xValues.length * yValues.length > MAX_TWO_PARAMETER_CELLS) {
    issues.push(
      validationIssue(
        'pointCountY',
        `The grid can contain at most ${MAX_TWO_PARAMETER_CELLS} cells (currently ${xValues.length} × ${yValues.length} = ${xValues.length * yValues.length}).`,
      ),
    );
  }

  const hasSeed = modelHasSeedParameter(adapter);
  const rawReplicateCount = (config.seedPolicy as { replicateCount?: unknown } | undefined)?.replicateCount;
  const replicateValid =
    rawReplicateCount === undefined ||
    (typeof rawReplicateCount === 'number' &&
      Number.isInteger(rawReplicateCount) &&
      rawReplicateCount >= MIN_SWEEP_REPLICATES &&
      rawReplicateCount <= MAX_SWEEP_REPLICATES);
  if (!config.seedPolicy || (config.seedPolicy.mode !== 'fixed' && config.seedPolicy.mode !== 'increment')) {
    issues.push(validationIssue('seedPolicy', 'Seed policy must be "fixed" or "increment".'));
  } else if (!Number.isInteger(config.seedPolicy.baseSeed) || config.seedPolicy.baseSeed < 0) {
    issues.push(validationIssue('seedPolicy', 'Base seed must be a non-negative integer.'));
  } else if (!replicateValid) {
    issues.push(
      validationIssue(
        'seedPolicy',
        `Replicate count must be an integer from ${MIN_SWEEP_REPLICATES} to ${MAX_SWEEP_REPLICATES}.`,
      ),
    );
  } else {
    const replicateCount = rawReplicateCount === undefined ? 1 : (rawReplicateCount as number);
    const cells = Math.max(1, (xValues.length || config.pointCountX || 1) * (yValues.length || config.pointCountY || 1));
    if (!hasSeed) {
      if (config.seedPolicy.mode !== 'fixed' || config.seedPolicy.baseSeed !== 0) {
        issues.push(validationIssue('seedPolicy', 'This model consumes no random seed. Use a fixed seed policy with base seed 0.'));
      }
      if (replicateCount !== 1) {
        issues.push(
          validationIssue(
            'seedPolicy',
            'This model is deterministic: repeated runs at the same configuration are identical and are not independent samples. Use 1 replicate.',
          ),
        );
      }
    } else {
      const maxSeed = maxSeedFor(adapter);
      const lastSeed =
        config.seedPolicy.mode === 'increment'
          ? config.seedPolicy.baseSeed + (cells - 1) * replicateCount + (replicateCount - 1)
          : config.seedPolicy.baseSeed + (replicateCount - 1);
      if (lastSeed > maxSeed) {
        issues.push(
          validationIssue('seedPolicy', `Seed must stay between 0 and ${maxSeed} for every grid cell and replicate under the selected seed policy.`),
        );
      }
    }
  }

  if (config.fixedParameterOverrides !== undefined) {
    const overrides: unknown = config.fixedParameterOverrides;
    if (!isObject(overrides)) {
      issues.push(validationIssue('fixedParameterOverrides', 'Fixed parameter overrides must be an object keyed by parameter name.'));
    } else {
      const seedKey = hasSeed ? adapter.seed.parameterKey : null;
      for (const [key, value] of Object.entries(overrides)) {
        const path = `fixedParameterOverrides.${key}`;
        if (!Object.prototype.hasOwnProperty.call(adapter.defaults, key)) {
          issues.push(validationIssue(path, `Unknown fixed parameter override "${key}" for ${adapter.modelName}.`));
          continue;
        }
        if (key === config.parameterKeyX || key === config.parameterKeyY) {
          issues.push(validationIssue(path, `"${key}" is a swept grid parameter and cannot also be fixed by an override.`));
          continue;
        }
        if (seedKey !== null && key === seedKey) {
          issues.push(validationIssue(path, `"${key}" is the seed parameter and is controlled only by the seed policy.`));
          continue;
        }
        if (!isValidParameterValue(value)) {
          issues.push(validationIssue(path, `Fixed parameter override "${key}" must be a finite number, boolean, string, or numeric array.`));
          continue;
        }
        const spec = adapter.parameters.find((candidate) => candidate.key === key);
        if (!spec) continue;
        if (spec.options) {
          if (typeof value !== 'string' || !spec.options.includes(value)) {
            issues.push(validationIssue(path, `Fixed parameter override "${key}" must be one of: ${spec.options.join(', ')}.`));
          }
        } else if (typeof spec.defaultValue === 'number') {
          if (typeof value !== 'number') {
            issues.push(validationIssue(path, `Fixed parameter override "${key}" must be a number.`));
          } else {
            if (typeof spec.min === 'number' && value < spec.min) {
              issues.push(validationIssue(path, `Fixed parameter override "${key}" must be at least ${spec.min} ${spec.unit ?? ''}.`.trim()));
            }
            if (typeof spec.max === 'number' && value > spec.max) {
              issues.push(validationIssue(path, `Fixed parameter override "${key}" must be at most ${spec.max} ${spec.unit ?? ''}.`.trim()));
            }
          }
        } else if (typeof spec.defaultValue === 'boolean' && typeof value !== 'boolean') {
          issues.push(validationIssue(path, `Fixed parameter override "${key}" must be true or false.`));
        } else if (typeof spec.defaultValue === 'string' && typeof value !== 'string') {
          issues.push(validationIssue(path, `Fixed parameter override "${key}" must be a string.`));
        } else if (Array.isArray(spec.defaultValue) && !Array.isArray(value)) {
          issues.push(validationIssue(path, `Fixed parameter override "${key}" must be a numeric array.`));
        }
      }
    }
  }

  if (issues.some((issue) => issue.severity === 'error')) return validationResult(issues);

  const baseFixed = fixedParametersForTwoParameterConfig(config);
  const seedHas = modelHasSeedParameter(adapter);
  let invalidCells = 0;
  let firstInvalidMessage = '';
  const replicateCount = effectiveReplicateCount(config.seedPolicy, adapter);
  for (let xIndex = 0; xIndex < xValues.length; xIndex += 1) {
    for (let yIndex = 0; yIndex < yValues.length; yIndex += 1) {
      const cellIndex = xIndex * yValues.length + yIndex;
      const params = cloneParameters(baseFixed);
      params[metadataX.parameterKey] = xValues[xIndex] as number;
      params[metadataY.parameterKey] = yValues[yIndex] as number;
      if (seedHas) {
        params[adapter.seed.parameterKey as string] = replicateSeedForPoint(config.seedPolicy, cellIndex, 0, adapter);
      }
      const cellSettings = adapter.defaultSettings(params);
      const check = adapter.validate(params, cellSettings, adapter.defaultInitialValue(params));
      if (!check.valid) {
        invalidCells += 1;
        if (!firstInvalidMessage) {
          firstInvalidMessage = check.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message).join(' ');
        }
      }
      // With multiple replicates, every replicate seed must also be valid.
      if (seedHas && replicateCount > 1 && invalidCells === 0) {
        for (let r = 1; r < replicateCount; r += 1) {
          const replicateParams = cloneParameters(params);
          replicateParams[adapter.seed.parameterKey as string] = replicateSeedForPoint(config.seedPolicy, cellIndex, r, adapter);
          const repCheck = adapter.validate(replicateParams, adapter.defaultSettings(replicateParams), adapter.defaultInitialValue(replicateParams));
          if (!repCheck.valid) {
            invalidCells += 1;
            if (!firstInvalidMessage) {
              firstInvalidMessage = repCheck.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message).join(' ');
            }
            break;
          }
        }
      }
    }
  }
  if (invalidCells > 0) {
    issues.push(
      validationIssue(
        'cells',
        `${invalidCells} grid cell${invalidCells === 1 ? '' : 's'} fail the model validator. First problem: ${firstInvalidMessage}`,
      ),
    );
  }
  return validationResult(issues);
}

export function firstTwoParameterValidationError(validation: ValidationResult): string {
  return validation.issues.find((issue) => issue.severity === 'error')?.message ?? 'Invalid two-parameter grid configuration.';
}

/* ------------------------------------------------------------ sensitivity */

export function computeTwoParameterSensitivity(
  cells: readonly TwoParameterCell[],
  metrics: readonly SweepMetricDefinition[],
  xValues: readonly number[],
  yValues: readonly number[],
): TwoParameterMetricSensitivity[] {
  const countY = yValues.length;
  return metrics.map((definition) => {
    const valueAt = (cell: TwoParameterCell | undefined): number | null => {
      if (!cell || cell.status !== 'completed') return null;
      const value = cell.metrics[definition.id] ?? null;
      return typeof value === 'number' && Number.isFinite(value) ? value : null;
    };
    const cellAt = (xIndex: number, yIndex: number): TwoParameterCell | undefined =>
      cells.find((cell) => cell.xIndex === xIndex && cell.yIndex === yIndex);
    const finiteCells = cells.filter((cell) => valueAt(cell) !== null);
    const missingCellCount = cells.length - finiteCells.length;

    const xMarginal: TwoParameterMarginalPoint[] = xValues.map((value, xIndex) => {
      const values: number[] = [];
      for (let yIndex = 0; yIndex < countY; yIndex += 1) {
        const v = valueAt(cellAt(xIndex, yIndex));
        if (v !== null) values.push(v);
      }
      return {
        index: xIndex,
        value,
        n: values.length,
        mean: values.length > 0 ? values.reduce((sum, v) => sum + v, 0) / values.length : null,
      };
    });
    const yMarginal: TwoParameterMarginalPoint[] = yValues.map((value, yIndex) => {
      const values: number[] = [];
      for (let xIndex = 0; xIndex < xValues.length; xIndex += 1) {
        const v = valueAt(cellAt(xIndex, yIndex));
        if (v !== null) values.push(v);
      }
      return {
        index: yIndex,
        value,
        n: values.length,
        mean: values.length > 0 ? values.reduce((sum, v) => sum + v, 0) / values.length : null,
      };
    });
    const rangeOf = (points: readonly TwoParameterMarginalPoint[]): number | null => {
      const means = points.map((point) => point.mean).filter((value): value is number => value !== null);
      if (means.length < 2) return null;
      return Math.max(...means) - Math.min(...means);
    };
    const xRange = rangeOf(xMarginal);
    const yRange = rangeOf(yMarginal);
    const completeGrid = cells.length === xValues.length * yValues.length && missingCellCount === 0 && xValues.length > 0 && yValues.length > 0;
    let maxAbsInteractionResidual: number | null = null;
    if (completeGrid) {
      const allValues = cells.map((cell) => valueAt(cell) as number);
      const grandMean = allValues.reduce((sum, v) => sum + v, 0) / allValues.length;
      let maxResidual = 0;
      for (const cell of cells) {
        const xMean = xMarginal[cell.xIndex]?.mean;
        const yMean = yMarginal[cell.yIndex]?.mean;
        if (xMean === null || xMean === undefined || yMean === null || yMean === undefined) continue;
        const expected = xMean + yMean - grandMean;
        maxResidual = Math.max(maxResidual, Math.abs((valueAt(cell) as number) - expected));
      }
      maxAbsInteractionResidual = maxResidual;
    }
    let dominantParameter: TwoParameterMetricSensitivity['dominantParameter'];
    if (xRange === null && yRange === null) dominantParameter = 'not available';
    else if (xRange === null) dominantParameter = 'y';
    else if (yRange === null) dominantParameter = 'x';
    else if (xRange === 0 && yRange === 0) dominantParameter = 'similar';
    else if (Math.abs(xRange - yRange) <= 0.1 * Math.max(Math.abs(xRange), Math.abs(yRange))) dominantParameter = 'similar';
    else dominantParameter = xRange > yRange ? 'x' : 'y';
    const notes: string[] = [
      'Marginal means average completed grid cells at each value of one parameter over the sampled values of the other. Main-effect ranges are max − min of those marginal means on this grid.',
    ];
    if (missingCellCount > 0) {
      notes.push(
        `${missingCellCount} of ${cells.length} grid cells are failed or missing; marginal means use available cells only and the additive interaction residual is not estimated.`,
      );
    } else {
      notes.push(
        'The additive residual max |cell − (grand mean + X effect + Y effect)| measures departure from an additive pattern on this grid only; it is not a statistical test of interaction.',
      );
    }
    notes.push('Descriptive summary of the implemented model on the chosen grid; not evidence of causal biological interaction.');
    return {
      metricId: definition.id,
      label: definition.label,
      unit: definition.unit,
      xMarginal,
      yMarginal,
      xMainEffectRange: xRange,
      yMainEffectRange: yRange,
      maxAbsInteractionResidual,
      completeGrid,
      missingCellCount,
      finiteCellCount: finiteCells.length,
      dominantParameter,
      note: notes.join(' '),
    };
  });
}

export const TWO_PARAMETER_SENSITIVITY_NOTE =
  'Two-parameter grid summaries describe this implemented model over the sampled grid only. Marginal means, main-effect ranges, and additive residuals are descriptive and are not causal, biological, or statistical interaction tests. A narrow grid can miss nonlinearity or interactions.';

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

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') window.setTimeout(resolve, 0);
    else setTimeout(resolve, 0);
  });
}

export function createTwoParameterSweepId(existing: readonly { readonly id: string }[] = []): string {
  const stamp = Date.now().toString(36);
  let id = `grid-${stamp}`;
  let suffix = 1;
  while (existing.some((item) => item.id === id)) {
    id = `grid-${stamp}-${suffix}`;
    suffix += 1;
  }
  return id;
}

export async function executeTwoParameterSweep(
  config: TwoParameterSweepConfig,
  options: TwoParameterSweepRunOptions = {},
): Promise<TwoParameterSweepRecord> {
  const validation = validateTwoParameterSweepConfig(config);
  if (!validation.valid) throw new Error(firstValidationError(validation));
  const adapter = requireExperimentAdapter(config.modelId);
  const metadataX = getSweepMetadata(config.modelId, config.parameterKeyX) as SweepParameterMetadata;
  const metadataY = getSweepMetadata(config.modelId, config.parameterKeyY) as SweepParameterMetadata;
  const now = options.now ?? (() => new Date());
  const clock = options.clock ?? performanceNow;
  const appVersion = options.appVersion ?? APP_VERSION;
  const id = createTwoParameterSweepId();
  const startedAt = nowIso(now);
  const started = clock();
  const xValues = buildParameterValues(metadataX, config.minX, config.maxX, config.pointCountX);
  const yValues = buildParameterValues(metadataY, config.minY, config.maxY, config.pointCountY);
  const fixedParameters = fixedParametersForTwoParameterConfig(config);
  const baseSettings = adapter.defaultSettings(fixedParameters);
  const seedHas = modelHasSeedParameter(adapter);
  const metrics = metadataX.metrics.map((item) => ({ ...item }));
  const total = xValues.length * yValues.length;
  const cells: TwoParameterCell[] = [];

  for (let xIndex = 0; xIndex < xValues.length; xIndex += 1) {
    for (let yIndex = 0; yIndex < yValues.length; yIndex += 1) {
      if (options.signal?.aborted) throw new SweepCancelledError();
      const xValue = xValues[xIndex] as number;
      const yValue = yValues[yIndex] as number;
      const cellIndex = xIndex * yValues.length + yIndex;
      const outcome = executeSeededPointRuns({
        pointId: `${id}-g${cellIndex + 1}`,
        title: `${config.title} · ${metadataX.parameterKey}=${xValue}, ${metadataY.parameterKey}=${yValue}`,
        researchQuestion: config.researchQuestion,
        description: `One cell of a two-parameter grid sweep over ${metadataX.parameterKey} and ${metadataY.parameterKey}.`,
        metadata: { metrics },
        assignments: { [metadataX.parameterKey]: xValue, [metadataY.parameterKey]: yValue },
        fixedParameters,
        baseSettings,
        seedPolicy: config.seedPolicy,
        pointIndex: cellIndex,
        adapter,
        timestamp: nowIso(now),
        clock,
      });
      cells.push({
        cellIndex,
        xIndex,
        yIndex,
        xValue,
        yValue,
        ...outcome,
      });
      options.onProgress?.({ completed: cellIndex + 1, total, cellIndex });
      if (cellIndex < total - 1) {
        await yieldToEventLoop();
        if (options.signal?.aborted) throw new SweepCancelledError();
      }
    }
  }

  const completedAt = nowIso(now);
  const sensitivity = computeTwoParameterSensitivity(cells, metrics, xValues, yValues);
  const record: TwoParameterSweepRecord = {
    schemaVersion: 1,
    id,
    title: config.title.trim(),
    researchQuestion: config.researchQuestion.trim(),
    modelId: adapter.modelId,
    modelVersion: adapter.modelVersion,
    laboratoryId: adapter.laboratoryId,
    parameterX: sweepParameterSnapshot(metadataX),
    parameterY: sweepParameterSnapshot(metadataY),
    rangeX: { min: config.minX, max: config.maxX, pointCount: config.pointCountX },
    rangeY: { min: config.minY, max: config.maxY, pointCount: config.pointCountY },
    xValues,
    yValues,
    fixedParameters,
    settings: baseSettings,
    seedParameterKey: seedHas ? adapter.seed.parameterKey : null,
    seedPolicy: { ...config.seedPolicy },
    metrics,
    cells,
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

/* ---------------------------------------------------------- export / import */

export function exportTwoParameterSweepJson(
  record: TwoParameterSweepRecord,
  exportedAt = new Date().toISOString(),
): string {
  const envelope: TwoParameterSweepExportFile = {
    format: TWO_PARAMETER_SWEEP_EXPORT_FORMAT,
    exportSchemaVersion: 1,
    exportedAt,
    application: { name: 'NEUROVERSE', version: APP_VERSION },
    engineSpecVersion: ENGINE_SPEC_VERSION,
    twoParameterSweep: record,
  };
  return JSON.stringify(envelope, null, 2);
}

interface GridValidationOutcome {
  readonly record: TwoParameterSweepRecord | null;
  readonly errors: string[];
  readonly warnings: string[];
}

function validateGridSensitivityShape(value: unknown): boolean {
  return Array.isArray(value);
}

function validateGridRecordInternal(
  value: unknown,
  options: { readonly forceOrigin?: SweepOrigin; readonly importedAt?: string } = {},
): GridValidationOutcome {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isObject(value)) return { record: null, errors: ['The grid sweep record must be a JSON object.'], warnings };
  if (value.schemaVersion !== TWO_PARAMETER_SWEEP_SCHEMA_VERSION) {
    return {
      record: null,
      errors: [`Unsupported grid sweep schema version: ${String(value.schemaVersion)}. Expected ${TWO_PARAMETER_SWEEP_SCHEMA_VERSION}.`],
      warnings,
    };
  }
  const required = [
    'id', 'title', 'researchQuestion', 'modelId', 'modelVersion', 'laboratoryId', 'parameterX', 'parameterY',
    'rangeX', 'rangeY', 'xValues', 'yValues', 'fixedParameters', 'settings', 'seedParameterKey', 'seedPolicy',
    'metrics', 'cells', 'sensitivity', 'execution', 'references', 'limitations', 'createdAt', 'updatedAt', 'origin',
  ];
  const missing = required.filter((key) => !(key in value));
  if (missing.length > 0) {
    return { record: null, errors: [`Missing required field${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}.`], warnings };
  }
  if (!isNonEmptyString(value.id, 200)) errors.push('Grid sweep ID is required.');
  if (!isNonEmptyString(value.title, 300)) errors.push('Grid sweep title is required and must be at most 300 characters.');
  if (typeof value.researchQuestion !== 'string' || value.researchQuestion.length > 5000) errors.push('Research question must be at most 5,000 characters.');
  if (!isNonEmptyString(value.modelId, 200) || !isNonEmptyString(value.modelVersion, 40)) errors.push('Model identity is required.');
  if (value.origin !== 'local' && value.origin !== 'imported') errors.push('Grid sweep origin must be "local" or "imported".');
  if (!isIsoTimestamp(value.createdAt)) errors.push('createdAt must be an ISO timestamp.');
  if (!isIsoTimestamp(value.updatedAt)) errors.push('updatedAt must be an ISO timestamp.');
  if (value.importedAt !== undefined && !isIsoTimestamp(value.importedAt)) errors.push('importedAt must be an ISO timestamp when present.');
  if (!Array.isArray(value.references) || value.references.some((item) => typeof item !== 'string' || item.length > 2000)) errors.push('References must be a list of reference IDs.');
  if (!Array.isArray(value.limitations) || value.limitations.some((item) => typeof item !== 'string' || item.length > 4000)) errors.push('Limitations must be a list of strings.');
  if (!isObject(value.parameterX) || !isObject(value.parameterY)) errors.push('Grid parameter metadata is required.');
  if (!isObject(value.rangeX) || !isObject(value.rangeY)) errors.push('Grid ranges are required.');
  if (!isObject(value.settings) || !isFiniteNumber(value.settings.dt) || !isFiniteNumber(value.settings.duration) || !['ms', 's', 'steps'].includes(String(value.settings.unit))) {
    errors.push('Simulation settings are invalid.');
  }
  if (!isObject(value.execution) || !isIsoTimestamp(value.execution.startedAt) || !isIsoTimestamp(value.execution.completedAt) || !isFiniteNumber(value.execution.computeTimeMs) || value.execution.computeTimeMs < 0 || !isNonEmptyString(value.execution.appVersion, 40) || !isNonEmptyString(value.execution.engineVersion, 40)) {
    errors.push('Grid execution metadata is invalid.');
  }
  if (!validateGridSensitivityShape(value.sensitivity)) errors.push('Grid sensitivity results must be a list.');
  if (errors.length > 0) return { record: null, errors, warnings };

  const modelId = value.modelId as string;
  const modelVersion = value.modelVersion as string;
  const adapter = getExperimentAdapter(modelId);
  const keyX = String((value.parameterX as Record<string, unknown>).key ?? '');
  const keyY = String((value.parameterY as Record<string, unknown>).key ?? '');
  const metadataX = getSweepMetadata(modelId, keyX);
  const metadataY = getSweepMetadata(modelId, keyY);
  if (!adapter) errors.push(`Model "${modelId}" is not available in this build, so this grid sweep cannot be validated.`);
  else if (adapter.modelVersion !== modelVersion) errors.push(`The grid sweep targets ${modelId} v${modelVersion}, but this build installs v${adapter.modelVersion}.`);
  if (!metadataX || !metadataY) errors.push('A grid parameter is not in the approved sweep allowlist for this model.');
  if (errors.length > 0 || !adapter || !metadataX || !metadataY) return { record: null, errors, warnings };
  if (value.laboratoryId !== adapter.laboratoryId) errors.push(`Laboratory "${String(value.laboratoryId)}" does not match model laboratory "${adapter.laboratoryId}".`);

  const rangeX = value.rangeX as Record<string, unknown>;
  const rangeY = value.rangeY as Record<string, unknown>;
  const seedPolicyRaw = value.seedPolicy as Record<string, unknown>;
  const configCheck = validateTwoParameterSweepConfig({
    title: value.title as string,
    researchQuestion: value.researchQuestion as string,
    modelId,
    parameterKeyX: metadataX.parameterKey,
    parameterKeyY: metadataY.parameterKey,
    minX: rangeX.min as number,
    maxX: rangeX.max as number,
    pointCountX: rangeX.pointCount as number,
    minY: rangeY.min as number,
    maxY: rangeY.max as number,
    pointCountY: rangeY.pointCount as number,
    seedPolicy: {
      mode: seedPolicyRaw.mode === 'increment' ? 'increment' : 'fixed',
      baseSeed: seedPolicyRaw.baseSeed as number,
      ...(seedPolicyRaw.replicateCount !== undefined ? { replicateCount: seedPolicyRaw.replicateCount as number } : {}),
    },
  });
  for (const issue of configCheck.issues) if (issue.severity === 'error') errors.push(issue.message);
  if (errors.length > 0) return { record: null, errors, warnings };

  if (modelHasSeedParameter(adapter)) {
    if (value.seedParameterKey !== adapter.seed.parameterKey) errors.push(`Seed parameter key must be "${adapter.seed.parameterKey}" for this model.`);
  } else if (value.seedParameterKey !== null) {
    errors.push('Deterministic grid sweeps must have seedParameterKey = null.');
  }
  if (seedPolicyRaw.mode !== 'fixed' && seedPolicyRaw.mode !== 'increment') errors.push('Seed policy mode must be "fixed" or "increment".');
  const replicateRaw = seedPolicyRaw.replicateCount;
  if (replicateRaw !== undefined && (typeof replicateRaw !== 'number' || !Number.isInteger(replicateRaw) || replicateRaw < MIN_SWEEP_REPLICATES || replicateRaw > MAX_SWEEP_REPLICATES)) {
    errors.push(`Seed policy replicateCount must be an integer from ${MIN_SWEEP_REPLICATES} to ${MAX_SWEEP_REPLICATES}.`);
  }
  const seedPolicy: SweepSeedPolicy = {
    mode: seedPolicyRaw.mode as SweepSeedMode,
    baseSeed: seedPolicyRaw.baseSeed as number,
    ...(typeof replicateRaw === 'number' ? { replicateCount: replicateRaw } : {}),
  };
  const expectedReplicateCount = effectiveReplicateCount(seedPolicy, adapter);
  const expectedX = buildParameterValues(metadataX, rangeX.min as number, rangeX.max as number, rangeX.pointCount as number);
  const expectedY = buildParameterValues(metadataY, rangeY.min as number, rangeY.max as number, rangeY.pointCount as number);
  if (!Array.isArray(value.xValues) || value.xValues.length !== expectedX.length || value.xValues.some((item, index) => !isFiniteNumber(item) || Math.abs(item - (expectedX[index] as number)) > 1e-9)) {
    errors.push('Stored xValues do not match the declared X range and point count.');
  }
  if (!Array.isArray(value.yValues) || value.yValues.length !== expectedY.length || value.yValues.some((item, index) => !isFiniteNumber(item) || Math.abs(item - (expectedY[index] as number)) > 1e-9)) {
    errors.push('Stored yValues do not match the declared Y range and point count.');
  }
  const fixedParameters = value.fixedParameters;
  if (!isObject(fixedParameters)) {
    errors.push('fixedParameters must be an object.');
  } else {
    for (const [key, item] of Object.entries(fixedParameters)) {
      if (key.length > 200 || !isValidParameterValue(item)) errors.push(`Fixed parameter "${key}" is not a valid parameter value.`);
    }
  }
  const storedMetricIds = Array.isArray(value.metrics) ? value.metrics.map((item) => (isObject(item) ? String(item.id) : '')) : [];
  const expectedMetricIds = metadataX.metrics.map((item) => item.id);
  if (!Array.isArray(value.metrics) || storedMetricIds.length !== expectedMetricIds.length || storedMetricIds.some((id, index) => id !== expectedMetricIds[index])) {
    errors.push('Stored metric list does not match the approved metrics for this model.');
  }
  if (!Array.isArray(value.cells)) {
    errors.push('Grid cells must be a list.');
  } else if (value.cells.length !== expectedX.length * expectedY.length) {
    errors.push(`Grid must contain exactly ${expectedX.length * expectedY.length} cells.`);
  }
  if (errors.length > 0) return { record: null, errors, warnings };

  const settings = value.settings as SimulationSettings;
  const totalCells = expectedX.length * expectedY.length;
  const cells: TwoParameterCell[] = [];
  const allowedKeys = new Set([
    ...Object.keys(fixedParameters as Record<string, unknown>),
    metadataX.parameterKey,
    metadataY.parameterKey,
    ...(adapter.seed.parameterKey ? [adapter.seed.parameterKey] : []),
  ]);
  for (let cellIndex = 0; cellIndex < totalCells; cellIndex += 1) {
    const raw = (value.cells as unknown[])[cellIndex];
    const label = `Cell ${cellIndex + 1}`;
    const xIndex = Math.floor(cellIndex / expectedY.length);
    const yIndex = cellIndex % expectedY.length;
    if (!isObject(raw)) {
      errors.push(`${label} must be an object.`);
      continue;
    }
    if (raw.cellIndex !== cellIndex) errors.push(`${label} has an invalid cellIndex.`);
    if (raw.xIndex !== xIndex || raw.yIndex !== yIndex) errors.push(`${label} has invalid grid coordinates.`);
    if (!isFiniteNumber(raw.xValue) || Math.abs(raw.xValue - (expectedX[xIndex] as number)) > 1e-9) errors.push(`${label} xValue does not match xValues.`);
    if (!isFiniteNumber(raw.yValue) || Math.abs(raw.yValue - (expectedY[yIndex] as number)) > 1e-9) errors.push(`${label} yValue does not match yValues.`);
    if (!isFiniteNumber(raw.seedApplied) || !Number.isInteger(raw.seedApplied) || raw.seedApplied < 0) errors.push(`${label} seedApplied must be a non-negative integer.`);
    else if (modelHasSeedParameter(adapter) && raw.seedApplied !== replicateSeedForPoint(seedPolicy, cellIndex, 0, adapter)) errors.push(`${label} seedApplied does not follow the declared seed policy.`);
    if (!modelHasSeedParameter(adapter) && raw.seedApplied !== 0) errors.push(`${label} seedApplied must be 0 for a deterministic grid sweep.`);
    if (!(raw.seedUsed === null || (isFiniteNumber(raw.seedUsed) && Number.isInteger(raw.seedUsed) && raw.seedUsed >= 0))) errors.push(`${label} seedUsed must be null or a non-negative integer.`);
    if (!(raw.randomness === null || raw.randomness === 'deterministic' || raw.randomness === 'seeded')) errors.push(`${label} randomness is invalid.`);
    if (raw.status !== 'completed' && raw.status !== 'failed') errors.push(`${label} status must be "completed" or "failed".`);
    if (!(raw.error === null || typeof raw.error === 'string')) errors.push(`${label} error must be null or a string.`);
    if (!isObject(raw.metrics)) errors.push(`${label} metrics are missing.`);
    if (!isObject(raw.parameters)) errors.push(`${label} parameters are missing.`);
    if (!isObject(raw.settings) || !isFiniteNumber(raw.settings.dt) || !isFiniteNumber(raw.settings.duration) || !['ms', 's', 'steps'].includes(String(raw.settings.unit))) errors.push(`${label} settings are invalid.`);
    if (isObject(raw.settings) && adapter.settingsMode === 'editable' && JSON.stringify(raw.settings) !== JSON.stringify(settings)) errors.push(`${label} settings differ from the stored sweep settings.`);
    if (!(raw.initialCondition === null || isFiniteNumber(raw.initialCondition))) errors.push(`${label} initialCondition is invalid.`);

    // Replicates and aggregate validation.
    let parsedReplicates: SweepReplicateResult[] | null = null;
    if (raw.replicates !== undefined) {
      if (!Array.isArray(raw.replicates)) {
        errors.push(`${label} replicates must be a list.`);
      } else if (expectedReplicateCount === 1) {
        errors.push(`${label} contains replicate data but the seed policy declares one run per cell.`);
      } else {
        if (raw.replicates.length !== expectedReplicateCount) errors.push(`${label} must contain exactly ${expectedReplicateCount} replicate runs.`);
        const parsed: SweepReplicateResult[] = [];
        raw.replicates.forEach((repRaw, rIndex) => {
          const repLabel = `${label} replicate ${rIndex + 1}`;
          if (!isObject(repRaw)) {
            errors.push(`${repLabel} must be an object.`);
            return;
          }
          if (repRaw.replicateIndex !== rIndex) errors.push(`${repLabel} has an invalid replicateIndex.`);
          const expectedSeed = replicateSeedForPoint(seedPolicy, cellIndex, rIndex, adapter);
          if (!isFiniteNumber(repRaw.seedApplied) || repRaw.seedApplied !== expectedSeed) errors.push(`${repLabel} seedApplied does not follow the declared seed policy.`);
          if (repRaw.status === 'completed') {
            if (repRaw.randomness !== 'seeded') errors.push(`${repLabel} must be seeded.`);
            if (repRaw.seedUsed !== repRaw.seedApplied) errors.push(`${repLabel} seedUsed must equal seedApplied.`);
            if (!isObject(repRaw.summary)) errors.push(`${repLabel} needs an actual summary.`);
            else {
              const summary = repRaw.summary as ExperimentSummary;
              if (!adapter.validateSummary(summary)) errors.push(`${repLabel} summary does not match the current model schema.`);
              if ((summary as Record<string, unknown>).randomness !== 'seeded') errors.push(`${repLabel} summary randomness disagrees with seeded randomness.`);
              if (isObject(repRaw.metrics)) {
                for (const definition of metadataX.metrics) {
                  const m = repRaw.metrics[definition.id];
                  if (!(m === null || isFiniteNumber(m))) {
                    errors.push(`${repLabel} metric "${definition.id}" must be finite or null.`);
                    continue;
                  }
                  if (m !== extractSweepMetric(definition, summary)) errors.push(`${repLabel} metric "${definition.id}" disagrees with the actual stored summary.`);
                }
              }
            }
            if (!isObject(repRaw.execution) || !isIsoTimestamp(repRaw.execution.executedAt) || !isFiniteNumber(repRaw.execution.computeTimeMs) || repRaw.execution.computeTimeMs < 0 || !isFiniteNumber(repRaw.execution.stepCount)) errors.push(`${repLabel} execution metadata is missing.`);
          } else if (repRaw.status === 'failed') {
            if (repRaw.randomness !== null || repRaw.seedUsed !== null || repRaw.summary !== null || repRaw.execution !== null) errors.push(`${repLabel} failed replicate has inconsistent metadata.`);
            if (isObject(repRaw.metrics)) {
              for (const definition of metadataX.metrics) if (repRaw.metrics[definition.id] !== null) errors.push(`${repLabel} failed metric "${definition.id}" must be null.`);
            }
          } else {
            errors.push(`${repLabel} status must be "completed" or "failed".`);
          }
          parsed.push(repRaw as unknown as SweepReplicateResult);
        });
        parsedReplicates = parsed;
      }
    } else if (expectedReplicateCount > 1) {
      errors.push(`${label} is missing its ${expectedReplicateCount} replicate runs.`);
    }

    if (parsedReplicates) {
      const completedReps = parsedReplicates.filter((replicate) => replicate.status === 'completed');
      const expectedStats = computePointStatistics(metadataX.metrics.map((definition) => definition.id), parsedReplicates);
      if (completedReps.length === 0) {
        if (raw.status !== 'failed') errors.push(`${label} must be failed because every replicate failed.`);
        if (isObject(raw.metrics)) for (const def of metadataX.metrics) if (raw.metrics[def.id] !== null) errors.push(`${label} failed metric "${def.id}" must be null.`);
      } else {
        if (raw.status !== 'completed') errors.push(`${label} must be completed because at least one replicate completed.`);
        const firstCompleted = completedReps[0] as SweepReplicateResult;
        if (raw.seedUsed !== firstCompleted.seedUsed) errors.push(`${label} seedUsed must equal the first completed replicate's seedUsed.`);
        if (raw.randomness !== firstCompleted.randomness) errors.push(`${label} randomness must equal the first completed replicate's randomness.`);
        if (!summariesAgree(raw.summary, firstCompleted.summary)) errors.push(`${label} summary must equal the first completed replicate's summary.`);
        if (isObject(raw.metrics)) {
          for (const def of metadataX.metrics) {
            const values = completedReps.map((rep) => rep.metrics[def.id] ?? null).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
            const expectedMean = values.length > 0 ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
            const stored = raw.metrics[def.id];
            if (!(stored === null || isFiniteNumber(stored))) errors.push(`${label} metric "${def.id}" must be finite or null.`);
            else if (expectedMean === null ? stored !== null : !isFiniteNumber(stored) || Math.abs(stored - expectedMean) > 1e-9 * Math.max(1, Math.abs(expectedMean))) errors.push(`${label} metric "${def.id}" must equal the mean of the completed replicates.`);
          }
        }
        if (isObject(raw.execution)) {
          const expectedCompute = completedReps.reduce((sum, rep) => sum + (rep.execution?.computeTimeMs ?? 0), 0);
          const expectedSteps = completedReps.reduce((sum, rep) => sum + (rep.execution?.stepCount ?? 0), 0);
          if (!isFiniteNumber(raw.execution.computeTimeMs) || Math.abs(raw.execution.computeTimeMs - expectedCompute) > 1e-6 * Math.max(1, expectedCompute)) errors.push(`${label} execution computeTimeMs must equal the sum over completed replicates.`);
          if (raw.execution.stepCount !== expectedSteps) errors.push(`${label} execution stepCount must equal the sum over completed replicates.`);
        }
      }
      if (!isObject(raw.statistics)) {
        errors.push(`${label} statistics are missing for a multi-seed cell.`);
      } else {
        for (const def of metadataX.metrics) {
          const storedStats = raw.statistics[def.id];
          const expected = expectedStats[def.id];
          if (!isObject(storedStats) || !expected) {
            errors.push(`${label} statistics for "${def.id}" are missing or malformed.`);
            continue;
          }
          if (storedStats.n !== expected.n) errors.push(`${label} statistics n for "${def.id}" disagrees with the replicate runs.`);
          for (const field of ['mean', 'sampleStandardDeviation', 'standardError', 'median', 'min', 'max'] as const) {
            const storedValue = storedStats[field];
            const expectedValue = expected[field];
            const ok =
              storedValue === null || expectedValue === null
                ? storedValue === expectedValue
                : isFiniteNumber(storedValue) && Math.abs(storedValue - expectedValue) <= 1e-9 * Math.max(1, Math.abs(expectedValue));
            if (!ok) errors.push(`${label} statistic "${field}" for "${def.id}" disagrees with the replicate runs.`);
          }
          const storedInterval = storedStats.interval;
          const expectedInterval = expected.interval;
          if (expectedInterval === null) {
            if (storedInterval !== null) errors.push(`${label} statistic interval for "${def.id}" must be null.`);
          } else if (
            !isObject(storedInterval) ||
            storedInterval.method !== 't-interval' ||
            storedInterval.confidenceLevel !== 0.95 ||
            storedInterval.df !== expectedInterval.df ||
            !isFiniteNumber(storedInterval.lower) ||
            !isFiniteNumber(storedInterval.upper) ||
            Math.abs(storedInterval.lower - expectedInterval.lower) > 1e-9 * Math.max(1, Math.abs(expectedInterval.lower)) ||
            Math.abs(storedInterval.upper - expectedInterval.upper) > 1e-9 * Math.max(1, Math.abs(expectedInterval.upper))
          ) {
            errors.push(`${label} statistic interval for "${def.id}" disagrees with the replicate runs.`);
          }
        }
      }
    } else if (raw.statistics !== undefined) {
      errors.push(`${label} statistics are only valid together with replicate runs.`);
    } else if (raw.status === 'completed') {
      if (raw.randomness === 'seeded') {
        if (raw.seedUsed !== raw.seedApplied) errors.push(`${label} seedUsed must equal seedApplied when randomness is seeded.`);
      } else if (raw.randomness === 'deterministic') {
        if (raw.seedUsed !== null) errors.push(`${label} deterministic cell must have seedUsed = null.`);
      } else {
        errors.push(`${label} completed cell must declare deterministic or seeded randomness.`);
      }
      if (!isObject(raw.summary)) errors.push(`${label} completed cell needs an actual summary.`);
      else {
        const summary = raw.summary as ExperimentSummary;
        if (!adapter.validateSummary(summary)) errors.push(`${label} summary does not match the current model schema.`);
        const summaryRandomness = (summary as Record<string, unknown>).randomness;
        if ((summaryRandomness === 'seeded') !== (raw.randomness === 'seeded')) errors.push(`${label} randomness disagrees with the stored summary.`);
        if (isObject(raw.metrics)) {
          for (const definition of metadataX.metrics) {
            const rawMetric = raw.metrics[definition.id];
            if (!(rawMetric === null || isFiniteNumber(rawMetric))) {
              errors.push(`${label} metric "${definition.id}" must be a finite number or null.`);
              continue;
            }
            if (rawMetric !== extractSweepMetric(definition, summary)) errors.push(`${label} metric "${definition.id}" disagrees with the actual stored summary.`);
          }
        }
      }
      if (!isObject(raw.execution) || !isIsoTimestamp(raw.execution.executedAt) || !isFiniteNumber(raw.execution.computeTimeMs) || raw.execution.computeTimeMs < 0 || !isFiniteNumber(raw.execution.stepCount)) errors.push(`${label} execution metadata is missing.`);
    } else if (raw.status === 'failed') {
      if (raw.randomness !== null || raw.seedUsed !== null || raw.summary !== null || raw.execution !== null) errors.push(`${label} failed cell has inconsistent metadata.`);
      if (isObject(raw.metrics)) for (const definition of metadataX.metrics) if (raw.metrics[definition.id] !== null) errors.push(`${label} failed metric "${definition.id}" must be null.`);
    }

    if (isObject(raw.parameters) && isFiniteNumber(raw.xValue) && isFiniteNumber(raw.yValue)) {
      const p = raw.parameters;
      if (p[metadataX.parameterKey] !== raw.xValue) errors.push(`${label} parameters do not contain the X value.`);
      if (p[metadataY.parameterKey] !== raw.yValue) errors.push(`${label} parameters do not contain the Y value.`);
      for (const [key, valueItem] of Object.entries(fixedParameters as Record<string, unknown>)) {
        if (key === metadataX.parameterKey || key === metadataY.parameterKey || key === adapter.seed.parameterKey) continue;
        if (JSON.stringify(p[key]) !== JSON.stringify(valueItem)) {
          errors.push(`${label} changes non-swept parameter "${key}". Only the two swept parameters and seed may differ.`);
          break;
        }
      }
      const extraKey = Object.keys(p).find((key) => !allowedKeys.has(key));
      if (extraKey) errors.push(`${label} contains an unexpected parameter "${extraKey}".`);
      if (modelHasSeedParameter(adapter) && isFiniteNumber(raw.seedApplied) && p[adapter.seed.parameterKey as string] !== raw.seedApplied) errors.push(`${label} seed parameter does not match seedApplied.`);
      if (isObject(raw.settings) && isFiniteNumber(raw.settings.dt) && isFiniteNumber(raw.settings.duration) && ['ms', 's', 'steps'].includes(String(raw.settings.unit)) && (raw.initialCondition === null || isFiniteNumber(raw.initialCondition))) {
        const pointParams = raw.parameters as Record<string, SimulationParameterValue>;
        const expectedInitial = adapter.initialCondition ? adapter.defaultInitialValue(pointParams) : null;
        if (expectedInitial !== raw.initialCondition) errors.push(`${label} initialCondition does not match the model configuration.`);
        const pointCheck = adapter.validate(pointParams, raw.settings as unknown as SimulationSettings, raw.initialCondition as number | null);
        for (const issue of pointCheck.issues) {
          if (issue.severity === 'error') {
            errors.push(`${label} configuration is invalid: ${issue.message}`);
            break;
          }
        }
      }
    }
    cells.push(raw as unknown as TwoParameterCell);
  }
  if (errors.length > 0) return { record: null, errors, warnings };

  const normalizedCells = cells.map((cell) => ({
    ...cell,
    metrics: Object.fromEntries(metadataX.metrics.map((definition) => [definition.id, cell.metrics[definition.id] ?? null])),
  }));
  const sensitivity = computeTwoParameterSensitivity(normalizedCells, metadataX.metrics, expectedX, expectedY);
  const origin: SweepOrigin = options.forceOrigin ?? (value.origin as SweepOrigin);
  const record: TwoParameterSweepRecord = {
    schemaVersion: 1,
    id: value.id as string,
    title: (value.title as string).trim(),
    researchQuestion: (value.researchQuestion as string).trim(),
    modelId,
    modelVersion,
    laboratoryId: adapter.laboratoryId,
    parameterX: sweepParameterSnapshot(metadataX),
    parameterY: sweepParameterSnapshot(metadataY),
    rangeX: { min: rangeX.min as number, max: rangeX.max as number, pointCount: rangeX.pointCount as number },
    rangeY: { min: rangeY.min as number, max: rangeY.max as number, pointCount: rangeY.pointCount as number },
    xValues: [...expectedX],
    yValues: [...expectedY],
    fixedParameters: cloneParameters(fixedParameters as Record<string, SimulationParameterValue>),
    settings: { ...settings },
    seedParameterKey: modelHasSeedParameter(adapter) ? adapter.seed.parameterKey : null,
    seedPolicy,
    metrics: metadataX.metrics.map((item) => ({ ...item })),
    cells: normalizedCells,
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

export function validateTwoParameterSweepRecord(value: unknown): GridValidationOutcome {
  return validateGridRecordInternal(value);
}

/** Parse portable two-parameter grid JSON. Validation is data-only; no model executes. */
export function parseTwoParameterSweepImport(
  text: string,
  importedAt = new Date().toISOString(),
): TwoParameterSweepImportResult {
  const warnings: string[] = [];
  if (typeof text !== 'string' || text.trim().length === 0) {
    return { ok: false, errors: ['The grid sweep file is empty.'], warnings };
  }
  if (text.length > MAX_TWO_PARAMETER_IMPORT_CHARS) {
    return { ok: false, errors: [`The grid sweep file exceeds the import limit of ${MAX_TWO_PARAMETER_IMPORT_CHARS.toLocaleString('en-US')} characters.`], warnings };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['The grid sweep file is not valid JSON.'], warnings };
  }
  if (!isObject(parsed)) return { ok: false, errors: ['The grid sweep file must contain a JSON object.'], warnings };
  if (parsed.format !== TWO_PARAMETER_SWEEP_EXPORT_FORMAT) {
    return { ok: false, errors: ['Not a NEUROVERSE grid sweep export. Expected format "neuroverse.two-parameter-sweep".'], warnings };
  }
  if (parsed.exportSchemaVersion !== 1) {
    return { ok: false, errors: [`Unsupported grid sweep export schema version: ${String(parsed.exportSchemaVersion)}. Expected 1.`], warnings };
  }
  if (!isIsoTimestamp(parsed.exportedAt)) return { ok: false, errors: ['The export timestamp is missing or invalid.'], warnings };
  if (!isObject(parsed.application) || parsed.application.name !== 'NEUROVERSE' || !isNonEmptyString(parsed.application.version, 40)) {
    return { ok: false, errors: ['Application compatibility metadata is missing or invalid.'], warnings };
  }
  if (!isNonEmptyString(parsed.engineSpecVersion, 40)) return { ok: false, errors: ['Engine specification version is missing or invalid.'], warnings };
  const check = validateGridRecordInternal(parsed.twoParameterSweep, { forceOrigin: 'imported', importedAt });
  if (!check.record) return { ok: false, errors: check.errors, warnings: check.warnings };
  warnings.push(...check.warnings);
  if (parsed.application.version !== APP_VERSION) warnings.push(`The grid sweep was exported under application version ${String(parsed.application.version)}; this build is ${APP_VERSION}. Stored values are kept as imported data.`);
  if (parsed.engineSpecVersion !== ENGINE_SPEC_VERSION) warnings.push(`The grid sweep was exported under engine spec ${String(parsed.engineSpecVersion)}; this build uses ${ENGINE_SPEC_VERSION}. Stored values are kept as imported data.`);
  warnings.push('Grid sweep imported as stored results. Nothing was executed automatically.');
  return { ok: true, record: check.record, errors: [], warnings };
}

/** Cautious interpretation lines derived from a grid record. */
export function twoParameterSweepInterpretation(record: TwoParameterSweepRecord): readonly string[] {
  const lines: string[] = [];
  const completed = record.cells.filter((cell) => cell.status === 'completed').length;
  const failed = record.cells.length - completed;
  lines.push(
    `This grid swept ${record.parameterX.displayName} (${record.parameterX.key}) and ${record.parameterY.displayName} (${record.parameterY.key}) over ${record.xValues.length} × ${record.yValues.length} = ${record.cells.length} cells: ${completed} completed and ${failed} failed.`,
  );
  const replicateCount = record.seedParameterKey ? Math.max(1, record.seedPolicy.replicateCount ?? 1) : 1;
  if (record.seedParameterKey === null) {
    lines.push('This model is deterministic for the swept configuration: repeated runs at the same cell are identical and are not independent samples.');
  } else if (replicateCount > 1) {
    lines.push(`Each cell ran ${replicateCount} independent seeds; cell metrics are means over completed replicates and uncertainty summaries are descriptive 95% t-intervals for the run mean, not biological confidence intervals.`);
  }
  if (record.xValues.length < 3 || record.yValues.length < 3) {
    lines.push('At least three points per axis are needed to resolve curvature or interaction patterns; this grid is coarse.');
  }
  for (const entry of record.sensitivity) {
    if (entry.finiteCellCount === 0) {
      lines.push(`${entry.label}: no completed cell produced a finite value; no main-effect or interaction statement is made.`);
      continue;
    }
    if (entry.completeGrid && entry.maxAbsInteractionResidual !== null) {
      lines.push(
        `${entry.label}: X main-effect range ${entry.xMainEffectRange?.toPrecision(4) ?? 'n/a'} ${entry.unit}, Y main-effect range ${entry.yMainEffectRange?.toPrecision(4) ?? 'n/a'} ${entry.unit}, maximum additive residual ${entry.maxAbsInteractionResidual.toPrecision(4)} ${entry.unit}; larger residual means stronger departure from an additive pattern on this grid.`,
      );
    } else if (entry.missingCellCount > 0) {
      lines.push(`${entry.label}: ${entry.missingCellCount} cell${entry.missingCellCount === 1 ? '' : 's'} missing; marginal effects use available cells only and no interaction residual is estimated.`);
    }
    if (entry.finiteCellCount < 3) {
      lines.push(`${entry.label}: too few finite cells to interpret response shape; treat this as insufficient sampling.`);
    }
  }
  lines.push(TWO_PARAMETER_SENSITIVITY_NOTE);
  return lines;
}
