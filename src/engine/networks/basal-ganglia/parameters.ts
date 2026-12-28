import type {
  SimulationParameterSpec,
  SimulationParameters,
  SimulationSettings,
} from '../../core/simulation';
import {
  mergeValidationResults,
  validationIssue,
  validationResult,
  type ValidationIssue,
  type ValidationResult,
} from '../../core/validation';

/**
 * NEUROPATH — Reduced basal ganglia rate network.
 *
 * Seven lumped populations obey the normalised firing-rate equation
 *
 *     τ_i dr_i/dt = −r_i + φ( Σ_j w_ij r_j + I_i ),     φ(x) = max(0, x)
 *
 * with normalised activities r_i ≥ 0, time constants τ_i in ms, signed
 * effective weights w_ij (from population j to population i), and external
 * inputs I_i. The sum runs over the excitatory and inhibitory connections
 * listed in BASAL_GANGLIA_CONNECTIONS.
 *
 * Effective weights that depend on experimental parameters:
 *     w(cortex → direct)   = +0.7 · directPathwayGain   · d
 *     w(cortex → indirect) = +0.7 · indirectPathwayGain · (1.5 − 0.5·d)
 *     w(cortex → STN)      = +0.6 · subthalamicDrive
 * where d = dopamineModulation (0–1.5). All other weights are fixed.
 *
 * External inputs:
 *     I(cortex)   = corticalInput u
 *     I(thalamus) = 1.0
 *     I(output)   = 0.3   (tonic GPi/SNr drive)
 *     I(GPe)      = 0.3   (background excitation)
 *     I(STN)      = 0.2 · subthalamicDrive
 *     I(direct) = I(indirect) = 0
 *
 * This is a reduced educational rate model. It is not a model of Parkinson's
 * disease, does not reproduce any patient's physiology, and has no clinical or
 * predictive validity. See docs/science/basal-ganglia-rate-model.md.
 */

export const BASAL_GANGLIA_MODEL_ID = 'neuropath-basal-ganglia';
export const BASAL_GANGLIA_MODEL_VERSION = '1.0.0';
export const BASAL_GANGLIA_MODEL_NAME = 'Reduced basal ganglia rate network';
export const BASAL_GANGLIA_EXPERIMENT_ID = 'neuropath-n01-basal-ganglia';

export const BASAL_GANGLIA_MIN_CORTICAL_INPUT = 0;
export const BASAL_GANGLIA_MAX_CORTICAL_INPUT = 2;
export const BASAL_GANGLIA_MIN_PATHWAY_GAIN = 0;
export const BASAL_GANGLIA_MAX_PATHWAY_GAIN = 2;
export const BASAL_GANGLIA_MIN_DOPAMINE = 0;
export const BASAL_GANGLIA_MAX_DOPAMINE = 1.5;
export const BASAL_GANGLIA_MIN_DT_MS = 0.25;
export const BASAL_GANGLIA_MAX_DT_MS = 2;
export const BASAL_GANGLIA_MIN_DURATION_MS = 100;
export const BASAL_GANGLIA_MAX_DURATION_MS = 5000;
export const BASAL_GANGLIA_MAX_STEPS = 20000;

/** D2-like factor at d = 0 and d = 1.5: 1.5 − 0.5·d. */
export const BASAL_GANGLIA_D2_INTERCEPT = 1.5;
export const BASAL_GANGLIA_D2_SLOPE = 0.5;

/* ------------------------------------------------------------- populations */

export type BasalGangliaPopulationId =
  | 'cortex'
  | 'direct'
  | 'indirect'
  | 'gpe'
  | 'stn'
  | 'output'
  | 'thalamus';

/** Display and integration order used by arrays, plots, and summaries. */
export const BASAL_GANGLIA_POPULATION_IDS: readonly BasalGangliaPopulationId[] = [
  'cortex',
  'direct',
  'indirect',
  'gpe',
  'stn',
  'output',
  'thalamus',
];

export interface BasalGangliaPopulation {
  readonly id: BasalGangliaPopulationId;
  /** Full display name, for example "GPi / SNr". */
  readonly name: string;
  /** Compact label used in circuit diagrams and legends. */
  readonly shortName: string;
  /** Anatomical structure or cell group represented by the lumped population. */
  readonly nucleus: string;
  /** Membrane time constant τ_i, ms. */
  readonly timeConstantMs: number;
  /** Educational summary of the population's role in the circuit. */
  readonly role: string;
  /** External input and its model value. */
  readonly externalInput: string;
}

export const BASAL_GANGLIA_POPULATIONS: readonly BasalGangliaPopulation[] = [
  {
    id: 'cortex',
    name: 'Cortex',
    shortName: 'CTX',
    nucleus: 'Cerebral cortex (cortical input stage)',
    timeConstantMs: 10,
    role: 'Excitatory stage driven by the cortical input u and by thalamic feedback. It projects to the direct and indirect striatum and to the STN (hyperdirect pathway).',
    externalInput: 'u (cortical input, default 1.0)',
  },
  {
    id: 'direct',
    name: 'Direct striatum',
    shortName: 'D1',
    nucleus: 'Striatum · direct-pathway spiny projection neurons',
    timeConstantMs: 15,
    role: 'Inhibitory GABAergic projection to GPi/SNr. In this model its cortical drive is scaled by direct-pathway gain and by the D1-like dopamine factor d.',
    externalInput: 'None (driven by cortex)',
  },
  {
    id: 'indirect',
    name: 'Indirect striatum',
    shortName: 'D2',
    nucleus: 'Striatum · indirect-pathway spiny projection neurons',
    timeConstantMs: 15,
    role: 'Inhibitory GABAergic projection to GPe, and a target of GPe feedback. In this model its cortical drive is scaled by indirect-pathway gain and by the D2-like dopamine factor 1.5 − 0.5·d.',
    externalInput: 'None (driven by cortex)',
  },
  {
    id: 'gpe',
    name: 'GPe',
    shortName: 'GPe',
    nucleus: 'Globus pallidus, external segment',
    timeConstantMs: 20,
    role: 'Inhibitory feedback to the indirect striatum and to the STN; excited by the STN.',
    externalInput: 'Tonic background 0.3',
  },
  {
    id: 'stn',
    name: 'STN',
    shortName: 'STN',
    nucleus: 'Subthalamic nucleus',
    timeConstantMs: 10,
    role: 'Excited by cortex (hyperdirect pathway) and inhibited by GPe. It excites GPe and GPi/SNr.',
    externalInput: 'Tonic 0.2 · subthalamicDrive, plus cortical input scaled by subthalamicDrive',
  },
  {
    id: 'output',
    name: 'GPi / SNr',
    shortName: 'GPi',
    nucleus: 'Globus pallidus, internal segment / substantia nigra pars reticulata',
    timeConstantMs: 15,
    role: 'Output stage of the circuit: inhibited by the direct striatum, excited by the STN, and tonically active. It inhibits the thalamus.',
    externalInput: 'Tonic 0.3',
  },
  {
    id: 'thalamus',
    name: 'Thalamus',
    shortName: 'THL',
    nucleus: 'Motor thalamus (simplified as one population)',
    timeConstantMs: 10,
    role: 'Inhibited by GPi/SNr and tonically excited. It provides excitatory feedback to cortex.',
    externalInput: 'Tonic 1.0',
  },
];

export const BASAL_GANGLIA_POPULATION_BY_ID: Readonly<
  Record<BasalGangliaPopulationId, BasalGangliaPopulation>
> = Object.fromEntries(
  BASAL_GANGLIA_POPULATIONS.map((population) => [population.id, population]),
) as Record<BasalGangliaPopulationId, BasalGangliaPopulation>;

/* ------------------------------------------------------------- connections */

export type BasalGangliaConnectionSign = 'excitatory' | 'inhibitory';
export type BasalGangliaConnectionPathway =
  | 'direct'
  | 'indirect'
  | 'hyperdirect'
  | 'intrinsic'
  | 'thalamocortical';

export interface BasalGangliaConnection {
  readonly id: string;
  /** Presynaptic population j. */
  readonly from: BasalGangliaPopulationId;
  /** Postsynaptic population i. */
  readonly to: BasalGangliaPopulationId;
  readonly sign: BasalGangliaConnectionSign;
  /** Signed effective weight w_ij before pathway gains and dopamine factors. */
  readonly baseWeight: number;
  /** Dominant fast transmitter used by the projection. */
  readonly transmitter: 'glutamate' | 'GABA';
  readonly pathway: BasalGangliaConnectionPathway;
  readonly label: string;
  readonly description: string;
}

/**
 * Explicit circuit topology. Every effective connection in the model appears
 * here once with its sign, base weight, transmitter, and pathway role.
 */
export const BASAL_GANGLIA_CONNECTIONS: readonly BasalGangliaConnection[] = [
  {
    id: 'cortex-to-direct',
    from: 'cortex',
    to: 'direct',
    sign: 'excitatory',
    baseWeight: 0.7,
    transmitter: 'glutamate',
    pathway: 'direct',
    label: 'Cortex → direct striatum',
    description:
      'Excitatory cortical drive to direct-pathway spiny projection neurons. Effective weight +0.7 · directPathwayGain · d.',
  },
  {
    id: 'cortex-to-indirect',
    from: 'cortex',
    to: 'indirect',
    sign: 'excitatory',
    baseWeight: 0.7,
    transmitter: 'glutamate',
    pathway: 'indirect',
    label: 'Cortex → indirect striatum',
    description:
      'Excitatory cortical drive to indirect-pathway spiny projection neurons. Effective weight +0.7 · indirectPathwayGain · (1.5 − 0.5·d).',
  },
  {
    id: 'cortex-to-stn',
    from: 'cortex',
    to: 'stn',
    sign: 'excitatory',
    baseWeight: 0.6,
    transmitter: 'glutamate',
    pathway: 'hyperdirect',
    label: 'Cortex → STN (hyperdirect)',
    description:
      'Direct excitatory cortical projection to the STN. Effective weight +0.6 · subthalamicDrive.',
  },
  {
    id: 'direct-to-output',
    from: 'direct',
    to: 'output',
    sign: 'inhibitory',
    baseWeight: -1.0,
    transmitter: 'GABA',
    pathway: 'direct',
    label: 'Direct striatum → GPi/SNr',
    description:
      'Inhibitory GABAergic projection of direct-pathway neurons to the output nuclei GPi/SNr.',
  },
  {
    id: 'indirect-to-gpe',
    from: 'indirect',
    to: 'gpe',
    sign: 'inhibitory',
    baseWeight: -0.8,
    transmitter: 'GABA',
    pathway: 'indirect',
    label: 'Indirect striatum → GPe',
    description:
      'Inhibitory GABAergic projection of indirect-pathway neurons to the GPe.',
  },
  {
    id: 'gpe-to-indirect',
    from: 'gpe',
    to: 'indirect',
    sign: 'inhibitory',
    baseWeight: -0.4,
    transmitter: 'GABA',
    pathway: 'indirect',
    label: 'GPe → indirect striatum',
    description: 'Inhibitory feedback from the GPe to indirect-pathway striatal neurons.',
  },
  {
    id: 'gpe-to-stn',
    from: 'gpe',
    to: 'stn',
    sign: 'inhibitory',
    baseWeight: -0.5,
    transmitter: 'GABA',
    pathway: 'indirect',
    label: 'GPe → STN',
    description: 'Inhibitory feedback from the GPe to the STN.',
  },
  {
    id: 'stn-to-gpe',
    from: 'stn',
    to: 'gpe',
    sign: 'excitatory',
    baseWeight: 0.8,
    transmitter: 'glutamate',
    pathway: 'indirect',
    label: 'STN → GPe',
    description: 'Excitatory drive from the STN to the GPe.',
  },
  {
    id: 'stn-to-output',
    from: 'stn',
    to: 'output',
    sign: 'excitatory',
    baseWeight: 1.4,
    transmitter: 'glutamate',
    pathway: 'indirect',
    label: 'STN → GPi/SNr',
    description: 'Excitatory drive from the STN to the output nuclei GPi/SNr.',
  },
  {
    id: 'output-to-thalamus',
    from: 'output',
    to: 'thalamus',
    sign: 'inhibitory',
    baseWeight: -0.8,
    transmitter: 'GABA',
    pathway: 'intrinsic',
    label: 'GPi/SNr → thalamus',
    description:
      'Tonic inhibitory output of GPi/SNr to the thalamus. Reduced output disinhibits thalamocortical activity in this reduced circuit.',
  },
  {
    id: 'thalamus-to-cortex',
    from: 'thalamus',
    to: 'cortex',
    sign: 'excitatory',
    baseWeight: 0.5,
    transmitter: 'glutamate',
    pathway: 'thalamocortical',
    label: 'Thalamus → cortex',
    description: 'Excitatory thalamocortical feedback to the cortical population.',
  },
];

/** Fixed external (tonic) drives that are not connection weights. */
export const BASAL_GANGLIA_TONIC_INPUTS = {
  thalamus: 1.0,
  output: 0.3,
  gpe: 0.3,
  stn: 0.2,
} as const;

export type BasalGangliaActivities = Readonly<Record<BasalGangliaPopulationId, number>>;

/* -------------------------------------------------------------- parameters */

export interface BasalGangliaParameters extends SimulationParameters {
  /** Cortical input u, normalised units (0–2). */
  corticalInput: number;
  /** Direct-pathway gain scaling cortical drive to the direct striatum (0–2). */
  directPathwayGain: number;
  /** Indirect-pathway gain scaling cortical drive to the indirect striatum (0–2). */
  indirectPathwayGain: number;
  /** STN drive scaling cortical drive to the STN and its tonic input (0–2). */
  subthalamicDrive: number;
  /** Effective dopamine modulation d (0–1.5). 1.0 is the baseline setting. */
  dopamineModulation: number;
}

export type BasalGangliaParameterKey = keyof BasalGangliaParameters & string;

export const DEFAULT_BASAL_GANGLIA_PARAMETERS: BasalGangliaParameters = {
  corticalInput: 1,
  directPathwayGain: 1,
  indirectPathwayGain: 1,
  subthalamicDrive: 1,
  dopamineModulation: 1,
};

export const DEFAULT_BASAL_GANGLIA_SETTINGS: SimulationSettings = {
  dt: 1,
  duration: 1000,
  unit: 'ms',
};

export const BASAL_GANGLIA_PARAMETER_SPECS: readonly SimulationParameterSpec<BasalGangliaParameterKey>[] =
  [
    {
      key: 'corticalInput',
      label: 'Cortical input',
      description: 'Normalised excitatory input u to the cortical population.',
      unit: 'a.u.',
      defaultValue: DEFAULT_BASAL_GANGLIA_PARAMETERS.corticalInput,
      min: BASAL_GANGLIA_MIN_CORTICAL_INPUT,
      max: BASAL_GANGLIA_MAX_CORTICAL_INPUT,
      step: 0.05,
    },
    {
      key: 'directPathwayGain',
      label: 'Direct-pathway gain',
      description:
        'Multiplier on cortical drive to direct-pathway striatal neurons. 1.0 is the baseline setting.',
      unit: '×',
      defaultValue: DEFAULT_BASAL_GANGLIA_PARAMETERS.directPathwayGain,
      min: BASAL_GANGLIA_MIN_PATHWAY_GAIN,
      max: BASAL_GANGLIA_MAX_PATHWAY_GAIN,
      step: 0.05,
    },
    {
      key: 'indirectPathwayGain',
      label: 'Indirect-pathway gain',
      description:
        'Multiplier on cortical drive to indirect-pathway striatal neurons. 1.0 is the baseline setting.',
      unit: '×',
      defaultValue: DEFAULT_BASAL_GANGLIA_PARAMETERS.indirectPathwayGain,
      min: BASAL_GANGLIA_MIN_PATHWAY_GAIN,
      max: BASAL_GANGLIA_MAX_PATHWAY_GAIN,
      step: 0.05,
    },
    {
      key: 'subthalamicDrive',
      label: 'STN drive',
      description:
        'Multiplier on the hyperdirect cortical input to the STN and on its tonic external input. 1.0 is the baseline setting.',
      unit: '×',
      defaultValue: DEFAULT_BASAL_GANGLIA_PARAMETERS.subthalamicDrive,
      min: BASAL_GANGLIA_MIN_PATHWAY_GAIN,
      max: BASAL_GANGLIA_MAX_PATHWAY_GAIN,
      step: 0.05,
    },
    {
      key: 'dopamineModulation',
      label: 'Effective dopamine modulation',
      description:
        'Effective modulation d: direct-pathway cortical drive is multiplied by d and indirect-pathway cortical drive by (1.5 − 0.5·d). 1.0 is the baseline setting. Not a measured dopamine concentration.',
      unit: 'a.u.',
      defaultValue: DEFAULT_BASAL_GANGLIA_PARAMETERS.dopamineModulation,
      min: BASAL_GANGLIA_MIN_DOPAMINE,
      max: BASAL_GANGLIA_MAX_DOPAMINE,
      step: 0.05,
    },
  ];

/* ----------------------------------------------------------------- presets */

export type BasalGangliaPresetId =
  | 'baseline'
  | 'reduced-dopamine'
  | 'stronger-direct'
  | 'weaker-direct'
  | 'stronger-indirect';

export interface BasalGangliaPreset {
  readonly id: BasalGangliaPresetId;
  readonly label: string;
  readonly description: string;
  /** Complete parameter set selected by this preset. */
  readonly parameters: BasalGangliaParameters;
}

function presetParameters(overrides: Partial<BasalGangliaParameters>): BasalGangliaParameters {
  return {
    corticalInput: overrides.corticalInput ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.corticalInput,
    directPathwayGain: overrides.directPathwayGain ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.directPathwayGain,
    indirectPathwayGain: overrides.indirectPathwayGain ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.indirectPathwayGain,
    subthalamicDrive: overrides.subthalamicDrive ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.subthalamicDrive,
    dopamineModulation: overrides.dopamineModulation ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.dopamineModulation,
  };
}

export const BASAL_GANGLIA_PRESETS: readonly BasalGangliaPreset[] = [
  {
    id: 'baseline',
    label: 'Baseline',
    description:
      'All pathway gains, STN drive, cortical input, and effective dopamine modulation at their baseline value of 1.0.',
    parameters: presetParameters({}),
  },
  {
    id: 'reduced-dopamine',
    label: 'Reduced dopamine modulation',
    description:
      'Lowers effective dopamine modulation to d = 0.35, weakening cortical drive to the direct pathway (×0.35) and strengthening cortical drive to the indirect pathway (×1.325). An educational manipulation of this reduced circuit, not a model of Parkinson\u2019s disease or of any patient.',
    parameters: presetParameters({ dopamineModulation: 0.35 }),
  },
  {
    id: 'stronger-direct',
    label: 'Stronger direct-pathway drive',
    description:
      'Direct-pathway gain 1.6× baseline. Cortical drive to direct-pathway striatal neurons is larger; other parameters stay at baseline.',
    parameters: presetParameters({ directPathwayGain: 1.6 }),
  },
  {
    id: 'weaker-direct',
    label: 'Weaker direct-pathway drive',
    description:
      'Direct-pathway gain 0.5× baseline. Cortical drive to direct-pathway striatal neurons is smaller; other parameters stay at baseline.',
    parameters: presetParameters({ directPathwayGain: 0.5 }),
  },
  {
    id: 'stronger-indirect',
    label: 'Stronger indirect-pathway drive',
    description:
      'Indirect-pathway gain 1.6× baseline. Cortical drive to indirect-pathway striatal neurons is larger; other parameters stay at baseline.',
    parameters: presetParameters({ indirectPathwayGain: 1.6 }),
  },
];

export const DEFAULT_BASAL_GANGLIA_PRESET_ID: BasalGangliaPresetId = 'baseline';

export function getBasalGangliaPreset(id: BasalGangliaPresetId): BasalGangliaPreset {
  const preset = BASAL_GANGLIA_PRESETS.find((candidate) => candidate.id === id);
  if (!preset) throw new Error(`Unknown NEUROPATH preset "${id}".`);
  return preset;
}

/* --------------------------------------------------------- effective model */

export interface DopamineFactors {
  /** Multiplier on cortical drive to the direct pathway: d. */
  readonly direct: number;
  /** Multiplier on cortical drive to the indirect pathway: 1.5 − 0.5·d. */
  readonly indirect: number;
}

/** Pathway-dependent effective dopamine factors used by this reduced model. */
export function dopamineFactors(dopamineModulation: number): DopamineFactors {
  return {
    direct: dopamineModulation,
    indirect: BASAL_GANGLIA_D2_INTERCEPT - BASAL_GANGLIA_D2_SLOPE * dopamineModulation,
  };
}

/** Signed effective weight w_ij for one connection under the given parameters. */
export function effectiveWeight(
  connection: BasalGangliaConnection,
  params: BasalGangliaParameters,
): number {
  const factors = dopamineFactors(params.dopamineModulation);
  switch (connection.id) {
    case 'cortex-to-direct':
      return connection.baseWeight * params.directPathwayGain * factors.direct;
    case 'cortex-to-indirect':
      return connection.baseWeight * params.indirectPathwayGain * factors.indirect;
    case 'cortex-to-stn':
      return connection.baseWeight * params.subthalamicDrive;
    default:
      return connection.baseWeight;
  }
}

export interface EffectiveBasalGangliaConnection extends BasalGangliaConnection {
  /** Signed effective weight after gains and dopamine factors. */
  readonly weight: number;
}

/** All connections with their effective weights for the given parameters. */
export function effectiveConnections(
  params: BasalGangliaParameters,
): readonly EffectiveBasalGangliaConnection[] {
  return BASAL_GANGLIA_CONNECTIONS.map((connection) => ({
    ...connection,
    weight: effectiveWeight(connection, params),
  }));
}

/** External input I_i for every population. */
export function externalInputs(params: BasalGangliaParameters): BasalGangliaActivities {
  return {
    cortex: params.corticalInput,
    direct: 0,
    indirect: 0,
    gpe: BASAL_GANGLIA_TONIC_INPUTS.gpe,
    stn: BASAL_GANGLIA_TONIC_INPUTS.stn * params.subthalamicDrive,
    output: BASAL_GANGLIA_TONIC_INPUTS.output,
    thalamus: BASAL_GANGLIA_TONIC_INPUTS.thalamus,
  };
}

/** Rectifying activation function φ(x) = max(0, x). */
export function rectifiedActivation(x: number): number {
  return x > 0 ? x : 0;
}

/** Total net input Σ_j w_ij r_j + I_i to one population. */
export function netInput(
  populationId: BasalGangliaPopulationId,
  activities: BasalGangliaActivities,
  params: BasalGangliaParameters,
): number {
  let input = externalInputs(params)[populationId];
  for (const connection of BASAL_GANGLIA_CONNECTIONS) {
    if (connection.to !== populationId) continue;
    input += effectiveWeight(connection, params) * activities[connection.from];
  }
  return input;
}

/** Right-hand side dr_i/dt (activity per ms) at the given activities. */
export function basalGangliaDerivatives(
  activities: BasalGangliaActivities,
  params: BasalGangliaParameters,
): BasalGangliaActivities {
  const derivatives = {} as Record<BasalGangliaPopulationId, number>;
  for (const population of BASAL_GANGLIA_POPULATIONS) {
    const drive = rectifiedActivation(netInput(population.id, activities, params));
    derivatives[population.id] =
      (drive - (activities[population.id] as number)) / population.timeConstantMs;
  }
  return derivatives;
}

/** Zero initial activities r_i(0) = 0. */
export function zeroActivities(): BasalGangliaActivities {
  return { cortex: 0, direct: 0, indirect: 0, gpe: 0, stn: 0, output: 0, thalamus: 0 };
}

/* -------------------------------------------------------------- validation */

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function basalGangliaSteps(settings: SimulationSettings): number {
  return Math.round(settings.duration / settings.dt);
}

export function validateBasalGangliaParameters(params: BasalGangliaParameters): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (!isFiniteNumber(params.corticalInput)) {
    issues.push(validationIssue('corticalInput', 'Cortical input must be a finite number.'));
  } else if (
    params.corticalInput < BASAL_GANGLIA_MIN_CORTICAL_INPUT ||
    params.corticalInput > BASAL_GANGLIA_MAX_CORTICAL_INPUT
  ) {
    issues.push(validationIssue('corticalInput', 'Cortical input must lie between 0 and 2.'));
  }
  if (!isFiniteNumber(params.directPathwayGain)) {
    issues.push(validationIssue('directPathwayGain', 'Direct-pathway gain must be a finite number.'));
  } else if (
    params.directPathwayGain < BASAL_GANGLIA_MIN_PATHWAY_GAIN ||
    params.directPathwayGain > BASAL_GANGLIA_MAX_PATHWAY_GAIN
  ) {
    issues.push(validationIssue('directPathwayGain', 'Direct-pathway gain must lie between 0 and 2.'));
  }
  if (!isFiniteNumber(params.indirectPathwayGain)) {
    issues.push(
      validationIssue('indirectPathwayGain', 'Indirect-pathway gain must be a finite number.'),
    );
  } else if (
    params.indirectPathwayGain < BASAL_GANGLIA_MIN_PATHWAY_GAIN ||
    params.indirectPathwayGain > BASAL_GANGLIA_MAX_PATHWAY_GAIN
  ) {
    issues.push(
      validationIssue('indirectPathwayGain', 'Indirect-pathway gain must lie between 0 and 2.'),
    );
  }
  if (!isFiniteNumber(params.subthalamicDrive)) {
    issues.push(validationIssue('subthalamicDrive', 'STN drive must be a finite number.'));
  } else if (
    params.subthalamicDrive < BASAL_GANGLIA_MIN_PATHWAY_GAIN ||
    params.subthalamicDrive > BASAL_GANGLIA_MAX_PATHWAY_GAIN
  ) {
    issues.push(validationIssue('subthalamicDrive', 'STN drive must lie between 0 and 2.'));
  }
  if (!isFiniteNumber(params.dopamineModulation)) {
    issues.push(
      validationIssue('dopamineModulation', 'Effective dopamine modulation must be a finite number.'),
    );
  } else if (
    params.dopamineModulation < BASAL_GANGLIA_MIN_DOPAMINE ||
    params.dopamineModulation > BASAL_GANGLIA_MAX_DOPAMINE
  ) {
    issues.push(
      validationIssue(
        'dopamineModulation',
        'Effective dopamine modulation must lie between 0 and 1.5.',
      ),
    );
  }
  return validationResult(issues);
}

export function validateBasalGangliaSettings(
  params: BasalGangliaParameters,
  settings: SimulationSettings,
): ValidationResult {
  void params;
  const issues: ValidationIssue[] = [];
  if (settings.unit !== 'ms') {
    issues.push(validationIssue('unit', 'NEUROPATH settings use milliseconds (unit must be "ms").'));
  }
  const dtFinite = isFiniteNumber(settings.dt);
  const durationFinite = isFiniteNumber(settings.duration);
  if (!dtFinite) {
    issues.push(validationIssue('dt', 'Timestep must be a finite number.'));
  } else if (settings.dt < BASAL_GANGLIA_MIN_DT_MS || settings.dt > BASAL_GANGLIA_MAX_DT_MS) {
    issues.push(validationIssue('dt', 'Timestep must lie between 0.25 and 2 ms.'));
  }
  if (!durationFinite) {
    issues.push(validationIssue('duration', 'Duration must be a finite number.'));
  } else if (
    settings.duration < BASAL_GANGLIA_MIN_DURATION_MS ||
    settings.duration > BASAL_GANGLIA_MAX_DURATION_MS
  ) {
    issues.push(validationIssue('duration', 'Duration must lie between 100 and 5000 ms.'));
  }
  if (dtFinite && durationFinite && settings.dt > 0 && settings.duration > 0) {
    const steps = settings.duration / settings.dt;
    const rounded = Math.round(steps);
    if (Math.abs(steps - rounded) > 1e-9) {
      issues.push(validationIssue('duration', 'Duration must be an integer number of timesteps.'));
    } else if (rounded > BASAL_GANGLIA_MAX_STEPS) {
      issues.push(
        validationIssue('dt', `Duration / dt must not exceed ${BASAL_GANGLIA_MAX_STEPS} steps.`),
      );
    }
  }
  return validationResult(issues);
}

export function validateBasalGangliaConfiguration(
  params: BasalGangliaParameters,
  settings: SimulationSettings = DEFAULT_BASAL_GANGLIA_SETTINGS,
): ValidationResult {
  return mergeValidationResults(
    validateBasalGangliaParameters(params),
    validateBasalGangliaSettings(params, settings),
  );
}
