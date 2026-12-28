import type {
  SimulationModel,
  SimulationResult,
  SimulationSettings,
  SimulationState,
} from '../../core/simulation';
import { getLifResults, initializeLifSimulation, stepLif } from '../../neurons/lif';
import { mulberry32 } from '../../../utils/random';
import {
  DEFAULT_SPIKING_NETWORK_PARAMETERS,
  DEFAULT_SPIKING_NETWORK_SETTINGS,
  SPIKING_EXPERIMENT_ID,
  SPIKING_INPUT_COUNT,
  SPIKING_LIF_PARAMETERS,
  SPIKING_MODEL_ID,
  SPIKING_MODEL_NAME,
  SPIKING_MODEL_VERSION,
  SPIKING_OUTPUT_COUNT,
  SPIKING_PARAMETER_SPECS,
  SPIKING_RATE_KEYS,
  SPIKING_TAU_SYN_MS,
  SPIKING_WEIGHT_KEYS,
  validateSpikingNetworkConfiguration,
  validateSpikingNetworkParameters,
  validateSpikingNetworkSettings,
  type SpikingInputMode,
  type SpikingNetworkParameters,
} from './parameters';

/**
 * NEUROSYNTH Model B — simulation and summaries.
 *
 * Reuses the LIF scientific engine for every output neuron: each output's
 * synaptic current trace is computed here and injected step by step through
 * `initializeLifSimulation`, `stepLif`, and `getLifResults`. LIF threshold,
 * reset, refractory, and exact subthreshold integration are therefore shared
 * with NEUROGENESIS, not duplicated.
 */

export interface SpikingInputTrain {
  readonly inputIndex: number;
  readonly spikesMs: readonly number[];
}

export interface SpikingOutputNeuron {
  readonly outputIndex: number;
  /** Interpolated LIF threshold-crossing times, ms. */
  readonly spikesMs: readonly number[];
  /** Membrane potential at each sample time t = k · dt, mV (length stepCount + 1). */
  readonly voltagesMv: readonly number[];
  /** Synaptic current held over each step, nA (length stepCount + 1; index 0 is 0). */
  readonly synapticCurrentsNa: readonly number[];
  readonly spikeCount: number;
  /** Spike count divided by duration in seconds, Hz. */
  readonly rateHz: number;
  readonly firstSpikeMs: number | null;
}

export interface SpikingNetworkResultData {
  readonly inputMode: SpikingInputMode;
  readonly timesMs: readonly number[];
  readonly inputs: readonly SpikingInputTrain[];
  readonly outputs: readonly SpikingOutputNeuron[];
  readonly ratesHz: readonly number[];
  readonly weightsNa: readonly number[];
  readonly tauSynMs: number;
  readonly dtMs: number;
  readonly durationMs: number;
  readonly stepCount: number;
  readonly seedUsed: number | null;
  readonly randomness: 'none' | 'seeded';
  readonly modelParameters: SpikingNetworkParameters;
}

export type SpikingNetworkSimulationResult = SimulationResult<SpikingNetworkResultData>;

/** Compact JSON-serializable summary stored in reproducibility records and history. */
export interface SpikingNetworkRunSummary {
  readonly inputMode: SpikingInputMode;
  readonly ratesHz: readonly number[];
  readonly weightsNa: readonly number[];
  readonly seedUsed: number | null;
  readonly randomness: 'none' | 'seeded';
  readonly dtMs: number;
  readonly durationMs: number;
  readonly tauSynMs: number;
  readonly inputSpikeCounts: readonly number[];
  readonly outputSpikeCounts: readonly number[];
  readonly outputRatesHz: readonly number[];
  readonly firstOutputSpikeMs: readonly (number | null)[];
}

export interface SpikingNetworkStateData {
  readonly params: SpikingNetworkParameters;
  readonly settings: SimulationSettings;
  readonly result: SpikingNetworkSimulationResult;
}

export type SpikingNetworkState = SimulationState<SpikingNetworkStateData>;

export interface InputSpikeTrainSet {
  readonly trains: readonly (readonly number[])[];
  readonly seedUsed: number | null;
  readonly randomness: 'none' | 'seeded';
}

/**
 * Generate the three input spike trains. Regular trains are deterministic and
 * use no seed; Poisson trains use mulberry32(seed) in input order 1, 2, 3 with
 * exponential intervals −ln(1 − u) · 1000 / rate ms.
 */
export function generateInputSpikeTrains(
  params: Pick<SpikingNetworkParameters, 'inputMode' | 'rate1Hz' | 'rate2Hz' | 'rate3Hz' | 'seed'>,
  durationMs: number,
): InputSpikeTrainSet {
  const rates = [params.rate1Hz, params.rate2Hz, params.rate3Hz];
  const trains: number[][] = [];
  if (params.inputMode === 'regular') {
    for (const rate of rates) {
      const period = 1000 / rate;
      const spikes: number[] = [];
      let time = period / 2;
      while (time < durationMs - 1e-9) {
        spikes.push(time);
        time += period;
      }
      trains.push(spikes);
    }
    return { trains, seedUsed: null, randomness: 'none' };
  }
  const random = mulberry32(params.seed);
  for (const rate of rates) {
    const meanIntervalMs = 1000 / rate;
    const spikes: number[] = [];
    let time = 0;
    for (let guard = 0; guard < 100000; guard += 1) {
      const draw = random();
      time += -Math.log(1 - draw) * meanIntervalMs;
      if (time >= durationMs - 1e-9) break;
      spikes.push(time);
    }
    trains.push(spikes);
  }
  return { trains, seedUsed: params.seed, randomness: 'seeded' };
}

/**
 * Synaptic current trace for one output neuron, held constant over each LIF
 * step. `weights` has one entry per input train (nA). `currents[k]` is the
 * current over the step from t = k·dt to (k + 1)·dt, computed with the exact
 * exponential-decay-plus-event-increment recurrence documented in parameters.ts.
 */
export function computeSynapticCurrentTrace(
  trains: readonly (readonly number[])[],
  weights: readonly number[],
  tauSynMs: number,
  dtMs: number,
  stepCount: number,
): number[] {
  const decay = Math.exp(-dtMs / tauSynMs);
  const pointers = trains.map(() => 0);
  const currents: number[] = [];
  let current = 0;
  for (let step = 0; step < stepCount; step += 1) {
    const stepEnd = (step + 1) * dtMs;
    current *= decay;
    for (let input = 0; input < trains.length; input += 1) {
      const train = trains[input] as readonly number[];
      const weight = weights[input] as number;
      let pointer = pointers[input] as number;
      while (pointer < train.length && (train[pointer] as number) <= stepEnd + 1e-9) {
        const spikeTime = train[pointer] as number;
        const age = Math.max(0, stepEnd - spikeTime);
        current += weight * Math.exp(-age / tauSynMs);
        pointer += 1;
      }
      pointers[input] = pointer;
    }
    currents.push(current);
  }
  return currents;
}

function buildSpikingResult(
  params: SpikingNetworkParameters,
  settings: SimulationSettings,
): SpikingNetworkSimulationResult {
  const paramsSnapshot: SpikingNetworkParameters = { ...params };
  const settingsSnapshot: SimulationSettings = { ...settings };
  const dtMs = settingsSnapshot.dt;
  const durationMs = settingsSnapshot.duration;
  const stepCount = Math.round(durationMs / dtMs);
  const trainSet = generateInputSpikeTrains(paramsSnapshot, durationMs);
  const weightsNa = SPIKING_WEIGHT_KEYS.map((key) => paramsSnapshot[key]);
  const timesMs: number[] = [];
  for (let step = 0; step <= stepCount; step += 1) timesMs.push(step * dtMs);

  const outputs: SpikingOutputNeuron[] = [];
  for (let outputIndex = 0; outputIndex < SPIKING_OUTPUT_COUNT; outputIndex += 1) {
    const weights = SPIKING_WEIGHT_KEYS.slice(
      outputIndex * SPIKING_INPUT_COUNT,
      (outputIndex + 1) * SPIKING_INPUT_COUNT,
    ).map((key) => paramsSnapshot[key]);
    const stepCurrents = computeSynapticCurrentTrace(
      trainSet.trains,
      weights,
      SPIKING_TAU_SYN_MS,
      dtMs,
      stepCount,
    );
    let state = initializeLifSimulation(
      SPIKING_LIF_PARAMETERS,
      settingsSnapshot,
      0,
      SPIKING_LIF_PARAMETERS.restingPotential,
    );
    for (let step = 0; step < stepCount; step += 1) {
      const stepParams = {
        ...SPIKING_LIF_PARAMETERS,
        inputProtocol: 'constant' as const,
        currentAmplitude: stepCurrents[step] as number,
      };
      state = stepLif(state, dtMs, stepParams);
    }
    const lif = getLifResults(state);
    const spikesMs = [...lif.data.spikeTimes];
    const rateHz = durationMs > 0 ? spikesMs.length / (durationMs / 1000) : 0;
    outputs.push({
      outputIndex,
      spikesMs,
      voltagesMv: [...lif.data.voltages],
      synapticCurrentsNa: [0, ...stepCurrents],
      spikeCount: spikesMs.length,
      rateHz,
      firstSpikeMs: spikesMs[0] ?? null,
    });
  }

  return {
    modelId: SPIKING_MODEL_ID,
    modelVersion: SPIKING_MODEL_VERSION,
    seed: trainSet.seedUsed ?? 0,
    settings: settingsSnapshot,
    completed: true,
    data: {
      inputMode: paramsSnapshot.inputMode,
      timesMs,
      inputs: trainSet.trains.map((spikes, inputIndex) => ({
        inputIndex,
        spikesMs: [...spikes],
      })),
      outputs,
      ratesHz: SPIKING_RATE_KEYS.map((key) => paramsSnapshot[key]),
      weightsNa,
      tauSynMs: SPIKING_TAU_SYN_MS,
      dtMs,
      durationMs,
      stepCount,
      seedUsed: trainSet.seedUsed,
      randomness: trainSet.randomness,
      modelParameters: paramsSnapshot,
    },
  };
}

export function summarizeSpikingNetworkResult(
  result: SpikingNetworkSimulationResult,
): SpikingNetworkRunSummary {
  const data = result.data;
  return {
    inputMode: data.inputMode,
    ratesHz: [...data.ratesHz],
    weightsNa: [...data.weightsNa],
    seedUsed: data.seedUsed,
    randomness: data.randomness,
    dtMs: data.dtMs,
    durationMs: data.durationMs,
    tauSynMs: data.tauSynMs,
    inputSpikeCounts: data.inputs.map((input) => input.spikesMs.length),
    outputSpikeCounts: data.outputs.map((output) => output.spikeCount),
    outputRatesHz: data.outputs.map((output) => output.rateHz),
    firstOutputSpikeMs: data.outputs.map((output) => output.firstSpikeMs),
  };
}

/** Batch initialisation: validate and compute the complete spiking-network result. */
export function initializeSpikingNetworkSimulation(
  params: SpikingNetworkParameters,
  settings: SimulationSettings = DEFAULT_SPIKING_NETWORK_SETTINGS,
): SpikingNetworkState {
  const validation = validateSpikingNetworkConfiguration(params, settings);
  if (!validation.valid) {
    const reasons = validation.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(' ');
    throw new Error(`Invalid spiking network configuration. ${reasons}`);
  }
  const result = buildSpikingResult(params, settings);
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

/** Batch model: the network is integrated atomically, so `step` advances nothing. */
export function stepSpikingNetworkSimulation(
  state: SpikingNetworkState,
  dt: number,
  _params: SpikingNetworkParameters,
): SpikingNetworkState {
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new RangeError('Timestep dt must be a finite number greater than zero.');
  }
  return state;
}

export function getSpikingNetworkResults(state: SpikingNetworkState): SpikingNetworkSimulationResult {
  return state.data.result;
}

/** Run the complete spiking-network experiment. Pure for fixed parameters and settings. */
export function runSpikingNetworkSimulation(
  params: SpikingNetworkParameters,
  settings: SimulationSettings = DEFAULT_SPIKING_NETWORK_SETTINGS,
): SpikingNetworkSimulationResult {
  return initializeSpikingNetworkSimulation(params, settings).data.result;
}

export const spikingNetworkModel: SimulationModel<
  SpikingNetworkParameters,
  SpikingNetworkSimulationResult,
  SpikingNetworkState
> = {
  id: SPIKING_MODEL_ID,
  name: SPIKING_MODEL_NAME,
  version: SPIKING_MODEL_VERSION,
  description:
    'Three input spike trains (regular or seeded Poisson) drive two LIF output neurons through current-based exponential synapses (τ_s dI_s/dt = −I_s, I_s(t⁺) = I_s(t⁻) + w). Reuses the LIF engine for membrane integration, threshold crossings, reset, and refractoriness. Seeded only for Poisson input.',
  parameters: SPIKING_PARAMETER_SPECS,
  references: ['maass-1997', 'gerstner-2014', 'dayan-abbott-2001', 'kandel-2021'],
  limitations: [
    'A hand-built feedforward network of three inputs and two output neurons. It is not a cortical circuit and says nothing about how the brain is wired.',
    'Synapses are current-based and exponential with a fixed 10 ms decay. There is no conductance-based reversal potential, short-term plasticity, or inhibition beyond negative weights.',
    'Input spikes arrive with no jitter beyond the selected train; Poisson trains are homogeneous and independent (no shared drive or correlations).',
    'Synaptic current is held constant over each LIF timestep, so sub-step input timing is approximated. Smaller dt resolves it more finely.',
    'Output neurons do not adapt, oscillate, or connect to each other; all spikes come from the shared LIF threshold and reset rule.',
    'Output firing is a deterministic consequence of the inputs and weights (given the seed for Poisson mode). It does not demonstrate learning.',
  ],
  validate(params: SpikingNetworkParameters) {
    return validateSpikingNetworkParameters(params);
  },
  initialize(params: SpikingNetworkParameters, _seed: number) {
    return initializeSpikingNetworkSimulation(params, DEFAULT_SPIKING_NETWORK_SETTINGS);
  },
  step(state: SpikingNetworkState, dt: number, params: SpikingNetworkParameters) {
    return stepSpikingNetworkSimulation(state, dt, params);
  },
  getResults(state: SpikingNetworkState) {
    return getSpikingNetworkResults(state);
  },
};

export {
  DEFAULT_SPIKING_NETWORK_PARAMETERS,
  SPIKING_EXPERIMENT_ID,
  validateSpikingNetworkSettings,
};
