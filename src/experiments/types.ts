import type {
  RandomnessMode,
  SimulationParameterSpec,
  SimulationParameterValue,
  SimulationParameters,
  SimulationSettings,
  ValidationResult,
} from '@/engine/core';

/** Version of the saved/exported experiment-record schema (separate from history schema 1). */
export const EXPERIMENT_SCHEMA_VERSION = 1;
/** Format marker for versioned portable experiment files. */
export const EXPERIMENT_EXPORT_FORMAT = 'neuroverse.experiment';

export type ExperimentOrigin = 'local' | 'imported' | 'recomputed';
export type ExperimentExecutionStatus = 'completed' | 'archived';

/** JSON-safe value accepted in summaries and compact output data. */
export type JsonValue =
  | number
  | string
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

export type ExperimentSummary = Record<string, JsonValue>;
export type ExperimentOutput = Record<string, JsonValue>;

export interface ExperimentExecution {
  /** `completed`: results were computed by an engine run. `archived`: preserved import with no usable model version. */
  readonly status: ExperimentExecutionStatus;
  readonly executedAt: string | null;
  readonly computeTimeMs: number | null;
  readonly stepCount: number | null;
  readonly appVersion: string | null;
  readonly engineVersion: string | null;
}

/**
 * A saved DISCOVERY experiment. It is deliberately separate from the compact
 * per-model run history (`neuroverse.history`): an experiment record holds the
 * research question, description, initial conditions, full configuration and
 * compact actual output series needed for comparison, reports and export.
 */
export interface ExperimentRecord {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly title: string;
  readonly researchQuestion: string;
  readonly description: string;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly laboratoryId: string;
  readonly parameters: Record<string, SimulationParameterValue>;
  readonly settings: SimulationSettings;
  readonly initialConditions: Record<string, SimulationParameterValue>;
  readonly seed: number;
  readonly randomness: RandomnessMode;
  readonly execution: ExperimentExecution;
  readonly summary: ExperimentSummary;
  /** Display-downsampled actual output series plus small actual result tables. */
  readonly output: ExperimentOutput | null;
  readonly references: readonly string[];
  readonly limitations: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly origin: ExperimentOrigin;
  readonly importedAt?: string;
  readonly exportedAt?: string;
  readonly archivedReason?: string;
}

/** Portable, self-describing file envelope written by JSON export. */
export interface ExperimentExportFile {
  readonly format: typeof EXPERIMENT_EXPORT_FORMAT;
  readonly exportSchemaVersion: 1;
  readonly exportedAt: string;
  readonly application: {
    readonly name: 'NEUROVERSE';
    readonly version: string;
  };
  readonly engineSpecVersion: string;
  readonly experiment: ExperimentRecord;
}

export interface MetricRow {
  readonly label: string;
  readonly value: string;
}

export interface ChartPoint {
  readonly x: number;
  readonly y: number;
}

export interface ChartSeries {
  readonly label: string;
  readonly xLabel: string;
  readonly yLabel: string;
  readonly points: readonly ChartPoint[];
  readonly note?: string;
}

export interface ExperimentRunPayload {
  readonly result: unknown;
  readonly summary: ExperimentSummary;
  readonly output: ExperimentOutput;
  readonly seed: number;
  readonly randomness: RandomnessMode;
  readonly stepCount: number;
}

export interface SettingsFieldSpec {
  readonly key: 'dt' | 'duration';
  readonly label: string;
  readonly symbol: string;
  readonly unit: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly hint: string;
}

export interface InitialConditionFieldSpec {
  readonly key: string;
  readonly label: string;
  readonly symbol: string;
  readonly unit: string;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly hint: string;
}

export interface SeedSpec {
  /** `parameter` means the model's own parameter schema includes the seed control. */
  readonly mode: 'none' | 'parameter';
  readonly parameterKey: string | null;
  readonly label: string;
  readonly description: string;
  /** Whether the stored run consumes seeded randomness for the current parameters. */
  readonly isSeeded: (params: SimulationParameters) => boolean;
}

/** UI-facing draft configuration for a new experiment. */
export interface ExperimentDraft {
  readonly title: string;
  readonly researchQuestion: string;
  readonly description: string;
  readonly modelId: string;
  readonly parameters: SimulationParameters;
  readonly settings: SimulationSettings;
  readonly initialCondition: number | null;
}

export interface ImportResult {
  readonly ok: boolean;
  readonly record?: ExperimentRecord;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

export type ExperimentStoragePolicy = {
  readonly storageKey: string;
  readonly schemaVersion: 1;
  readonly maxExperiments: number;
};

/** Model-specific DISCOVERY adapter. All scientific work is delegated to the existing engine. */
export interface ExperimentModelAdapter {
  readonly modelId: string;
  readonly modelVersion: string;
  readonly modelName: string;
  readonly laboratoryId: string;
  readonly laboratoryName: string;
  readonly description: string;
  readonly references: readonly string[];
  readonly limitations: readonly string[];
  readonly parameters: readonly SimulationParameterSpec[];
  readonly defaults: SimulationParameters;
  readonly settingsMode: 'editable' | 'derived';
  readonly defaultSettings: (params: SimulationParameters) => SimulationSettings;
  readonly settingsFields: readonly SettingsFieldSpec[];
  readonly seed: SeedSpec;
  readonly initialCondition: InitialConditionFieldSpec | null;
  readonly defaultInitialValue: (params: SimulationParameters) => number | null;
  buildInitialConditions: (
    params: SimulationParameters,
    initialValue: number | null,
  ) => Record<string, SimulationParameterValue>;
  validate: (
    params: SimulationParameters,
    settings: SimulationSettings,
    initialValue: number | null,
  ) => ValidationResult;
  run: (
    params: SimulationParameters,
    settings: SimulationSettings,
    initialValue: number | null,
  ) => ExperimentRunPayload;
  metrics: (
    summary: ExperimentSummary,
    params: SimulationParameters,
    settings: SimulationSettings,
  ) => readonly MetricRow[];
  interpret: (
    summary: ExperimentSummary,
    output: ExperimentOutput | null,
    params: SimulationParameters,
    settings: SimulationSettings,
    initialConditions: Record<string, SimulationParameterValue>,
  ) => readonly string[];
  validateSummary: (summary: unknown) => boolean;
  validateOutput: (
    output: ExperimentOutput | null,
    params: SimulationParameters,
    settings: SimulationSettings,
  ) => boolean;
  series: (output: ExperimentOutput | null, params: SimulationParameters) => readonly ChartSeries[];
}

