import type {
  SimulationModel,
  SimulationResult,
  SimulationSettings,
  SimulationState,
} from '../../core/simulation';
import {
  DEFAULT_LIF_PARAMETERS,
  DEFAULT_LIF_SETTINGS,
  LIF_MODEL_ID,
  LIF_MODEL_NAME,
  LIF_MODEL_VERSION,
  LIF_PARAMETER_SPECS,
  TIME_EPSILON,
  inputCurrentAt,
  nextProtocolBoundaryAfter,
  validateLifConfiguration,
  validateLifParameters,
  validateLifSettings,
  type LifParameters,
} from './parameters';

/**
 * Leaky integrate-and-fire neuron model.
 *
 * Subthreshold dynamics for constant input current I:
 *   τ_m dV/dt = −(V − V_rest) + R I
 *   V_∞ = V_rest + R I
 *   V(t + Δt) = V_∞ + (V(t) − V_∞) exp(−Δt / τ_m)
 *
 * Spike rule: when V reaches V_th, a spike is recorded at the interpolated
 * crossing time, V is set to V_reset, and V is held at V_reset for τ_ref
 * (half-open interval [t_spike, t_spike + τ_ref)). Integration then resumes
 * from V_reset with I(t). No action-potential waveform is simulated.
 */

const MAX_SUBSTEPS_PER_STEP = 10_000;
const SAMPLE_CHUNK_SIZE = 256;

export interface LifSample {
  /** Sample time, ms. */
  readonly time: number;
  /** Membrane potential at the sample time, mV. */
  readonly voltage: number;
  /** Injected current at the sample time, nA. */
  readonly current: number;
}

export type LifSampleChunk = readonly LifSample[];

export interface LifStateData {
  readonly voltage: number;
  readonly refractoryRemaining: number;
  readonly spikeTimes: readonly number[];
  /** Persistent chunked sample buffer so each step copies only one small chunk. */
  readonly sampleChunks: readonly LifSampleChunk[];
  readonly seed: number;
  readonly params: LifParameters;
  readonly settings: SimulationSettings;
  readonly initialVoltage: number;
}

export type LifSimulationState = SimulationState<LifStateData>;

export interface LifResultData {
  /** Sample timestamps, ms (t = 0 and after every completed timestep). */
  readonly times: readonly number[];
  /** Membrane potential samples, mV. Same length as `times`. */
  readonly voltages: readonly number[];
  /** Injected current samples, nA. Same length as `times`. */
  readonly currents: readonly number[];
  /** Interpolated threshold-crossing times, ms. Strictly increasing. */
  readonly spikeTimes: readonly number[];
  readonly spikeCount: number;
  /** Mean firing rate over the whole simulated window: f = N / (T / 1000 Hz). */
  readonly firingRateHz: number;
  /** Consecutive spike-time differences, ms. Empty when fewer than two spikes. */
  readonly interspikeIntervalsMs: readonly number[];
  /** Mean ISI, ms. Null when fewer than two spikes (never invented). */
  readonly meanInterspikeIntervalMs: number | null;
  readonly durationMs: number;
  readonly dtMs: number;
  readonly initialVoltageMv: number;
  readonly finalVoltageMv: number;
  /** The LIF model is deterministic; no random seed is consumed. */
  readonly randomness: 'none';
  readonly modelParameters: LifParameters;
}

export type LifSimulationResult = SimulationResult<LifResultData>;

/** JSON-serializable summary stored inside reproducibility records and history. */
export interface LifRunSummary {
  readonly spikeCount: number;
  readonly firingRateHz: number;
  readonly meanInterspikeIntervalMs: number | null;
  readonly interspikeIntervalsMs: readonly number[];
  readonly spikeTimesMs: readonly number[];
  readonly finalVoltageMv: number;
  readonly sampleCount: number;
  readonly randomness: 'none';
}

export function summarizeLifResult(result: LifSimulationResult): LifRunSummary {
  const data = result.data;
  return {
    spikeCount: data.spikeCount,
    firingRateHz: data.firingRateHz,
    meanInterspikeIntervalMs: data.meanInterspikeIntervalMs,
    interspikeIntervalsMs: [...data.interspikeIntervalsMs],
    spikeTimesMs: [...data.spikeTimes],
    finalVoltageMv: data.finalVoltageMv,
    sampleCount: data.times.length,
    randomness: data.randomness,
  };
}

function appendSample(
  chunks: readonly LifSampleChunk[],
  sample: LifSample,
): readonly LifSampleChunk[] {
  if (chunks.length === 0) return [[sample]];
  const last = chunks[chunks.length - 1] as LifSampleChunk;
  if (last.length >= SAMPLE_CHUNK_SIZE) return [...chunks, [sample]];
  return [...chunks.slice(0, -1), [...last, sample]];
}

function flattenSamples(chunks: readonly LifSampleChunk[]): LifSample[] {
  const result: LifSample[] = [];
  for (const chunk of chunks) {
    for (const sample of chunk) result.push(sample);
  }
  return result;
}

/**
 * Build an initial state with explicit settings and initial voltage.
 * Throws when the initial voltage is not finite or is at/above threshold.
 */
export function initializeLifSimulation(
  params: LifParameters,
  settings: SimulationSettings = DEFAULT_LIF_SETTINGS,
  seed = 0,
  initialVoltage: number = params.restingPotential,
): LifSimulationState {
  if (!Number.isFinite(initialVoltage)) {
    throw new RangeError('Initial membrane potential must be a finite number.');
  }
  if (initialVoltage >= params.threshold) {
    throw new RangeError('Initial membrane potential must be below threshold.');
  }
  const paramsSnapshot: LifParameters = { ...params };
  const settingsSnapshot: SimulationSettings = { ...settings };
  const firstSample: LifSample = {
    time: 0,
    voltage: initialVoltage,
    current: inputCurrentAt(0, paramsSnapshot),
  };
  return {
    time: 0,
    step: 0,
    data: {
      voltage: initialVoltage,
      refractoryRemaining: 0,
      spikeTimes: [],
      sampleChunks: [[firstSample]],
      seed,
      params: paramsSnapshot,
      settings: settingsSnapshot,
      initialVoltage,
    },
  };
}

/**
 * Advance the LIF state by dt (ms). Pure: returns a new state and never
 * mutates the input state, its arrays, or params. A single step may contain
 * several spikes when dt is large; each crossing is recorded at its
 * interpolated time. Protocol boundaries inside the step split it into
 * piecewise-constant segments so the exact solution is used on each segment.
 */
export function stepLif(
  state: LifSimulationState,
  dt: number,
  params: LifParameters,
): LifSimulationState {
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new RangeError('Timestep dt must be a finite number greater than zero.');
  }
  const startTime = state.time;
  const endTime = startTime + dt;
  const timeConstant = params.membraneTimeConstant;
  const rest = params.restingPotential;
  const threshold = params.threshold;
  const reset = params.resetPotential;
  const resistance = params.membraneResistance;
  const refractoryPeriod = params.refractoryPeriod;

  let time = startTime;
  let voltage = state.data.voltage;
  let refractoryRemaining = state.data.refractoryRemaining;
  const newSpikes: number[] = [];
  let iterations = 0;

  while (endTime - time > TIME_EPSILON) {
    iterations += 1;
    if (iterations > MAX_SUBSTEPS_PER_STEP) {
      throw new RangeError(
        'A single LIF timestep produced too many internal events. Use a smaller timestep or a larger time constant.',
      );
    }

    // 1. Refractory clamp: hold V at V_reset for [t_spike, t_spike + τ_ref).
    if (refractoryRemaining > TIME_EPSILON) {
      const hold = Math.min(refractoryRemaining, endTime - time);
      voltage = reset;
      time += hold;
      refractoryRemaining -= hold;
      if (refractoryRemaining <= TIME_EPSILON) refractoryRemaining = 0;
      continue;
    }
    refractoryRemaining = 0;

    // 2. Guard: a state at or above threshold spikes at the current time.
    if (voltage >= threshold) {
      const spikeTime = time;
      const lastSpike = state.data.spikeTimes[state.data.spikeTimes.length - 1];
      if (lastSpike === undefined || spikeTime > lastSpike) newSpikes.push(spikeTime);
      voltage = reset;
      refractoryRemaining = refractoryPeriod;
      continue;
    }

    // 3. Piecewise-constant current segment [time, subEnd].
    const current = inputCurrentAt(time, params);
    const nextBoundary = nextProtocolBoundaryAfter(time, params);
    const subEnd =
      nextBoundary !== null && nextBoundary < endTime ? nextBoundary : endTime;
    const span = subEnd - time;
    if (span <= TIME_EPSILON) {
      time = subEnd;
      continue;
    }

    const vInfinity = rest + resistance * current;
    let crossingOffset: number | null = null;

    // Exact crossing time exists only when the equilibrium is above threshold
    // and the membrane is below threshold, moving toward it.
    if (vInfinity > threshold && voltage < threshold) {
      const numerator = threshold - vInfinity; // negative
      const denominator = voltage - vInfinity; // negative
      const ratio = numerator / denominator;
      if (Number.isFinite(ratio) && ratio > 0 && ratio < 1) {
        const offset = -timeConstant * Math.log(ratio);
        if (Number.isFinite(offset) && offset >= 0 && offset <= span + TIME_EPSILON) {
          crossingOffset = Math.min(offset, span);
        }
      }
    }

    if (crossingOffset !== null) {
      const spikeTime = time + crossingOffset;
      const lastSpike = state.data.spikeTimes[state.data.spikeTimes.length - 1];
      const previousNewSpike = newSpikes[newSpikes.length - 1];
      const lastRecorded = previousNewSpike ?? lastSpike;
      // Prevent duplicate events at the same timestamp.
      if (lastRecorded === undefined || spikeTime > lastRecorded + 0) {
        newSpikes.push(spikeTime);
      }
      voltage = reset;
      refractoryRemaining = refractoryPeriod;
      time += crossingOffset;
      continue;
    }

    // 4. No crossing: exact subthreshold solution over the segment.
    voltage = vInfinity + (voltage - vInfinity) * Math.exp(-span / timeConstant);
    if (!Number.isFinite(voltage)) {
      throw new RangeError('LIF integration produced a non-finite membrane potential.');
    }
    time = subEnd;
  }

  // Land exactly on the requested end time; any skipped remainder is < TIME_EPSILON.
  time = endTime;

  const spikeTimes =
    newSpikes.length > 0 ? [...state.data.spikeTimes, ...newSpikes] : state.data.spikeTimes;
  const paramsSnapshot =
    params === state.data.params ? state.data.params : ({ ...params } as LifParameters);
  const sample: LifSample = {
    time,
    voltage,
    current: inputCurrentAt(time, paramsSnapshot),
  };

  return {
    time,
    step: state.step + 1,
    data: {
      ...state.data,
      voltage,
      refractoryRemaining,
      spikeTimes,
      sampleChunks: appendSample(state.data.sampleChunks, sample),
      params: paramsSnapshot,
    },
  };
}

/** Extract the complete structured result from a state (pure). */
export function getLifResults(state: LifSimulationState): LifSimulationResult {
  const data = state.data;
  const samples = flattenSamples(data.sampleChunks);
  const times = samples.map((sample) => sample.time);
  const voltages = samples.map((sample) => sample.voltage);
  const currents = samples.map((sample) => sample.current);
  const spikeTimes = [...data.spikeTimes];
  const spikeCount = spikeTimes.length;
  const durationMs = state.time;
  const firingRateHz = spikeCount === 0 || durationMs <= 0 ? 0 : spikeCount / (durationMs / 1000);

  const interspikeIntervalsMs: number[] = [];
  for (let index = 1; index < spikeTimes.length; index += 1) {
    interspikeIntervalsMs.push((spikeTimes[index] as number) - (spikeTimes[index - 1] as number));
  }
  const meanInterspikeIntervalMs =
    interspikeIntervalsMs.length === 0
      ? null
      : interspikeIntervalsMs.reduce((sum, value) => sum + value, 0) /
        interspikeIntervalsMs.length;

  const configuredDuration = data.settings.duration;
  const completed =
    Number.isFinite(configuredDuration) &&
    configuredDuration > 0 &&
    state.time >= configuredDuration - 1e-6;

  return {
    modelId: LIF_MODEL_ID,
    modelVersion: LIF_MODEL_VERSION,
    seed: data.seed,
    settings: { ...data.settings },
    completed,
    data: {
      times,
      voltages,
      currents,
      spikeTimes,
      spikeCount,
      firingRateHz,
      interspikeIntervalsMs,
      meanInterspikeIntervalMs,
      durationMs,
      dtMs: data.settings.dt,
      initialVoltageMv: data.initialVoltage,
      finalVoltageMv: data.voltage,
      randomness: 'none',
      modelParameters: { ...data.params },
    },
  };
}

export interface LifRunOptions {
  /** Seed recorded in the result. LIF is deterministic and does not use it. */
  readonly seed?: number;
  /** Initial membrane potential in mV. Defaults to the resting potential. */
  readonly initialVoltage?: number;
}

/**
 * Run a full LIF simulation. Pure and deterministic. Throws when the
 * configuration is invalid; call validateLifConfiguration first in UI code.
 */
export function runLifSimulation(
  params: LifParameters,
  settings: SimulationSettings = DEFAULT_LIF_SETTINGS,
  options: LifRunOptions = {},
): LifSimulationResult {
  const seed = options.seed ?? 0;
  const initialVoltage = options.initialVoltage ?? params.restingPotential;
  const validation = validateLifConfiguration(params, settings, initialVoltage);
  if (!validation.valid) {
    const reasons = validation.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(' ');
    throw new Error(`Invalid LIF configuration. ${reasons}`);
  }
  if (!Number.isInteger(seed) || seed < 0) {
    throw new RangeError('Seed must be a non-negative integer.');
  }

  let state = initializeLifSimulation(params, settings, seed, initialVoltage);
  const stepCount = Math.max(1, Math.ceil(settings.duration / settings.dt - TIME_EPSILON));
  for (let index = 0; index < stepCount; index += 1) {
    const targetTime =
      index === stepCount - 1
        ? settings.duration
        : Math.min((index + 1) * settings.dt, settings.duration);
    const stepDt = targetTime - state.time;
    if (stepDt <= TIME_EPSILON) break;
    state = stepLif(state, stepDt, params);
  }
  return getLifResults(state);
}

export const lifNeuronModel: SimulationModel<
  LifParameters,
  LifSimulationResult,
  LifSimulationState
> = {
  id: LIF_MODEL_ID,
  name: LIF_MODEL_NAME,
  version: LIF_MODEL_VERSION,
  description:
    'Single-compartment leaky integrate-and-fire neuron with exact subthreshold integration, interpolated threshold crossings, a range of injected-current protocols, and a refractory clamp. Deterministic; no ion-channel gating or action-potential waveform.',
  parameters: LIF_PARAMETER_SPECS,
  references: ['gerstner-2014', 'abbott-1999', 'hodgkin-huxley-1952', 'kandel-2021'],
  limitations: [
    'A point neuron: no dendrites, axon, or spatial extent, and no traveling action potential.',
    'A spike is a rule-based event when V reaches threshold. The action-potential waveform and ion-channel gating are not modeled.',
    'The passive membrane is linear. Voltage-gated currents, adaptation, bursting, and synaptic conductances are absent.',
    'Deterministic: no channel or synaptic noise is simulated. It shows single-neuron integration, not network computation.',
    'Injected current is piecewise constant. Inputs change only at protocol boundaries; arbitrary conductance waveforms are not supported.',
  ],
  validate(params: LifParameters) {
    return validateLifParameters(params);
  },
  initialize(params: LifParameters, seed: number) {
    return initializeLifSimulation(params, DEFAULT_LIF_SETTINGS, seed, params.restingPotential);
  },
  step(state: LifSimulationState, dt: number, params: LifParameters) {
    return stepLif(state, dt, params);
  },
  getResults(state: LifSimulationState) {
    return getLifResults(state);
  },
};

/** Re-exported helpers used by tests and documentation. */
export { validateLifConfiguration, validateLifParameters, validateLifSettings };
export { DEFAULT_LIF_PARAMETERS, DEFAULT_LIF_SETTINGS };
export { inputCurrentAt, nextProtocolBoundaryAfter };
