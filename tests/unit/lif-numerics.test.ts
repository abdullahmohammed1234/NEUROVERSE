import { describe, expect, it } from 'vitest';
import type { SimulationSettings } from '@/engine/core';
import {
  DEFAULT_LIF_PARAMETERS,
  DEFAULT_LIF_SETTINGS,
  inputCurrentAt,
  lifNeuronModel,
  runLifSimulation,
  summarizeLifResult,
  type LifParameters,
  type LifSimulationResult,
  type LifSimulationState,
} from '@/engine/neurons/lif';

function params(overrides: Partial<LifParameters> = {}): LifParameters {
  return { ...DEFAULT_LIF_PARAMETERS, ...overrides } as LifParameters;
}

function settings(overrides: Partial<SimulationSettings> = {}): SimulationSettings {
  return { ...DEFAULT_LIF_SETTINGS, ...overrides };
}

/** Analytic time (ms) for V0 to reach threshold under constant current above threshold. */
function analyticCrossing(v0: number, vInfinity: number, threshold: number, tau: number): number {
  return -tau * Math.log((threshold - vInfinity) / (v0 - vInfinity));
}

function expectFiniteSeries(result: LifSimulationResult): void {
  for (const value of [...result.data.times, ...result.data.voltages, ...result.data.currents, ...result.data.spikeTimes]) {
    expect(Number.isFinite(value)).toBe(true);
  }
}

describe('LIF resting behavior', () => {
  it('stays exactly at rest with zero current and V0 equal to resting potential', () => {
    const result = runLifSimulation(params({ inputProtocol: 'constant', currentAmplitude: 0 }), settings({ duration: 200 }));

    expect(result.completed).toBe(true);
    expect(result.data.spikeCount).toBe(0);
    expect(result.data.spikeTimes).toEqual([]);
    expect(result.data.firingRateHz).toBe(0);
    expect(result.data.interspikeIntervalsMs).toEqual([]);
    expect(result.data.meanInterspikeIntervalMs).toBeNull();
    expect(result.data.voltages.every((value) => value === -70)).toBe(true);
    expect(result.data.currents.every((value) => value === 0)).toBe(true);
    expect(result.data.times).toHaveLength(2001);
    expect(result.data.times[0]).toBe(0);
    expect(result.data.times[result.data.times.length - 1]).toBeCloseTo(200, 9);
  });

  it('relaxes a displaced initial voltage toward rest without spiking', () => {
    const zero = params({ inputProtocol: 'constant', currentAmplitude: 0 });
    const above = runLifSimulation(zero, settings({ duration: 200 }), { initialVoltage: -60 });

    expect(above.data.spikeCount).toBe(0);
    expect(above.data.finalVoltageMv).toBeCloseTo(-70 + 10 * Math.exp(-10), 2);
    // Monotone decay from -60 toward -70; never rises and never undershoots rest.
    for (let index = 1; index < above.data.voltages.length; index += 1) {
      expect(above.data.voltages[index] as number).toBeLessThanOrEqual(above.data.voltages[index - 1] as number);
      expect(above.data.voltages[index] as number).toBeGreaterThanOrEqual(-70 - 1e-9);
      expect(above.data.voltages[index] as number).toBeLessThan(-55);
    }
    // Analytic value at t = 20 ms: V_rest + (V0 - V_rest) * exp(-1).
    expect(above.data.voltages[200]).toBeCloseTo(-70 + 10 * Math.exp(-1), 9);

    const below = runLifSimulation(zero, settings({ duration: 200 }), { initialVoltage: -80 });
    expect(below.data.spikeCount).toBe(0);
    expect(below.data.finalVoltageMv).toBeCloseTo(-70 - 10 * Math.exp(-10), 2);
    expect(below.data.voltages[200]).toBeCloseTo(-70 - 10 * Math.exp(-1), 9);
  });
});

describe('LIF subthreshold response', () => {
  it('approaches the analytic equilibrium V_rest + R*I without spiking', () => {
    const result = runLifSimulation(params({ inputProtocol: 'constant', currentAmplitude: 1 }), settings({ duration: 500 }));
    const vInfinity = -70 + 10 * 1; // -60 mV, below threshold -55 mV

    expect(result.data.spikeCount).toBe(0);
    expect(result.data.firingRateHz).toBe(0);
    expect(result.data.finalVoltageMv).toBeCloseTo(vInfinity, 6);
    expect(result.data.voltages[20]).toBeCloseTo(vInfinity + (-70 - vInfinity) * Math.exp(-2 / 20), 9);
    expect(result.data.voltages[200]).toBeCloseTo(vInfinity + (-70 - vInfinity) * Math.exp(-20 / 20), 9);
    expect(result.data.voltages[400]).toBeCloseTo(vInfinity + (-70 - vInfinity) * Math.exp(-40 / 20), 9);
    expect(Math.max(...result.data.voltages)).toBeLessThan(-55);
  });

  it('does not spike when the equilibrium sits exactly at threshold', () => {
    // V_inf = -70 + 10 * 1.5 = -55 mV = V_th, approached asymptotically.
    const result = runLifSimulation(params({ inputProtocol: 'constant', currentAmplitude: 1.5 }), settings({ duration: 400 }));
    expect(result.data.spikeCount).toBe(0);
    expect(result.data.finalVoltageMv).toBeLessThan(-55);
    expect(result.data.finalVoltageMv).toBeCloseTo(-55, 5);
  });

  it('spikes once the equilibrium exceeds threshold, at the analytic crossing time', () => {
    const result = runLifSimulation(params({ inputProtocol: 'constant', currentAmplitude: 1.6 }), settings({ duration: 80 }));
    const vInfinity = -54;
    const expectedFirst = analyticCrossing(-70, vInfinity, -55, 20); // 20 ln 16
    expect(result.data.spikeTimes.length).toBeGreaterThanOrEqual(1);
    expect(result.data.spikeTimes[0]).toBeCloseTo(expectedFirst, 9);
  });
});

describe('LIF threshold, reset, and refractory behavior', () => {
  it('produces finite, strictly ordered spikes with no duplicates in the default run', () => {
    const result = runLifSimulation(params(), settings());
    expectFiniteSeries(result);
    expect(result.data.spikeCount).toBeGreaterThan(0);
    expect(result.data.spikeCount).toBe(result.data.spikeTimes.length);
    expect(new Set(result.data.spikeTimes).size).toBe(result.data.spikeTimes.length);

    for (let index = 1; index < result.data.spikeTimes.length; index += 1) {
      expect(result.data.spikeTimes[index] as number).toBeGreaterThan(result.data.spikeTimes[index - 1] as number);
    }

    // First spike: step onset 50 ms + tau ln(4) = 77.726 ms.
    const onset = 50;
    const firstOffset = analyticCrossing(-70, -50, -55, 20);
    expect(result.data.spikeTimes[0]).toBeCloseTo(onset + firstOffset, 9);

    // During the step, each cycle is reset -> refractory -> charge from V_reset.
    const cycle = 2 + analyticCrossing(-75, -50, -55, 20); // 2 + 20 ln 5
    for (let index = 1; index < result.data.spikeTimes.length; index += 1) {
      const gap = (result.data.spikeTimes[index] as number) - (result.data.spikeTimes[index - 1] as number);
      expect(gap).toBeCloseTo(cycle, 8);
      expect(gap).toBeGreaterThan(2);
    }
    expect(result.data.interspikeIntervalsMs).toHaveLength(result.data.spikeCount - 1);
    expect(result.data.meanInterspikeIntervalMs).toBeCloseTo(cycle, 8);
  });

  it('resets to V_reset and holds V_reset throughout the refractory interval', () => {
    const result = runLifSimulation(params(), settings());
    const spikeTime = result.data.spikeTimes[0] as number;
    const reset = -75;
    const refractory = 2;
    const samples = result.data.times.map((time, index) => ({ time, voltage: result.data.voltages[index] as number }));

    const inside = samples.filter(
      (sample) => sample.time >= spikeTime + 1e-6 && sample.time < spikeTime + refractory - 1e-6,
    );
    expect(inside.length).toBeGreaterThan(5);
    expect(inside.every((sample) => sample.voltage === reset)).toBe(true);

    const after = samples.find((sample) => sample.time > spikeTime + refractory + 1e-6);
    expect(after).toBeDefined();
    expect(after?.voltage).toBeGreaterThan(reset);

    // Sampled voltage never reaches or exceeds threshold; spikes are separate events.
    expect(Math.max(...result.data.voltages)).toBeLessThan(-55);
  });

  it('enforces the refractory minimum inter-spike interval at high current', () => {
    const result = runLifSimulation(params({ inputProtocol: 'constant', currentAmplitude: 10 }), settings({ duration: 100 }));
    const expectedCycle = 2 + analyticCrossing(-75, 30, -55, 20);
    expect(result.data.spikeCount).toBeGreaterThan(10);
    expect(result.data.spikeTimes[0]).toBeCloseTo(analyticCrossing(-70, 30, -55, 20), 9);
    for (let index = 1; index < result.data.spikeTimes.length; index += 1) {
      const gap = (result.data.spikeTimes[index] as number) - (result.data.spikeTimes[index - 1] as number);
      expect(gap).toBeCloseTo(expectedCycle, 8);
      expect(gap).toBeGreaterThanOrEqual(2);
    }
  });

  it('changes the cycle when the refractory period changes, including zero', () => {
    const withRefractory = runLifSimulation(params({ inputProtocol: 'constant', currentAmplitude: 2, refractoryPeriod: 5 }), settings({ duration: 120 }));
    const withoutRefractory = runLifSimulation(params({ inputProtocol: 'constant', currentAmplitude: 2, refractoryPeriod: 0 }), settings({ duration: 120 }));

    const cycle5 = 5 + analyticCrossing(-75, -50, -55, 20);
    const cycle0 = analyticCrossing(-75, -50, -55, 20);
    for (let index = 1; index < withRefractory.data.spikeTimes.length; index += 1) {
      const gap = (withRefractory.data.spikeTimes[index] as number) - (withRefractory.data.spikeTimes[index - 1] as number);
      expect(gap).toBeCloseTo(cycle5, 8);
    }
    for (let index = 1; index < withoutRefractory.data.spikeTimes.length; index += 1) {
      const gap = (withoutRefractory.data.spikeTimes[index] as number) - (withoutRefractory.data.spikeTimes[index - 1] as number);
      expect(gap).toBeCloseTo(cycle0, 8);
    }
    // The first spike is unaffected by the refractory period.
    expect(withRefractory.data.spikeTimes[0]).toBeCloseTo(withoutRefractory.data.spikeTimes[0] as number, 10);
  });

  it('does not invent an ISI for a single spike, and reports rate in Hz', () => {
    // One 40 ms pulse: spikes once at 50 + 27.726 ms, then the pulse ends too soon for a second.
    const result = runLifSimulation(
      params({ inputProtocol: 'pulse', pulseStart: 50, pulseDuration: 40, currentAmplitude: 2 }),
      settings({ duration: 500 }),
    );
    expect(result.data.spikeCount).toBe(1);
    expect(result.data.spikeTimes[0]).toBeCloseTo(50 + analyticCrossing(-70, -50, -55, 20), 9);
    expect(result.data.interspikeIntervalsMs).toEqual([]);
    expect(result.data.meanInterspikeIntervalMs).toBeNull();
    expect(result.data.firingRateHz).toBeCloseTo(1 / 0.5, 10); // 1 spike over 0.5 s = 2 Hz
  });
});

describe('LIF input protocols', () => {
  it('consumes constant, step, and pulse protocols as piecewise-constant current', () => {
    expect(inputCurrentAt(0, params({ inputProtocol: 'constant', currentAmplitude: 3 }))).toBe(3);
    expect(inputCurrentAt(499, params({ inputProtocol: 'constant', currentAmplitude: 3 }))).toBe(3);

    const step = params({ inputProtocol: 'step', baselineCurrent: -0.5, currentAmplitude: 2, stepStart: 50, stepDuration: 300 });
    expect(inputCurrentAt(0, step)).toBe(-0.5);
    expect(inputCurrentAt(49.999, step)).toBe(-0.5);
    expect(inputCurrentAt(50, step)).toBe(2);
    expect(inputCurrentAt(349.999, step)).toBe(2);
    expect(inputCurrentAt(350, step)).toBe(-0.5);
    expect(inputCurrentAt(500, step)).toBe(-0.5);

    const pulse = params({ inputProtocol: 'pulse', currentAmplitude: 2, pulseStart: 50, pulseDuration: 100 });
    expect(inputCurrentAt(0, pulse)).toBe(0);
    expect(inputCurrentAt(50, pulse)).toBe(2);
    expect(inputCurrentAt(149.999, pulse)).toBe(2);
    expect(inputCurrentAt(150, pulse)).toBe(0);

    const defaultRun = runLifSimulation(params(), settings());
    const sampleAt = (time: number) =>
      defaultRun.data.currents[defaultRun.data.times.findIndex((candidate) => candidate >= time)] as number;
    expect(defaultRun.data.currents[0]).toBe(0);
    expect(sampleAt(100)).toBe(2);
    expect(sampleAt(400)).toBe(0);

    const constantRun = runLifSimulation(params({ inputProtocol: 'constant', currentAmplitude: 1.25 }), settings({ duration: 80 }));
    expect(constantRun.data.currents.every((value) => value === 1.25)).toBe(true);

    const pulseRun = runLifSimulation(
      params({ inputProtocol: 'pulse', currentAmplitude: 2, pulseStart: 50, pulseDuration: 100 }),
      settings({ duration: 300 }),
    );
    const pulseSampleAt = (time: number) =>
      pulseRun.data.currents[pulseRun.data.times.findIndex((candidate) => candidate >= time)] as number;
    expect(pulseSampleAt(0)).toBe(0);
    expect(pulseSampleAt(75)).toBe(2);
    expect(pulseSampleAt(200)).toBe(0);
    expect(pulseRun.data.spikeCount).toBeGreaterThanOrEqual(1);
  });

  it('splits timesteps at protocol boundaries mid-step', () => {
    // Boundaries at 52.3 ms and 92.3 ms do not align with a 10 ms timestep.
    const boundaryParams = params({
      inputProtocol: 'step',
      currentAmplitude: 2,
      stepStart: 52.3,
      stepDuration: 40,
    });
    const coarse = runLifSimulation(boundaryParams, settings({ duration: 150, dt: 10 }));
    const fine = runLifSimulation(boundaryParams, settings({ duration: 150, dt: 0.05 }));

    expect(coarse.data.spikeTimes.length).toBe(fine.data.spikeTimes.length);
    expect(coarse.data.spikeTimes[0]).toBeCloseTo(52.3 + analyticCrossing(-70, -50, -55, 20), 9);
    coarse.data.spikeTimes.forEach((time, index) => {
      expect(time).toBeCloseTo(fine.data.spikeTimes[index] as number, 8);
    });
  });

  it('supports a pulse that yields several spikes and truncates cleanly at the pulse end', () => {
    const result = runLifSimulation(
      params({ inputProtocol: 'pulse', currentAmplitude: 2, pulseStart: 50, pulseDuration: 100 }),
      settings({ duration: 400 }),
    );
    const expected = [
      50 + analyticCrossing(-70, -50, -55, 20),
      50 + analyticCrossing(-70, -50, -55, 20) + 2 + analyticCrossing(-75, -50, -55, 20),
      50 + analyticCrossing(-70, -50, -55, 20) + 2 * (2 + analyticCrossing(-75, -50, -55, 20)),
    ];
    expect(result.data.spikeCount).toBe(3);
    result.data.spikeTimes.forEach((time, index) => {
      expect(time).toBeCloseTo(expected[index] as number, 8);
    });
    // After the pulse ends at 150 ms the membrane relaxes back toward rest.
    expect(result.data.finalVoltageMv).toBeCloseTo(-70, 3);
  });
});

describe('LIF numerical correctness', () => {
  it('matches the exact subthreshold update for a single step', () => {
    const p = params({ inputProtocol: 'constant', currentAmplitude: 1 });
    const state = lifNeuronModel.initialize(p, 0);
    const dt = 0.1;
    const next = lifNeuronModel.step(state, dt, p) as LifSimulationState;
    const vInfinity = -60;
    const expected = vInfinity + (-70 - vInfinity) * Math.exp(-dt / 20);

    expect(next.time).toBeCloseTo(dt, 12);
    expect(next.step).toBe(1);
    expect(next.data.voltage).toBeCloseTo(expected, 12);
    expect(next.data.sampleChunks.flat()).toHaveLength(2);
    expect(next.data.sampleChunks.flat()[1]?.voltage).toBeCloseTo(expected, 12);
    expect(next.data.sampleChunks.flat()[1]?.current).toBe(1);
  });

  it('is pure: a step never mutates its input state, arrays, or parameters', () => {
    const p = params({ inputProtocol: 'constant', currentAmplitude: 2 });
    const initial = lifNeuronModel.initialize(p, 0) as LifSimulationState;
    const snapshot = JSON.parse(JSON.stringify(initial)) as unknown;
    const paramsSnapshot = { ...p };

    const next = lifNeuronModel.step(initial, 0.1, p) as LifSimulationState;

    expect(JSON.parse(JSON.stringify(initial))).toEqual(snapshot);
    expect(initial.step).toBe(0);
    expect(initial.time).toBe(0);
    expect(next).not.toBe(initial);
    expect(next.data).not.toBe(initial.data);
    expect(next.data.sampleChunks).not.toBe(initial.data.sampleChunks);
    expect(p).toEqual(paramsSnapshot);

    // Stepping past a spike also leaves the earlier state objects intact.
    let state = initial;
    let beforeSpike: LifSimulationState | null = null;
    let beforeSpikeSnapshot = '';
    for (let index = 0; index < 300; index += 1) {
      const next = lifNeuronModel.step(state, 0.1, p) as LifSimulationState;
      if (next.data.spikeTimes.length > 0 && beforeSpike === null) {
        beforeSpike = state;
        beforeSpikeSnapshot = JSON.stringify(state);
      }
      state = next;
    }
    expect(state.data.spikeTimes.length).toBeGreaterThan(0);
    expect(beforeSpike).not.toBeNull();
    expect((beforeSpike as LifSimulationState).data.spikeTimes).toHaveLength(0);
    expect(JSON.stringify(beforeSpike)).toBe(beforeSpikeSnapshot);
  });

  it('keeps spike times invariant under timestep refinement', () => {
    const reference = runLifSimulation(params(), settings({ dt: 0.05 }));
    for (const dt of [1, 0.5, 0.1]) {
      const result = runLifSimulation(params(), settings({ dt }));
      expect(result.data.spikeCount, `dt=${dt}`).toBe(reference.data.spikeCount);
      result.data.spikeTimes.forEach((time, index) => {
        expect(time, `dt=${dt} spike ${index}`).toBeCloseTo(reference.data.spikeTimes[index] as number, 8);
      });
      expect(result.data.finalVoltageMv).toBeCloseTo(reference.data.finalVoltageMv, 5);
      expect(result.data.times).toHaveLength(Math.round(500 / dt) + 1);
      expect(result.data.times[result.data.times.length - 1]).toBeCloseTo(500, 8);
    }
  });

  it('handles several spikes inside one large timestep without duplicates', () => {
    const p = params({ inputProtocol: 'constant', currentAmplitude: 10 });
    const coarse = runLifSimulation(p, settings({ duration: 100, dt: 20 }));
    const fine = runLifSimulation(p, settings({ duration: 100, dt: 0.05 }));

    expect(coarse.data.times).toHaveLength(6);
    expect(coarse.data.spikeTimes.length).toBeGreaterThan(10);
    expect(coarse.data.spikeCount).toBe(fine.data.spikeCount);
    coarse.data.spikeTimes.forEach((time, index) => {
      expect(time).toBeCloseTo(fine.data.spikeTimes[index] as number, 8);
    });
    expect(new Set(coarse.data.spikeTimes).size).toBe(coarse.data.spikeTimes.length);
    expectFiniteSeries(coarse);
  });

  it('supports a final partial timestep and lands exactly on the requested duration', () => {
    const result = runLifSimulation(params(), settings({ duration: 100.25, dt: 0.1 }));
    const lastTime = result.data.times[result.data.times.length - 1] as number;
    expect(result.completed).toBe(true);
    expect(lastTime).toBeCloseTo(100.25, 9);
    expect(result.data.times).toHaveLength(1004);
    expect(result.data.durationMs).toBeCloseTo(100.25, 9);
    for (let index = 1; index < result.data.times.length; index += 1) {
      expect(result.data.times[index] as number).toBeGreaterThan(result.data.times[index - 1] as number);
    }
    expectFiniteSeries(result);
  });

  it('handles zero and negative current without NaN or spontaneous spikes', () => {
    for (const currentAmplitude of [0, -1, -5]) {
      const result = runLifSimulation(
        params({ inputProtocol: 'constant', currentAmplitude }),
        settings({ duration: 300 }),
      );
      expectFiniteSeries(result);
      expect(result.data.spikeCount).toBe(0);
      const vInfinity = -70 + 10 * currentAmplitude;
      expect(result.data.finalVoltageMv).toBeCloseTo(vInfinity + (-70 - vInfinity) * Math.exp(-300 / 20), 6);
      expect(result.data.finalVoltageMv).toBeCloseTo(vInfinity, 3);
      expect(result.data.firingRateHz).toBe(0);
    }
  });

  it('handles high current with finite, bounded, regular output', () => {
    const result = runLifSimulation(
      params({ inputProtocol: 'constant', currentAmplitude: 10 }),
      settings({ duration: 1000, dt: 0.1 }),
    );
    expectFiniteSeries(result);
    expect(result.data.spikeCount).toBeGreaterThan(100);
    expect(result.data.firingRateHz).toBeCloseTo(result.data.spikeCount / 1, 10);
    expect(result.data.firingRateHz).toBeGreaterThan(0);
    expect(result.data.meanInterspikeIntervalMs).not.toBeNull();
    expect(result.data.meanInterspikeIntervalMs).toBeCloseTo(2 + analyticCrossing(-75, 30, -55, 20), 8);
    for (const voltage of result.data.voltages) {
      expect(voltage).toBeLessThan(-55);
      expect(voltage).toBeGreaterThanOrEqual(-75 - 1e-9);
    }
  });

  it('extracts a complete, JSON-serializable result with model metadata', () => {
    const p = params();
    const s = settings();
    const result = runLifSimulation(p, s, { seed: 0 });

    expect(result.modelId).toBe('neurogenesis-lif');
    expect(result.modelVersion).toBe('1.0.0');
    expect(result.seed).toBe(0);
    expect(result.settings).toEqual({ dt: 0.1, duration: 500, unit: 'ms' });
    expect(result.completed).toBe(true);
    expect(result.data.modelParameters).toEqual(p);
    expect(result.data.modelParameters).not.toBe(p);
    expect(result.data.times).toHaveLength(5001);
    expect(result.data.voltages).toHaveLength(result.data.times.length);
    expect(result.data.currents).toHaveLength(result.data.times.length);
    expect(result.data.dtMs).toBe(0.1);
    expect(result.data.durationMs).toBeCloseTo(500, 8);
    expect(result.data.initialVoltageMv).toBe(-70);
    expect(result.data.randomness).toBe('none');
    expect(result.data.firingRateHz).toBeCloseTo(result.data.spikeCount / (result.data.durationMs / 1000), 10);
    expect(result.data.meanInterspikeIntervalMs).toBeCloseTo(
      (result.data.interspikeIntervalsMs as number[]).reduce((sum, value) => sum + value, 0) /
        result.data.interspikeIntervalsMs.length,
      10,
    );

    const roundTrip = JSON.parse(JSON.stringify(result)) as LifSimulationResult;
    expect(roundTrip.data.spikeTimes).toEqual(result.data.spikeTimes);
    expect(roundTrip.data.voltages.length).toBe(result.data.voltages.length);

    const summary = summarizeLifResult(result);
    expect(summary.spikeCount).toBe(result.data.spikeCount);
    expect(summary.spikeTimesMs).toEqual(result.data.spikeTimes);
    expect(summary.randomness).toBe('none');
    expect(JSON.parse(JSON.stringify(summary))).toEqual(summary);
  });

  it('reports incomplete results when stepped only partway through the configured duration', () => {
    const p = params();
    let state = lifNeuronModel.initialize(p, 0) as LifSimulationState;
    for (let index = 0; index < 300; index += 1) {
      state = lifNeuronModel.step(state, 0.1, p) as LifSimulationState;
    }
    const partial = lifNeuronModel.getResults(state) as LifSimulationResult;
    expect(partial.completed).toBe(false);
    expect(partial.data.durationMs).toBeCloseTo(30, 8);
    expect(partial.data.spikeCount).toBe(0);
    expect(partial.data.times).toHaveLength(301);

    let full = lifNeuronModel.initialize(p, 0) as LifSimulationState;
    for (let index = 0; index < 5000; index += 1) {
      full = lifNeuronModel.step(full, 0.1, p) as LifSimulationState;
    }
    const complete = lifNeuronModel.getResults(full) as LifSimulationResult;
    expect(complete.completed).toBe(true);
    expect(complete.data.spikeCount).toBe(runLifSimulation(p, settings()).data.spikeCount);
  });
});

describe('LIF reproducibility and determinism', () => {
  it('produces identical results for identical configuration and initial conditions', () => {
    const p = params();
    const s = settings();
    const first = runLifSimulation(p, s);
    const second = runLifSimulation({ ...p }, { ...s });
    expect(second).toEqual(first);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    expect(lifNeuronModel.initialize(p, 0)).toEqual(lifNeuronModel.initialize({ ...p }, 0));
  });

  it('is deterministic and does not consume the recorded seed', () => {
    const p = params();
    const seedZero = runLifSimulation(p, settings(), { seed: 0 });
    const seedFortyTwo = runLifSimulation(p, settings(), { seed: 42 });
    expect(seedFortyTwo.seed).toBe(42);
    expect(seedFortyTwo.data).toEqual(seedZero.data);
    expect(seedFortyTwo.data.randomness).toBe('none');
  });
});
