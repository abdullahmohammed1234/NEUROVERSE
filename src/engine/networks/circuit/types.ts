/**
 * NEUROPATH Circuit Builder — constrained, deterministic rate-network engine.
 *
 * A user-editable generalisation of the reduced basal ganglia rate circuit.
 * Every population obeys
 *
 *     τ_i dr_i/dt = −r_i + φ( Σ_j w_ij r_j + I_i ),    φ(x) = max(0, x)
 *
 * with normalised activities r_i ≥ 0, time constants τ_i in ms, signed
 * effective weights w_ij (from population j to population i), and external
 * inputs I_i. Explicit Euler integration uses
 *
 *     r_i ← r_i + (Δt / τ_i) · ( φ(net_i) − r_i )
 *
 * from the configured initial activities. The model is fully deterministic:
 * no random numbers are drawn and the seed field is 0.
 *
 * The circuit is a simplified educational rate model. Population types,
 * weight limits, time constants, and presets are illustrative choices, not
 * fitted physiological values. It is not a clinical or predictive tool.
 */
import type {
  SimulationSettings,
} from '../../core/simulation';

export const CIRCUIT_MODEL_ID = 'neuropath-circuit-builder';
export const CIRCUIT_MODEL_VERSION = '1.0.0';
export const CIRCUIT_MODEL_NAME = 'Editable rate-network circuit';
export const CIRCUIT_CONFIG_SCHEMA_VERSION = 1;

export const CIRCUIT_MIN_POPULATIONS = 2;
export const CIRCUIT_MAX_POPULATIONS = 10;
export const CIRCUIT_MAX_CONNECTIONS = 24;
export const CIRCUIT_MIN_WEIGHT = 0.05;
export const CIRCUIT_MAX_WEIGHT = 2;
export const CIRCUIT_MIN_TIME_CONSTANT_MS = 5;
export const CIRCUIT_MAX_TIME_CONSTANT_MS = 50;
export const CIRCUIT_MIN_INPUT = 0;
export const CIRCUIT_MAX_INPUT = 2;
export const CIRCUIT_MIN_INITIAL_ACTIVITY = 0;
export const CIRCUIT_MAX_INITIAL_ACTIVITY = 2;
export const CIRCUIT_MIN_DT_MS = 0.25;
export const CIRCUIT_MAX_DT_MS = 2;
export const CIRCUIT_MIN_DURATION_MS = 100;
export const CIRCUIT_MAX_DURATION_MS = 2000;
export const CIRCUIT_MAX_STEPS = 20000;
export const CIRCUIT_MAX_NAME_LENGTH = 80;
export const CIRCUIT_MAX_NODE_NAME_LENGTH = 40;
export const CIRCUIT_ALLOWED_DT_MS = [0.25, 0.5, 1, 2] as const;
export const CIRCUIT_ALLOWED_DURATIONS_MS = [100, 200, 250, 400, 500, 1000, 1500, 2000] as const;

export const CIRCUIT_ID_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;

export type CircuitPopulationType =
  | 'cortex'
  | 'striatum'
  | 'gpe'
  | 'stn'
  | 'gpi-snr'
  | 'thalamus';

export type CircuitConnectionSign = 'excitatory' | 'inhibitory';

export interface CircuitPopulationTypeSpec {
  readonly type: CircuitPopulationType;
  readonly label: string;
  readonly shortName: string;
  readonly nucleus: string;
  readonly description: string;
  readonly defaultTimeConstantMs: number;
}

/** Supported population types. These are coarse educational categories. */
export const CIRCUIT_POPULATION_TYPES: readonly CircuitPopulationTypeSpec[] = [
  {
    type: 'cortex',
    label: 'Cortex',
    shortName: 'CTX',
    nucleus: 'Cerebral cortex (cortical stage)',
    description: 'Excitatory cortical population. Usually carries the external drive and projects to striatum, STN, and thalamus.',
    defaultTimeConstantMs: 10,
  },
  {
    type: 'striatum',
    label: 'Striatum',
    shortName: 'STR',
    nucleus: 'Striatum (lumped population)',
    description: 'Inhibitory GABAergic population. Can represent direct-like or indirect-like striatal populations in separate nodes.',
    defaultTimeConstantMs: 15,
  },
  {
    type: 'gpe',
    label: 'GPe',
    shortName: 'GPe',
    nucleus: 'Globus pallidus, external segment',
    description: 'Inhibitory population that participates in the indirect-pathway loop with the STN and striatum.',
    defaultTimeConstantMs: 20,
  },
  {
    type: 'stn',
    label: 'STN',
    shortName: 'STN',
    nucleus: 'Subthalamic nucleus',
    description: 'Excitatory population that receives cortical and GPe input and projects to GPe and output nuclei.',
    defaultTimeConstantMs: 10,
  },
  {
    type: 'gpi-snr',
    label: 'GPi / SNr',
    shortName: 'GPi',
    nucleus: 'Globus pallidus, internal segment / substantia nigra pars reticulata',
    description: 'Inhibitory output population. Usually inhibits the thalamus.',
    defaultTimeConstantMs: 15,
  },
  {
    type: 'thalamus',
    label: 'Thalamus',
    shortName: 'THL',
    nucleus: 'Thalamus (lumped population)',
    description: 'Excitatory population that relays and feeds back to cortex.',
    defaultTimeConstantMs: 10,
  },
];

export const CIRCUIT_POPULATION_TYPE_BY_ID: Readonly<Record<CircuitPopulationType, CircuitPopulationTypeSpec>> =
  Object.fromEntries(CIRCUIT_POPULATION_TYPES.map((spec) => [spec.type, spec])) as Record<
    CircuitPopulationType,
    CircuitPopulationTypeSpec
  >;

export interface CircuitPopulation {
  readonly id: string;
  readonly name: string;
  readonly type: CircuitPopulationType;
  /** Membrane time constant τ_i, ms (5–50). */
  readonly timeConstantMs: number;
  /** Constant external input I_i, a.u. (0–2). */
  readonly externalInput: number;
  /** Initial activity r_i(0), a.u. (0–2). */
  readonly initialActivity: number;
}

export interface CircuitConnection {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly sign: CircuitConnectionSign;
  /** Positive weight magnitude (0.05–2). The signed weight is ±weight. */
  readonly weight: number;
}

export interface CircuitConfig {
  readonly schemaVersion: 1;
  readonly name: string;
  readonly populations: readonly CircuitPopulation[];
  readonly connections: readonly CircuitConnection[];
}

export const DEFAULT_CIRCUIT_SETTINGS: SimulationSettings = {
  dt: 1,
  duration: 1000,
  unit: 'ms',
};

export const CIRCUIT_METHOD_NOTE =
  'Explicit Euler integration of τ_i dr_i/dt = −r_i + max(0, Σ_j w_ij r_j + I_i). Signed weights are positive for excitatory and negative for inhibitory connections. All values are in normalised arbitrary units (a.u.) except time constants and time (ms).';

export const CIRCUIT_LIMITATIONS: readonly string[] = [
  'An editable reduced firing-rate circuit. Each node is one lumped population with a single normalised activity variable; the model cannot show spiking, synchrony, oscillations, or plasticity.',
  'Population types are coarse educational categories, not detailed anatomical reconstructions. Multiple nodes may share a type (for example direct-like and indirect-like striatal nodes).',
  'Time constants, external inputs, connection weights, and initial activities are illustrative choices within the editor bounds, not fitted physiological measurements.',
  'The engine supports arbitrary signed connections among the configured nodes, including recurrent and feedback loops. Results describe only this rate model on the configured graph.',
  'Euler integration is first-order in time and accuracy depends on the timestep. Activities are clamped at zero after each step.',
  'The model has no clinical or predictive validity and must not be used for diagnosis, prognosis, treatment, or biological inference.',
];

export const CIRCUIT_REFERENCES: readonly string[] = [
  'albin-1989',
  'delong-1990',
  'gerfen-surmeier-2011',
  'kandel-2021',
  'purves-neuroscience',
];
