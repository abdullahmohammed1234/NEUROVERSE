import type { SimulationParameterValue, SimulationParameters, SimulationSettings } from './simulation';
import { isValidParameterValue } from './simulation';
import { validationIssue, validationResult, type ValidationIssue, type ValidationResult } from './validation';

export type ExperimentStatus = 'planned' | 'preview' | 'available' | 'deprecated';

/**
 * Complete description of a runnable experiment. Together with
 * `ReproducibilityRecord`, this is everything needed to repeat a run.
 */
export interface ExperimentConfiguration<TParams extends SimulationParameters = SimulationParameters> {
  readonly laboratoryId: string;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly parameters: TParams;
  readonly initialConditions: Readonly<Record<string, SimulationParameterValue>>;
  readonly seed: number;
  readonly settings: SimulationSettings;
}

/**
 * Catalog metadata for an experiment shown in the application.
 * `status` must reflect reality: `planned` means no runnable model exists.
 */
export interface ExperimentMetadata {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly laboratoryId: string;
  readonly status: ExperimentStatus;
  /** Milestone in which the experiment is planned or was delivered, for example `M1`. */
  readonly milestone: string;
  /** Present only when a registered model exists. */
  readonly modelId?: string;
  /** Present only when a registered model exists. */
  readonly modelVersion?: string;
  /** IDs of entries in the research reference registry. */
  readonly referenceIds: readonly string[];
  readonly limitations: readonly string[];
  readonly topics: readonly string[];
}

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function validateExperimentConfiguration<TParams extends SimulationParameters>(
  configuration: ExperimentConfiguration<TParams>,
): ValidationResult {
  const issues: ValidationIssue[] = [];

  if (!ID_PATTERN.test(configuration.laboratoryId)) {
    issues.push(validationIssue('laboratoryId', 'Laboratory ID must be kebab-case.'));
  }
  if (!ID_PATTERN.test(configuration.modelId)) {
    issues.push(validationIssue('modelId', 'Model ID must be kebab-case.'));
  }
  if (configuration.modelVersion.trim() === '') {
    issues.push(validationIssue('modelVersion', 'Model version is required.'));
  }
  if (!Number.isInteger(configuration.seed) || configuration.seed < 0) {
    issues.push(validationIssue('seed', 'Seed must be a non-negative integer.'));
  }
  if (!(configuration.settings.dt > 0)) {
    issues.push(validationIssue('settings.dt', 'Time step dt must be greater than zero.'));
  }
  if (!(configuration.settings.duration > 0)) {
    issues.push(validationIssue('settings.duration', 'Duration must be greater than zero.'));
  }
  if (
    configuration.settings.recordInterval !== undefined &&
    !(configuration.settings.recordInterval > 0)
  ) {
    issues.push(validationIssue('settings.recordInterval', 'Record interval must be greater than zero.'));
  }

  for (const [key, value] of Object.entries(configuration.parameters)) {
    if (key.trim() === '') {
      issues.push(validationIssue('parameters', 'Parameter names must not be empty.'));
    }
    if (!isValidParameterValue(value)) {
      issues.push(validationIssue(`parameters.${key}`, 'Parameter value must be a finite number, boolean, string, or number array.'));
    }
  }

  for (const [key, value] of Object.entries(configuration.initialConditions)) {
    if (key.trim() === '') {
      issues.push(validationIssue('initialConditions', 'Initial condition names must not be empty.'));
    }
    if (!isValidParameterValue(value)) {
      issues.push(validationIssue(`initialConditions.${key}`, 'Initial condition must be a finite number, boolean, string, or number array.'));
    }
  }

  return validationResult(issues);
}
