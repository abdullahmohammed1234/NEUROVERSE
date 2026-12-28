import type {
  SimulationModel,
  SimulationResult,
  SimulationSettings,
  SimulationState,
} from '../../core/simulation';
import {
  BASAL_GANGLIA_CONNECTIONS,
  BASAL_GANGLIA_EXPERIMENT_ID,
  BASAL_GANGLIA_MODEL_ID,
  BASAL_GANGLIA_MODEL_NAME,
  BASAL_GANGLIA_MODEL_VERSION,
  BASAL_GANGLIA_PARAMETER_SPECS,
  BASAL_GANGLIA_POPULATION_IDS,
  BASAL_GANGLIA_POPULATIONS,
  DEFAULT_BASAL_GANGLIA_PARAMETERS,
  DEFAULT_BASAL_GANGLIA_SETTINGS,
  basalGangliaSteps,
  dopamineFactors,
  effectiveConnections,
  externalInputs,
  rectifiedActivation,
  validateBasalGangliaConfiguration,
  validateBasalGangliaParameters,
  validateBasalGangliaSettings,
  type BasalGangliaActivities,
  type BasalGangliaParameters,
  type BasalGangliaPopulationId,
  type DopamineFactors,
  type EffectiveBasalGangliaConnection,
} from './parameters';

/**
 * NEUROPATH — Reduced basal ganglia firing-rate network simulation.
 *
 * Explicit Euler integration of
 *     τ_i dr_i/dt = −r_i + φ( Σ_j w_ij r_j + I_i ),    φ(x) = max(0, x)
 * from r_i(0) = 0 with step Δt:
 *     r_i ← r_i + (Δt / τ_i) · ( φ(net_i) − r_i ).
 *
 * With τ_i ≥ 10 ms and Δt ≤ 2 ms the factor (1 − Δt/τ_i) is nonnegative, so
 * nonnegative activities stay nonnegative at every step. The model is fully
 * deterministic: no random numbers are drawn and the recorded seed is 0.
 */

export interface BasalGangliaResultData {
  /** Sample times 0, Δt, …, duration, in ms. */
  readonly timesMs: readonly number[];
  /** Activity series for every population, one sample per time point. */
  readonly activities: Readonly<Record<BasalGangliaPopulationId, readonly number[]>>;
  /** Activity at the final sample (t = duration). */
  readonly finalActivities: BasalGangliaActivities;
  /** Effective connections with gains and dopamine factors applied. */
  readonly weights: readonly EffectiveBasalGangliaConnection[];
  /** External inputs I_i used by the run. */
  readonly inputs: BasalGangliaActivities;
  readonly dopamineFactors: DopamineFactors;
  readonly parameters: BasalGangliaParameters;
  readonly dtMs: number;
  readonly durationMs: number;
  readonly stepCount: number;
  readonly randomness: 'none';
}

export type BasalGangliaSimulationResult = SimulationResult<BasalGangliaResultData>;

/**
 * Compact JSON-serializable summary stored in reproducibility records and
 * history. Activity arrays use the order of BASAL_GANGLIA_POPULATION_IDS:
 * cortex, direct, indirect, gpe, stn, output, thalamus.
 */
export interface BasalGangliaRunSummary {
  readonly corticalInput: number;
  readonly directPathwayGain: number;
  readonly indirectPathwayGain: number;
  readonly subthalamicDrive: number;
  readonly dopamineModulation: number;
  readonly dtMs: number;
  readonly durationMs: number;
  readonly stepCount: number;
  /** Activity at t = duration for each population, in display order. */
  readonly finalActivities: readonly number[];
  /** Time average over all samples t = 0 … duration, in display order. */
  readonly meanActivities: readonly number[];
  /** Maximum over all samples, in display order. */
  readonly peakActivities: readonly number[];
  readonly randomness: 'none';
}

export interface BasalGangliaStateData {
  readonly params: BasalGangliaParameters;
  readonly settings: SimulationSettings;
  readonly result: BasalGangliaSimulationResult;
}

export type BasalGangliaState = SimulationState<BasalGangliaStateData>;

function emptyActivitiesRecord(): Record<BasalGangliaPopulationId, number> {
  return { cortex: 0, direct: 0, indirect: 0, gpe: 0, stn: 0, output: 0, thalamus: 0 };
}

/** One explicit Euler update of the reduced rate network. */
export function eulerBasalGangliaStep(
  activities: BasalGangliaActivities,
  params: BasalGangliaParameters,
  dtMs: number,
): BasalGangliaActivities {
  const inputs = externalInputs(params);
  const weights = effectiveConnections(params);
  const next = {} as Record<BasalGangliaPopulationId, number>;
  for (const population of BASAL_GANGLIA_POPULATIONS) {
    let net = inputs[population.id];
    for (const connection of weights) {
      if (connection.to === population.id) {
        net += connection.weight * (activities[connection.from] as number);
      }
    }
    const drive = rectifiedActivation(net);
    const current = activities[population.id] as number;
    const updated = current + (dtMs / population.timeConstantMs) * (drive - current);
    next[population.id] = Math.max(0, updated);
  }
  return next;
}

function buildBasalGangliaResult(
  params: BasalGangliaParameters,
  settings: SimulationSettings,
): BasalGangliaSimulationResult {
  const paramsSnapshot: BasalGangliaParameters = { ...params };
  const settingsSnapshot: SimulationSettings = { ...settings };
  const dtMs = settingsSnapshot.dt;
  const durationMs = settingsSnapshot.duration;
  const stepCount = basalGangliaSteps(settingsSnapshot);

  const series = {} as Record<BasalGangliaPopulationId, number[]>;
  for (const id of BASAL_GANGLIA_POPULATION_IDS) series[id] = [];
  const timesMs: number[] = [0];
  let activities = emptyActivitiesRecord();
  for (const id of BASAL_GANGLIA_POPULATION_IDS) series[id].push(activities[id]);

  for (let step = 1; step <= stepCount; step += 1) {
    activities = eulerBasalGangliaStep(activities, paramsSnapshot, dtMs);
    timesMs.push(step * dtMs);
    for (const id of BASAL_GANGLIA_POPULATION_IDS) series[id].push(activities[id]);
  }

  return {
    modelId: BASAL_GANGLIA_MODEL_ID,
    modelVersion: BASAL_GANGLIA_MODEL_VERSION,
    seed: 0,
    settings: settingsSnapshot,
    completed: true,
    data: {
      timesMs,
      activities: series,
      finalActivities: { ...activities },
      weights: effectiveConnections(paramsSnapshot),
      inputs: externalInputs(paramsSnapshot),
      dopamineFactors: dopamineFactors(paramsSnapshot.dopamineModulation),
      parameters: paramsSnapshot,
      dtMs,
      durationMs,
      stepCount,
      randomness: 'none',
    },
  };
}

/** Compact summary of a completed run (final, mean, and peak activity per population). */
export function summarizeBasalGangliaResult(
  result: BasalGangliaSimulationResult,
): BasalGangliaRunSummary {
  const data = result.data;
  const finalActivities: number[] = [];
  const meanActivities: number[] = [];
  const peakActivities: number[] = [];
  for (const id of BASAL_GANGLIA_POPULATION_IDS) {
    const series = data.activities[id];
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
    corticalInput: data.parameters.corticalInput,
    directPathwayGain: data.parameters.directPathwayGain,
    indirectPathwayGain: data.parameters.indirectPathwayGain,
    subthalamicDrive: data.parameters.subthalamicDrive,
    dopamineModulation: data.parameters.dopamineModulation,
    dtMs: data.dtMs,
    durationMs: data.durationMs,
    stepCount: data.stepCount,
    finalActivities,
    meanActivities,
    peakActivities,
    randomness: 'none',
  };
}

export function initializeBasalGangliaSimulation(
  params: BasalGangliaParameters,
  settings: SimulationSettings = DEFAULT_BASAL_GANGLIA_SETTINGS,
): BasalGangliaState {
  const validation = validateBasalGangliaConfiguration(params, settings);
  if (!validation.valid) {
    const reasons = validation.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(' ');
    throw new Error(`Invalid NEUROPATH configuration. ${reasons}`);
  }
  const result = buildBasalGangliaResult(params, settings);
  return {
    time: 0,
    step: 0,
    data: {
      params: result.data.parameters,
      settings: { ...result.settings },
      result,
    },
  };
}

/** Batch model: the full trajectory is computed atomically, so `step` advances nothing. */
export function stepBasalGangliaSimulation(
  state: BasalGangliaState,
  dt: number,
  _params: BasalGangliaParameters,
): BasalGangliaState {
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new RangeError('Timestep dt must be a finite number greater than zero.');
  }
  return state;
}

export function getBasalGangliaResults(state: BasalGangliaState): BasalGangliaSimulationResult {
  return state.data.result;
}

/** Run the reduced basal ganglia network. Pure for fixed parameters and settings. */
export function runBasalGangliaSimulation(
  params: BasalGangliaParameters,
  settings: SimulationSettings = DEFAULT_BASAL_GANGLIA_SETTINGS,
): BasalGangliaSimulationResult {
  return initializeBasalGangliaSimulation(params, settings).data.result;
}

export const basalGangliaModel: SimulationModel<
  BasalGangliaParameters,
  BasalGangliaSimulationResult,
  BasalGangliaState
> = {
  id: BASAL_GANGLIA_MODEL_ID,
  name: BASAL_GANGLIA_MODEL_NAME,
  version: BASAL_GANGLIA_MODEL_VERSION,
  description:
    'Reduced deterministic firing-rate model of a basal ganglia–thalamocortical loop with seven lumped populations (cortex, direct striatum, indirect striatum, GPe, STN, GPi/SNr, thalamus), signed effective connections, a rectifying activation function, explicit Euler integration, effective dopamine modulation, pathway gains, STN drive, and cortical input.',
  parameters: BASAL_GANGLIA_PARAMETER_SPECS,
  references: ['albin-1989', 'delong-1990', 'gerfen-surmeier-2011', 'kandel-2021', 'purves-neuroscience'],
  limitations: [
    'A reduced firing-rate model with seven lumped populations. It omits cell types, interneurons, striosome–matrix organisation, detailed nuclei, and the full anatomy of the basal ganglia and related structures.',
    'Each population is described by one normalised activity variable, so the model cannot show spiking, synchrony, or oscillatory activity such as beta-band rhythms.',
    'Effective connection weights, time constants, and the rectified activation function are illustrative choices, not fitted or measured physiological values.',
    'Dopamine is represented by one effective modulation parameter that scales cortical drive to the direct and indirect pathways in opposite directions. Real dopamine signalling depends on receptor subtype, cell type, location, and timing.',
    "The 'reduced dopamine modulation' preset is an educational manipulation of this reduced circuit. It is not a model of Parkinson's disease and does not represent any patient's physiology.",
    'The model has no clinical or predictive validity and must not be used for diagnosis, prognosis, or treatment decisions.',
    'Euler integration is first-order in time. Reported values are numerical approximations whose accuracy depends on the timestep, and transient values before settling depend on the chosen time constants.',
    'Action selection, reinforcement learning, sequence learning, and the effects of interventions such as medication or stimulation are not modelled.',
  ],
  validate(params: BasalGangliaParameters) {
    return validateBasalGangliaParameters(params);
  },
  initialize(params: BasalGangliaParameters, _seed: number) {
    return initializeBasalGangliaSimulation(params, DEFAULT_BASAL_GANGLIA_SETTINGS);
  },
  step(state: BasalGangliaState, dt: number, params: BasalGangliaParameters) {
    return stepBasalGangliaSimulation(state, dt, params);
  },
  getResults(state: BasalGangliaState) {
    return getBasalGangliaResults(state);
  },
};

export {
  BASAL_GANGLIA_CONNECTIONS,
  BASAL_GANGLIA_EXPERIMENT_ID,
  BASAL_GANGLIA_POPULATION_IDS,
  BASAL_GANGLIA_POPULATIONS,
  DEFAULT_BASAL_GANGLIA_PARAMETERS,
  DEFAULT_BASAL_GANGLIA_SETTINGS,
  validateBasalGangliaSettings,
};
