import type { ValidationResult } from './validation';

/**
 * Core simulation contracts.
 *
 * M0 defines contracts only. It does not ship a general-purpose simulation
 * engine. Concrete models (for example a leaky integrate-and-fire neuron)
 * implement `SimulationModel` in their own module and register with the
 * model registry. See docs/architecture/model-extension-pattern.md.
 */

export type ParameterPrimitive = number | boolean | string;
export type SimulationParameterValue = ParameterPrimitive | readonly number[];

/** Name → value map consumed by a model's `validate`, `initialize` and `step`. */
export type SimulationParameters = Record<string, SimulationParameterValue>;

export interface SimulationParameterSpec<TKey extends string = string> {
  readonly key: TKey;
  readonly label: string;
  readonly description: string;
  readonly unit?: string;
  readonly defaultValue: SimulationParameterValue;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly options?: readonly string[];
}

export interface SimulationSettings {
  /** Integration time step in the unit declared by `unit`. */
  readonly dt: number;
  /** Total simulated time in the unit declared by `unit`. */
  readonly duration: number;
  readonly unit: 'ms' | 's' | 'steps';
  /** Optional interval at which a model records output samples. */
  readonly recordInterval?: number;
}

/** Immutable-by-convention snapshot of a running model. */
export interface SimulationState<TData = unknown> {
  /** Elapsed simulated time, in the unit used by the model. */
  readonly time: number;
  /** Number of integration steps completed. */
  readonly step: number;
  readonly data: TData;
}

export interface SimulationResult<TData = unknown> {
  readonly modelId: string;
  readonly modelVersion: string;
  readonly seed: number;
  readonly settings: SimulationSettings;
  readonly completed: boolean;
  readonly data: TData;
}

/**
 * Contract for every scientific model in NEUROVERSE.
 *
 * Pure functions only: `step` must return a new state and must not mutate
 * its input. This keeps models deterministic, testable, and ready to run
 * inside a Web Worker in a later milestone.
 */
export interface SimulationModel<
  TParams extends SimulationParameters = SimulationParameters,
  TResult = unknown,
  TState extends SimulationState = SimulationState,
> {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly parameters: readonly SimulationParameterSpec<keyof TParams & string>[];
  /** IDs of entries in the research reference registry. */
  readonly references: readonly string[];
  /** Known limits of the model. Must not be empty for a registered model. */
  readonly limitations: readonly string[];

  /** Check parameter values before a run starts. */
  validate(params: TParams): ValidationResult;
  /** Build the initial state. The same params and seed must give the same state. */
  initialize(params: TParams, seed: number): TState;
  /** Advance the model by `dt`. Must be pure. */
  step(state: TState, dt: number, params: TParams): TState;
  /** Extract the final result from a state. */
  getResults(state: TState): TResult;
}

export function isValidParameterValue(value: unknown): value is SimulationParameterValue {
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'boolean' || typeof value === 'string') return true;
  if (Array.isArray(value)) return value.every((item) => typeof item === 'number' && Number.isFinite(item));
  return false;
}
