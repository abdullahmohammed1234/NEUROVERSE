import type { SimulationParameterSpec, SimulationState } from '../core/simulation';
import { validationIssue, validationResult, type ValidationResult } from '../core/validation';

/**
 * Model registry foundation.
 *
 * A concrete model is registered once at startup with the laboratory that owns
 * it. The application bootstrap registers the built-in models (M1:
 * `neurogenesis-lif` for NEUROGENESIS). Tests exercise the registry with local
 * test models and with a local registration of the built-in model.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Type-erased view of a SimulationModel stored in the registry.
 * Parameter types are erased to `any` so models with narrow parameter
 * interfaces can register without casts. Callers that need typed parameters
 * resolve the concrete model module directly.
 */
export interface AnySimulationModel {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly parameters: readonly SimulationParameterSpec[];
  readonly references: readonly string[];
  readonly limitations: readonly string[];
  validate(params: any): ValidationResult;
  initialize(params: any, seed: number): SimulationState;
  step(state: any, dt: number, params: any): SimulationState;
  getResults(state: any): unknown;
}

export interface ModelRegistrationInput {
  readonly model: AnySimulationModel;
  readonly laboratoryId: string;
}

export interface ModelRegistration {
  readonly model: AnySimulationModel;
  readonly laboratoryId: string;
  readonly registeredAt: string;
}

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

/** Structural check for a model definition. Does not run the model. */
export function validateModelDefinition(model: AnySimulationModel): ValidationResult {
  const issues = [];
  if (!ID_PATTERN.test(model.id)) {
    issues.push(validationIssue('id', 'Model ID must be kebab-case, for example "lif-neuron".'));
  }
  if (model.name.trim() === '') {
    issues.push(validationIssue('name', 'Model name is required.'));
  }
  if (!VERSION_PATTERN.test(model.version)) {
    issues.push(validationIssue('version', 'Model version must use semantic versioning, for example "1.0.0".'));
  }
  if (typeof model.validate !== 'function') {
    issues.push(validationIssue('validate', 'Model must implement validate(params).'));
  }
  if (typeof model.initialize !== 'function') {
    issues.push(validationIssue('initialize', 'Model must implement initialize(params, seed).'));
  }
  if (typeof model.step !== 'function') {
    issues.push(validationIssue('step', 'Model must implement step(state, dt, params).'));
  }
  if (typeof model.getResults !== 'function') {
    issues.push(validationIssue('getResults', 'Model must implement getResults(state).'));
  }
  if (!Array.isArray(model.references) || model.references.length === 0) {
    issues.push(validationIssue('references', 'A model must cite at least one scientific reference.'));
  }
  if (!Array.isArray(model.limitations) || model.limitations.length === 0) {
    issues.push(validationIssue('limitations', 'A model must document at least one known limitation.'));
  }
  return validationResult(issues);
}

export class ModelRegistry {
  readonly #entries = new Map<string, ModelRegistration>();

  constructor(initial: readonly ModelRegistrationInput[] = []) {
    for (const item of initial) this.register(item);
  }

  get size(): number {
    return this.#entries.size;
  }

  register(input: ModelRegistrationInput): ModelRegistration {
    const { model, laboratoryId } = input;
    if (laboratoryId.trim() === '') {
      throw new Error(`Cannot register model "${model.id}": laboratoryId is required.`);
    }
    const check = validateModelDefinition(model);
    if (!check.valid) {
      const reasons = check.issues
        .filter((issue) => issue.severity === 'error')
        .map((issue) => `${issue.path}: ${issue.message}`)
        .join(' ');
      throw new Error(`Invalid model definition for "${model.id ?? 'unknown'}". ${reasons}`);
    }
    if (this.#entries.has(model.id)) {
      throw new Error(`Model "${model.id}" is already registered.`);
    }
    const registration: ModelRegistration = {
      model,
      laboratoryId,
      registeredAt: new Date().toISOString(),
    };
    this.#entries.set(model.id, registration);
    return registration;
  }

  unregister(modelId: string): boolean {
    return this.#entries.delete(modelId);
  }

  has(modelId: string): boolean {
    return this.#entries.has(modelId);
  }

  get(modelId: string): ModelRegistration | undefined {
    return this.#entries.get(modelId);
  }

  getModel(modelId: string): AnySimulationModel | undefined {
    return this.#entries.get(modelId)?.model;
  }

  /** All registrations, sorted by model ID for stable output. */
  list(): readonly ModelRegistration[] {
    return [...this.#entries.values()].sort((a, b) => a.model.id.localeCompare(b.model.id));
  }

  listByLaboratory(laboratoryId: string): readonly ModelRegistration[] {
    return this.list().filter((entry) => entry.laboratoryId === laboratoryId);
  }

  clear(): void {
    this.#entries.clear();
  }
}

/** Application-wide registry. Populated by the application bootstrap. */
export const modelRegistry = new ModelRegistry();
