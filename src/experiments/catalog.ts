/**
 * DISCOVERY experiment-model catalog.
 *
 * This module is the single integration point between DISCOVERY and the
 * existing scientific engine. It does NOT implement scientific models: every
 * run calls the model's existing runner and validator with the model's real
 * parameter schema, settings and initial conditions. NEUROSCAPE is not listed
 * because it is an anatomy explorer, not a registered computational model.
 */
import type {
  SimulationParameterSpec,
  SimulationParameterValue,
  SimulationParameters,
  SimulationSettings,
  ValidationResult,
} from '@/engine/core';
import { ENGINE_SPEC_VERSION } from '@/engine/core';
import {
  DEFAULT_LIF_PARAMETERS,
  DEFAULT_LIF_SETTINGS,
  LIF_MODEL_ID,
  lifNeuronModel,
  runLifSimulation,
  summarizeLifResult,
  validateLifConfiguration,
  type LifParameters,
} from '@/engine/neurons/lif';
import {
  DEFAULT_STDP_PARAMETERS,
  DEFAULT_STDP_SETTINGS,
  STDP_MAX_PAIRS,
  STDP_PROTOCOL_WINDOW_MS,
  STDP_MODEL_ID,
  runStdpSimulation,
  stdpModel,
  summarizeStdpResult,
  validateStdpConfiguration,
  type StdpParameters,
} from '@/engine/synapses/stdp';
import {
  DEFAULT_HOPFIELD_PARAMETERS,
  DEFAULT_HOPFIELD_SETTINGS,
  HOPFIELD_MAX_ITERATIONS,
  HOPFIELD_MAX_SEED,
  HOPFIELD_MODEL_ID,
  hopfieldModel,
  runHopfieldSimulation,
  summarizeHopfieldResult,
  validateHopfieldConfiguration,
  type HopfieldParameters,
} from '@/engine/networks/hopfield';
import {
  ARTIFICIAL_MAX_SEED,
  DEFAULT_ARTIFICIAL_PARAMETERS,
  artificialSettingsFor,
  runArtificialSimulation,
  summarizeArtificialResult,
  validateArtificialConfiguration,
  artificialNetworkModel,
  type ArtificialNetworkParameters,
} from '@/engine/learning/artificial';
import {
  DEFAULT_SPIKING_NETWORK_PARAMETERS,
  DEFAULT_SPIKING_NETWORK_SETTINGS,
  SPIKING_MAX_SEED,
  runSpikingNetworkSimulation,
  spikingNetworkModel,
  summarizeSpikingNetworkResult,
  validateSpikingNetworkConfiguration,
  type SpikingNetworkParameters,
} from '@/engine/networks/spiking';
import {
  DEFAULT_RATE_TIMING_PARAMETERS,
  RATE_TIMING_DEFAULT_SETTINGS,
  runRateTimingSimulation,
  rateTimingModel,
  summarizeRateTimingResult,
  validateRateTimingConfiguration,
  type RateTimingParameters,
} from '@/engine/networks/rate-coding';
import {
  DDM_MAX_SEED,
  DEFAULT_DDM_PARAMETERS,
  DEFAULT_DDM_SETTINGS,
  runDdmSimulation,
  ddmModel,
  summarizeDdmResult,
  validateDdmConfiguration,
  type DdmParameters,
} from '@/engine/cognition/ddm';
import {
  DEFAULT_WAVES_PARAMETERS,
  runWavesSimulation,
  summarizeWavesResult,
  validateWavesConfiguration,
  wavesModel,
  wavesSettingsFor,
  type WavesParameters,
} from '@/engine/signals/waves';
import {
  BASAL_GANGLIA_POPULATION_IDS,
  DEFAULT_BASAL_GANGLIA_PARAMETERS,
  DEFAULT_BASAL_GANGLIA_SETTINGS,
  runBasalGangliaSimulation,
  basalGangliaModel,
  summarizeBasalGangliaResult,
  validateBasalGangliaConfiguration,
  type BasalGangliaParameters,
} from '@/engine/networks/basal-ganglia';
import {
  DEFAULT_NEUROCHEM_PARAMETERS,
  DEFAULT_NEUROCHEM_SETTINGS,
  runNeurochemSimulation,
  neurochemModel,
  summarizeNeurochemResult,
  validateNeurochemConfiguration,
  type NeurochemParameters,
} from '@/engine/synapses/neurochem';
import { formatDecimal, formatSigned } from '@/utils/format';
import type {
  ChartSeries,
  ExperimentModelAdapter,
  ExperimentOrigin,
  ExperimentOutput,
  ExperimentRecord,
  ExperimentRunPayload,
  ExperimentSummary,
  JsonValue,
  MetricRow,
  SeedSpec,
} from './types';

/* ------------------------------------------------------------------ helpers */

function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => cloneValue(item)) as unknown as T;
  if (value !== null && typeof value === 'object') {
    const copy: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) copy[key] = cloneValue(item);
    return copy as T;
  }
  return value;
}

function cloneParams<T extends SimulationParameters>(params: T): T {
  return cloneValue(params);
}

function cloneSettings(settings: SimulationSettings): SimulationSettings {
  return { ...settings };
}

function asSummary(value: unknown): ExperimentSummary {
  return value as unknown as ExperimentSummary;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isIntegerBetween(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isFiniteNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every(isFiniteNumber);
}

function isNumberOrNull(value: unknown): value is number | null {
  return value === null || isFiniteNumber(value);
}

function isJsonSafe(value: unknown, depth = 0): boolean {
  if (depth > 12) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 100000 && value.every((item) => isJsonSafe(item, depth + 1));
  if (isObject(value)) {
    const entries = Object.entries(value);
    return entries.length <= 500 && entries.every(([key, item]) => key.length <= 200 && isJsonSafe(item, depth + 1));
  }
  return false;
}

/** Evenly spaced display downsampling. Every stored point is an actual result sample. */
export function sampleIndices(length: number, maxPoints = 240): number[] {
  if (!Number.isInteger(length) || length <= 0) return [];
  if (length <= maxPoints) return Array.from({ length }, (_, index) => index);
  if (maxPoints <= 1) return [0];
  const indices: number[] = [];
  for (let index = 0; index < maxPoints; index += 1) {
    indices.push(Math.round((index * (length - 1)) / (maxPoints - 1)));
  }
  return [...new Set(indices)];
}

function pairedSeries(
  label: string,
  xLabel: string,
  yLabel: string,
  xs: readonly number[],
  ys: readonly number[],
  maxPoints = 240,
): ChartSeries {
  const indices = sampleIndices(Math.min(xs.length, ys.length), maxPoints);
  return {
    label,
    xLabel,
    yLabel,
    points: indices.map((index) => ({ x: xs[index] as number, y: ys[index] as number })),
  };
}

function num(summary: ExperimentSummary, key: string): number | null {
  const value = (summary as unknown as Record<string, unknown>)[key];
  return isFiniteNumber(value) ? value : null;
}

function str(summary: ExperimentSummary, key: string): string | null {
  const value = (summary as unknown as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : null;
}

function bool(summary: ExperimentSummary, key: string): boolean | null {
  const value = (summary as unknown as Record<string, unknown>)[key];
  return typeof value === 'boolean' ? value : null;
}

function arr(summary: ExperimentSummary, key: string): unknown {
  return (summary as unknown as Record<string, unknown>)[key];
}

function numberList(summary: ExperimentSummary, key: string): number[] {
  const value = arr(summary, key);
  return isFiniteNumberArray(value) ? value : [];
}

function fractionPercent(value: number | null): string {
  return value === null ? '—' : `${formatDecimal(value * 100, 2)}%`;
}

function metric(label: string, value: string): MetricRow {
  return { label, value };
}

function outputArray(output: ExperimentOutput | null, key: string): number[] | null {
  if (!output) return null;
  const value = (output as unknown as Record<string, unknown>)[key];
  return isFiniteNumberArray(value) ? value : null;
}

const NO_SEED: SeedSpec = {
  mode: 'none',
  parameterKey: null,
  label: 'Deterministic',
  description: 'This model consumes no randomness. The stored seed is 0 for schema compatibility and is unused.',
  isSeeded: () => false,
};

/* ------------------------------------------------------------------ adapters */

const LIF_ADAPTER: ExperimentModelAdapter = {
  modelId: LIF_MODEL_ID,
  modelVersion: lifNeuronModel.version,
  modelName: lifNeuronModel.name,
  laboratoryId: 'neurogenesis',
  laboratoryName: 'NEUROGENESIS',
  description: lifNeuronModel.description,
  references: lifNeuronModel.references,
  limitations: lifNeuronModel.limitations,
  parameters: lifNeuronModel.parameters as readonly SimulationParameterSpec[],
  defaults: cloneParams(DEFAULT_LIF_PARAMETERS),
  settingsMode: 'editable',
  defaultSettings: () => cloneSettings(DEFAULT_LIF_SETTINGS),
  settingsFields: [
    { key: 'dt', label: 'Timestep', symbol: 'Δt', unit: 'ms', min: 0.05, max: 1, step: 0.05, hint: 'Integration step, 0.05–1 ms.' },
    { key: 'duration', label: 'Simulation duration', symbol: 'T', unit: 'ms', min: 50, max: 2000, step: 10, hint: 'Total simulated window, 50–2000 ms.' },
  ],
  seed: NO_SEED,
  initialCondition: {
    key: 'voltage',
    label: 'Initial membrane potential',
    symbol: 'V(0)',
    unit: 'mV',
    min: -90,
    max: -20,
    step: 0.5,
    hint: 'Must be below threshold. Defaults to the resting potential from the model parameters.',
  },
  defaultInitialValue: (params) => (params as unknown as LifParameters).restingPotential,
  buildInitialConditions(params, initialValue) {
    const p = params as unknown as LifParameters;
    return { voltage: initialValue ?? p.restingPotential };
  },
  validate(params, settings, initialValue) {
    const p = params as unknown as LifParameters;
    return validateLifConfiguration(p, settings, initialValue ?? p.restingPotential);
  },
  run(params, settings, initialValue) {
    const p = params as unknown as LifParameters;
    const initialVoltage = initialValue ?? p.restingPotential;
    const result = runLifSimulation(p, settings, { seed: 0, initialVoltage });
    const summary = summarizeLifResult(result);
    const data = result.data;
    const indices = sampleIndices(data.times.length);
    return {
      result,
      summary: asSummary(summary),
      output: {
        kind: 'lif',
        timesMs: indices.map((index) => data.times[index] as number),
        voltagesMv: indices.map((index) => data.voltages[index] as number),
        currentsNa: indices.map((index) => data.currents[index] as number),
        spikeTimesMs: [...data.spikeTimes],
      },
      seed: 0,
      randomness: 'deterministic',
      stepCount: Math.max(0, data.times.length - 1),
    };
  },
  metrics(summary) {
    const meanIsi = num(summary, 'meanInterspikeIntervalMs');
    return [
      metric('Spike count', String(num(summary, 'spikeCount') ?? '—')),
      metric('Mean firing rate', `${formatDecimal(num(summary, 'firingRateHz') ?? NaN, 3)} Hz`),
      metric('Mean interspike interval', meanIsi === null ? '— (fewer than 2 spikes)' : `${formatDecimal(meanIsi, 3)} ms`),
      metric('Final membrane potential', `${formatDecimal(num(summary, 'finalVoltageMv') ?? NaN, 2)} mV`),
    ];
  },
  interpret(summary, _output, params, _settings, initialConditions) {
    const p = params as unknown as LifParameters;
    const spikes = num(summary, 'spikeCount') ?? 0;
    const rate = num(summary, 'firingRateHz') ?? 0;
    const meanIsi = num(summary, 'meanInterspikeIntervalMs');
    const initial = (initialConditions.voltage as number | undefined) ?? p.restingPotential;
    const lines: string[] = [];
    lines.push(
      spikes === 0
        ? 'No threshold crossings were recorded in this window: with these parameters and inputs, the modelled membrane stayed below threshold.'
        : `The model recorded ${spikes} ${spikes === 1 ? 'spike' : 'spikes'} (${formatDecimal(rate, 3)} Hz over the simulated window).`,
    );
    lines.push(
      meanIsi === null
        ? 'A mean interspike interval is not defined with fewer than two spikes, so no interval average is reported.'
        : `The mean interspike interval is ${formatDecimal(meanIsi, 3)} ms. In this deterministic LIF model it reflects the integration of the injected current between threshold crossings and reset.`,
    );
    lines.push(
      `The run started at ${formatDecimal(initial, 2)} mV and ended at ${formatDecimal(num(summary, 'finalVoltageMv') ?? NaN, 2)} mV. These are simulated values from the LIF rule, not measurements and not an action-potential waveform.`,
    );
    return lines;
  },
  validateSummary(value) {
    if (!isObject(value)) return false;
    if (!isJsonSafe(value)) return false;
    if (!isIntegerBetween(value.spikeCount, 0)) return false;
    if (!isFiniteNumber(value.firingRateHz) || value.firingRateHz < 0) return false;
    if (!isNumberOrNull(value.meanInterspikeIntervalMs)) return false;
    if (!isFiniteNumberArray(value.interspikeIntervalsMs) || !isFiniteNumberArray(value.spikeTimesMs)) return false;
    if (!isFiniteNumber(value.finalVoltageMv)) return false;
    if (!isIntegerBetween(value.sampleCount, 1)) return false;
    return value.randomness === 'none';
  },
  validateOutput(output, params) {
    if (output === null) return true;
    if (!isObject(output) || output.kind !== 'lif') return false;
    const times = output.timesMs;
    const voltages = output.voltagesMv;
    const currents = output.currentsNa;
    if (!isFiniteNumberArray(times) || !isFiniteNumberArray(voltages) || !isFiniteNumberArray(currents)) return false;
    if (times.length !== voltages.length || times.length !== currents.length) return false;
    const spikes = output.spikeTimesMs;
    if (!isFiniteNumberArray(spikes)) return false;
    const threshold = (params as unknown as LifParameters).threshold;
    return spikes.every((time) => time >= 0 && Number.isFinite(threshold));
  },
  series(output) {
    const times = outputArray(output, 'timesMs');
    const voltages = outputArray(output, 'voltagesMv');
    const currents = outputArray(output, 'currentsNa');
    const result: ChartSeries[] = [];
    if (times && voltages) result.push(pairedSeries('Membrane potential', 'Time (ms)', 'V (mV)', times, voltages));
    if (times && currents) result.push(pairedSeries('Injected current', 'Time (ms)', 'I (nA)', times, currents));
    return result;
  },
};

const STDP_ADAPTER: ExperimentModelAdapter = {
  modelId: STDP_MODEL_ID,
  modelVersion: stdpModel.version,
  modelName: stdpModel.name,
  laboratoryId: 'memora',
  laboratoryName: 'MEMORA',
  description: stdpModel.description,
  references: stdpModel.references,
  limitations: stdpModel.limitations,
  parameters: stdpModel.parameters as readonly SimulationParameterSpec[],
  defaults: cloneParams(DEFAULT_STDP_PARAMETERS),
  settingsMode: 'editable',
  defaultSettings: () => cloneSettings(DEFAULT_STDP_SETTINGS),
  settingsFields: [
    { key: 'dt', label: 'Protocol timestep', symbol: 'Δt', unit: 'ms', min: 0.5, max: 5, step: 0.5, hint: 'Pair ordering is applied chronologically; pair results do not depend on dt.' },
    { key: 'duration', label: 'Protocol window', symbol: 'T', unit: 'ms', min: STDP_PROTOCOL_WINDOW_MS, max: 1000, step: 10, hint: 'Window covering all spike pairs (minimum 100 ms).' },
  ],
  seed: NO_SEED,
  initialCondition: null,
  defaultInitialValue: () => null,
  buildInitialConditions(params) {
    const p = params as unknown as StdpParameters;
    return { initialWeight: p.initialWeight };
  },
  validate(params, settings) {
    return validateStdpConfiguration(params as unknown as StdpParameters, settings);
  },
  run(params, settings) {
    const p = params as unknown as StdpParameters;
    const result = runStdpSimulation(p, settings, { seed: 0 });
    const summary = summarizeStdpResult(result);
    const data = result.data;
    const { xs, ys } = (() => {
      const indices = sampleIndices(data.weightTraceTimesMs.length);
      return {
        xs: indices.map((index) => data.weightTraceTimesMs[index] as number),
        ys: indices.map((index) => data.weightTraceWeights[index] as number),
      };
    })();
    return {
      result,
      summary: asSummary(summary),
      output: {
        kind: 'stdp',
        weightTraceTimesMs: xs,
        weightTraceWeights: ys,
        pairCount: data.pairCount,
        protocolWeightBefore: data.protocolWeightBefore,
        protocolWeightAfter: data.protocolWeightAfter,
      },
      seed: 0,
      randomness: 'deterministic',
      stepCount: 0,
    };
  },
  metrics(summary) {
    return [
      metric('Single-pair Δt', `${formatSigned(num(summary, 'deltaTMs') ?? NaN, 2)} ms`),
      metric('Single-pair change', formatSigned(num(summary, 'pairDeltaWeight') ?? NaN, 5)),
      metric('Pairs applied', String(num(summary, 'pairCount') ?? '—')),
      metric('Potentiation / depression / zero pairs', `${num(summary, 'potentiationPairs') ?? '—'} / ${num(summary, 'depressionPairs') ?? '—'} / ${num(summary, 'zeroPairs') ?? '—'}`),
      metric('Clipped pairs', String(num(summary, 'clippedPairs') ?? '—')),
      metric('Protocol weight', `${formatDecimal(num(summary, 'protocolWeightBefore') ?? NaN, 4)} → ${formatDecimal(num(summary, 'protocolWeightAfter') ?? NaN, 4)}`),
      metric('Observed weight change', formatSigned(num(summary, 'protocolWeightChange') ?? NaN, 5)),
    ];
  },
  interpret(summary, _output, params) {
    const p = params as unknown as StdpParameters;
    const deltaT = num(summary, 'deltaTMs') ?? p.postSpikeMs - p.preSpikeMs;
    const classification = str(summary, 'classification');
    const pairChange = num(summary, 'pairDeltaWeight') ?? 0;
    const lines: string[] = [];
    if (classification === 'potentiation') {
      lines.push(
        `The single evaluated pair has Δt = t_post − t_pre = ${formatSigned(deltaT, 2)} ms (pre before post), so the pair-based rule produces potentiation of ${formatSigned(pairChange, 5)} weight units before clipping.`,
      );
    } else if (classification === 'depression') {
      lines.push(
        `The single evaluated pair has Δt = t_post − t_pre = ${formatSigned(deltaT, 2)} ms (post before pre), so the pair-based rule produces depression of ${formatSigned(pairChange, 5)} weight units before clipping.`,
      );
    } else {
      lines.push('The single evaluated pair has Δt = 0 ms, which this convention maps to exactly zero weight change.');
    }
    lines.push(
      `The all-to-all protocol applied ${num(summary, 'pairCount') ?? 0} pairs in chronological order: ${num(summary, 'potentiationPairs') ?? 0} potentiating, ${num(summary, 'depressionPairs') ?? 0} depressing, and ${num(summary, 'zeroPairs') ?? 0} with zero timing difference. ${num(summary, 'clippedPairs') ?? 0} pair updates hit a weight bound.`,
    );
    lines.push(
      `The observed protocol weight moved from ${formatDecimal(num(summary, 'protocolWeightBefore') ?? NaN, 4)} to ${formatDecimal(num(summary, 'protocolWeightAfter') ?? NaN, 4)} (${formatSigned(num(summary, 'protocolWeightChange') ?? NaN, 5)}). Clipping means the net change need not equal the sum of raw window values. This is a phenomenological pair rule, not a measurement of synaptic strength.`,
    );
    return lines;
  },
  validateSummary(value) {
    if (!isObject(value) || !isJsonSafe(value)) return false;
    if (!isFiniteNumber(value.deltaTMs)) return false;
    if (!['potentiation', 'depression', 'none'].includes(String(value.classification))) return false;
    if (!isFiniteNumber(value.pairDeltaWeight)) return false;
    if (!isFiniteNumber(value.pairWeightBefore) || !isFiniteNumber(value.pairWeightAfter)) return false;
    if (typeof value.pairClipped !== 'boolean') return false;
    if (!isIntegerBetween(value.pairCount, 0, STDP_MAX_PAIRS)) return false;
    if (!isIntegerBetween(value.potentiationPairs, 0, STDP_MAX_PAIRS)) return false;
    if (!isIntegerBetween(value.depressionPairs, 0, STDP_MAX_PAIRS)) return false;
    if (!isIntegerBetween(value.zeroPairs, 0, STDP_MAX_PAIRS)) return false;
    if (!isIntegerBetween(value.clippedPairs, 0, STDP_MAX_PAIRS)) return false;
    if (!isFiniteNumber(value.protocolWeightBefore) || !isFiniteNumber(value.protocolWeightAfter)) return false;
    if (!isFiniteNumber(value.protocolWeightChange)) return false;
    return value.randomness === 'none';
  },
  validateOutput(output, params) {
    if (output === null) return true;
    if (!isObject(output) || output.kind !== 'stdp') return false;
    const xs = output.weightTraceTimesMs;
    const ys = output.weightTraceWeights;
    if (!isFiniteNumberArray(xs) || !isFiniteNumberArray(ys) || xs.length !== ys.length || xs.length < 2) return false;
    if (!isIntegerBetween(output.pairCount, 0, STDP_MAX_PAIRS)) return false;
    const p = params as unknown as StdpParameters;
    if (!isFiniteNumber(output.protocolWeightBefore) || output.protocolWeightBefore !== p.initialWeight) return false;
    return isFiniteNumber(output.protocolWeightAfter);
  },
  series(output) {
    const xs = outputArray(output, 'weightTraceTimesMs');
    const ys = outputArray(output, 'weightTraceWeights');
    return xs && ys ? [pairedSeries('Protocol weight trace', 'Time (ms)', 'Weight', xs, ys)] : [];
  },
};

const HOPFIELD_ADAPTER: ExperimentModelAdapter = {
  modelId: HOPFIELD_MODEL_ID,
  modelVersion: hopfieldModel.version,
  modelName: hopfieldModel.name,
  laboratoryId: 'memora',
  laboratoryName: 'MEMORA',
  description: hopfieldModel.description,
  references: hopfieldModel.references,
  limitations: hopfieldModel.limitations,
  parameters: hopfieldModel.parameters as readonly SimulationParameterSpec[],
  defaults: cloneParams(DEFAULT_HOPFIELD_PARAMETERS),
  settingsMode: 'editable',
  defaultSettings: () => cloneSettings(DEFAULT_HOPFIELD_SETTINGS),
  settingsFields: [
    { key: 'duration', label: 'Iteration limit', symbol: 'steps', unit: 'steps', min: 1, max: HOPFIELD_MAX_ITERATIONS, step: 1, hint: 'Maximum retrieval sweeps (1–100). Each sweep is one step; dt is fixed at 1 step.' },
  ],
  seed: {
    mode: 'parameter',
    parameterKey: 'seed',
    label: 'Noise seed',
    description: 'Seeded cue corruption uses mulberry32(seed) only when flip probability > 0.',
    isSeeded: (params) => (params as unknown as HopfieldParameters).noiseProbability > 0,
  },
  initialCondition: null,
  defaultInitialValue: () => null,
  buildInitialConditions(params) {
    return { initPattern: (params as unknown as HopfieldParameters).initMode };
  },
  validate(params, settings) {
    return validateHopfieldConfiguration(params as unknown as HopfieldParameters, settings);
  },
  run(params, settings) {
    const p = params as unknown as HopfieldParameters;
    const result = runHopfieldSimulation(p, settings, { seed: p.seed });
    const summary = summarizeHopfieldResult(result);
    const data = result.data;
    const seeded = data.randomness === 'seeded';
    const energy = data.energyTrace;
    const indices = sampleIndices(energy.length, 101);
    return {
      result,
      summary: asSummary(summary),
      output: {
        kind: 'hopfield',
        energyByIteration: indices.map((index) => energy[index] as number),
        targetPattern: [...data.targetPattern],
        cuePattern: [...data.cuePattern],
        retrievedPattern: [...data.retrievedPattern],
      },
      seed: seeded ? p.seed : 0,
      randomness: seeded ? 'seeded' : 'deterministic',
      stepCount: data.iterations,
    };
  },
  metrics(summary) {
    return [
      metric('Bit errors before retrieval', String(num(summary, 'cueBitErrors') ?? '—')),
      metric('Bit errors after retrieval', String(num(summary, 'bitErrorsAfter') ?? '—')),
      metric('Retrieval accuracy', fractionPercent(num(summary, 'retrievalAccuracy'))),
      metric('Exact recall', bool(summary, 'exactRecall') ? 'Yes' : 'No'),
      metric('Converged', bool(summary, 'converged') ? 'Yes' : 'No'),
      metric('Iterations', `${num(summary, 'iterations') ?? '—'} / ${num(summary, 'iterationLimit') ?? '—'}`),
      metric('Final energy', formatDecimal(num(summary, 'energyFinal') ?? NaN, 5)),
    ];
  },
  interpret(summary) {
    const before = num(summary, 'cueBitErrors') ?? 0;
    const after = num(summary, 'bitErrorsAfter') ?? 0;
    const exact = bool(summary, 'exactRecall') === true;
    const converged = bool(summary, 'converged') === true;
    const lines: string[] = [];
    lines.push(
      `The corrupted cue differed from the stored target in ${before} of ${num(summary, 'neuronCount') ?? '—'} bits; after ${num(summary, 'iterations') ?? 0} iterations the retrieved pattern differed in ${after} bits (accuracy ${fractionPercent(num(summary, 'retrievalAccuracy'))}).`,
    );
    lines.push(
      exact
        ? 'Retrieval matched the target pattern bit for bit, so exact recall is reported.'
        : converged
          ? 'Retrieval converged, but to a pattern that does not match the target bit for bit. Converging is not the same as successful recall; a spurious attractor can trap asynchronous or synchronous updates.'
          : 'Retrieval reached the configured iteration limit without converging. Synchronous updates are not guaranteed to settle; the limit, not a fixed point, ended this run.',
    );
    lines.push(
      `The final energy is ${formatDecimal(num(summary, 'energyFinal') ?? NaN, 5)}. Energy is a property of this simplified binary network’s state and weights, not a biological quantity.`,
    );
    return lines;
  },
  validateSummary(value) {
    if (!isObject(value) || !isJsonSafe(value)) return false;
    if (!isIntegerBetween(value.gridSize, 4, 12) || (value.gridSize as number) % 2 !== 0) return false;
    if (value.neuronCount !== (value.gridSize as number) ** 2) return false;
    if (!isIntegerBetween(value.patternCount, 1, 6) || !isIntegerBetween(value.targetIndex, 0, 5)) return false;
    if (!isFiniteNumber(value.noiseProbability) || value.noiseProbability < 0 || value.noiseProbability > 0.5) return false;
    const seeded = value.randomness === 'seeded';
    if (value.noiseProbability === 0 && (seeded || value.seedUsed !== null)) return false;
    if (value.noiseProbability > 0 && (!seeded || !isIntegerBetween(value.seedUsed, 0, HOPFIELD_MAX_SEED))) return false;
    if (!isIntegerBetween(value.cueBitErrors, 0) || !isIntegerBetween(value.bitErrorsAfter, 0)) return false;
    if (!isFiniteNumber(value.retrievalAccuracy)) return false;
    if (!isIntegerBetween(value.iterations, 0, HOPFIELD_MAX_ITERATIONS)) return false;
    if (!isIntegerBetween(value.iterationLimit, 1, HOPFIELD_MAX_ITERATIONS)) return false;
    if (typeof value.converged !== 'boolean' || typeof value.exactRecall !== 'boolean') return false;
    return isFiniteNumber(value.energyFinal);
  },
  validateOutput(output, params) {
    if (output === null) return true;
    if (!isObject(output) || output.kind !== 'hopfield') return false;
    const p = params as unknown as HopfieldParameters;
    const n = p.gridSize * p.gridSize;
    for (const key of ['targetPattern', 'cuePattern', 'retrievedPattern']) {
      const pattern = output[key];
      if (!Array.isArray(pattern) || pattern.length !== n || !pattern.every((item) => item === 1 || item === -1)) return false;
    }
    const energy = output.energyByIteration;
    return isFiniteNumberArray(energy) && energy.length >= 1 && energy.length <= HOPFIELD_MAX_ITERATIONS + 1;
  },
  series(output) {
    const energy = outputArray(output, 'energyByIteration');
    if (!energy) return [];
    const points = energy.map((y, index) => ({ x: index, y }));
    return [{ label: 'Energy by iteration', xLabel: 'Iteration', yLabel: 'Energy', points }];
  },
};

const WAVES_ADAPTER: ExperimentModelAdapter = {
  modelId: wavesModel.id,
  modelVersion: wavesModel.version,
  modelName: wavesModel.name,
  laboratoryId: 'waves',
  laboratoryName: 'WAVES',
  description: wavesModel.description,
  references: wavesModel.references,
  limitations: wavesModel.limitations,
  parameters: wavesModel.parameters as readonly SimulationParameterSpec[],
  defaults: cloneParams(DEFAULT_WAVES_PARAMETERS),
  settingsMode: 'derived',
  defaultSettings: (params) => wavesSettingsFor(params as unknown as WavesParameters),
  settingsFields: [],
  seed: {
    mode: 'parameter',
    parameterKey: 'seed',
    label: 'Noise seed',
    description: 'Seeded Gaussian noise uses mulberry32(seed) only when noise level > 0.',
    isSeeded: (params) => (params as unknown as WavesParameters).noiseLevelMv > 0,
  },
  initialCondition: null,
  defaultInitialValue: () => null,
  buildInitialConditions() {
    return { startTimeS: 0 };
  },
  validate(params, _settings) {
    const p = params as unknown as WavesParameters;
    return validateWavesConfiguration(p, wavesSettingsFor(p));
  },
  run(params, _settings) {
    const p = params as unknown as WavesParameters;
    const result = runWavesSimulation(p, wavesSettingsFor(p));
    const summary = summarizeWavesResult(result);
    const data = result.data;
    const signalIdx = sampleIndices(data.timesS.length);
    const spectrumIdx = sampleIndices(data.frequenciesHz.length);
    return {
      result,
      summary: asSummary(summary),
      output: {
        kind: 'waves',
        timesS: signalIdx.map((index) => data.timesS[index] as number),
        signalMv: signalIdx.map((index) => data.signalMv[index] as number),
        frequenciesHz: spectrumIdx.map((index) => data.frequenciesHz[index] as number),
        psdMv2PerHz: spectrumIdx.map((index) => data.psdMv2PerHz[index] as number),
      },
      seed: data.randomness === 'seeded' && data.seedUsed !== null ? data.seedUsed : 0,
      randomness: data.randomness === 'seeded' ? 'seeded' : 'deterministic',
      stepCount: 0,
    };
  },
  metrics(summary) {
    const bandPowers = numberList(summary, 'bandPowerMv2');
    const relative = numberList(summary, 'bandRelativePower');
    const labels = ['Delta', 'Theta', 'Alpha', 'Beta', 'Gamma'];
    return [
      metric('Dominant peak', `${formatDecimal(num(summary, 'peakFrequencyHz') ?? NaN, 3)} Hz`),
      metric('Peak amplitude', `${formatDecimal(num(summary, 'peakAmplitudeMv') ?? NaN, 4)} mV`),
      metric('RMS', `${formatDecimal(num(summary, 'rmsMv') ?? NaN, 4)} mV`),
      metric('Peak-to-peak', `${formatDecimal(num(summary, 'peakToPeakMv') ?? NaN, 4)} mV`),
      metric('Frequency resolution', `${formatDecimal(num(summary, 'frequencyResolutionHz') ?? NaN, 4)} Hz`),
      metric(
        'Band power (mV²)',
        labels
          .map((label, index) => `${label} ${formatDecimal(bandPowers[index] ?? NaN, 4)}`)
          .join(' · '),
      ),
      metric(
        'Relative band power',
        labels
          .map((label, index) => `${label} ${fractionPercent(relative[index] ?? null)}`)
          .join(' · '),
      ),
    ];
  },
  interpret(summary, _output, params) {
    const p = params as unknown as WavesParameters;
    const lines: string[] = [];
    const peak = num(summary, 'peakFrequencyHz') ?? 0;
    const relative = numberList(summary, 'bandRelativePower');
    const labels = ['delta', 'theta', 'alpha', 'beta', 'gamma'];
    let largest = 0;
    for (let index = 1; index < relative.length; index += 1) {
      if ((relative[index] ?? 0) > (relative[largest] ?? 0)) largest = index;
    }
    lines.push(
      `The largest spectral peak is at ${formatDecimal(peak, 3)} Hz with amplitude ${formatDecimal(num(summary, 'peakAmplitudeMv') ?? NaN, 4)} mV. Peak frequencies are bin centres spaced ${formatDecimal(num(summary, 'frequencyResolutionHz') ?? NaN, 4)} Hz apart, so the true component frequency is only resolved to that grid (with spectral leakage from the ${p.windowFunction} window).`,
    );
    lines.push(
      `The generated components were ${p.frequenciesHz.map((frequency) => `${formatDecimal(frequency, 2)} Hz`).join(', ')} with amplitudes ${p.amplitudesMv.map((amplitude) => `${formatDecimal(amplitude, 2)} mV`).join(', ')}. The reported peak is what the FFT analysis of the synthetic signal returned, not an independent estimate of brain activity.`,
    );
    if (relative.length === 5) {
      lines.push(
        `Relative band power is largest in the ${labels[largest]} band (${fractionPercent(relative[largest] ?? null)} of total single-sided power). The five bands are conventional half-open ranges; a band label does not identify a mental state or function.`,
      );
    }
    lines.push(
      `All WAVES signals are synthetic sinusoids${p.noiseLevelMv > 0 ? ' plus seeded Gaussian noise' : ''}. They are not patient recordings, not clinical EEG, and not a cortical column model.`,
    );
    return lines;
  },
  validateSummary(value) {
    if (!isObject(value) || !isJsonSafe(value)) return false;
    if (!isFiniteNumber(value.sampleRateHz) || !isFiniteNumber(value.durationS)) return false;
    if (!isIntegerBetween(value.sampleCount, 1)) return false;
    if (!isFiniteNumber(value.peakFrequencyHz) || value.peakFrequencyHz < 0) return false;
    if (!isFiniteNumber(value.peakAmplitudeMv) || value.peakAmplitudeMv < 0) return false;
    if (!isFiniteNumber(value.rmsMv) || !isFiniteNumber(value.peakToPeakMv) || !isFiniteNumber(value.meanMv)) return false;
    const powers = value.bandPowerMv2;
    const relative = value.bandRelativePower;
    if (!isFiniteNumberArray(powers) || powers.length !== 5 || powers.some((item) => item < 0)) return false;
    if (!isFiniteNumberArray(relative) || relative.length !== 5 || relative.some((item) => item < 0 || item > 1 + 1e-9)) return false;
    if (!isIntegerBetween(value.spectrogramFrames, 0)) return false;
    const seeded = value.randomness === 'seeded';
    if (!isFiniteNumber(value.noiseLevelMv) || value.noiseLevelMv < 0) return false;
    if (value.noiseLevelMv === 0 && (seeded || value.seedUsed !== null)) return false;
    if (value.noiseLevelMv > 0 && (!seeded || !isIntegerBetween(value.seedUsed, 0, 4294967295))) return false;
    return true;
  },
  validateOutput(output) {
    if (output === null) return true;
    if (!isObject(output) || output.kind !== 'waves') return false;
    const times = output.timesS;
    const signal = output.signalMv;
    const frequencies = output.frequenciesHz;
    const psd = output.psdMv2PerHz;
    if (!isFiniteNumberArray(times) || !isFiniteNumberArray(signal) || times.length !== signal.length || times.length < 2) return false;
    if (!isFiniteNumberArray(frequencies) || !isFiniteNumberArray(psd) || frequencies.length !== psd.length || frequencies.length < 2) return false;
    return psd.every((value) => value >= 0);
  },
  series(output) {
    const result: ChartSeries[] = [];
    const times = outputArray(output, 'timesS');
    const signal = outputArray(output, 'signalMv');
    if (times && signal) result.push(pairedSeries('Analysed synthetic signal', 'Time (s)', 'Amplitude (mV)', times, signal));
    const freqs = outputArray(output, 'frequenciesHz');
    const psd = outputArray(output, 'psdMv2PerHz');
    if (freqs && psd) result.push(pairedSeries('Power spectral density', 'Frequency (Hz)', 'PSD (mV²/Hz)', freqs, psd));
    return result;
  },
};

const ARTIFICIAL_ADAPTER: ExperimentModelAdapter = {
  modelId: artificialNetworkModel.id,
  modelVersion: artificialNetworkModel.version,
  modelName: artificialNetworkModel.name,
  laboratoryId: 'neurosynth',
  laboratoryName: 'NEUROSYNTH',
  description: artificialNetworkModel.description,
  references: artificialNetworkModel.references,
  limitations: artificialNetworkModel.limitations,
  parameters: artificialNetworkModel.parameters as readonly SimulationParameterSpec[],
  defaults: cloneParams(DEFAULT_ARTIFICIAL_PARAMETERS),
  settingsMode: 'derived',
  defaultSettings: (params) => artificialSettingsFor(params as unknown as ArtificialNetworkParameters),
  settingsFields: [],
  seed: {
    mode: 'parameter',
    parameterKey: 'initSeed',
    label: 'Initialisation seed',
    description: 'Xavier-uniform initialisation always uses mulberry32(initSeed).',
    isSeeded: () => true,
  },
  initialCondition: null,
  defaultInitialValue: () => null,
  buildInitialConditions(params) {
    const p = params as unknown as ArtificialNetworkParameters;
    return { initialization: 'xavier-uniform', initSeed: p.initSeed };
  },
  validate(params, _settings) {
    const p = params as unknown as ArtificialNetworkParameters;
    return validateArtificialConfiguration(p, artificialSettingsFor(p));
  },
  run(params) {
    const p = params as unknown as ArtificialNetworkParameters;
    const settings = artificialSettingsFor(p);
    const result = runArtificialSimulation(p, settings);
    const summary = summarizeArtificialResult(result);
    const data = result.data;
    const lossIdx = sampleIndices(data.lossHistory.length);
    return {
      result,
      summary: asSummary(summary),
      output: {
        kind: 'artificial',
        lossHistory: lossIdx.map((index) => data.lossHistory[index] as number),
        lossSampleStride: data.lossHistory.length > 1 ? (data.lossHistory.length - 1) / Math.max(1, lossIdx.length - 1) : 1,
        predictions: data.predictions.map((item) => ({
          label: item.label,
          prediction: item.prediction,
          correct: item.correct,
          error: item.error,
        })),
      },
      seed: data.initSeed,
      randomness: 'seeded',
      stepCount: 0,
    };
  },
  metrics(summary) {
    return [
      metric('Dataset', str(summary, 'dataset') ?? '—'),
      metric('Architecture', `${num(summary, 'inputDim') ?? '—'} → ${num(summary, 'hiddenDim') ?? '—'} → ${num(summary, 'outputDim') ?? '—'}`),
      metric('Activation', str(summary, 'activation') ?? '—'),
      metric('Initial loss', formatDecimal(num(summary, 'initialLoss') ?? NaN, 5)),
      metric('Final loss', formatDecimal(num(summary, 'finalLoss') ?? NaN, 6)),
      metric('Accuracy', fractionPercent(num(summary, 'accuracy'))),
      metric('Parameter count', String(num(summary, 'parameterCount') ?? '—')),
    ];
  },
  interpret(summary) {
    const initial = num(summary, 'initialLoss') ?? 0;
    const final = num(summary, 'finalLoss') ?? 0;
    const accuracy = num(summary, 'accuracy') ?? 0;
    const samples = num(summary, 'sampleCount') ?? 0;
    const lines: string[] = [];
    lines.push(
      `Full-batch training on the fixed ${samples}-sample ${str(summary, 'dataset') === 'xor' ? 'XOR' : 'two-cluster'} teaching set changed the mean squared error loss from ${formatDecimal(initial, 5)} to ${formatDecimal(final, 6)} over ${num(summary, 'parameterCount') ?? 0} parameters.`,
    );
    lines.push(
      `The trained network classified ${Math.round(accuracy * samples)} of ${samples} teaching samples correctly (${fractionPercent(accuracy)}). This is performance on four deterministic teaching samples, not evidence of generalisation or of biological learning.`,
    );
    lines.push(
      `Weights began from seeded Xavier-uniform initialisation (initSeed ${num(summary, 'initSeed') ?? '—'}). Backpropagation here is a mathematical gradient computation; it does not claim that biological synapses implement it.`,
    );
    return lines;
  },
  validateSummary(value) {
    if (!isObject(value) || !isJsonSafe(value)) return false;
    if (!isIntegerBetween(value.inputDim, 1, 4) || !isIntegerBetween(value.hiddenDim, 1, 8) || !isIntegerBetween(value.outputDim, 1, 4)) return false;
    if (!['sigmoid', 'tanh'].includes(String(value.activation)) || !['xor', 'two-cluster'].includes(String(value.dataset))) return false;
    if (!isFiniteNumber(value.learningRate) || value.learningRate < 0.001 || value.learningRate > 1) return false;
    if (!isIntegerBetween(value.epochs, 1, 2000) || !isIntegerBetween(value.initSeed, 0, ARTIFICIAL_MAX_SEED)) return false;
    if (!isFiniteNumber(value.initialLoss) || !isFiniteNumber(value.finalLoss)) return false;
    if (!isFiniteNumber(value.accuracy) || value.accuracy < 0 || value.accuracy > 1) return false;
    if (!isIntegerBetween(value.parameterCount, 1) || value.sampleCount !== 4) return false;
    if (!Array.isArray(value.predictions) || value.predictions.length !== 4) return false;
    if (!isFiniteNumberArray(value.errors) || value.errors.length !== 4) return false;
    if (!Array.isArray(value.decisions) || value.decisions.length !== 4 || value.decisions.some((item) => typeof item !== 'boolean')) return false;
    const seeded = value.randomness === 'seeded';
    return seeded && value.seedUsed === value.initSeed;
  },
  validateOutput(output, params) {
    if (output === null) return true;
    if (!isObject(output) || output.kind !== 'artificial') return false;
    const loss = output.lossHistory;
    if (!isFiniteNumberArray(loss) || loss.length < 2 || loss.some((item) => item < 0)) return false;
    const predictions = output.predictions;
    if (!Array.isArray(predictions) || predictions.length !== 4) return false;
    if (!isFiniteNumber(output.lossSampleStride) || output.lossSampleStride <= 0) return false;
    const epochs = (params as unknown as ArtificialNetworkParameters).epochs;
    return loss.length <= epochs + 1;
  },
  series(output) {
    const loss = outputArray(output, 'lossHistory');
    if (!loss) return [];
    const stride = isObject(output) && isFiniteNumber((output as Record<string, unknown>).lossSampleStride)
      ? ((output as Record<string, unknown>).lossSampleStride as number)
      : 1;
    return [
      {
        label: 'Training loss (sampled epochs)',
        xLabel: 'Epoch',
        yLabel: 'MSE loss',
        points: loss.map((y, index) => ({ x: Math.round(index * stride), y })),
      },
    ];
  },
};

const SPIKING_ADAPTER: ExperimentModelAdapter = {
  modelId: spikingNetworkModel.id,
  modelVersion: spikingNetworkModel.version,
  modelName: spikingNetworkModel.name,
  laboratoryId: 'neurosynth',
  laboratoryName: 'NEUROSYNTH',
  description: spikingNetworkModel.description,
  references: spikingNetworkModel.references,
  limitations: spikingNetworkModel.limitations,
  parameters: spikingNetworkModel.parameters as readonly SimulationParameterSpec[],
  defaults: cloneParams(DEFAULT_SPIKING_NETWORK_PARAMETERS),
  settingsMode: 'editable',
  defaultSettings: () => cloneSettings(DEFAULT_SPIKING_NETWORK_SETTINGS),
  settingsFields: [
    { key: 'dt', label: 'Timestep', symbol: 'Δt', unit: 'ms', min: 0.25, max: 2, step: 0.25, hint: 'Timestep for synaptic current and LIF output integration, 0.25–2 ms.' },
    { key: 'duration', label: 'Duration', symbol: 'T', unit: 'ms', min: 20, max: 1000, step: 10, hint: 'Simulated window, 20–1000 ms; duration / dt must not exceed 4000 steps.' },
  ],
  seed: {
    mode: 'parameter',
    parameterKey: 'seed',
    label: 'Poisson seed',
    description: 'Poisson input trains use mulberry32(seed); regular trains consume no randomness.',
    isSeeded: (params) => (params as unknown as SpikingNetworkParameters).inputMode === 'poisson',
  },
  initialCondition: null,
  defaultInitialValue: () => null,
  buildInitialConditions(params) {
    return { inputMode: (params as unknown as SpikingNetworkParameters).inputMode };
  },
  validate(params, settings) {
    return validateSpikingNetworkConfiguration(params as unknown as SpikingNetworkParameters, settings);
  },
  run(params, settings) {
    const p = params as unknown as SpikingNetworkParameters;
    const result = runSpikingNetworkSimulation(p, settings);
    const summary = summarizeSpikingNetworkResult(result);
    const data = result.data;
    const indices = sampleIndices(data.timesMs.length);
    const outputs = data.outputs.map((output) => ({
      spikesMs: [...output.spikesMs],
      voltagesMv: indices.map((index) => output.voltagesMv[index] as number),
    }));
    return {
      result,
      summary: asSummary(summary),
      output: {
        kind: 'spiking',
        timesMs: indices.map((index) => data.timesMs[index] as number),
        outputs,
        inputSpikesMs: data.inputs.map((input) => [...input.spikesMs]),
      },
      seed: data.randomness === 'seeded' && data.seedUsed !== null ? data.seedUsed : 0,
      randomness: data.randomness === 'seeded' ? 'seeded' : 'deterministic',
      stepCount: data.stepCount,
    };
  },
  metrics(summary) {
    const outputCounts = numberList(summary, 'outputSpikeCounts');
    const outputRates = numberList(summary, 'outputRatesHz');
    const inputCounts = numberList(summary, 'inputSpikeCounts');
    return [
      metric('Input mode', str(summary, 'inputMode') ?? '—'),
      metric('Input spike counts', inputCounts.map((count) => String(count)).join(' / ')),
      metric('Output spike counts', outputCounts.map((count) => String(count)).join(' / ')),
      metric('Output rates', outputRates.map((rate) => `${formatDecimal(rate, 2)} Hz`).join(' / ')),
      metric('First output spike (ms)', (Array.isArray(arr(summary, 'firstOutputSpikeMs')) ? (arr(summary, 'firstOutputSpikeMs') as unknown[]) : []).map((value) => (isFiniteNumber(value) ? formatDecimal(value, 2) : '—')).join(' / ')),
    ];
  },
  interpret(summary) {
    const counts = numberList(summary, 'outputSpikeCounts');
    const rates = numberList(summary, 'outputRatesHz');
    const mode = str(summary, 'inputMode');
    const lines: string[] = [];
    lines.push(
      `With ${mode === 'poisson' ? 'seeded Poisson' : 'regular deterministic'} input trains, output neuron 1 emitted ${counts[0] ?? 0} spikes (${formatDecimal(rates[0] ?? NaN, 2)} Hz) and output neuron 2 emitted ${counts[1] ?? 0} spikes (${formatDecimal(rates[1] ?? NaN, 2)} Hz) over ${formatDecimal(num(summary, 'durationMs') ?? NaN, 1)} ms.`,
    );
    lines.push(
      'Output firing follows from the input spike trains, the six current-based weights and the fixed LIF threshold rule. It is a deterministic consequence of the configured inputs, not learning or a cortical circuit.',
    );
    lines.push(
      'Synaptic current is held constant within each LIF timestep, so sub-step input timing is approximated; changing dt can change the sampled trajectory.',
    );
    return lines;
  },
  validateSummary(value) {
    if (!isObject(value) || !isJsonSafe(value)) return false;
    if (!['regular', 'poisson'].includes(String(value.inputMode))) return false;
    if (!isFiniteNumberArray(value.ratesHz) || value.ratesHz.length !== 3) return false;
    if (!isFiniteNumberArray(value.weightsNa) || value.weightsNa.length !== 6) return false;
    if (!isFiniteNumberArray(value.inputSpikeCounts) || value.inputSpikeCounts.length !== 3) return false;
    if (!isFiniteNumberArray(value.outputSpikeCounts) || value.outputSpikeCounts.length !== 2) return false;
    if (!isFiniteNumberArray(value.outputRatesHz) || value.outputRatesHz.length !== 2) return false;
    if (!Array.isArray(value.firstOutputSpikeMs) || value.firstOutputSpikeMs.length !== 2) return false;
    if (!isFiniteNumber(value.dtMs) || !isFiniteNumber(value.durationMs) || value.tauSynMs !== 10) return false;
    const seeded = value.randomness === 'seeded';
    if (value.inputMode === 'regular' && (seeded || value.seedUsed !== null)) return false;
    if (value.inputMode === 'poisson' && (!seeded || !isIntegerBetween(value.seedUsed, 0, SPIKING_MAX_SEED))) return false;
    return true;
  },
  validateOutput(output, params, settings) {
    if (output === null) return true;
    if (!isObject(output) || output.kind !== 'spiking') return false;
    const times = output.timesMs;
    if (!isFiniteNumberArray(times) || times.length < 2) return false;
    const outputs = output.outputs;
    if (!Array.isArray(outputs) || outputs.length !== 2) return false;
    for (const item of outputs) {
      if (!isObject(item)) return false;
      if (!isFiniteNumberArray(item.spikesMs) || !isFiniteNumberArray(item.voltagesMv)) return false;
      if (item.voltagesMv.length !== times.length) return false;
      if (item.spikesMs.some((time) => time < 0 || time > settings.duration + 1e-9)) return false;
    }
    const inputSpikes = output.inputSpikesMs;
    if (!Array.isArray(inputSpikes) || inputSpikes.length !== 3) return false;
    void params;
    return inputSpikes.every((spikes) => isFiniteNumberArray(spikes));
  },
  series(output) {
    const times = outputArray(output, 'timesMs');
    if (!times) return [];
    const outputs = isObject(output) ? (output as Record<string, unknown>).outputs : null;
    if (!Array.isArray(outputs)) return [];
    const result: ChartSeries[] = [];
    outputs.forEach((item, index) => {
      if (!isObject(item)) return;
      const voltages = item.voltagesMv;
      if (isFiniteNumberArray(voltages) && voltages.length === times.length) {
        result.push(pairedSeries(`Output neuron ${index + 1} membrane potential`, 'Time (ms)', 'V (mV)', times, voltages));
      }
    });
    return result;
  },
};

const RATE_TIMING_ADAPTER: ExperimentModelAdapter = {
  modelId: rateTimingModel.id,
  modelVersion: rateTimingModel.version,
  modelName: rateTimingModel.name,
  laboratoryId: 'neurosynth',
  laboratoryName: 'NEUROSYNTH',
  description: rateTimingModel.description,
  references: rateTimingModel.references,
  limitations: rateTimingModel.limitations,
  parameters: rateTimingModel.parameters as readonly SimulationParameterSpec[],
  defaults: cloneParams(DEFAULT_RATE_TIMING_PARAMETERS),
  settingsMode: 'derived',
  defaultSettings: () => cloneSettings(RATE_TIMING_DEFAULT_SETTINGS),
  settingsFields: [],
  seed: NO_SEED,
  initialCondition: null,
  defaultInitialValue: () => null,
  buildInitialConditions() {
    return { spikeSet: 'constructed-regular-bursty-8' };
  },
  validate(params) {
    const p = params as unknown as RateTimingParameters;
    return validateRateTimingConfiguration(p, RATE_TIMING_DEFAULT_SETTINGS);
  },
  run(params) {
    const p = params as unknown as RateTimingParameters;
    const result = runRateTimingSimulation(p, RATE_TIMING_DEFAULT_SETTINGS);
    const summary = summarizeRateTimingResult(result);
    const data = result.data;
    return {
      result,
      summary: asSummary(summary),
      output: {
        kind: 'rate-timing',
        regularSpikesMs: [...data.trains[0].spikeTimesMs],
        burstySpikesMs: [...data.trains[1].spikeTimesMs],
        windowSweep: data.windowSweep.map((entry) => ({ ...entry })),
      },
      seed: 0,
      randomness: 'deterministic',
      stepCount: 0,
    };
  },
  metrics(summary) {
    return [
      metric('Observation window', `${formatDecimal(num(summary, 'windowStartMs') ?? NaN, 1)}–${formatDecimal(num(summary, 'windowEndMs') ?? NaN, 1)} ms`),
      metric('Regular train (window)', `${num(summary, 'regularCountInWindow') ?? '—'} spikes · ${formatDecimal(num(summary, 'regularRateHz') ?? NaN, 2)} Hz`),
      metric('Bursty train (window)', `${num(summary, 'burstyCountInWindow') ?? '—'} spikes · ${formatDecimal(num(summary, 'burstyRateHz') ?? NaN, 2)} Hz`),
      metric('Whole-window rates', `${formatDecimal(num(summary, 'regularWholeRateHz') ?? NaN, 2)} Hz vs ${formatDecimal(num(summary, 'burstyWholeRateHz') ?? NaN, 2)} Hz`),
      metric('Equal rates in window', bool(summary, 'equalRateInWindow') ? 'Yes' : 'No'),
    ];
  },
  interpret(summary) {
    const sameRate = bool(summary, 'equalRateInWindow') === true;
    const start = num(summary, 'windowStartMs') ?? 0;
    const end = num(summary, 'windowEndMs') ?? 0;
    const lines: string[] = [];
    lines.push(
      `Inside the half-open window [${formatDecimal(start, 1)}, ${formatDecimal(end, 1)}) ms, the regular train has ${num(summary, 'regularCountInWindow') ?? 0} spikes (${formatDecimal(num(summary, 'regularRateHz') ?? NaN, 2)} Hz) and the bursty train has ${num(summary, 'burstyCountInWindow') ?? 0} spikes (${formatDecimal(num(summary, 'burstyRateHz') ?? NaN, 2)} Hz).`,
    );
    lines.push(
      sameRate
        ? 'The two rate estimates agree in this window. That does not mean the trains are identical: their spike-time sets still differ, and other windows can separate them.'
        : 'The two rate estimates differ in this window even though both trains contain 8 spikes in 400 ms (20 Hz overall). The rate estimate depends on the chosen observation window, while the spike-time set preserves the temporal pattern.',
    );
    lines.push(
      'Both spike trains are hand-constructed teaching examples, not recorded or simulated neural activity. Rate coding and spike-timing coding are complementary descriptions in real neurons, not mutually exclusive alternatives.',
    );
    return lines;
  },
  validateSummary(value) {
    if (!isObject(value) || !isJsonSafe(value)) return false;
    if (!isFiniteNumber(value.windowStartMs) || !isFiniteNumber(value.windowDurationMs) || !isFiniteNumber(value.windowEndMs)) return false;
    if (!isIntegerBetween(value.regularCountInWindow, 0, 8) || !isIntegerBetween(value.burstyCountInWindow, 0, 8)) return false;
    if (!isFiniteNumber(value.regularRateHz) || !isFiniteNumber(value.burstyRateHz)) return false;
    if (value.regularTotalCount !== 8 || value.burstyTotalCount !== 8) return false;
    if (!isFiniteNumber(value.regularWholeRateHz) || !isFiniteNumber(value.burstyWholeRateHz)) return false;
    if (typeof value.equalCountInWindow !== 'boolean' || typeof value.equalRateInWindow !== 'boolean') return false;
    return value.randomness === 'none';
  },
  validateOutput(output) {
    if (output === null) return true;
    if (!isObject(output) || output.kind !== 'rate-timing') return false;
    if (!isFiniteNumberArray(output.regularSpikesMs) || !isFiniteNumberArray(output.burstySpikesMs)) return false;
    if (!Array.isArray(output.windowSweep) || output.windowSweep.length === 0) return false;
    return output.windowSweep.every((entry) =>
      isObject(entry) &&
      isFiniteNumber(entry.startMs) &&
      isFiniteNumber(entry.durationMs) &&
      isFiniteNumber(entry.regularRateHz) &&
      isFiniteNumber(entry.burstyRateHz) &&
      isIntegerBetween(entry.regularCount, 0) &&
      isIntegerBetween(entry.burstyCount, 0),
    );
  },
  series(output) {
    if (!output || !Array.isArray(output.windowSweep)) return [];
    const rows = output.windowSweep.filter(
      (entry): entry is Record<string, JsonValue> =>
        isObject(entry) &&
        isFiniteNumber(entry.startMs) &&
        isFiniteNumber(entry.durationMs) &&
        isFiniteNumber(entry.regularRateHz) &&
        isFiniteNumber(entry.burstyRateHz),
    );
    if (rows.length === 0) return [];
    const note =
      'Each point is one fixed reference window computed by the existing engine. Points are ordered as 0–100, 0–200, 0–400 (whole), 100–400, and 200–300 ms; x is window start (ms).';
    return [
      pairedSeries(
        'Reference windows · regular train',
        'Window start (ms)',
        'Rate (Hz)',
        rows.map((entry) => entry.startMs as number),
        rows.map((entry) => entry.regularRateHz as number),
        rows.length,
      ),
      pairedSeries(
        'Reference windows · bursty train',
        'Window start (ms)',
        'Rate (Hz)',
        rows.map((entry) => entry.startMs as number),
        rows.map((entry) => entry.burstyRateHz as number),
        rows.length,
      ),
    ].map((series) => ({ ...series, note }));
  },
};

const DDM_ADAPTER: ExperimentModelAdapter = {
  modelId: ddmModel.id,
  modelVersion: ddmModel.version,
  modelName: ddmModel.name,
  laboratoryId: 'cognition',
  laboratoryName: 'COGNITION',
  description: ddmModel.description,
  references: ddmModel.references,
  limitations: ddmModel.limitations,
  parameters: ddmModel.parameters as readonly SimulationParameterSpec[],
  defaults: cloneParams(DEFAULT_DDM_PARAMETERS),
  settingsMode: 'editable',
  defaultSettings: () => cloneSettings(DEFAULT_DDM_SETTINGS),
  settingsFields: [
    { key: 'dt', label: 'Timestep', symbol: 'Δt', unit: 'ms', min: 0.1, max: 5, step: 0.1, hint: 'Euler–Maruyama step, 0.1–5 ms. Decision times are recorded at step boundaries.' },
    { key: 'duration', label: 'Maximum duration', symbol: 'T_max', unit: 'ms', min: 100, max: 10000, step: 100, hint: 'Trial time limit, 100–10000 ms. Trials that reach neither boundary time out.' },
  ],
  seed: {
    mode: 'parameter',
    parameterKey: 'seed',
    label: 'Random seed',
    description: 'Box–Muller Gaussian draws from mulberry32(seed) are used only when noise magnitude > 0.',
    isSeeded: (params) => (params as unknown as DdmParameters).noiseSigma > 0,
  },
  initialCondition: null,
  defaultInitialValue: () => null,
  buildInitialConditions(params) {
    const p = params as unknown as DdmParameters;
    return { startingEvidence: (2 * p.startingPoint - 1) * p.boundarySeparation };
  },
  validate(params, settings) {
    return validateDdmConfiguration(params as unknown as DdmParameters, settings);
  },
  run(params, settings) {
    const p = params as unknown as DdmParameters;
    const result = runDdmSimulation(p, settings);
    const summary = summarizeDdmResult(result);
    const data = result.data;
    const trajectory = data.firstTrialTrajectory;
    const idx = sampleIndices(trajectory.timesMs.length);
    return {
      result,
      summary: asSummary(summary),
      output: {
        kind: 'ddm',
        trajectoryTimesMs: idx.map((index) => trajectory.timesMs[index] as number),
        trajectoryEvidence: idx.map((index) => trajectory.evidence[index] as number),
        trials: data.trials.map((trial) => ({
          trial: trial.trial,
          choice: trial.choice,
          decisionTimeMs: trial.decisionTimeMs,
          reactionTimeMs: trial.reactionTimeMs,
        })),
      },
      seed: data.randomness === 'seeded' && data.seedUsed !== null ? data.seedUsed : 0,
      randomness: data.randomness === 'seeded' ? 'seeded' : 'deterministic',
      stepCount: 0,
    };
  },
  metrics(summary) {
    const meanDt = num(summary, 'meanDecisionTimeMs');
    const medianDt = num(summary, 'medianDecisionTimeMs');
    const meanRt = num(summary, 'meanReactionTimeMs');
    const medianRt = num(summary, 'medianReactionTimeMs');
    return [
      metric('Trials', String(num(summary, 'trialCount') ?? '—')),
      metric('Upper / lower / timeout', `${num(summary, 'upperCount') ?? '—'} / ${num(summary, 'lowerCount') ?? '—'} / ${num(summary, 'timeoutCount') ?? '—'}`),
      metric('Upper proportion', fractionPercent(num(summary, 'upperProportion'))),
      metric('Upper share of completed', fractionPercent(num(summary, 'upperProportionOfCompleted'))),
      metric('Timeout proportion', fractionPercent(num(summary, 'timeoutProportion'))),
      metric('Mean decision time (completed)', meanDt === null ? '— (no completed trials)' : `${formatDecimal(meanDt, 2)} ms`),
      metric('Median decision time (completed)', medianDt === null ? '— (no completed trials)' : `${formatDecimal(medianDt, 2)} ms`),
      metric('Mean reaction time (completed)', meanRt === null ? '— (no completed trials)' : `${formatDecimal(meanRt, 2)} ms`),
      metric('Median reaction time (completed)', medianRt === null ? '— (no completed trials)' : `${formatDecimal(medianRt, 2)} ms`),
    ];
  },
  interpret(summary) {
    const trials = num(summary, 'trialCount') ?? 0;
    const completed = num(summary, 'completedCount') ?? 0;
    const timeouts = num(summary, 'timeoutCount') ?? 0;
    const meanDt = num(summary, 'meanDecisionTimeMs');
    const meanRt = num(summary, 'meanReactionTimeMs');
    const lines: string[] = [];
    lines.push(
      `Across ${trials} simulated trials, ${num(summary, 'upperCount') ?? 0} ended at the upper boundary, ${num(summary, 'lowerCount') ?? 0} at the lower boundary, and ${timeouts} timed out (${fractionPercent(num(summary, 'timeoutProportion'))}).`,
    );
    lines.push(
      completed === 0
        ? 'No trial reached a boundary, so decision-time and reaction-time statistics are not defined and are reported as unavailable. Timeouts are excluded from the time statistics, not forced to a boundary.'
        : `Completed-trial mean decision time is ${formatDecimal(meanDt ?? NaN, 2)} ms and mean reaction time is ${formatDecimal(meanRt ?? NaN, 2)} ms. Reaction time adds the non-decision time (${formatDecimal(num(summary, 'nonDecisionTimeMs') ?? NaN, 1)} ms) to decision time; timeouts are excluded from both time statistics.`,
    );
    lines.push(
      'These are simulated choices from a simplified evidence-accumulation model, not data from participants. Drift rate and boundary separation affect several behavioural measures at once; they are not direct measures of psychological traits or neural activity.',
    );
    return lines;
  },
  validateSummary(value) {
    if (!isObject(value) || !isJsonSafe(value)) return false;
    if (!isIntegerBetween(value.trialCount, 1, 500)) return false;
    if (!isIntegerBetween(value.upperCount, 0, 500) || !isIntegerBetween(value.lowerCount, 0, 500) || !isIntegerBetween(value.timeoutCount, 0, 500)) return false;
    if ((value.upperCount as number) + (value.lowerCount as number) + (value.timeoutCount as number) !== value.trialCount) return false;
    if (value.completedCount !== (value.upperCount as number) + (value.lowerCount as number)) return false;
    for (const key of ['driftRate', 'noiseSigma', 'boundarySeparation', 'startingPoint', 'startingEvidence', 'nonDecisionTimeMs', 'dtMs', 'maxDurationMs']) {
      if (!isFiniteNumber(value[key])) return false;
    }
    for (const key of ['upperProportion', 'lowerProportion', 'timeoutProportion']) {
      if (!isFiniteNumber(value[key])) return false;
    }
    for (const key of ['upperProportionOfCompleted', 'meanDecisionTimeMs', 'medianDecisionTimeMs', 'meanReactionTimeMs', 'medianReactionTimeMs', 'firstTrialDecisionTimeMs', 'firstTrialReactionTimeMs']) {
      if (!isNumberOrNull(value[key])) return false;
    }
    if (!['upper', 'lower', 'timeout'].includes(String(value.firstTrialChoice))) return false;
    if (!isIntegerBetween(value.firstTrialSteps, 0)) return false;
    const seeded = value.randomness === 'seeded';
    if (value.noiseSigma === 0 && (seeded || value.seedUsed !== null)) return false;
    if ((value.noiseSigma as number) > 0 && (!seeded || !isIntegerBetween(value.seedUsed, 0, DDM_MAX_SEED))) return false;
    return true;
  },
  validateOutput(output, params) {
    if (output === null) return true;
    if (!isObject(output) || output.kind !== 'ddm') return false;
    const times = output.trajectoryTimesMs;
    const evidence = output.trajectoryEvidence;
    if (!isFiniteNumberArray(times) || !isFiniteNumberArray(evidence) || times.length !== evidence.length || times.length < 2) return false;
    const trials = output.trials;
    if (!Array.isArray(trials) || trials.length < 1 || trials.length > 500) return false;
    for (const trial of trials) {
      if (!isObject(trial)) return false;
      if (!isIntegerBetween(trial.trial, 1, 500)) return false;
      if (!['upper', 'lower', 'timeout'].includes(String(trial.choice))) return false;
      if (!isNumberOrNull(trial.decisionTimeMs) || !isNumberOrNull(trial.reactionTimeMs)) return false;
      if (trial.choice === 'timeout' && (trial.decisionTimeMs !== null || trial.reactionTimeMs !== null)) return false;
    }
    void params;
    return true;
  },
  series(output) {
    const times = outputArray(output, 'trajectoryTimesMs');
    const evidence = outputArray(output, 'trajectoryEvidence');
    return times && evidence ? [pairedSeries('Trial 1 evidence trajectory', 'Time (ms)', 'Evidence (a.u.)', times, evidence)] : [];
  },
};

const BASAL_GANGLIA_ADAPTER: ExperimentModelAdapter = {
  modelId: basalGangliaModel.id,
  modelVersion: basalGangliaModel.version,
  modelName: basalGangliaModel.name,
  laboratoryId: 'neuropath',
  laboratoryName: 'NEUROPATH',
  description: basalGangliaModel.description,
  references: basalGangliaModel.references,
  limitations: basalGangliaModel.limitations,
  parameters: basalGangliaModel.parameters as readonly SimulationParameterSpec[],
  defaults: cloneParams(DEFAULT_BASAL_GANGLIA_PARAMETERS),
  settingsMode: 'editable',
  defaultSettings: () => cloneSettings(DEFAULT_BASAL_GANGLIA_SETTINGS),
  settingsFields: [
    { key: 'dt', label: 'Timestep', symbol: 'Δt', unit: 'ms', min: 0.25, max: 2, step: 0.25, hint: 'Explicit Euler step, 0.25–2 ms; duration must be an integer number of steps.' },
    { key: 'duration', label: 'Duration', symbol: 'T', unit: 'ms', min: 100, max: 5000, step: 100, hint: 'Simulated time from r(0) = 0, 100–5000 ms; duration / dt must not exceed 20,000 steps.' },
  ],
  seed: NO_SEED,
  initialCondition: null,
  defaultInitialValue: () => null,
  buildInitialConditions() {
    return { restingActivity: 0 };
  },
  validate(params, settings) {
    return validateBasalGangliaConfiguration(params as unknown as BasalGangliaParameters, settings);
  },
  run(params, settings) {
    const p = params as unknown as BasalGangliaParameters;
    const result = runBasalGangliaSimulation(p, settings);
    const summary = summarizeBasalGangliaResult(result);
    const data = result.data;
    const indices = sampleIndices(data.timesMs.length);
    const activities: Record<string, number[]> = {};
    for (const id of BASAL_GANGLIA_POPULATION_IDS) {
      activities[id] = indices.map((index) => data.activities[id][index] as number);
    }
    return {
      result,
      summary: asSummary(summary),
      output: {
        kind: 'basal-ganglia',
        timesMs: indices.map((index) => data.timesMs[index] as number),
        activities,
      },
      seed: 0,
      randomness: 'deterministic',
      stepCount: data.stepCount,
    };
  },
  metrics(summary) {
    const finals = numberList(summary, 'finalActivities');
    return [
      metric('Cortical input', formatDecimal((summary as unknown as Record<string, number>).corticalInput ?? NaN, 2)),
      metric('Effective dopamine modulation', formatDecimal((summary as unknown as Record<string, number>).dopamineModulation ?? NaN, 2)),
      metric('Final cortex', formatDecimal(finals[0] ?? NaN, 3)),
      metric('Final direct striatum', formatDecimal(finals[1] ?? NaN, 3)),
      metric('Final indirect striatum', formatDecimal(finals[2] ?? NaN, 3)),
      metric('Final GPe', formatDecimal(finals[3] ?? NaN, 3)),
      metric('Final STN', formatDecimal(finals[4] ?? NaN, 3)),
      metric('Final GPi / SNr', formatDecimal(finals[5] ?? NaN, 3)),
      metric('Final thalamus', formatDecimal(finals[6] ?? NaN, 3)),
    ];
  },
  interpret(summary, _output, params) {
    const finals = numberList(summary, 'finalActivities');
    const p = params as unknown as BasalGangliaParameters;
    const lines: string[] = [];
    lines.push(
      `At the end of the run, GPi/SNr output was ${formatDecimal(finals[5] ?? NaN, 3)} a.u. and thalamus activity was ${formatDecimal(finals[6] ?? NaN, 3)} a.u. (normalised model activity, not firing rates or clinical measurements; a short run may not have reached steady state).`,
    );
    lines.push(
      `Effective dopamine modulation was ${formatDecimal(p.dopamineModulation, 2)}: cortical drive to the direct pathway is scaled by ${formatDecimal(p.dopamineModulation, 2)}, and drive to the indirect pathway by ${formatDecimal(1.5 - 0.5 * p.dopamineModulation, 3)}. This is an educational manipulation of this reduced circuit, not a model of Parkinson's disease.`,
    );
    lines.push(
      `The trajectory is a first-order Euler approximation of seven lumped populations with illustrative weights. Transient values before settling depend on the chosen time constants, and the model has no clinical or predictive validity.`,
    );
    return lines;
  },
  validateSummary(value) {
    if (!isObject(value) || !isJsonSafe(value)) return false;
    if (!isFiniteNumber(value.corticalInput) || !isFiniteNumber(value.directPathwayGain) || !isFiniteNumber(value.indirectPathwayGain)) return false;
    if (!isFiniteNumber(value.subthalamicDrive) || !isFiniteNumber(value.dopamineModulation)) return false;
    if (!isFiniteNumber(value.dtMs) || !isFiniteNumber(value.durationMs) || !isIntegerBetween(value.stepCount, 0)) return false;
    for (const key of ['finalActivities', 'meanActivities', 'peakActivities']) {
      if (!isFiniteNumberArray(value[key]) || value[key].length !== 7) return false;
      if (value[key].some((item) => item < 0)) return false;
    }
    return value.randomness === 'none';
  },
  validateOutput(output, params) {
    if (output === null) return true;
    if (!isObject(output) || output.kind !== 'basal-ganglia') return false;
    const times = output.timesMs;
    if (!isFiniteNumberArray(times) || times.length < 2) return false;
    const activities = output.activities;
    if (!isObject(activities)) return false;
    for (const id of BASAL_GANGLIA_POPULATION_IDS) {
      const series = activities[id];
      if (!isFiniteNumberArray(series) || series.length !== times.length || series.some((item) => item < 0)) return false;
    }
    void params;
    return true;
  },
  series(output) {
    const times = outputArray(output, 'timesMs');
    if (!times) return [];
    const activities = isObject(output) ? (output as Record<string, unknown>).activities : null;
    if (!isObject(activities)) return [];
    const labels: Record<string, string> = {
      cortex: 'Cortex',
      direct: 'Direct striatum',
      indirect: 'Indirect striatum',
      gpe: 'GPe',
      stn: 'STN',
      output: 'GPi / SNr',
      thalamus: 'Thalamus',
    };
    const result: ChartSeries[] = [];
    for (const id of BASAL_GANGLIA_POPULATION_IDS) {
      const values = activities[id];
      if (isFiniteNumberArray(values) && values.length === times.length) {
        result.push(pairedSeries(labels[id] ?? id, 'Time (ms)', 'Activity (a.u.)', times, values));
      }
    }
    return result;
  },
};

const NEUROCHEM_ADAPTER: ExperimentModelAdapter = {
  modelId: neurochemModel.id,
  modelVersion: neurochemModel.version,
  modelName: neurochemModel.name,
  laboratoryId: 'neurochem',
  laboratoryName: 'NEUROCHEM',
  description: neurochemModel.description,
  references: neurochemModel.references,
  limitations: neurochemModel.limitations,
  parameters: neurochemModel.parameters as readonly SimulationParameterSpec[],
  defaults: cloneParams(DEFAULT_NEUROCHEM_PARAMETERS),
  settingsMode: 'editable',
  defaultSettings: () => cloneSettings(DEFAULT_NEUROCHEM_SETTINGS),
  settingsFields: [
    { key: 'dt', label: 'Time resolution', symbol: 'Δt', unit: 'ms', min: 0.1, max: 2, step: 0.1, hint: 'Sample step, 0.1–2 ms. Integration is exact per step, with steps split at pulse edges.' },
    { key: 'duration', label: 'Duration', symbol: 'T', unit: 'ms', min: 100, max: 5000, step: 100, hint: 'Total simulated time, 100–5000 ms; duration / dt must not exceed 25,000 steps.' },
  ],
  seed: NO_SEED,
  initialCondition: null,
  defaultInitialValue: () => null,
  buildInitialConditions() {
    return { initialConcentration: 0 };
  },
  validate(params, settings) {
    return validateNeurochemConfiguration(params as unknown as NeurochemParameters, settings);
  },
  run(params, settings) {
    const p = params as unknown as NeurochemParameters;
    const result = runNeurochemSimulation(p, settings);
    const summary = summarizeNeurochemResult(result);
    const data = result.data;
    const indices = sampleIndices(data.timesMs.length);
    return {
      result,
      summary: asSummary(summary),
      output: {
        kind: 'neurochem',
        timesMs: indices.map((index) => data.timesMs[index] as number),
        concentrationsAu: indices.map((index) => data.concentrations[index] as number),
        occupancies: indices.map((index) => data.occupancies[index] as number),
        releaseRatesAuPerS: indices.map((index) => data.releaseRates[index] as number),
      },
      seed: 0,
      randomness: 'deterministic',
      stepCount: data.stepCount,
    };
  },
  metrics(summary) {
    const half = num(summary, 'halfRecoveryMs');
    return [
      metric('Peak concentration', `${formatDecimal(num(summary, 'peakConcentration') ?? NaN, 5)} a.u.`),
      metric('Time to peak', `${formatDecimal(num(summary, 'timeToPeakMs') ?? NaN, 1)} ms`),
      metric('Peak receptor occupancy', fractionPercent(num(summary, 'peakOccupancy'))),
      metric('Half-recovery time', half === null ? '— (not reached)' : `${formatDecimal(half, 1)} ms`),
      metric('Final concentration', `${formatDecimal(num(summary, 'finalConcentration') ?? NaN, 6)} a.u.`),
      metric('Final occupancy', fractionPercent(num(summary, 'finalOccupancy'))),
    ];
  },
  interpret(summary) {
    const half = num(summary, 'halfRecoveryMs');
    const lines: string[] = [];
    lines.push(
      `The simulated concentration peaked at ${formatDecimal(num(summary, 'peakConcentration') ?? NaN, 5)} a.u. at ${formatDecimal(num(summary, 'timeToPeakMs') ?? NaN, 1)} ms, producing peak receptor occupancy ${fractionPercent(num(summary, 'peakOccupancy'))} with K_d = ${formatDecimal((summary as unknown as Record<string, number>).receptorKd ?? NaN, 2)} a.u.`,
    );
    lines.push(
      half === null
        ? 'The sampled concentration did not fall to half of its peak within this window, so half-recovery is unavailable and is reported as not reached.'
        : `Concentration first fell to half of its peak at ${formatDecimal(half, 1)} ms. Clearance rate k_c (${formatDecimal((summary as unknown as Record<string, number>).clearanceRatePerS ?? NaN, 2)} /s) sets the exponential decay time constant 1/k_c after release ends.`,
    );
    lines.push(
      'Concentration and occupancy are in arbitrary model units and are produced by a single well-mixed release–clearance–occupancy model. Occupancy does not predict a postsynaptic current, firing change, drug effect or clinical outcome.',
    );
    return lines;
  },
  validateSummary(value) {
    if (!isObject(value) || !isJsonSafe(value)) return false;
    if (!isFiniteNumber(value.peakConcentration) || value.peakConcentration < 0) return false;
    if (!isFiniteNumber(value.timeToPeakMs) || !isFiniteNumber(value.peakOccupancy)) return false;
    if (!isNumberOrNull(value.halfRecoveryMs)) return false;
    if (!isFiniteNumber(value.finalConcentration) || !isFiniteNumber(value.finalOccupancy)) return false;
    if (!isFiniteNumber(value.releaseMagnitude) || !isFiniteNumber(value.releaseStartMs) || !isFiniteNumber(value.releaseDurationMs)) return false;
    if (!isFiniteNumber(value.releaseEndMs) || !isFiniteNumber(value.clearanceRatePerS) || !isFiniteNumber(value.receptorKd)) return false;
    if (!isFiniteNumber(value.dtMs) || !isFiniteNumber(value.durationMs) || !isIntegerBetween(value.stepCount, 0)) return false;
    return value.randomness === 'none';
  },
  validateOutput(output, params) {
    if (output === null) return true;
    if (!isObject(output) || output.kind !== 'neurochem') return false;
    const times = output.timesMs;
    const concentrations = output.concentrationsAu;
    const occupancies = output.occupancies;
    if (!isFiniteNumberArray(times) || !isFiniteNumberArray(concentrations) || !isFiniteNumberArray(occupancies)) return false;
    if (times.length !== concentrations.length || times.length !== occupancies.length || times.length < 2) return false;
    if (concentrations.some((item) => item < 0) || occupancies.some((item) => item < 0 || item >= 1 + 1e-9)) return false;
    void params;
    return true;
  },
  series(output) {
    const times = outputArray(output, 'timesMs');
    const concentrations = outputArray(output, 'concentrationsAu');
    const occupancies = outputArray(output, 'occupancies');
    const result: ChartSeries[] = [];
    if (times && concentrations) result.push(pairedSeries('Modelled concentration', 'Time (ms)', 'C (a.u.)', times, concentrations));
    if (times && occupancies) result.push(pairedSeries('Receptor occupancy', 'Time (ms)', 'θ', times, occupancies));
    return result;
  },
};

/* ------------------------------------------------------------------ catalog */

export const EXPERIMENT_ADAPTERS: readonly ExperimentModelAdapter[] = [
  LIF_ADAPTER,
  STDP_ADAPTER,
  HOPFIELD_ADAPTER,
  ARTIFICIAL_ADAPTER,
  SPIKING_ADAPTER,
  RATE_TIMING_ADAPTER,
  DDM_ADAPTER,
  WAVES_ADAPTER,
  BASAL_GANGLIA_ADAPTER,
  NEUROCHEM_ADAPTER,
];

const ADAPTERS_BY_ID = new Map(EXPERIMENT_ADAPTERS.map((adapter) => [adapter.modelId, adapter]));

export function getExperimentAdapter(modelId: string): ExperimentModelAdapter | undefined {
  return ADAPTERS_BY_ID.get(modelId);
}

export function requireExperimentAdapter(modelId: string): ExperimentModelAdapter {
  const adapter = getExperimentAdapter(modelId);
  if (!adapter) throw new Error(`No DISCOVERY adapter exists for model "${modelId}".`);
  return adapter;
}

export function listRunnableModels(): readonly ExperimentModelAdapter[] {
  return EXPERIMENT_ADAPTERS;
}

export function defaultDraftForModel(modelId: string): {
  parameters: SimulationParameters;
  settings: SimulationSettings;
  initialCondition: number | null;
} {
  const adapter = requireExperimentAdapter(modelId);
  const parameters = cloneParams(adapter.defaults);
  return {
    parameters,
    settings: adapter.defaultSettings(parameters),
    initialCondition: adapter.defaultInitialValue(parameters),
  };
}

/** Re-derive settings for derived models and keep editable settings as given. */
export function settingsForDraft(
  adapter: ExperimentModelAdapter,
  parameters: SimulationParameters,
  settings: SimulationSettings,
): SimulationSettings {
  return adapter.settingsMode === 'derived' ? adapter.defaultSettings(parameters) : cloneSettings(settings);
}

export function validateDraft(
  adapter: ExperimentModelAdapter,
  parameters: SimulationParameters,
  settings: SimulationSettings,
  initialCondition: number | null,
): ValidationResult {
  return adapter.validate(parameters, settings, initialCondition);
}

export interface PreparedExperimentInput {
  readonly title: string;
  readonly researchQuestion: string;
  readonly description: string;
  readonly modelId: string;
  readonly parameters: SimulationParameters;
  readonly settings: SimulationSettings;
  readonly initialCondition: number | null;
}

export interface PreparedExperimentRun {
  readonly payload: ExperimentRunPayload;
  readonly record: ExperimentRecord;
}

/**
 * Run a validated configuration through the existing engine API and package
 * the actual result as a saved experiment record. Never called on import.
 */
export function executeExperiment(
  input: PreparedExperimentInput,
  meta: {
    readonly id: string;
    readonly createdAt: string;
    readonly executedAt: string;
    readonly computeTimeMs: number;
    readonly appVersion: string;
    readonly origin: ExperimentOrigin;
  },
): PreparedExperimentRun {
  const adapter = requireExperimentAdapter(input.modelId);
  const settings = settingsForDraft(adapter, input.parameters, input.settings);
  const validation = adapter.validate(input.parameters, settings, input.initialCondition);
  if (!validation.valid) {
    throw new Error(
      `Invalid experiment configuration: ${validation.issues
        .filter((issue) => issue.severity === 'error')
        .map((issue) => issue.message)
        .join(' ')}`,
    );
  }
  const payload = adapter.run(input.parameters, settings, input.initialCondition);
  const initialConditions = adapter.buildInitialConditions(input.parameters, input.initialCondition);
  const record: ExperimentRecord = {
    schemaVersion: 1,
    id: meta.id,
    title: input.title.trim(),
    researchQuestion: input.researchQuestion.trim(),
    description: input.description.trim(),
    modelId: adapter.modelId,
    modelVersion: adapter.modelVersion,
    laboratoryId: adapter.laboratoryId,
    parameters: cloneParams(input.parameters),
    settings: cloneSettings(settings),
    initialConditions,
    seed: payload.seed,
    randomness: payload.randomness,
    execution: {
      status: 'completed',
      executedAt: meta.executedAt,
      computeTimeMs: meta.computeTimeMs,
      stepCount: payload.stepCount,
      appVersion: meta.appVersion,
      engineVersion: ENGINE_SPEC_VERSION,
    },
    summary: payload.summary,
    output: payload.output,
    references: [...adapter.references],
    limitations: [...adapter.limitations],
    createdAt: meta.createdAt,
    updatedAt: meta.executedAt,
    origin: meta.origin,
  };
  return { payload, record };
}

/** Re-run a stored compatible experiment from its record and compare summaries. */
export function recomputeExperiment(
  record: ExperimentRecord,
  computedAt: string,
  computeTimeMs: number,
  appVersion: string,
): {
  readonly record: ExperimentRecord;
  readonly matchesStoredSummary: boolean;
  readonly warnings: readonly string[];
  readonly payload: ExperimentRunPayload;
} {
  const adapter = requireExperimentAdapter(record.modelId);
  if (adapter.modelVersion !== record.modelVersion) {
    throw new Error(
      `Model ${record.modelId} version ${record.modelVersion} is not available in this build (installed v${adapter.modelVersion}).`,
    );
  }
  const initialValue =
    adapter.initialCondition && isFiniteNumber(record.initialConditions[adapter.initialCondition.key])
      ? (record.initialConditions[adapter.initialCondition.key] as number)
      : adapter.defaultInitialValue(record.parameters);
  const payload = adapter.run(record.parameters, record.settings, initialValue);
  const matchesStoredSummary = summariesAgree(payload.summary, record.summary);
  const warnings: string[] = [];
  if (record.execution.appVersion && record.execution.appVersion !== appVersion) {
    warnings.push(
      `Stored under application version ${record.execution.appVersion}; recomputed under ${appVersion}. Construction and configuration are the same, but bit-identical output is not guaranteed across versions or platforms.`,
    );
  }
  if (record.execution.engineVersion && record.execution.engineVersion !== ENGINE_SPEC_VERSION) {
    warnings.push(
      `Stored under engine spec ${record.execution.engineVersion}; current engine spec is ${ENGINE_SPEC_VERSION}. Configuration was reapplied to the current engine.`,
    );
  }
  if (!matchesStoredSummary) {
    warnings.push(
      'Recomputed summary differs from the stored summary. The configuration was reproduced, but the recomputed output does not match the stored result.',
    );
  }
  const updated: ExperimentRecord = {
    ...record,
    seed: payload.seed,
    randomness: payload.randomness,
    execution: {
      status: 'completed',
      executedAt: computedAt,
      computeTimeMs,
      stepCount: payload.stepCount,
      appVersion,
      engineVersion: ENGINE_SPEC_VERSION,
    },
    summary: payload.summary,
    output: payload.output,
    updatedAt: computedAt,
    origin: 'recomputed',
  };
  return { record: updated, matchesStoredSummary, warnings, payload };
}

/** Ordered structural comparison used only for recomputation agreement. */
export function summariesAgree(a: unknown, b: unknown, tolerance = 1e-9): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
    return Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(a), Math.abs(b));
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => summariesAgree(item, b[index], tolerance));
  }
  if (isObject(a) || isObject(b)) {
    if (!isObject(a) || !isObject(b)) return false;
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) return false;
    return keys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && summariesAgree(a[key], b[key], tolerance));
  }
  return a === b;
}

export function materializeJsonValue(value: unknown): JsonValue | null {
  return isJsonSafe(value) ? (value as JsonValue) : null;
}

export function clonedDefaultParameters(modelId: string): SimulationParameters {
  return cloneParams(requireExperimentAdapter(modelId).defaults);
}

export type { SimulationParameterValue };
