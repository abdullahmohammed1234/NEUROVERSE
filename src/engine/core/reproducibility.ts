import type { SimulationParameterValue, SimulationParameters, SimulationSettings } from './simulation';

/** Version of the engine contract. Bump when record fields change meaning. */
export const ENGINE_SPEC_VERSION = '0.2.0';

/**
 * `deterministic`: the model consumes no randomness; `seed` is recorded as 0
 * for schema compatibility and must not be interpreted as a random seed.
 * `seeded`: results depend on `seed` through a deterministic generator.
 */
export type RandomnessMode = 'deterministic' | 'seeded';

export interface ExperimentResultSnapshot {
  readonly completed: boolean;
  /** JSON-serializable model output. `null` when no run has happened. */
  readonly output: unknown;
}

/**
 * Everything needed to trace and rebuild an experiment result.
 * A record with `results: null` describes a configured run that has not run yet.
 */
export interface ReproducibilityRecord<TParams extends SimulationParameters = SimulationParameters> {
  readonly schemaVersion: 1;
  readonly recordedAt: string;
  readonly appVersion: string;
  readonly engineVersion: string;
  readonly experimentId: string;
  readonly laboratoryId: string;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly parameters: TParams;
  readonly initialConditions: Readonly<Record<string, SimulationParameterValue>>;
  readonly seed: number;
  /** Present when the caller declared whether the model uses randomness. */
  readonly randomness?: RandomnessMode;
  readonly settings: SimulationSettings;
  readonly results: ExperimentResultSnapshot | null;
  readonly references: readonly string[];
  readonly limitations: readonly string[];
}

export interface ReproducibilityRecordInput<TParams extends SimulationParameters = SimulationParameters> {
  readonly experimentId: string;
  readonly laboratoryId: string;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly appVersion: string;
  readonly parameters: TParams;
  readonly initialConditions: Readonly<Record<string, SimulationParameterValue>>;
  readonly seed: number;
  readonly randomness?: RandomnessMode;
  readonly settings: SimulationSettings;
  readonly results?: ExperimentResultSnapshot | null;
  readonly references: readonly string[];
  readonly limitations: readonly string[];
  readonly recordedAt?: string;
}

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

/**
 * Build a frozen reproducibility record. Inputs are cloned so later edits
 * cannot change a record after it was created.
 */
export function createReproducibilityRecord<TParams extends SimulationParameters>(
  input: ReproducibilityRecordInput<TParams>,
): ReproducibilityRecord<TParams> {
  const record: ReproducibilityRecord<TParams> = {
    schemaVersion: 1,
    recordedAt: input.recordedAt ?? new Date().toISOString(),
    appVersion: input.appVersion,
    engineVersion: ENGINE_SPEC_VERSION,
    experimentId: input.experimentId,
    laboratoryId: input.laboratoryId,
    modelId: input.modelId,
    modelVersion: input.modelVersion,
    parameters: cloneValue(input.parameters),
    initialConditions: cloneValue(input.initialConditions),
    seed: input.seed,
    ...(input.randomness !== undefined ? { randomness: input.randomness } : {}),
    settings: cloneValue(input.settings),
    results: input.results ? { completed: input.results.completed, output: cloneValue(input.results.output) } : null,
    references: [...input.references],
    limitations: [...input.limitations],
  };
  return deepFreeze(record);
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const item of Object.values(value as Record<string, unknown>)) {
      deepFreeze(item);
    }
    Object.freeze(value);
  }
  return value;
}
