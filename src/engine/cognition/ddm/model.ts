import type {
  SimulationModel,
  SimulationResult,
  SimulationSettings,
  SimulationState,
} from '../../core/simulation';
import { mulberry32 } from '../../../utils/random';
import {
  DDM_EXPERIMENT_ID,
  DDM_MODEL_ID,
  DDM_MODEL_NAME,
  DDM_MODEL_VERSION,
  DDM_PARAMETER_SPECS,
  DEFAULT_DDM_PARAMETERS,
  DEFAULT_DDM_SETTINGS,
  ddmStepsPerTrial,
  startingEvidenceFor,
  validateDdmConfiguration,
  validateDdmParameters,
  validateDdmSettings,
  type DdmParameters,
} from './parameters';

/**
 * COGNITION — Drift Diffusion Model simulation, statistics, and summaries.
 *
 * Reuses no other engine (the DDM is not a neural model here): each trial is
 * an Euler–Maruyama walk with seeded Box–Muller Gaussian increments. Trial 1
 * keeps its full evidence trajectory; all trials keep their outcome.
 */

export type DdmChoice = 'upper' | 'lower' | 'timeout';

export interface DdmTrialOutcome {
  /** 1-based trial number. */
  readonly trial: number;
  readonly choice: DdmChoice;
  /** Number of Euler–Maruyama updates performed (≤ steps per trial). */
  readonly steps: number;
  /** Decision time k·Δt, ms; null for a timeout. */
  readonly decisionTimeMs: number | null;
  /** Decision time + non-decision time, ms; null for a timeout. */
  readonly reactionTimeMs: number | null;
  /** Evidence after the last update performed. */
  readonly finalEvidence: number;
}

export interface DdmTrajectory {
  readonly trial: 1;
  /** Sample times 0, Δt, …, k·Δt, ms. */
  readonly timesMs: readonly number[];
  /** Evidence samples, starting at x0. */
  readonly evidence: readonly number[];
  readonly choice: DdmChoice;
  readonly decisionTimeMs: number | null;
  readonly steps: number;
}

export interface DdmMultiTrialStats {
  readonly trialCount: number;
  /** Trials that reached a boundary before the maximum duration. */
  readonly completedCount: number;
  readonly upperCount: number;
  readonly lowerCount: number;
  readonly timeoutCount: number;
  /** Choice proportions over all trials (upper + lower + timeout = N). */
  readonly upperProportion: number;
  readonly lowerProportion: number;
  readonly timeoutProportion: number;
  /** Upper share among completed trials only; null when no trial completed. */
  readonly upperProportionOfCompleted: number | null;
  /** Completed trials only; null when no trial completed. */
  readonly meanDecisionTimeMs: number | null;
  readonly medianDecisionTimeMs: number | null;
  /** Completed trials only; null when no trial completed. */
  readonly meanReactionTimeMs: number | null;
  readonly medianReactionTimeMs: number | null;
}

export interface DdmResultData {
  readonly trialCount: number;
  readonly boundaryUpper: number;
  readonly boundaryLower: number;
  readonly startingEvidence: number;
  readonly startingPoint: number;
  readonly driftRate: number;
  readonly noiseSigma: number;
  readonly nonDecisionTimeMs: number;
  readonly dtMs: number;
  readonly maxDurationMs: number;
  readonly stepsPerTrial: number;
  readonly seedUsed: number | null;
  readonly randomness: 'none' | 'seeded';
  readonly trials: readonly DdmTrialOutcome[];
  readonly firstTrialTrajectory: DdmTrajectory;
  readonly stats: DdmMultiTrialStats;
  readonly modelParameters: DdmParameters;
}

export type DdmSimulationResult = SimulationResult<DdmResultData>;

/** Compact JSON-serializable summary stored in reproducibility records and history. */
export interface DdmRunSummary {
  readonly trialCount: number;
  readonly driftRate: number;
  readonly noiseSigma: number;
  readonly boundarySeparation: number;
  readonly startingPoint: number;
  readonly startingEvidence: number;
  readonly nonDecisionTimeMs: number;
  readonly dtMs: number;
  readonly maxDurationMs: number;
  readonly seedUsed: number | null;
  readonly randomness: 'none' | 'seeded';
  readonly completedCount: number;
  readonly upperCount: number;
  readonly lowerCount: number;
  readonly timeoutCount: number;
  readonly upperProportion: number;
  readonly lowerProportion: number;
  readonly timeoutProportion: number;
  readonly upperProportionOfCompleted: number | null;
  readonly meanDecisionTimeMs: number | null;
  readonly medianDecisionTimeMs: number | null;
  readonly meanReactionTimeMs: number | null;
  readonly medianReactionTimeMs: number | null;
  readonly firstTrialChoice: DdmChoice;
  readonly firstTrialDecisionTimeMs: number | null;
  readonly firstTrialReactionTimeMs: number | null;
  readonly firstTrialSteps: number;
}

export interface DdmStateData {
  readonly params: DdmParameters;
  readonly settings: SimulationSettings;
  readonly result: DdmSimulationResult;
}

export type DdmState = SimulationState<DdmStateData>;

/**
 * One standard normal draw from two uniform draws. The first uniform is
 * inverted (1 − u) so that its value lies in (0, 1] and the logarithm is
 * always finite; mulberry32 draws are deterministic for a given seed.
 */
export function nextStandardNormal(random: () => number): number {
  const u1 = 1 - random();
  const u2 = random();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** One Euler–Maruyama update: x + v·dt + σ·√dt·z (dt in the same time unit as v). */
export function eulerMaruyamaStep(
  x: number,
  driftRate: number,
  noiseSigma: number,
  dt: number,
  z: number,
): number {
  if (noiseSigma === 0) return x + driftRate * dt;
  return x + driftRate * dt + noiseSigma * Math.sqrt(dt) * z;
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  let sum = 0;
  for (const value of values) sum += value;
  return sum / values.length;
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle] as number;
  return ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

/** Summary statistics over a trial list. Timeouts never enter decision- or reaction-time statistics. */
export function summarizeDdmTrials(trials: readonly DdmTrialOutcome[]): DdmMultiTrialStats {
  const trialCount = trials.length;
  let upperCount = 0;
  let lowerCount = 0;
  let timeoutCount = 0;
  const decisionTimes: number[] = [];
  const reactionTimes: number[] = [];
  for (const trial of trials) {
    if (trial.choice === 'upper') upperCount += 1;
    else if (trial.choice === 'lower') lowerCount += 1;
    else timeoutCount += 1;
    if (trial.decisionTimeMs !== null) decisionTimes.push(trial.decisionTimeMs);
    if (trial.reactionTimeMs !== null) reactionTimes.push(trial.reactionTimeMs);
  }
  const completedCount = upperCount + lowerCount;
  const safeCount = Math.max(1, trialCount);
  return {
    trialCount,
    completedCount,
    upperCount,
    lowerCount,
    timeoutCount,
    upperProportion: upperCount / safeCount,
    lowerProportion: lowerCount / safeCount,
    timeoutProportion: timeoutCount / safeCount,
    upperProportionOfCompleted: completedCount > 0 ? upperCount / completedCount : null,
    meanDecisionTimeMs: mean(decisionTimes),
    medianDecisionTimeMs: median(decisionTimes),
    meanReactionTimeMs: mean(reactionTimes),
    medianReactionTimeMs: median(reactionTimes),
  };
}

interface SingleTrialRun {
  readonly outcome: DdmTrialOutcome;
  readonly trajectory: DdmTrajectory;
}

function simulateTrial(
  trial: number,
  params: DdmParameters,
  settings: SimulationSettings,
  startingEvidence: number,
  normal: () => number,
): SingleTrialRun {
  const dtMs = settings.dt;
  const dtSeconds = dtMs / 1000;
  const stepsPerTrial = ddmStepsPerTrial(settings);
  const upper = params.boundarySeparation;
  const lower = -params.boundarySeparation;
  const timesMs: number[] = [0];
  const evidence: number[] = [startingEvidence];
  let x = startingEvidence;
  let choice: DdmChoice = 'timeout';
  let decisionTimeMs: number | null = null;
  let steps = stepsPerTrial;

  for (let step = 1; step <= stepsPerTrial; step += 1) {
    const z = params.noiseSigma > 0 ? normal() : 0;
    x = eulerMaruyamaStep(x, params.driftRate, params.noiseSigma, dtSeconds, z);
    timesMs.push(step * dtMs);
    evidence.push(x);
    if (x >= upper) {
      choice = 'upper';
      decisionTimeMs = step * dtMs;
      steps = step;
      break;
    }
    if (x <= lower) {
      choice = 'lower';
      decisionTimeMs = step * dtMs;
      steps = step;
      break;
    }
  }

  const reactionTimeMs = decisionTimeMs === null ? null : decisionTimeMs + params.nonDecisionTimeMs;
  return {
    outcome: {
      trial,
      choice,
      steps,
      decisionTimeMs,
      reactionTimeMs,
      finalEvidence: x,
    },
    trajectory: {
      trial: 1,
      timesMs,
      evidence,
      choice,
      decisionTimeMs,
      steps,
    },
  };
}

function buildDdmResult(params: DdmParameters, settings: SimulationSettings): DdmSimulationResult {
  const paramsSnapshot: DdmParameters = { ...params };
  const settingsSnapshot: SimulationSettings = { ...settings };
  const seeded = paramsSnapshot.noiseSigma > 0;
  const random = mulberry32(paramsSnapshot.seed);
  const normal = (): number => nextStandardNormal(random);
  const startingEvidence = startingEvidenceFor(
    paramsSnapshot.boundarySeparation,
    paramsSnapshot.startingPoint,
  );
  const trials: DdmTrialOutcome[] = [];
  let firstTrajectory: DdmTrajectory | null = null;
  for (let trial = 1; trial <= paramsSnapshot.trialCount; trial += 1) {
    const simulated = simulateTrial(trial, paramsSnapshot, settingsSnapshot, startingEvidence, normal);
    trials.push(simulated.outcome);
    if (trial === 1) firstTrajectory = simulated.trajectory;
  }
  const stats = summarizeDdmTrials(trials);
  const seedUsed = seeded ? paramsSnapshot.seed : null;

  return {
    modelId: DDM_MODEL_ID,
    modelVersion: DDM_MODEL_VERSION,
    seed: seedUsed ?? 0,
    settings: settingsSnapshot,
    completed: true,
    data: {
      trialCount: paramsSnapshot.trialCount,
      boundaryUpper: paramsSnapshot.boundarySeparation,
      boundaryLower: -paramsSnapshot.boundarySeparation,
      startingEvidence,
      startingPoint: paramsSnapshot.startingPoint,
      driftRate: paramsSnapshot.driftRate,
      noiseSigma: paramsSnapshot.noiseSigma,
      nonDecisionTimeMs: paramsSnapshot.nonDecisionTimeMs,
      dtMs: settingsSnapshot.dt,
      maxDurationMs: settingsSnapshot.duration,
      stepsPerTrial: ddmStepsPerTrial(settingsSnapshot),
      seedUsed,
      randomness: seeded ? 'seeded' : 'none',
      trials,
      firstTrialTrajectory: firstTrajectory as DdmTrajectory,
      stats,
      modelParameters: paramsSnapshot,
    },
  };
}

export function summarizeDdmResult(result: DdmSimulationResult): DdmRunSummary {
  const data = result.data;
  const firstTrial = data.trials[0] as DdmTrialOutcome;
  return {
    trialCount: data.trialCount,
    driftRate: data.driftRate,
    noiseSigma: data.noiseSigma,
    boundarySeparation: data.boundaryUpper,
    startingPoint: data.startingPoint,
    startingEvidence: data.startingEvidence,
    nonDecisionTimeMs: data.nonDecisionTimeMs,
    dtMs: data.dtMs,
    maxDurationMs: data.maxDurationMs,
    seedUsed: data.seedUsed,
    randomness: data.randomness,
    completedCount: data.stats.completedCount,
    upperCount: data.stats.upperCount,
    lowerCount: data.stats.lowerCount,
    timeoutCount: data.stats.timeoutCount,
    upperProportion: data.stats.upperProportion,
    lowerProportion: data.stats.lowerProportion,
    timeoutProportion: data.stats.timeoutProportion,
    upperProportionOfCompleted: data.stats.upperProportionOfCompleted,
    meanDecisionTimeMs: data.stats.meanDecisionTimeMs,
    medianDecisionTimeMs: data.stats.medianDecisionTimeMs,
    meanReactionTimeMs: data.stats.meanReactionTimeMs,
    medianReactionTimeMs: data.stats.medianReactionTimeMs,
    firstTrialChoice: firstTrial.choice,
    firstTrialDecisionTimeMs: firstTrial.decisionTimeMs,
    firstTrialReactionTimeMs: firstTrial.reactionTimeMs,
    firstTrialSteps: firstTrial.steps,
  };
}

export function initializeDdmSimulation(
  params: DdmParameters,
  settings: SimulationSettings = DEFAULT_DDM_SETTINGS,
): DdmState {
  const validation = validateDdmConfiguration(params, settings);
  if (!validation.valid) {
    const reasons = validation.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(' ');
    throw new Error(`Invalid drift-diffusion configuration. ${reasons}`);
  }
  const result = buildDdmResult(params, settings);
  return {
    time: 0,
    step: 0,
    data: {
      params: result.data.modelParameters,
      settings: { ...result.settings },
      result,
    },
  };
}

/** Batch model: the full trial set is simulated atomically, so `step` advances nothing. */
export function stepDdmSimulation(state: DdmState, dt: number, _params: DdmParameters): DdmState {
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new RangeError('Timestep dt must be a finite number greater than zero.');
  }
  return state;
}

export function getDdmResults(state: DdmState): DdmSimulationResult {
  return state.data.result;
}

/** Run the DDM for `params.trialCount` trials. Pure for fixed parameters and settings. */
export function runDdmSimulation(
  params: DdmParameters,
  settings: SimulationSettings = DEFAULT_DDM_SETTINGS,
): DdmSimulationResult {
  return initializeDdmSimulation(params, settings).data.result;
}

export const ddmModel: SimulationModel<DdmParameters, DdmSimulationResult, DdmState> = {
  id: DDM_MODEL_ID,
  name: DDM_MODEL_NAME,
  version: DDM_MODEL_VERSION,
  description:
    'Two-choice drift diffusion model: dx = v dt + σ dW_t with symmetric boundaries ±a, relative starting point z, Euler–Maruyama integration with seeded Box–Muller Gaussian increments, decision time, non-decision time, reaction time, explicit timeout handling, single-trial trajectory, and multi-trial choice and time statistics.',
  parameters: DDM_PARAMETER_SPECS,
  references: ['ratcliff-1978', 'ratcliff-mckoon-2008', 'bogacz-2006', 'gold-shadlen-2007'],
  limitations: [
    'A simplified two-choice evidence-accumulation model, not a complete model of human cognition or of any single brain region.',
    'Euler–Maruyama is a discrete approximation. Decision times are reported at timestep boundaries with no within-step crossing interpolation, so timing accuracy is limited by dt.',
    'The Gaussian increment is approximated by a seeded Box–Muller transform of mulberry32 draws. Results are reproducible on the same runtime, not guaranteed bit-for-bit across platforms or engines.',
    'Parameters are fitted constructs, not direct measures of psychological traits or neural activity; one parameter can affect several behavioural measures.',
    'Drift, noise, boundaries, starting point, and non-decision time are constant within a trial. Time-varying stimulus evidence is not simulated.',
    'Timeout trials are excluded from time and only reported as a proportion. A timeout is not a decision, and this implementation never forces one to a boundary.',
    'Trials are independent and identically distributed. There is no learning, sequential adaptation, inter-trial variability in parameters, or practice effect.',
  ],
  validate(params: DdmParameters) {
    return validateDdmParameters(params);
  },
  initialize(params: DdmParameters, _seed: number) {
    return initializeDdmSimulation(params, DEFAULT_DDM_SETTINGS);
  },
  step(state: DdmState, dt: number, params: DdmParameters) {
    return stepDdmSimulation(state, dt, params);
  },
  getResults(state: DdmState) {
    return getDdmResults(state);
  },
};

export {
  DDM_EXPERIMENT_ID,
  DEFAULT_DDM_PARAMETERS,
  validateDdmSettings,
};
