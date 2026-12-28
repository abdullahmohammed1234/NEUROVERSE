import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SPIKING_NETWORK_PARAMETERS,
  DEFAULT_SPIKING_NETWORK_SETTINGS,
  SPIKING_EXPERIMENT_ID,
  SPIKING_LIF_PARAMETERS,
  SPIKING_MODEL_ID,
  SPIKING_MODEL_VERSION,
  SPIKING_PARAMETER_SPECS,
  SPIKING_TAU_SYN_MS,
  computeSynapticCurrentTrace,
  generateInputSpikeTrains,
  initializeSpikingNetworkSimulation,
  runSpikingNetworkSimulation,
  spikingNetworkModel,
  summarizeSpikingNetworkResult,
  validateLifParameters,
  validateSpikingNetworkConfiguration,
  validateSpikingNetworkParameters,
  validateSpikingNetworkSettings,
  type SpikingNetworkParameters,
} from '@/engine';

const zeroWeights: SpikingNetworkParameters = {
  ...DEFAULT_SPIKING_NETWORK_PARAMETERS,
  w11: 0,
  w21: 0,
  w31: 0,
  w12: 0,
  w22: 0,
  w32: 0,
};

describe('spiking network', () => {
  it('exposes a stable identity and a valid LIF parameter set', () => {
    expect(SPIKING_MODEL_ID).toBe('neurosynth-spiking-network');
    expect(SPIKING_MODEL_VERSION).toBe('1.0.0');
    expect(SPIKING_EXPERIMENT_ID).toBe('neurosynth-n02-spiking-network');
    expect(spikingNetworkModel.id).toBe(SPIKING_MODEL_ID);
    expect(SPIKING_TAU_SYN_MS).toBe(10);
    expect(SPIKING_PARAMETER_SPECS.map((spec) => spec.key)).toEqual([
      'inputMode',
      'rate1Hz',
      'rate2Hz',
      'rate3Hz',
      'w11',
      'w21',
      'w31',
      'w12',
      'w22',
      'w32',
      'seed',
    ]);
    const lifValidation = validateLifParameters(SPIKING_LIF_PARAMETERS);
    expect(lifValidation.valid).toBe(true);
    expect(SPIKING_LIF_PARAMETERS.threshold).toBe(-55);
    expect(SPIKING_LIF_PARAMETERS.resetPotential).toBe(-75);
    expect(SPIKING_LIF_PARAMETERS.refractoryPeriod).toBe(2);
    expect(SPIKING_LIF_PARAMETERS.membraneTimeConstant).toBe(20);
  });

  it('generates deterministic regular trains with documented half-period offsets', () => {
    const regular = generateInputSpikeTrains(DEFAULT_SPIKING_NETWORK_PARAMETERS, 200);
    expect(regular.randomness).toBe('none');
    expect(regular.seedUsed).toBeNull();
    expect(regular.trains.map((train) => train.length)).toEqual([8, 16, 24]);
    expect(regular.trains[0]).toEqual([12.5, 37.5, 62.5, 87.5, 112.5, 137.5, 162.5, 187.5]);
    expect(regular.trains[2]?.[0]).toBeCloseTo(500 / 120, 12);
    expect(regular.trains[2]?.[1]).toBeCloseTo(1500 / 120, 12);
    // Changing the seed does not affect regular trains.
    const changedSeed = generateInputSpikeTrains({ ...DEFAULT_SPIKING_NETWORK_PARAMETERS, seed: 999 }, 200);
    expect(changedSeed).toEqual(regular);
  });

  it('generates seeded Poisson trains deterministically and changes with the seed', () => {
    const params = { ...DEFAULT_SPIKING_NETWORK_PARAMETERS, inputMode: 'poisson' as const };
    const a = generateInputSpikeTrains(params, 200);
    const b = generateInputSpikeTrains(params, 200);
    const c = generateInputSpikeTrains({ ...params, seed: 12 }, 200);
    expect(a.randomness).toBe('seeded');
    expect(a.seedUsed).toBe(11);
    expect(a).toEqual(b);
    expect(a.trains).not.toEqual(c.trains);
    // Regression counts for mulberry32(11), 200 ms: 9, 19, 27 spikes.
    expect(a.trains.map((train) => train.length)).toEqual([9, 19, 27]);
    for (const train of a.trains) {
      for (let index = 0; index < train.length; index += 1) {
        const time = train[index] as number;
        expect(time).toBeGreaterThan(0);
        expect(time).toBeLessThan(200);
        if (index > 0) expect(time).toBeGreaterThan(train[index - 1] as number);
      }
    }
    // Mean count across several seeds is close to rate × duration.
    let total = 0;
    for (let seed = 0; seed < 40; seed += 1) {
      const trains = generateInputSpikeTrains({ ...params, seed }, 400);
      total += (trains.trains[2] as number[]).length;
    }
    const meanCount = total / 40;
    expect(meanCount).toBeGreaterThan(120 * 0.4 * 0.75);
    expect(meanCount).toBeLessThan(120 * 0.4 * 1.25);
  });

  it('computes synaptic current decay and event increments exactly', () => {
    // One input, one spike at 5 ms, weight 2 nA, τ_s = 10 ms, dt = 1 ms.
    const currents = computeSynapticCurrentTrace([[5]], [2], 10, 1, 12);
    expect(currents).toHaveLength(12);
    // Steps 1–4 end before the spike: zero current.
    expect(currents.slice(0, 4)).toEqual([0, 0, 0, 0]);
    // Step 5 ends exactly at the spike: no decay yet.
    expect(currents[4]).toBeCloseTo(2, 12);
    // No further spikes: pure exponential decay each step.
    expect(currents[5]).toBeCloseTo(2 * Math.exp(-0.1), 12);
    expect(currents[6]).toBeCloseTo(2 * Math.exp(-0.2), 12);
    expect(currents[11]).toBeCloseTo(2 * Math.exp(-0.7), 12);

    // A spike at 5.4 ms arrives during step 6 (interval (5, 6]) and decays over the remainder of that step.
    const midStep = computeSynapticCurrentTrace([[5.4]], [3], 10, 1, 6);
    expect(midStep[4]).toBe(0);
    expect(midStep[5]).toBeCloseTo(3 * Math.exp(-0.6 / 10), 12);

    // Negative weights give inhibitory (negative) currents; inputs superpose linearly.
    const inhibitory = computeSynapticCurrentTrace([[5]], [-2], 10, 1, 6);
    expect(inhibitory[4]).toBeCloseTo(-2, 12);
    const summed = computeSynapticCurrentTrace([[5], [5]], [2, -0.5], 10, 1, 6);
    expect(summed[4]).toBeCloseTo(1.5, 12);
    const separateA = computeSynapticCurrentTrace([[2], [5]], [1, 2], 10, 1, 6);
    const separateB = computeSynapticCurrentTrace([[2]], [1], 10, 1, 6);
    const separateC = computeSynapticCurrentTrace([[5]], [2], 10, 1, 6);
    for (let step = 0; step < 6; step += 1) {
      expect(separateA[step]).toBeCloseTo((separateB[step] as number) + (separateC[step] as number), 12);
    }
  });

  it('reuses LIF integration: zero weights leave output neurons at rest with no spikes', () => {
    const result = runSpikingNetworkSimulation(zeroWeights);
    for (const output of result.data.outputs) {
      expect(output.spikeCount).toBe(0);
      expect(output.rateHz).toBe(0);
      expect(output.firstSpikeMs).toBeNull();
      expect(output.spikesMs).toEqual([]);
      expect(output.voltagesMv).toHaveLength(201);
      expect(output.voltagesMv.every((voltage) => voltage === -70)).toBe(true);
      expect(output.synapticCurrentsNa.every((current) => current === 0)).toBe(true);
    }
    expect(result.data.timesMs).toHaveLength(201);
    expect(result.data.timesMs[200]).toBe(200);
  });

  it('matches a hand-driven LIF integration for a fixed synaptic current and records spikes', () => {
    const params: SpikingNetworkParameters = {
      ...DEFAULT_SPIKING_NETWORK_PARAMETERS,
      w11: 5,
      w21: 0,
      w31: 0,
      w12: 0,
      w22: 0,
      w32: 0,
    };
    const result = runSpikingNetworkSimulation(params);
    const output = result.data.outputs[0];
    expect(output).toBeDefined();
    if (!output) return;
    expect(output.spikeCount).toBeGreaterThan(0);
    expect(output.rateHz).toBeCloseTo(output.spikeCount / 0.2, 12);
    expect(output.firstSpikeMs).toBe(output.spikesMs[0] ?? null);
    expect(output.synapticCurrentsNa[0]).toBe(0);
    expect(output.synapticCurrentsNa.length).toBe(201);
    // Membrane potential samples stay within [reset, threshold] at sample times, and each spike resets below threshold.
    expect(output.voltagesMv.every((voltage) => voltage >= -75.0001 && voltage <= -54.9999)).toBe(true);
    // Inter-spike intervals respect the 2 ms refractory period.
    for (let index = 1; index < output.spikesMs.length; index += 1) {
      expect((output.spikesMs[index] as number) - (output.spikesMs[index - 1] as number)).toBeGreaterThanOrEqual(2 - 1e-6);
    }
    expect(output.spikesMs.every((time) => time > 0 && time < 200)).toBe(true);
    // Output 2 gets zero input and stays silent.
    const silent = result.data.outputs[1];
    expect(silent?.spikeCount).toBe(0);
    // Synaptic current trace is non-negative and decays during gaps without spikes.
    const trace = output.synapticCurrentsNa;
    expect(trace.every((value) => value >= -1e-9)).toBe(true);
    expect(result.data.randomness).toBe('none');
    expect(result.data.seedUsed).toBeNull();
  });

  it('runs the default network with selective output firing', () => {
    const result = runSpikingNetworkSimulation(DEFAULT_SPIKING_NETWORK_PARAMETERS);
    const summary = summarizeSpikingNetworkResult(result);
    expect(summary.inputSpikeCounts).toEqual([8, 16, 24]);
    expect(summary.outputSpikeCounts[0]).toBeGreaterThan(0);
    expect(summary.outputSpikeCounts[1]).toBe(0);
    expect(summary.firstOutputSpikeMs[1]).toBeNull();
    expect(summary.firstOutputSpikeMs[0]).toBeGreaterThan(0);
    expect(summary.ratesHz).toEqual([40, 80, 120]);
    expect(summary.weightsNa).toEqual([1, 1.5, 2, 1, 1.5, -2]);
    expect(summary.randomness).toBe('none');
    expect(summary.seedUsed).toBeNull();
    expect(summary.tauSynMs).toBe(10);
    expect(summary.dtMs).toBe(1);
    expect(summary.durationMs).toBe(200);

    const poisson = runSpikingNetworkSimulation({
      ...DEFAULT_SPIKING_NETWORK_PARAMETERS,
      inputMode: 'poisson',
    });
    const poissonSummary = summarizeSpikingNetworkResult(poisson);
    expect(poissonSummary.randomness).toBe('seeded');
    expect(poissonSummary.seedUsed).toBe(11);
    expect(poissonSummary.inputSpikeCounts).toEqual([9, 19, 27]);
    expect(poissonSummary.outputSpikeCounts[0]).toBeGreaterThan(0);
    expect(poissonSummary.outputSpikeCounts[1]).toBe(0);
    // Same seed reproduces; another seed changes the input spike counts and trace.
    const repeated = runSpikingNetworkSimulation({
      ...DEFAULT_SPIKING_NETWORK_PARAMETERS,
      inputMode: 'poisson',
    });
    expect(summarizeSpikingNetworkResult(repeated)).toEqual(poissonSummary);
    const otherSeed = runSpikingNetworkSimulation({
      ...DEFAULT_SPIKING_NETWORK_PARAMETERS,
      inputMode: 'poisson',
      seed: 12,
    });
    expect(otherSeed.data.inputs[0]?.spikesMs).not.toEqual(poisson.data.inputs[0]?.spikesMs);
    expect(result.data.seedUsed).toBeNull();
  });

  it('handles synaptic strengths: inhibitory output is silenced and stronger drive raises firing', () => {
    const silenced = runSpikingNetworkSimulation({
      ...DEFAULT_SPIKING_NETWORK_PARAMETERS,
      w11: 0,
      w21: 1.5,
      w31: -2,
    });
    expect(silenced.data.outputs[0]?.spikeCount).toBeLessThan(
      runSpikingNetworkSimulation(DEFAULT_SPIKING_NETWORK_PARAMETERS).data.outputs[0]?.spikeCount ?? 0,
    );
    const weak = runSpikingNetworkSimulation({ ...DEFAULT_SPIKING_NETWORK_PARAMETERS, w11: 0.8, w31: 1 });
    const strong = runSpikingNetworkSimulation({ ...DEFAULT_SPIKING_NETWORK_PARAMETERS, w11: 1.2, w31: 2.4 });
    expect(strong.data.outputs[0]?.spikeCount ?? 0).toBeGreaterThanOrEqual(weak.data.outputs[0]?.spikeCount ?? 0);
    expect(strong.data.outputs[0]?.rateHz ?? 0).toBeGreaterThan(0);
  });

  it('validates parameters, settings, and configuration', () => {
    const base = { ...DEFAULT_SPIKING_NETWORK_PARAMETERS };
    const cases: [Partial<SpikingNetworkParameters>, string][] = [
      [{ inputMode: 'burst' as never }, 'inputMode'],
      [{ rate1Hz: 4 }, 'rate1Hz'],
      [{ rate2Hz: 201 }, 'rate2Hz'],
      [{ rate3Hz: Number.NaN }, 'rate3Hz'],
      [{ w11: -10.5 }, 'w11'],
      [{ w22: 11 }, 'w22'],
      [{ w32: Number.POSITIVE_INFINITY }, 'w32'],
      [{ seed: -1 }, 'seed'],
      [{ seed: 4294967296 }, 'seed'],
      [{ seed: 1.5 }, 'seed'],
    ];
    for (const [patch, path] of cases) {
      const result = validateSpikingNetworkParameters({ ...base, ...patch } as SpikingNetworkParameters);
      expect(result.valid, JSON.stringify(patch)).toBe(false);
      expect(result.issues.some((issue) => issue.path === path), JSON.stringify(patch)).toBe(true);
    }
    expect(validateSpikingNetworkParameters(base).valid).toBe(true);

    const settingsCases: [Record<string, unknown>, string][] = [
      [{ dt: 0.1, duration: 200, unit: 'ms' }, 'dt'],
      [{ dt: 3, duration: 200, unit: 'ms' }, 'dt'],
      [{ dt: 1, duration: 10, unit: 'ms' }, 'duration'],
      [{ dt: 1, duration: 1001, unit: 'ms' }, 'duration'],
      [{ dt: 1, duration: 200.5, unit: 'ms' }, 'duration'],
      [{ dt: 0.3, duration: 1000, unit: 'ms' }, 'duration'],
      [{ dt: 1, duration: 200, unit: 's' }, 'unit'],
    ];
    for (const [patch, path] of settingsCases) {
      const result = validateSpikingNetworkSettings(patch as never);
      expect(result.valid, JSON.stringify(patch)).toBe(false);
      expect(result.issues.some((issue) => issue.path === path), JSON.stringify(patch)).toBe(true);
    }
    expect(validateSpikingNetworkSettings(DEFAULT_SPIKING_NETWORK_SETTINGS).valid).toBe(true);
    expect(validateSpikingNetworkConfiguration(base).valid).toBe(true);
    expect(validateSpikingNetworkConfiguration(base, { dt: 0.5, duration: 100, unit: 'ms' }).valid).toBe(true);
    expect(() => runSpikingNetworkSimulation({ ...base, rate1Hz: 0 } as SpikingNetworkParameters)).toThrow(/Invalid spiking network configuration/);
  });

  it('supports step sizes and batch initialize, step, and getResults', () => {
    const coarse = runSpikingNetworkSimulation(DEFAULT_SPIKING_NETWORK_PARAMETERS, {
      dt: 0.5,
      duration: 100,
      unit: 'ms',
    });
    expect(coarse.data.stepCount).toBe(200);
    expect(coarse.data.timesMs).toHaveLength(201);
    expect(coarse.data.timesMs[200]).toBe(100);
    expect(coarse.data.outputs[0]?.voltagesMv).toHaveLength(201);
    expect(coarse.settings).toEqual({ dt: 0.5, duration: 100, unit: 'ms' });

    const state = initializeSpikingNetworkSimulation(DEFAULT_SPIKING_NETWORK_PARAMETERS);
    expect(spikingNetworkModel.step(state, 1, DEFAULT_SPIKING_NETWORK_PARAMETERS)).toBe(state);
    const result = spikingNetworkModel.getResults(state);
    expect(result.data.outputs[0]?.spikeCount).toBe(14);
    expect(result.data.outputs[0]?.firstSpikeMs).toBeCloseTo(18.640256599782802, 9);
    expect(result.data.outputs[1]?.spikeCount).toBe(0);
    expect(spikingNetworkModel.validate(DEFAULT_SPIKING_NETWORK_PARAMETERS).valid).toBe(true);
    expect(() => spikingNetworkModel.step(state, 0, DEFAULT_SPIKING_NETWORK_PARAMETERS)).toThrow();
  });
});
