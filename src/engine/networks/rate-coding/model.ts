import type {
  SimulationModel,
  SimulationResult,
  SimulationSettings,
  SimulationState,
} from '../../core/simulation';
import {
  DEFAULT_RATE_TIMING_PARAMETERS,
  RATE_TIMING_BURSTY_SPIKES_MS,
  RATE_TIMING_DEFAULT_SETTINGS,
  RATE_TIMING_DURATION_MS,
  RATE_TIMING_EXPERIMENT_ID,
  RATE_TIMING_MODEL_ID,
  RATE_TIMING_MODEL_NAME,
  RATE_TIMING_MODEL_VERSION,
  RATE_TIMING_PARAMETER_SPECS,
  RATE_TIMING_REGULAR_SPIKES_MS,
  validateRateTimingConfiguration,
  validateRateTimingParameters,
  validateRateTimingSettings,
  type RateTimingParameters,
} from './parameters';

/**
 * NEUROSYNTH Model C — deterministic rate-versus-timing comparison.
 *
 * Batch analysis of two constructed spike trains: every value is derived
 * from the fixed spike-time sets and the selected observation window. No
 * random numbers are used.
 */

export type RateTrainId = 'regular' | 'bursty';

export interface RateTimingTrainAnalysis {
  readonly id: RateTrainId;
  readonly label: string;
  readonly pattern: string;
  readonly spikeTimesMs: readonly number[];
  readonly spikeCountInWindow: number;
  readonly rateHz: number;
  readonly spikeCountTotal: number;
  readonly rateTotalHz: number;
  readonly interspikeIntervalsMs: readonly number[];
}

export interface RateWindowSweepEntry {
  readonly startMs: number;
  readonly durationMs: number;
  readonly endMs: number;
  readonly label: string;
  readonly regularCount: number;
  readonly burstyCount: number;
  readonly regularRateHz: number;
  readonly burstyRateHz: number;
}

export interface RateTimingResultData {
  readonly durationMs: number;
  readonly windowStartMs: number;
  readonly windowEndMs: number;
  readonly windowDurationMs: number;
  readonly trains: readonly RateTimingTrainAnalysis[];
  readonly windowSweep: readonly RateWindowSweepEntry[];
  readonly equalCountInWindow: boolean;
  readonly equalRateInWindow: boolean;
  readonly stimulus: {
    readonly onsetMs: number;
    readonly offsetMs: number;
    readonly amplitude: number;
    readonly label: string;
  };
  readonly randomness: 'none';
  readonly modelParameters: RateTimingParameters;
}

export type RateTimingSimulationResult = SimulationResult<RateTimingResultData>;

/** Compact JSON-serializable summary stored in reproducibility records and history. */
export interface RateTimingRunSummary {
  readonly windowStartMs: number;
  readonly windowDurationMs: number;
  readonly windowEndMs: number;
  readonly regularCountInWindow: number;
  readonly burstyCountInWindow: number;
  readonly regularRateHz: number;
  readonly burstyRateHz: number;
  readonly regularTotalCount: number;
  readonly burstyTotalCount: number;
  readonly regularWholeRateHz: number;
  readonly burstyWholeRateHz: number;
  readonly equalCountInWindow: boolean;
  readonly equalRateInWindow: boolean;
  readonly randomness: 'none';
}

export interface RateTimingStateData {
  readonly params: RateTimingParameters;
  readonly settings: SimulationSettings;
  readonly result: RateTimingSimulationResult;
}

export type RateTimingState = SimulationState<RateTimingStateData>;

/** Count spikes in the half-open observation window [startMs, startMs + durationMs). */
export function countSpikesInWindow(
  spikeTimesMs: readonly number[],
  startMs: number,
  durationMs: number,
): number {
  const endMs = startMs + durationMs;
  let count = 0;
  for (const time of spikeTimesMs) {
    if (time >= startMs - 1e-9 && time < endMs - 1e-9) count += 1;
  }
  return count;
}

/** Firing-rate estimate r = N_spikes / T with T in seconds. */
export function firingRateHz(spikeCount: number, durationMs: number): number {
  if (!(durationMs > 0)) return 0;
  return spikeCount / (durationMs / 1000);
}

function interspikeIntervals(spikeTimesMs: readonly number[]): number[] {
  const intervals: number[] = [];
  for (let index = 1; index < spikeTimesMs.length; index += 1) {
    intervals.push((spikeTimesMs[index] as number) - (spikeTimesMs[index - 1] as number));
  }
  return intervals;
}

function buildTrainAnalysis(
  id: RateTrainId,
  label: string,
  pattern: string,
  spikeTimesMs: readonly number[],
  windowStartMs: number,
  windowDurationMs: number,
): RateTimingTrainAnalysis {
  const spikeCountInWindow = countSpikesInWindow(spikeTimesMs, windowStartMs, windowDurationMs);
  return {
    id,
    label,
    pattern,
    spikeTimesMs: [...spikeTimesMs],
    spikeCountInWindow,
    rateHz: firingRateHz(spikeCountInWindow, windowDurationMs),
    spikeCountTotal: spikeTimesMs.length,
    rateTotalHz: firingRateHz(spikeTimesMs.length, RATE_TIMING_DURATION_MS),
    interspikeIntervalsMs: interspikeIntervals(spikeTimesMs),
  };
}

function sweepEntry(startMs: number, durationMs: number, label: string): RateWindowSweepEntry {
  const regularCount = countSpikesInWindow(RATE_TIMING_REGULAR_SPIKES_MS, startMs, durationMs);
  const burstyCount = countSpikesInWindow(RATE_TIMING_BURSTY_SPIKES_MS, startMs, durationMs);
  return {
    startMs,
    durationMs,
    endMs: startMs + durationMs,
    label,
    regularCount,
    burstyCount,
    regularRateHz: firingRateHz(regularCount, durationMs),
    burstyRateHz: firingRateHz(burstyCount, durationMs),
  };
}

const REFERENCE_WINDOWS: readonly { readonly startMs: number; readonly durationMs: number; readonly label: string }[] = [
  { startMs: 0, durationMs: 100, label: '0–100 ms' },
  { startMs: 0, durationMs: 200, label: '0–200 ms' },
  { startMs: 0, durationMs: 400, label: '0–400 ms (whole)' },
  { startMs: 100, durationMs: 300, label: '100–400 ms' },
  { startMs: 200, durationMs: 100, label: '200–300 ms' },
];

function buildRateTimingResult(
  params: RateTimingParameters,
  settings: SimulationSettings,
): RateTimingSimulationResult {
  const paramsSnapshot: RateTimingParameters = { ...params };
  const settingsSnapshot: SimulationSettings = { ...settings };
  const windowStartMs = paramsSnapshot.windowStartMs;
  const windowDurationMs = paramsSnapshot.windowDurationMs;
  const windowEndMs = windowStartMs + windowDurationMs;
  const regular = buildTrainAnalysis(
    'regular',
    'Regular train',
    'Evenly spaced: one spike every 50 ms',
    RATE_TIMING_REGULAR_SPIKES_MS,
    windowStartMs,
    windowDurationMs,
  );
  const bursty = buildTrainAnalysis(
    'bursty',
    'Bursty train',
    'Two bursts of four spikes separated by a 250 ms pause',
    RATE_TIMING_BURSTY_SPIKES_MS,
    windowStartMs,
    windowDurationMs,
  );
  return {
    modelId: RATE_TIMING_MODEL_ID,
    modelVersion: RATE_TIMING_MODEL_VERSION,
    seed: 0,
    settings: settingsSnapshot,
    completed: true,
    data: {
      durationMs: RATE_TIMING_DURATION_MS,
      windowStartMs,
      windowEndMs,
      windowDurationMs,
      trains: [regular, bursty],
      windowSweep: REFERENCE_WINDOWS.map((entry) =>
        sweepEntry(entry.startMs, entry.durationMs, entry.label),
      ),
      equalCountInWindow: regular.spikeCountInWindow === bursty.spikeCountInWindow,
      equalRateInWindow: Math.abs(regular.rateHz - bursty.rateHz) < 1e-9,
      stimulus: {
        onsetMs: 0,
        offsetMs: RATE_TIMING_DURATION_MS,
        amplitude: 1,
        label: 'Constant stimulus · 0–400 ms',
      },
      randomness: 'none',
      modelParameters: paramsSnapshot,
    },
  };
}

export function summarizeRateTimingResult(result: RateTimingSimulationResult): RateTimingRunSummary {
  const data = result.data;
  const regular = data.trains[0] as RateTimingTrainAnalysis;
  const bursty = data.trains[1] as RateTimingTrainAnalysis;
  return {
    windowStartMs: data.windowStartMs,
    windowDurationMs: data.windowDurationMs,
    windowEndMs: data.windowEndMs,
    regularCountInWindow: regular.spikeCountInWindow,
    burstyCountInWindow: bursty.spikeCountInWindow,
    regularRateHz: regular.rateHz,
    burstyRateHz: bursty.rateHz,
    regularTotalCount: regular.spikeCountTotal,
    burstyTotalCount: bursty.spikeCountTotal,
    regularWholeRateHz: regular.rateTotalHz,
    burstyWholeRateHz: bursty.rateTotalHz,
    equalCountInWindow: data.equalCountInWindow,
    equalRateInWindow: data.equalRateInWindow,
    randomness: 'none',
  };
}

export function initializeRateTimingSimulation(
  params: RateTimingParameters,
  settings: SimulationSettings = RATE_TIMING_DEFAULT_SETTINGS,
): RateTimingState {
  const validation = validateRateTimingConfiguration(params, settings);
  if (!validation.valid) {
    const reasons = validation.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(' ');
    throw new Error(`Invalid rate-versus-timing configuration. ${reasons}`);
  }
  const result = buildRateTimingResult(params, settings);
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

/** Batch model: the analysis is atomic, so `step` advances nothing. */
export function stepRateTimingSimulation(
  state: RateTimingState,
  dt: number,
  _params: RateTimingParameters,
): RateTimingState {
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new RangeError('Timestep dt must be a finite number greater than zero.');
  }
  return state;
}

export function getRateTimingResults(state: RateTimingState): RateTimingSimulationResult {
  return state.data.result;
}

export function runRateTimingSimulation(
  params: RateTimingParameters,
  settings: SimulationSettings = RATE_TIMING_DEFAULT_SETTINGS,
): RateTimingSimulationResult {
  return initializeRateTimingSimulation(params, settings).data.result;
}

export const rateTimingModel: SimulationModel<
  RateTimingParameters,
  RateTimingSimulationResult,
  RateTimingState
> = {
  id: RATE_TIMING_MODEL_ID,
  name: RATE_TIMING_MODEL_NAME,
  version: RATE_TIMING_MODEL_VERSION,
  description:
    'Compares two constructed spike trains with the same total spike count (8 in 400 ms, 20 Hz) but different temporal patterns. Computes half-open observation-window spike counts and firing-rate estimates r = N/T, exposes spike times and intervals, and shows that the rate estimate depends on the window while timing information distinguishes the trains.',
  parameters: RATE_TIMING_PARAMETER_SPECS,
  references: ['maass-1997', 'gerstner-2014', 'buzsaki-draguhn-2004', 'dayan-abbott-2001'],
  limitations: [
    'Two hand-constructed spike trains over 400 ms, not recorded or simulated neural activity.',
    'Only one pair of patterns is compared; the example illustrates the rate-versus-timing distinction, not a general population code.',
    'Rate is a single-window estimate r = N/T. The window is chosen by the user; real analyses must justify their window.',
    'Rate coding and spike-timing coding are complementary descriptions of real neural activity, not mutually exclusive alternatives.',
    'The trains contain no noise, refractory constraints, or correlations between neurons.',
  ],
  validate(params: RateTimingParameters) {
    return validateRateTimingParameters(params);
  },
  initialize(params: RateTimingParameters, _seed: number) {
    return initializeRateTimingSimulation(params, RATE_TIMING_DEFAULT_SETTINGS);
  },
  step(state: RateTimingState, dt: number, params: RateTimingParameters) {
    return stepRateTimingSimulation(state, dt, params);
  },
  getResults(state: RateTimingState) {
    return getRateTimingResults(state);
  },
};

export {
  DEFAULT_RATE_TIMING_PARAMETERS,
  RATE_TIMING_DEFAULT_SETTINGS,
  RATE_TIMING_EXPERIMENT_ID,
  validateRateTimingSettings,
};
