import type { SimulationSettings } from '../../core/simulation';
import {
  mergeValidationResults,
  validationIssue,
  validationResult,
  type ValidationIssue,
  type ValidationResult,
} from '../../core/validation';
import {
  BASAL_GANGLIA_CONNECTIONS,
  BASAL_GANGLIA_POPULATIONS,
  DEFAULT_BASAL_GANGLIA_PARAMETERS,
  externalInputs,
  type BasalGangliaPopulationId,
} from '../basal-ganglia';
import {
  CIRCUIT_ALLOWED_DT_MS,
  CIRCUIT_ALLOWED_DURATIONS_MS,
  CIRCUIT_CONFIG_SCHEMA_VERSION,
  CIRCUIT_ID_PATTERN,
  CIRCUIT_MAX_CONNECTIONS,
  CIRCUIT_MAX_DT_MS,
  CIRCUIT_MAX_DURATION_MS,
  CIRCUIT_MAX_INITIAL_ACTIVITY,
  CIRCUIT_MAX_INPUT,
  CIRCUIT_MAX_NAME_LENGTH,
  CIRCUIT_MAX_NODE_NAME_LENGTH,
  CIRCUIT_MAX_POPULATIONS,
  CIRCUIT_MAX_STEPS,
  CIRCUIT_MAX_TIME_CONSTANT_MS,
  CIRCUIT_MAX_WEIGHT,
  CIRCUIT_MIN_DURATION_MS,
  CIRCUIT_MIN_DT_MS,
  CIRCUIT_MIN_INITIAL_ACTIVITY,
  CIRCUIT_MIN_INPUT,
  CIRCUIT_MIN_POPULATIONS,
  CIRCUIT_MIN_TIME_CONSTANT_MS,
  CIRCUIT_MIN_WEIGHT,
  CIRCUIT_MODEL_ID,
  CIRCUIT_MODEL_VERSION,
  CIRCUIT_POPULATION_TYPES,
  CIRCUIT_POPULATION_TYPE_BY_ID,
  DEFAULT_CIRCUIT_SETTINGS,
  type CircuitConfig,
  type CircuitConnection,
  type CircuitConnectionSign,
  type CircuitPopulation,
  type CircuitPopulationType,
} from './types';

/* ------------------------------------------------------------------ helpers */

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPopulationType(value: unknown): value is CircuitPopulationType {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CIRCUIT_POPULATION_TYPE_BY_ID, value);
}

/** Signed effective weight: +weight for excitatory, −weight for inhibitory. */
export function signedConnectionWeight(connection: Pick<CircuitConnection, 'sign' | 'weight'>): number {
  return connection.sign === 'inhibitory' ? -Math.abs(connection.weight) : Math.abs(connection.weight);
}

export function cloneCircuitConfig(config: CircuitConfig): CircuitConfig {
  return {
    schemaVersion: CIRCUIT_CONFIG_SCHEMA_VERSION,
    name: config.name,
    populations: config.populations.map((population) => ({ ...population })),
    connections: config.connections.map((connection) => ({ ...connection })),
  };
}

export function circuitSteps(settings: SimulationSettings): number {
  return Math.round(settings.duration / settings.dt);
}

/* ------------------------------------------------------------------ presets */

const BASAL_TYPE_MAP: Readonly<Record<BasalGangliaPopulationId, CircuitPopulationType>> = {
  cortex: 'cortex',
  direct: 'striatum',
  indirect: 'striatum',
  gpe: 'gpe',
  stn: 'stn',
  output: 'gpi-snr',
  thalamus: 'thalamus',
};

function basalGangliaBaselineConfig(): CircuitConfig {
  const inputs = externalInputs(DEFAULT_BASAL_GANGLIA_PARAMETERS);
  return {
    schemaVersion: 1,
    name: 'Basal ganglia baseline (7 populations)',
    populations: BASAL_GANGLIA_POPULATIONS.map((population) => ({
      id: population.id,
      name: population.name,
      type: BASAL_TYPE_MAP[population.id],
      timeConstantMs: population.timeConstantMs,
      externalInput: inputs[population.id],
      initialActivity: 0,
    })),
    connections: BASAL_GANGLIA_CONNECTIONS.map((connection) => ({
      id: connection.id,
      from: connection.from,
      to: connection.to,
      sign: connection.sign,
      weight: Math.abs(connection.baseWeight),
    })),
  };
}

function corticoThalamicRelayConfig(): CircuitConfig {
  return {
    schemaVersion: 1,
    name: 'Cortico-thalamic relay loop (4 populations)',
    populations: [
      { id: 'cortex', name: 'Cortex', type: 'cortex', timeConstantMs: 10, externalInput: 1, initialActivity: 0 },
      { id: 'striatum', name: 'Striatum', type: 'striatum', timeConstantMs: 15, externalInput: 0, initialActivity: 0 },
      { id: 'gpi-snr', name: 'GPi / SNr', type: 'gpi-snr', timeConstantMs: 15, externalInput: 0.3, initialActivity: 0 },
      { id: 'thalamus', name: 'Thalamus', type: 'thalamus', timeConstantMs: 10, externalInput: 1, initialActivity: 0 },
    ],
    connections: [
      { id: 'cortex-to-striatum', from: 'cortex', to: 'striatum', sign: 'excitatory', weight: 0.8 },
      { id: 'striatum-to-gpi-snr', from: 'striatum', to: 'gpi-snr', sign: 'inhibitory', weight: 1.0 },
      { id: 'gpi-snr-to-thalamus', from: 'gpi-snr', to: 'thalamus', sign: 'inhibitory', weight: 0.8 },
      { id: 'thalamus-to-cortex', from: 'thalamus', to: 'cortex', sign: 'excitatory', weight: 0.6 },
      { id: 'cortex-to-thalamus', from: 'cortex', to: 'thalamus', sign: 'excitatory', weight: 0.3 },
    ],
  };
}

function reciprocalLoopConfig(): CircuitConfig {
  return {
    schemaVersion: 1,
    name: 'Reciprocal cortex–thalamus loop (2 populations)',
    populations: [
      { id: 'cortex', name: 'Cortex', type: 'cortex', timeConstantMs: 10, externalInput: 1, initialActivity: 0 },
      { id: 'thalamus', name: 'Thalamus', type: 'thalamus', timeConstantMs: 10, externalInput: 0.6, initialActivity: 0 },
    ],
    connections: [
      { id: 'cortex-to-thalamus', from: 'cortex', to: 'thalamus', sign: 'excitatory', weight: 0.8 },
      { id: 'thalamus-to-cortex', from: 'thalamus', to: 'cortex', sign: 'excitatory', weight: 0.6 },
    ],
  };
}

export interface CircuitPreset {
  readonly id: 'basal-ganglia-baseline' | 'cortico-thalamic-relay' | 'reciprocal-loop';
  readonly label: string;
  readonly description: string;
  readonly config: CircuitConfig;
}

export const CIRCUIT_PRESETS: readonly CircuitPreset[] = [
  {
    id: 'basal-ganglia-baseline',
    label: 'Basal ganglia baseline',
    description:
      'Seven populations and eleven connections reproducing the default reduced basal ganglia circuit used by the fixed NEUROPATH model (weights and time constants identical at baseline parameters).',
    config: basalGangliaBaselineConfig(),
  },
  {
    id: 'cortico-thalamic-relay',
    label: 'Cortico-thalamic relay loop',
    description:
      'A four-population educational loop: cortex excites striatum and thalamus; striatum inhibits GPi/SNr; GPi/SNr inhibits thalamus; thalamus feeds back to cortex.',
    config: corticoThalamicRelayConfig(),
  },
  {
    id: 'reciprocal-loop',
    label: 'Reciprocal cortex–thalamus loop',
    description:
      'The smallest allowed circuit: two excitatory populations that excite each other, with fixed external input to both.',
    config: reciprocalLoopConfig(),
  },
];

export const DEFAULT_CIRCUIT_PRESET_ID = 'basal-ganglia-baseline';

export function getCircuitPreset(id: string): CircuitPreset | undefined {
  return CIRCUIT_PRESETS.find((preset) => preset.id === id);
}

export function defaultCircuitConfig(): CircuitConfig {
  return cloneCircuitConfig((CIRCUIT_PRESETS[0] as CircuitPreset).config);
}

/* --------------------------------------------------------------- validation */

/** Validate a circuit configuration without running any simulation. */
export function validateCircuitConfig(config: CircuitConfig): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (!isObject(config)) {
    return validationResult([validationIssue('config', 'Circuit configuration must be an object.')]);
  }
  if (config.schemaVersion !== CIRCUIT_CONFIG_SCHEMA_VERSION) {
    issues.push(
      validationIssue(
        'schemaVersion',
        `Unsupported circuit schema version: ${String(config.schemaVersion)}. Expected ${CIRCUIT_CONFIG_SCHEMA_VERSION}.`,
      ),
    );
  }
  if (typeof config.name !== 'string' || config.name.trim().length === 0) {
    issues.push(validationIssue('name', 'Circuit name is required.'));
  } else if (config.name.length > CIRCUIT_MAX_NAME_LENGTH) {
    issues.push(validationIssue('name', `Circuit name must be at most ${CIRCUIT_MAX_NAME_LENGTH} characters.`));
  }

  const populations = Array.isArray(config.populations) ? config.populations : null;
  if (!populations) {
    issues.push(validationIssue('populations', 'Populations must be a list.'));
  } else {
    if (populations.length < CIRCUIT_MIN_POPULATIONS || populations.length > CIRCUIT_MAX_POPULATIONS) {
      issues.push(
        validationIssue(
          'populations',
          `A circuit needs between ${CIRCUIT_MIN_POPULATIONS} and ${CIRCUIT_MAX_POPULATIONS} populations.`,
        ),
      );
    }
    const seenIds = new Set<string>();
    const seenNames = new Map<string, string>();
    populations.forEach((raw, index) => {
      const prefix = `populations.${index}`;
      if (!isObject(raw)) {
        issues.push(validationIssue(prefix, `Population ${index + 1} must be an object.`));
        return;
      }
      const population = raw as unknown as CircuitPopulation;
      if (typeof population.id !== 'string' || !CIRCUIT_ID_PATTERN.test(population.id)) {
        issues.push(
          validationIssue(
            `${prefix}.id`,
            `Population ${index + 1} ID must start with a lowercase letter and use only lowercase letters, digits, or hyphens (at most 32 characters).`,
          ),
        );
      } else if (seenIds.has(population.id)) {
        issues.push(validationIssue(`${prefix}.id`, `Population ID "${population.id}" is duplicated.`));
      } else {
        seenIds.add(population.id);
      }
      if (typeof population.name !== 'string' || population.name.trim().length === 0) {
        issues.push(validationIssue(`${prefix}.name`, `Population ${index + 1} needs a display name.`));
      } else if (population.name.length > CIRCUIT_MAX_NODE_NAME_LENGTH) {
        issues.push(
          validationIssue(
            `${prefix}.name`,
            `Population ${index + 1} name must be at most ${CIRCUIT_MAX_NODE_NAME_LENGTH} characters.`,
          ),
        );
      } else {
        const key = population.name.trim().toLowerCase();
        if (seenNames.has(key)) {
          issues.push(
            validationIssue(
              `${prefix}.name`,
              `Population name "${population.name.trim()}" is already used by "${seenNames.get(key)}". Use distinct display names so results are unambiguous.`,
            ),
          );
        } else {
          seenNames.set(key, population.id);
        }
      }
      if (!isPopulationType(population.type)) {
        issues.push(
          validationIssue(
            `${prefix}.type`,
            `Population ${index + 1} type is not supported. Allowed types: ${CIRCUIT_POPULATION_TYPES.map((item) => item.type).join(', ')}.`,
          ),
        );
      }
      if (!isFiniteNumber(population.timeConstantMs)) {
        issues.push(validationIssue(`${prefix}.timeConstantMs`, `Population ${index + 1} time constant must be a finite number.`));
      } else if (
        population.timeConstantMs < CIRCUIT_MIN_TIME_CONSTANT_MS ||
        population.timeConstantMs > CIRCUIT_MAX_TIME_CONSTANT_MS
      ) {
        issues.push(
          validationIssue(
            `${prefix}.timeConstantMs`,
            `Population ${index + 1} time constant must lie between ${CIRCUIT_MIN_TIME_CONSTANT_MS} and ${CIRCUIT_MAX_TIME_CONSTANT_MS} ms.`,
          ),
        );
      }
      if (!isFiniteNumber(population.externalInput)) {
        issues.push(validationIssue(`${prefix}.externalInput`, `Population ${index + 1} external input must be a finite number.`));
      } else if (population.externalInput < CIRCUIT_MIN_INPUT || population.externalInput > CIRCUIT_MAX_INPUT) {
        issues.push(
          validationIssue(
            `${prefix}.externalInput`,
            `Population ${index + 1} external input must lie between ${CIRCUIT_MIN_INPUT} and ${CIRCUIT_MAX_INPUT} a.u.`,
          ),
        );
      }
      if (!isFiniteNumber(population.initialActivity)) {
        issues.push(validationIssue(`${prefix}.initialActivity`, `Population ${index + 1} initial activity must be a finite number.`));
      } else if (
        population.initialActivity < CIRCUIT_MIN_INITIAL_ACTIVITY ||
        population.initialActivity > CIRCUIT_MAX_INITIAL_ACTIVITY
      ) {
        issues.push(
          validationIssue(
            `${prefix}.initialActivity`,
            `Population ${index + 1} initial activity must lie between ${CIRCUIT_MIN_INITIAL_ACTIVITY} and ${CIRCUIT_MAX_INITIAL_ACTIVITY} a.u.`,
          ),
        );
      }
    });
  }

  const connections = Array.isArray(config.connections) ? config.connections : null;
  if (!connections) {
    issues.push(validationIssue('connections', 'Connections must be a list.'));
  } else {
    if (connections.length > CIRCUIT_MAX_CONNECTIONS) {
      issues.push(
        validationIssue('connections', `A circuit can contain at most ${CIRCUIT_MAX_CONNECTIONS} connections.`),
      );
    }
    const nodeIds = new Set(
      (populations ?? [])
        .filter((population): population is CircuitPopulation => isObject(population) && typeof population.id === 'string')
        .map((population) => population.id),
    );
    const seenEdgeIds = new Set<string>();
    const seenPairs = new Set<string>();
    connections.forEach((raw, index) => {
      const prefix = `connections.${index}`;
      if (!isObject(raw)) {
        issues.push(validationIssue(prefix, `Connection ${index + 1} must be an object.`));
        return;
      }
      const connection = raw as unknown as CircuitConnection;
      if (typeof connection.id !== 'string' || !CIRCUIT_ID_PATTERN.test(connection.id)) {
        issues.push(
          validationIssue(
            `${prefix}.id`,
            `Connection ${index + 1} ID must start with a lowercase letter and use only lowercase letters, digits, or hyphens (at most 32 characters).`,
          ),
        );
      } else if (seenEdgeIds.has(connection.id)) {
        issues.push(validationIssue(`${prefix}.id`, `Connection ID "${connection.id}" is duplicated.`));
      } else {
        seenEdgeIds.add(connection.id);
      }
      if (typeof connection.from !== 'string' || typeof connection.to !== 'string') {
        issues.push(validationIssue(`${prefix}.from`, `Connection ${index + 1} needs presynaptic and postsynaptic population IDs.`));
      } else {
        if (!nodeIds.has(connection.from)) {
          issues.push(
            validationIssue(
              `${prefix}.from`,
              `Connection ${index + 1} starts at unknown population "${connection.from}" (dangling connection).`,
            ),
          );
        }
        if (!nodeIds.has(connection.to)) {
          issues.push(
            validationIssue(
              `${prefix}.to`,
              `Connection ${index + 1} ends at unknown population "${connection.to}" (dangling connection).`,
            ),
          );
        }
        if (connection.from === connection.to) {
          issues.push(validationIssue(`${prefix}.to`, `Connection ${index + 1} connects a population to itself; self-connections are not supported.`));
        }
        const pairKey = `${connection.from}->${connection.to}`;
        if (connection.from !== connection.to) {
          if (seenPairs.has(pairKey)) {
            issues.push(
              validationIssue(
                `${prefix}.from`,
                `A connection from "${connection.from}" to "${connection.to}" already exists. Edit that connection instead of adding a duplicate.`,
              ),
            );
          } else {
            seenPairs.add(pairKey);
          }
        }
      }
      if (connection.sign !== 'excitatory' && connection.sign !== 'inhibitory') {
        issues.push(validationIssue(`${prefix}.sign`, `Connection ${index + 1} sign must be "excitatory" or "inhibitory".`));
      }
      if (!isFiniteNumber(connection.weight)) {
        issues.push(validationIssue(`${prefix}.weight`, `Connection ${index + 1} weight must be a finite number.`));
      } else if (connection.weight < CIRCUIT_MIN_WEIGHT || connection.weight > CIRCUIT_MAX_WEIGHT) {
        issues.push(
          validationIssue(
            `${prefix}.weight`,
            `Connection ${index + 1} weight magnitude must lie between ${CIRCUIT_MIN_WEIGHT} and ${CIRCUIT_MAX_WEIGHT}.`,
          ),
        );
      }
    });
  }

  return validationResult(issues);
}

export function validateCircuitSettings(settings: SimulationSettings): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (!isObject(settings)) {
    return validationResult([validationIssue('settings', 'Simulation settings must be an object.')]);
  }
  if (settings.unit !== 'ms') {
    issues.push(validationIssue('unit', 'Circuit settings use milliseconds (unit must be "ms").'));
  }
  if (!isFiniteNumber(settings.dt)) {
    issues.push(validationIssue('dt', 'Timestep must be a finite number.'));
  } else if (settings.dt < CIRCUIT_MIN_DT_MS || settings.dt > CIRCUIT_MAX_DT_MS) {
    issues.push(
      validationIssue('dt', `Timestep must lie between ${CIRCUIT_MIN_DT_MS} and ${CIRCUIT_MAX_DT_MS} ms.`),
    );
  } else if (!(CIRCUIT_ALLOWED_DT_MS as readonly number[]).includes(settings.dt)) {
    issues.push(
      validationIssue('dt', `Timestep must be one of ${CIRCUIT_ALLOWED_DT_MS.join(', ')} ms.`),
    );
  }
  if (!isFiniteNumber(settings.duration)) {
    issues.push(validationIssue('duration', 'Duration must be a finite number.'));
  } else if (settings.duration < CIRCUIT_MIN_DURATION_MS || settings.duration > CIRCUIT_MAX_DURATION_MS) {
    issues.push(
      validationIssue('duration', `Duration must lie between ${CIRCUIT_MIN_DURATION_MS} and ${CIRCUIT_MAX_DURATION_MS} ms.`),
    );
  } else if (!(CIRCUIT_ALLOWED_DURATIONS_MS as readonly number[]).includes(settings.duration)) {
    issues.push(
      validationIssue('duration', `Duration must be one of ${CIRCUIT_ALLOWED_DURATIONS_MS.join(', ')} ms.`),
    );
  }
  if (isFiniteNumber(settings.dt) && isFiniteNumber(settings.duration) && settings.dt > 0 && settings.duration > 0) {
    const steps = settings.duration / settings.dt;
    const rounded = Math.round(steps);
    if (Math.abs(steps - rounded) > 1e-9) {
      issues.push(validationIssue('duration', 'Duration must be an integer number of timesteps.'));
    } else if (rounded > CIRCUIT_MAX_STEPS) {
      issues.push(validationIssue('dt', `Duration / dt must not exceed ${CIRCUIT_MAX_STEPS} steps.`));
    }
  }
  return validationResult(issues);
}

/** Full validation of a circuit and its execution settings. Never executes the engine. */
export function validateCircuitConfiguration(
  config: CircuitConfig,
  settings: SimulationSettings = DEFAULT_CIRCUIT_SETTINGS,
): ValidationResult {
  return mergeValidationResults(validateCircuitConfig(config), validateCircuitSettings(settings));
}

/* --------------------------------------------------------------- simulation */

export interface CircuitEffectiveConnection extends CircuitConnection {
  /** Signed effective weight (+w excitatory, −w inhibitory). */
  readonly signedWeight: number;
}

export interface CircuitResultData {
  readonly timesMs: readonly number[];
  /** Activity series for every population, keyed by population ID. */
  readonly activities: Readonly<Record<string, readonly number[]>>;
  readonly finalActivities: Readonly<Record<string, number>>;
  readonly weights: readonly CircuitEffectiveConnection[];
  readonly inputs: Readonly<Record<string, number>>;
  readonly initialActivities: Readonly<Record<string, number>>;
  readonly config: CircuitConfig;
  readonly dtMs: number;
  readonly durationMs: number;
  readonly stepCount: number;
  readonly randomness: 'none';
}

export interface CircuitSimulationResult {
  readonly modelId: typeof CIRCUIT_MODEL_ID;
  readonly modelVersion: typeof CIRCUIT_MODEL_VERSION;
  readonly seed: 0;
  readonly settings: SimulationSettings;
  readonly completed: true;
  readonly data: CircuitResultData;
}

export interface CircuitRunSummary {
  readonly nodeIds: readonly string[];
  readonly nodeNames: readonly string[];
  readonly finalActivities: readonly number[];
  readonly meanActivities: readonly number[];
  readonly peakActivities: readonly number[];
  readonly nodeCount: number;
  readonly edgeCount: number;
  readonly dtMs: number;
  readonly durationMs: number;
  readonly stepCount: number;
  readonly randomness: 'none';
}

function assertValid(config: CircuitConfig, settings: SimulationSettings): void {
  const validation = validateCircuitConfiguration(config, settings);
  if (!validation.valid) {
    const reasons = validation.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(' ');
    throw new Error(`Invalid circuit configuration. ${reasons}`);
  }
}

/** One explicit Euler update. Pure function; never mutates its inputs. */
export function eulerCircuitStep(
  activities: Readonly<Record<string, number>>,
  populations: readonly CircuitPopulation[],
  connections: readonly CircuitEffectiveConnection[],
  dtMs: number,
): Record<string, number> {
  const next: Record<string, number> = {};
  for (const population of populations) {
    let net = population.externalInput;
    for (const connection of connections) {
      if (connection.to === population.id) {
        net += connection.signedWeight * (activities[connection.from] as number);
      }
    }
    const drive = net > 0 ? net : 0;
    const current = activities[population.id] as number;
    const updated = current + (dtMs / population.timeConstantMs) * (drive - current);
    next[population.id] = Math.max(0, updated);
  }
  return next;
}

/** Run the configured rate network. Pure for a fixed configuration and settings. */
export function runCircuitSimulation(
  config: CircuitConfig,
  settings: SimulationSettings = DEFAULT_CIRCUIT_SETTINGS,
): CircuitSimulationResult {
  const snapshot = cloneCircuitConfig(config);
  const settingsSnapshot: SimulationSettings = {
    dt: settings.dt,
    duration: settings.duration,
    unit: settings.unit,
  };
  assertValid(snapshot, settingsSnapshot);

  const effectiveConnections: CircuitEffectiveConnection[] = snapshot.connections.map((connection) => ({
    ...connection,
    signedWeight: signedConnectionWeight(connection),
  }));
  const inputs: Record<string, number> = {};
  const initialActivities: Record<string, number> = {};
  const series: Record<string, number[]> = {};
  for (const population of snapshot.populations) {
    inputs[population.id] = population.externalInput;
    initialActivities[population.id] = population.initialActivity;
    series[population.id] = [population.initialActivity];
  }
  const stepCount = circuitSteps(settingsSnapshot);
  const dtMs = settingsSnapshot.dt;
  const timesMs: number[] = [0];
  let activities: Record<string, number> = { ...initialActivities };
  for (let step = 1; step <= stepCount; step += 1) {
    activities = eulerCircuitStep(activities, snapshot.populations, effectiveConnections, dtMs);
    timesMs.push(step * dtMs);
    for (const population of snapshot.populations) {
      (series[population.id] as number[]).push(activities[population.id] as number);
    }
  }

  const finalActivities: Record<string, number> = {};
  for (const population of snapshot.populations) {
    finalActivities[population.id] = activities[population.id] as number;
  }

  return {
    modelId: CIRCUIT_MODEL_ID,
    modelVersion: CIRCUIT_MODEL_VERSION,
    seed: 0,
    settings: settingsSnapshot,
    completed: true,
    data: {
      timesMs,
      activities: series,
      finalActivities,
      weights: effectiveConnections,
      inputs,
      initialActivities,
      config: snapshot,
      dtMs,
      durationMs: settingsSnapshot.duration,
      stepCount,
      randomness: 'none',
    },
  };
}

/** Compact summary of a completed circuit run (node order matches config order). */
export function summarizeCircuitResult(result: CircuitSimulationResult): CircuitRunSummary {
  const data = result.data;
  const nodeIds: string[] = [];
  const nodeNames: string[] = [];
  const finalActivities: number[] = [];
  const meanActivities: number[] = [];
  const peakActivities: number[] = [];
  for (const population of data.config.populations) {
    nodeIds.push(population.id);
    nodeNames.push(population.name);
    const series = data.activities[population.id] as readonly number[];
    let sum = 0;
    let peak = 0;
    for (const value of series) {
      sum += value;
      if (value > peak) peak = value;
    }
    finalActivities.push(series[series.length - 1] as number);
    meanActivities.push(series.length > 0 ? sum / series.length : 0);
    peakActivities.push(peak);
  }
  return {
    nodeIds,
    nodeNames,
    finalActivities,
    meanActivities,
    peakActivities,
    nodeCount: data.config.populations.length,
    edgeCount: data.config.connections.length,
    dtMs: data.dtMs,
    durationMs: data.durationMs,
    stepCount: data.stepCount,
    randomness: 'none',
  };
}

/* ---------------------------------------------------------- editing helpers */

export interface CircuitEditResult {
  readonly ok: boolean;
  readonly config: CircuitConfig;
  readonly message: string;
  /** Path of the field that caused a rejection, when applicable. */
  readonly field?: string;
}

function nextNodeId(config: CircuitConfig, type: CircuitPopulationType): string {
  const base = type === 'gpi-snr' ? 'gpi-snr' : type;
  const ids = new Set(config.populations.map((population) => population.id));
  if (!ids.has(base)) return base;
  let counter = 2;
  while (ids.has(`${base}-${counter}`)) counter += 1;
  return `${base}-${counter}`;
}

function nextEdgeId(config: CircuitConfig, from: string, to: string): string {
  const base = `${from}-to-${to}`.slice(0, 32).replace(/-+$/, '');
  const ids = new Set(config.connections.map((connection) => connection.id));
  if (!ids.has(base)) return base;
  let counter = 2;
  while (ids.has(`${base}-${counter}`)) counter += 1;
  return `${base}-${counter}`;
}

function nextName(config: CircuitConfig, type: CircuitPopulationType): string {
  const spec = CIRCUIT_POPULATION_TYPE_BY_ID[type];
  const names = new Set(config.populations.map((population) => population.name.trim().toLowerCase()));
  if (!names.has(spec.label.toLowerCase())) return spec.label;
  let counter = 2;
  while (names.has(`${spec.label} ${counter}`.toLowerCase())) counter += 1;
  return `${spec.label} ${counter}`;
}

/** Append a supported population node with validated defaults. */
export function addCircuitPopulation(
  config: CircuitConfig,
  type: CircuitPopulationType = 'cortex',
): CircuitEditResult {
  if (!isPopulationType(type)) {
    return { ok: false, config, message: `Population type "${String(type)}" is not supported.`, field: 'type' };
  }
  if (config.populations.length >= CIRCUIT_MAX_POPULATIONS) {
    return {
      ok: false,
      config,
      message: `A circuit can contain at most ${CIRCUIT_MAX_POPULATIONS} populations. Remove one before adding another.`,
      field: 'populations',
    };
  }
  const spec = CIRCUIT_POPULATION_TYPE_BY_ID[type];
  const id = nextNodeId(config, type);
  const candidate: CircuitPopulation = {
    id,
    name: nextName(config, type),
    type,
    timeConstantMs: spec.defaultTimeConstantMs,
    externalInput: 0,
    initialActivity: 0,
  };
  const next: CircuitConfig = { ...cloneCircuitConfig(config), populations: [...config.populations.map((p) => ({ ...p })), candidate] };
  const validation = validateCircuitConfig(next);
  if (!validation.valid) {
    return {
      ok: false,
      config,
      message: validation.issues.find((issue) => issue.severity === 'error')?.message ?? 'Could not add population.',
      field: 'populations',
    };
  }
  return { ok: true, config: next, message: `Added population "${candidate.name}" (${type}).` };
}

/** Remove a population and every connection attached to it. Respects the minimum population count. */
export function removeCircuitPopulation(config: CircuitConfig, populationId: string): CircuitEditResult {
  const target = config.populations.find((population) => population.id === populationId);
  if (!target) {
    return { ok: false, config, message: `Population "${populationId}" does not exist.`, field: 'populationId' };
  }
  if (config.populations.length <= CIRCUIT_MIN_POPULATIONS) {
    return {
      ok: false,
      config,
      message: `A circuit needs at least ${CIRCUIT_MIN_POPULATIONS} populations. Add another before removing this one.`,
      field: 'populations',
    };
  }
  const next: CircuitConfig = {
    ...cloneCircuitConfig(config),
    populations: config.populations.filter((population) => population.id !== populationId).map((population) => ({ ...population })),
    connections: config.connections
      .filter((connection) => connection.from !== populationId && connection.to !== populationId)
      .map((connection) => ({ ...connection })),
  };
  const removedEdges = config.connections.length - next.connections.length;
  return {
    ok: true,
    config: next,
    message: `Removed population "${target.name}"${removedEdges > 0 ? ` and ${removedEdges} attached connection${removedEdges === 1 ? '' : 's'}` : ''}.`,
  };
}

export type CircuitPopulationPatch = Partial<
  Pick<CircuitPopulation, 'name' | 'type' | 'timeConstantMs' | 'externalInput' | 'initialActivity'>
>;

/** Edit one population's parameters. Rejects any edit that would make the circuit invalid. */
export function updateCircuitPopulation(
  config: CircuitConfig,
  populationId: string,
  patch: CircuitPopulationPatch,
): CircuitEditResult {
  if (!config.populations.some((population) => population.id === populationId)) {
    return { ok: false, config, message: `Population "${populationId}" does not exist.`, field: 'populationId' };
  }
  const next: CircuitConfig = {
    ...cloneCircuitConfig(config),
    populations: config.populations.map((population) =>
      population.id === populationId ? { ...population, ...patch } : { ...population },
    ),
  };
  const validation = validateCircuitConfig(next);
  if (!validation.valid) {
    const first = validation.issues.find((issue) => issue.severity === 'error');
    return {
      ok: false,
      config,
      message: first?.message ?? 'That change is not allowed.',
      field: first?.path,
    };
  }
  return { ok: true, config: next, message: 'Population updated.' };
}

/** Add a directed connection between two existing populations. */
export function addCircuitConnection(
  config: CircuitConfig,
  from: string,
  to: string,
  sign: CircuitConnectionSign = 'excitatory',
  weight = 0.5,
): CircuitEditResult {
  if (config.connections.length >= CIRCUIT_MAX_CONNECTIONS) {
    return {
      ok: false,
      config,
      message: `A circuit can contain at most ${CIRCUIT_MAX_CONNECTIONS} connections. Remove one before adding another.`,
      field: 'connections',
    };
  }
  if (!config.populations.some((population) => population.id === from) || !config.populations.some((population) => population.id === to)) {
    return { ok: false, config, message: 'Choose two existing populations for the connection.', field: 'connections' };
  }
  const id = nextEdgeId(config, from, to);
  const candidate: CircuitConnection = { id, from, to, sign, weight };
  const next: CircuitConfig = {
    ...cloneCircuitConfig(config),
    connections: [...config.connections.map((connection) => ({ ...connection })), candidate],
  };
  const validation = validateCircuitConfig(next);
  if (!validation.valid) {
    const first = validation.issues.find((issue) => issue.severity === 'error');
    return {
      ok: false,
      config,
      message: first?.message ?? 'Could not add connection.',
      field: first?.path,
    };
  }
  return { ok: true, config: next, message: `Added connection "${id}".` };
}

/** Remove one connection. */
export function removeCircuitConnection(config: CircuitConfig, connectionId: string): CircuitEditResult {
  const target = config.connections.find((connection) => connection.id === connectionId);
  if (!target) {
    return { ok: false, config, message: `Connection "${connectionId}" does not exist.`, field: 'connectionId' };
  }
  const next: CircuitConfig = {
    ...cloneCircuitConfig(config),
    connections: config.connections.filter((connection) => connection.id !== connectionId).map((connection) => ({ ...connection })),
  };
  return { ok: true, config: next, message: `Removed connection from "${target.from}" to "${target.to}".` };
}

export type CircuitConnectionPatch = Partial<Pick<CircuitConnection, 'sign' | 'weight'>>;

/** Edit a connection's sign and/or weight magnitude. Rejects out-of-range values. */
export function updateCircuitConnection(
  config: CircuitConfig,
  connectionId: string,
  patch: CircuitConnectionPatch,
): CircuitEditResult {
  if (!config.connections.some((connection) => connection.id === connectionId)) {
    return { ok: false, config, message: `Connection "${connectionId}" does not exist.`, field: 'connectionId' };
  }
  const next: CircuitConfig = {
    ...cloneCircuitConfig(config),
    connections: config.connections.map((connection) =>
      connection.id === connectionId ? { ...connection, ...patch } : { ...connection },
    ),
  };
  const validation = validateCircuitConfig(next);
  if (!validation.valid) {
    const first = validation.issues.find((issue) => issue.severity === 'error');
    return {
      ok: false,
      config,
      message: first?.message ?? 'That connection change is not allowed.',
      field: first?.path,
    };
  }
  return { ok: true, config: next, message: 'Connection updated.' };
}

/** Rename the circuit. */
export function renameCircuit(config: CircuitConfig, name: string): CircuitEditResult {
  const next: CircuitConfig = { ...cloneCircuitConfig(config), name };
  const validation = validateCircuitConfig(next);
  if (!validation.valid) {
    const first = validation.issues.find((issue) => issue.severity === 'error');
    return { ok: false, config, message: first?.message ?? 'Invalid circuit name.', field: first?.path };
  }
  return { ok: true, config: next, message: 'Circuit renamed.' };
}

/* ------------------------------------------------------------ undo / redo */

export interface CircuitHistoryState {
  readonly past: readonly CircuitConfig[];
  readonly present: CircuitConfig;
  readonly future: readonly CircuitConfig[];
}

function configsEqual(a: CircuitConfig, b: CircuitConfig): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export const CIRCUIT_HISTORY_LIMIT = 50;

export function createCircuitHistory(initial: CircuitConfig): CircuitHistoryState {
  return { past: [], present: cloneCircuitConfig(initial), future: [] };
}

export function pushCircuitHistory(state: CircuitHistoryState, next: CircuitConfig): CircuitHistoryState {
  if (configsEqual(state.present, next)) return state;
  const past = [...state.past, state.present].slice(-CIRCUIT_HISTORY_LIMIT);
  return { past, present: cloneCircuitConfig(next), future: [] };
}

export function undoCircuitHistory(state: CircuitHistoryState): CircuitHistoryState {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1] as CircuitConfig;
  return {
    past: state.past.slice(0, -1),
    present: cloneCircuitConfig(previous),
    future: [state.present, ...state.future].slice(0, CIRCUIT_HISTORY_LIMIT),
  };
}

export function redoCircuitHistory(state: CircuitHistoryState): CircuitHistoryState {
  if (state.future.length === 0) return state;
  const next = state.future[0] as CircuitConfig;
  return {
    past: [...state.past, state.present].slice(-CIRCUIT_HISTORY_LIMIT),
    present: cloneCircuitConfig(next),
    future: state.future.slice(1),
  };
}

/** Replace the present without adding an undo entry (used by reset/load). */
export function resetCircuitHistory(initial: CircuitConfig): CircuitHistoryState {
  return createCircuitHistory(initial);
}
