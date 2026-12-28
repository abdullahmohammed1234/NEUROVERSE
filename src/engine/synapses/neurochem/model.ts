import type {
  SimulationModel,
  SimulationResult,
  SimulationSettings,
  SimulationState,
} from '../../core/simulation';
import {
  DEFAULT_NEUROCHEM_PARAMETERS,
  DEFAULT_NEUROCHEM_SETTINGS,
  NEUROCHEM_EXPERIMENT_ID,
  NEUROCHEM_MODEL_ID,
  NEUROCHEM_MODEL_NAME,
  NEUROCHEM_MODEL_VERSION,
  NEUROCHEM_PARAMETER_SPECS,
  exactConcentrationUpdate,
  neurochemSteps,
  receptorOccupancy,
  releaseEndMs,
  releaseRateAt,
  validateNeurochemConfiguration,
  validateNeurochemParameters,
  validateNeurochemSettings,
  type NeurochemParameters,
} from './parameters';

/**
 * NEUROCHEM — Release, clearance, and receptor occupancy simulation.
 *
 * C(t) follows dC/dt = R(t) − k_c·C for a rectangular release pulse R(t);
 * occupancy is θ(t) = C(t)/(K_d + C(t)). The update is exact per step and
 * splits steps at pulse boundaries, so sampled concentrations are independent
 * of timestep alignment with the pulse edges. Fully deterministic: the
 * recorded seed is 0 and no random numbers are drawn.
 */

export interface NeurochemResultData {
  /** Sample times 0, Δt, …, duration, ms. */
  readonly timesMs: readonly number[];
  /** Release input R(t) evaluated at each sample time (half-open pulse), a.u./s. */
  readonly releaseRates: readonly number[];
  /** Modelled extracellular concentration C(t), a.u. */
  readonly concentrations: readonly number[];
  /** Receptor occupancy θ(t) = C/(K_d + C), fraction in [0, 1). */
  readonly occupancies: readonly number[];
  /** Maximum sampled concentration, a.u. */
  readonly peakConcentration: number;
  /** First sample time at which the peak concentration occurs, ms. */
  readonly timeToPeakMs: number;
  /** First sample time after the peak where C ≤ 0.5·peak, ms; null if never reached or peak is 0. */
  readonly halfRecoveryMs: number | null;
  readonly peakOccupancy: number;
  readonly finalConcentration: number;
  readonly finalOccupancy: number;
  readonly releaseStartMs: number;
  readonly releaseEndMs: number;
  readonly parameters: NeurochemParameters;
  readonly dtMs: number;
  readonly durationMs: number;
  readonly stepCount: number;
  readonly randomness: 'none';
}

export type NeurochemSimulationResult = SimulationResult<NeurochemResultData>;

/** Compact JSON-serializable summary stored in reproducibility records and history. */
export interface NeurochemRunSummary {
  readonly releaseMagnitude: number;
  readonly releaseStartMs: number;
  readonly releaseDurationMs: number;
  readonly releaseEndMs: number;
  readonly clearanceRatePerS: number;
  readonly receptorKd: number;
  readonly dtMs: number;
  readonly durationMs: number;
  readonly stepCount: number;
  readonly peakConcentration: number;
  readonly timeToPeakMs: number;
  readonly halfRecoveryMs: number | null;
  readonly peakOccupancy: number;
  readonly finalConcentration: number;
  readonly finalOccupancy: number;
  readonly randomness: 'none';
}

export interface NeurochemStateData {
  readonly params: NeurochemParameters;
  readonly settings: SimulationSettings;
  readonly result: NeurochemSimulationResult;
}

export type NeurochemState = SimulationState<NeurochemStateData>;

/**
 * Advance the concentration from t0 to t0 + dtMs, splitting the interval at
 * any release-pulse boundaries that fall strictly inside it. Throws when dtMs
 * is zero or negative; t0 must be nonnegative.
 */
export function integrateConcentrationInterval(
  concentration: number,
  t0Ms: number,
  dtMs: number,
  params: NeurochemParameters,
): number {
  const end = releaseEndMs(params);
  const start = params.releaseStartMs;
  const epsilon = 1e-12;
  const points: number[] = [t0Ms];
  for (const boundary of [start, end]) {
    if (boundary > t0Ms + epsilon && boundary < t0Ms + dtMs - epsilon) points.push(boundary);
  }
  points.push(t0Ms + dtMs);
  points.sort((a, b) => a - b);
  let current = concentration;
  for (let index = 0; index < points.length - 1; index += 1) {
    const a = points[index] as number;
    const b = points[index + 1] as number;
    if (b - a <= 0) continue;
    const release = releaseRateAt((a + b) / 2, params);
    current = exactConcentrationUpdate(current, release, params.clearanceRatePerS, (b - a) / 1000);
  }
  return current;
}

function buildNeurochemResult(
  params: NeurochemParameters,
  settings: SimulationSettings,
): NeurochemSimulationResult {
  const paramsSnapshot: NeurochemParameters = { ...params };
  const settingsSnapshot: SimulationSettings = { ...settings };
  const dtMs = settingsSnapshot.dt;
  const durationMs = settingsSnapshot.duration;
  const stepCount = neurochemSteps(settingsSnapshot);

  const timesMs: number[] = [0];
  const releaseRates: number[] = [releaseRateAt(0, paramsSnapshot)];
  const concentrations: number[] = [0];
  const occupancies: number[] = [0];

  let concentration = 0;
  for (let step = 1; step <= stepCount; step += 1) {
    const previousTime = (step - 1) * dtMs;
    concentration = integrateConcentrationInterval(concentration, previousTime, dtMs, paramsSnapshot);
    const time = step * dtMs;
    timesMs.push(time);
    releaseRates.push(releaseRateAt(time, paramsSnapshot));
    concentrations.push(concentration);
    occupancies.push(receptorOccupancy(concentration, paramsSnapshot.receptorKd));
  }

  let peakIndex = 0;
  for (let index = 1; index < concentrations.length; index += 1) {
    if ((concentrations[index] as number) > (concentrations[peakIndex] as number)) peakIndex = index;
  }
  const peakConcentration = concentrations[peakIndex] as number;
  const timeToPeakMs = timesMs[peakIndex] as number;
  let halfRecoveryMs: number | null = null;
  if (peakConcentration > 0) {
    const threshold = 0.5 * peakConcentration;
    for (let index = peakIndex + 1; index < concentrations.length; index += 1) {
      if ((concentrations[index] as number) <= threshold) {
        halfRecoveryMs = timesMs[index] as number;
        break;
      }
    }
  }
  const finalConcentration = concentrations[concentrations.length - 1] as number;

  return {
    modelId: NEUROCHEM_MODEL_ID,
    modelVersion: NEUROCHEM_MODEL_VERSION,
    seed: 0,
    settings: settingsSnapshot,
    completed: true,
    data: {
      timesMs,
      releaseRates,
      concentrations,
      occupancies,
      peakConcentration,
      timeToPeakMs,
      halfRecoveryMs,
      peakOccupancy: receptorOccupancy(peakConcentration, paramsSnapshot.receptorKd),
      finalConcentration,
      finalOccupancy: receptorOccupancy(finalConcentration, paramsSnapshot.receptorKd),
      releaseStartMs: paramsSnapshot.releaseStartMs,
      releaseEndMs: releaseEndMs(paramsSnapshot),
      parameters: paramsSnapshot,
      dtMs,
      durationMs,
      stepCount,
      randomness: 'none',
    },
  };
}

/** Compact summary of a completed NEUROCHEM run. */
export function summarizeNeurochemResult(result: NeurochemSimulationResult): NeurochemRunSummary {
  const data = result.data;
  return {
    releaseMagnitude: data.parameters.releaseMagnitude,
    releaseStartMs: data.parameters.releaseStartMs,
    releaseDurationMs: data.parameters.releaseDurationMs,
    releaseEndMs: data.releaseEndMs,
    clearanceRatePerS: data.parameters.clearanceRatePerS,
    receptorKd: data.parameters.receptorKd,
    dtMs: data.dtMs,
    durationMs: data.durationMs,
    stepCount: data.stepCount,
    peakConcentration: data.peakConcentration,
    timeToPeakMs: data.timeToPeakMs,
    halfRecoveryMs: data.halfRecoveryMs,
    peakOccupancy: data.peakOccupancy,
    finalConcentration: data.finalConcentration,
    finalOccupancy: data.finalOccupancy,
    randomness: 'none',
  };
}

export function initializeNeurochemSimulation(
  params: NeurochemParameters,
  settings: SimulationSettings = DEFAULT_NEUROCHEM_SETTINGS,
): NeurochemState {
  const validation = validateNeurochemConfiguration(params, settings);
  if (!validation.valid) {
    const reasons = validation.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(' ');
    throw new Error(`Invalid NEUROCHEM configuration. ${reasons}`);
  }
  const result = buildNeurochemResult(params, settings);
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

/** Batch model: the full time course is computed atomically, so `step` advances nothing. */
export function stepNeurochemSimulation(
  state: NeurochemState,
  dt: number,
  _params: NeurochemParameters,
): NeurochemState {
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new RangeError('Timestep dt must be a finite number greater than zero.');
  }
  return state;
}

export function getNeurochemResults(state: NeurochemState): NeurochemSimulationResult {
  return state.data.result;
}

/** Run the release–clearance–occupancy model. Pure for fixed parameters and settings. */
export function runNeurochemSimulation(
  params: NeurochemParameters,
  settings: SimulationSettings = DEFAULT_NEUROCHEM_SETTINGS,
): NeurochemSimulationResult {
  return initializeNeurochemSimulation(params, settings).data.result;
}

export const neurochemModel: SimulationModel<
  NeurochemParameters,
  NeurochemSimulationResult,
  NeurochemState
> = {
  id: NEUROCHEM_MODEL_ID,
  name: NEUROCHEM_MODEL_NAME,
  version: NEUROCHEM_MODEL_VERSION,
  description:
    'Simplified synaptic transmission model: a rectangular release pulse drives an extracellular concentration dC/dt = R(t) − k_c·C with exact first-order clearance, and fractional receptor occupancy θ = C/(K_d + C). Reports release, concentration, and occupancy time courses, peak concentration, time to peak, half-recovery time, and final values in arbitrary model units.',
  parameters: NEUROCHEM_PARAMETER_SPECS,
  references: ['kandel-2021', 'purves-neuroscience', 'destexhe-1994'],
  limitations: [
    'A single-compartment, well-mixed model of release, clearance, and receptor occupancy. It does not represent diffusion, uptake transporters, enzymatic degradation pathways, autoreceptors, or spatially distinct release sites.',
    'The release input is one rectangular pulse and clearance is first-order with a constant rate. Real synapses involve multivesicular release, spillover, diffusion, and several clearance mechanisms.',
    'Receptor occupancy θ = C/(K_d + C) is an equilibrium binding approximation for a single saturable site. It does not model binding kinetics, cooperativity, desensitization, internalisation, or downstream signalling.',
    'Model units are arbitrary (a.u.). Values are not measured concentrations and must not be compared across neurotransmitters or read as physiological concentrations without an explicit unit convention.',
    'The same concentration and occupancy equations are used for every neurotransmitter profile; transmitter-specific synthesis, transport, and receptor families are not simulated.',
    'Receptor effects are not simulated, so occupancy does not predict a postsynaptic current, a change in firing, or any behavioural or clinical outcome.',
  ],
  validate(params: NeurochemParameters) {
    return validateNeurochemParameters(params);
  },
  initialize(params: NeurochemParameters, _seed: number) {
    return initializeNeurochemSimulation(params, DEFAULT_NEUROCHEM_SETTINGS);
  },
  step(state: NeurochemState, dt: number, params: NeurochemParameters) {
    return stepNeurochemSimulation(state, dt, params);
  },
  getResults(state: NeurochemState) {
    return getNeurochemResults(state);
  },
};

export {
  DEFAULT_NEUROCHEM_PARAMETERS,
  DEFAULT_NEUROCHEM_SETTINGS,
  NEUROCHEM_EXPERIMENT_ID,
  validateNeurochemSettings,
};
