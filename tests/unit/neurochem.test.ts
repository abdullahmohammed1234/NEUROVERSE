import { describe, expect, it } from 'vitest';
import {
  DEFAULT_NEUROCHEM_PARAMETERS,
  DEFAULT_NEUROCHEM_SETTINGS,
  NEUROCHEM_EXPERIMENT_ID,
  NEUROCHEM_MAX_STEPS,
  NEUROCHEM_MODEL_ID,
  NEUROCHEM_PRESETS,
  concentrationForOccupancy,
  exactConcentrationUpdate,
  getNeurochemPreset,
  integrateConcentrationInterval,
  neurochemModel,
  receptorOccupancy,
  releaseRateAt,
  runNeurochemSimulation,
  summarizeNeurochemResult,
  validateNeurochemConfiguration,
  validateNeurochemParameters,
  validateNeurochemSettings,
  type NeurochemParameters,
} from '@/engine/synapses/neurochem';
import { requireReference } from '@/research';

const MS = (dt: number, duration: number) => ({ dt, duration, unit: 'ms' as const });

function withParams(overrides: Partial<NeurochemParameters>): NeurochemParameters {
  return {
    releaseMagnitude: overrides.releaseMagnitude ?? DEFAULT_NEUROCHEM_PARAMETERS.releaseMagnitude,
    releaseStartMs: overrides.releaseStartMs ?? DEFAULT_NEUROCHEM_PARAMETERS.releaseStartMs,
    releaseDurationMs: overrides.releaseDurationMs ?? DEFAULT_NEUROCHEM_PARAMETERS.releaseDurationMs,
    clearanceRatePerS: overrides.clearanceRatePerS ?? DEFAULT_NEUROCHEM_PARAMETERS.clearanceRatePerS,
    receptorKd: overrides.receptorKd ?? DEFAULT_NEUROCHEM_PARAMETERS.receptorKd,
  };
}

/** Analytic solution of dC/dt = R(t) − k·C with C(0) = 0 for one rectangular pulse. */
function analyticConcentration(timeMs: number, params: NeurochemParameters): number {
  const { releaseMagnitude: R, releaseStartMs: start, releaseDurationMs, clearanceRatePerS: k } = params;
  const end = start + releaseDurationMs;
  if (R === 0 || timeMs <= start) return 0;
  const steady = R / k;
  if (timeMs <= end) return steady * (1 - Math.exp((-k * (timeMs - start)) / 1000));
  const atEnd = steady * (1 - Math.exp((-k * releaseDurationMs) / 1000));
  return atEnd * Math.exp((-k * (timeMs - end)) / 1000);
}

describe('NEUROCHEM release–clearance–occupancy model', () => {
  it('keeps concentration and occupancy at zero when release magnitude is zero', () => {
    const result = runNeurochemSimulation(withParams({ releaseMagnitude: 0 }), MS(1, 500));
    expect(result.data.concentrations.every((value) => value === 0)).toBe(true);
    expect(result.data.occupancies.every((value) => value === 0)).toBe(true);
    expect(result.data.peakConcentration).toBe(0);
    expect(result.data.timeToPeakMs).toBe(0);
    expect(result.data.halfRecoveryMs).toBeNull();
    expect(result.data.peakOccupancy).toBe(0);
    expect(result.data.finalConcentration).toBe(0);
    expect(result.data.finalOccupancy).toBe(0);
    expect(result.data.randomness).toBe('none');
    expect(result.seed).toBe(0);
    expect(result.modelId).toBe(NEUROCHEM_MODEL_ID);
    expect(result.modelVersion).toBe('1.0.0');
  });

  it('reproduces the analytic release-pulse response at the default parameters', () => {
    const params = { ...DEFAULT_NEUROCHEM_PARAMETERS };
    const result = runNeurochemSimulation(params, DEFAULT_NEUROCHEM_SETTINGS);
    const data = result.data;
    expect(data.timesMs).toHaveLength(2001);
    expect(data.stepCount).toBe(2000);
    expect(data.releaseStartMs).toBe(100);
    expect(data.releaseEndMs).toBe(150);

    // Half-open pulse: on at 100 … 149 ms, off from 150 ms.
    expect([99, 100, 149, 150].map((t) => data.releaseRates[t])).toEqual([0, 2, 2, 0]);
    expect(releaseRateAt(99.999, params)).toBe(0);
    expect(releaseRateAt(100, params)).toBe(2);
    expect(releaseRateAt(149.999, params)).toBe(2);
    expect(releaseRateAt(150, params)).toBe(0);

    for (let t = 0; t <= 2000; t += 1) {
      expect(data.concentrations[t]!, `C(${t})`).toBeCloseTo(analyticConcentration(t, params), 11);
      expect(data.occupancies[t]!, `θ(${t})`).toBeCloseTo(receptorOccupancy(data.concentrations[t]!, params.receptorKd), 12);
    }
    const expectedPeak = (2 / 2) * (1 - Math.exp(-2 * 0.05));
    expect(data.peakConcentration).toBeCloseTo(expectedPeak, 12);
    expect(data.peakConcentration).toBeCloseTo(0.095162581964, 11);
    expect(data.timeToPeakMs).toBe(150);
    expect(data.peakOccupancy).toBeCloseTo(expectedPeak / (0.5 + expectedPeak), 12);
    expect(data.peakOccupancy).toBeLessThan(0.2);
    // After the pulse ends at 150 ms, concentration decays with rate k = 2 /s.
    expect(data.concentrations[150]! * Math.exp(-2 * 0.45)).toBeCloseTo(data.concentrations[600]!, 12);
    // Half-recovery: first sample after the peak with C ≤ 0.5 × peak.
    const halfIndex = data.timesMs.findIndex(
      (time, index) => time > data.timeToPeakMs && data.concentrations[index]! <= 0.5 * data.peakConcentration,
    );
    expect(data.halfRecoveryMs).toBe(data.timesMs[halfIndex]);
    expect(data.halfRecoveryMs).toBe(497);
    expect(data.concentrations[halfIndex]!).toBeLessThanOrEqual(0.5 * data.peakConcentration);
    expect(data.concentrations[halfIndex! - 1]!).toBeGreaterThan(0.5 * data.peakConcentration);
    expect(data.finalConcentration).toBeCloseTo(analyticConcentration(2000, params), 11);
    expect(data.finalOccupancy).toBeCloseTo(receptorOccupancy(data.finalConcentration, 0.5), 12);
  });

  it('matches the exact exponential update for clearance alone and for constant release', () => {
    // Clearance only: C(t + Δ) = C(t)·e^(−kΔ).
    const decayed = exactConcentrationUpdate(1.5, 0, 2, 0.25);
    expect(decayed).toBeCloseTo(1.5 * Math.exp(-0.5), 12);
    // Constant release reaching steady state: C = (R/k)(1 − e^(−kt)).
    const rise = exactConcentrationUpdate(0, 3, 2, 0.5);
    expect(rise).toBeCloseTo((3 / 2) * (1 - Math.exp(-1)), 12);
    // Zero-length intervals do not change the concentration.
    expect(exactConcentrationUpdate(0.4, 5, 2, 0)).toBeCloseTo(0.4, 12);

    const longPulse = runNeurochemSimulation(
      withParams({ releaseMagnitude: 2, releaseStartMs: 0, releaseDurationMs: 500, clearanceRatePerS: 2 }),
      MS(1, 500),
    );
    expect(longPulse.data.peakConcentration).toBeCloseTo(1 - Math.exp(-1), 12);
    expect(longPulse.data.timeToPeakMs).toBe(500);
    expect(longPulse.data.finalConcentration).toBeCloseTo(1 - Math.exp(-1), 12);
    // Concentration never decreases while the pulse is on.
    for (let index = 1; index < longPulse.data.concentrations.length; index += 1) {
      expect(longPulse.data.concentrations[index]!).toBeGreaterThan(longPulse.data.concentrations[index - 1]!);
    }
  });

  it('splits steps at fractional pulse edges and is independent of timestep alignment', () => {
    const params = withParams({
      releaseMagnitude: 3,
      releaseStartMs: 100.5,
      releaseDurationMs: 5.25,
      clearanceRatePerS: 2,
      receptorKd: 0.5,
    });
    const settings = MS(0.5, 1000);
    expect(validateNeurochemConfiguration(params, settings).valid).toBe(true);
    const result = runNeurochemSimulation(params, settings);
    for (let index = 0; index < result.data.timesMs.length; index += 1) {
      const time = result.data.timesMs[index]!;
      if (time === 106) continue; // 106 is 0.25 ms after the pulse ends; the analytic function covers it exactly
      expect(result.data.concentrations[index]!, `C(${time})`).toBeCloseTo(analyticConcentration(time, params), 12);
    }
    expect(result.data.concentrations[212]).toBeCloseTo(analyticConcentration(106, params), 12);
    expect(result.data.timeToPeakMs).toBe(106); // first sample after the release ends (grid-limited)
    expect(result.data.peakConcentration).toBeCloseTo(analyticConcentration(106, params), 12);

    // Direct interval integration across both pulse edges in a single step.
    const startC = integrateConcentrationInterval(0, 100, 6, params);
    expect(startC).toBeCloseTo(analyticConcentration(106, params), 12);
    const acrossStart = integrateConcentrationInterval(0, 99, 3, params);
    expect(acrossStart).toBeCloseTo(analyticConcentration(102, params), 12);

    // The same concentration at shared sample times for Δt = 0.5 and Δt = 2 ms (exact update).
    const coarseParams = withParams({ releaseMagnitude: 3, releaseStartMs: 101, releaseDurationMs: 7, clearanceRatePerS: 1.3 });
    const fine = runNeurochemSimulation(coarseParams, MS(0.5, 400));
    const coarse = runNeurochemSimulation(coarseParams, MS(2, 400));
    for (let index = 0; index < coarse.data.timesMs.length; index += 1) {
      const time = coarse.data.timesMs[index]!;
      const fineIndex = Math.round(time / 0.5);
      expect(coarse.data.concentrations[index]!, `C(${time})`).toBeCloseTo(fine.data.concentrations[fineIndex]!, 12);
    }
    // Finer time resolution resolves the peak time more closely.
    expect(fine.data.timeToPeakMs).toBe(108);
    expect(coarse.data.timeToPeakMs).toBe(108);
  });

  it('shows the expected effects of clearance, affinity, release magnitude, timing, and duration', () => {
    const baseline = runNeurochemSimulation(DEFAULT_NEUROCHEM_PARAMETERS, DEFAULT_NEUROCHEM_SETTINGS);
    const fast = runNeurochemSimulation(getNeurochemPreset('fast-clearance').parameters, DEFAULT_NEUROCHEM_SETTINGS);
    const slow = runNeurochemSimulation(getNeurochemPreset('slow-clearance').parameters, DEFAULT_NEUROCHEM_SETTINGS);
    expect(fast.data.peakConcentration).toBeLessThan(baseline.data.peakConcentration);
    expect(slow.data.peakConcentration).toBeGreaterThan(baseline.data.peakConcentration);
    expect(fast.data.halfRecoveryMs).not.toBeNull();
    expect(baseline.data.halfRecoveryMs).not.toBeNull();
    expect(slow.data.halfRecoveryMs).not.toBeNull();
    expect(fast.data.halfRecoveryMs!).toBeLessThan(baseline.data.halfRecoveryMs!);
    expect(baseline.data.halfRecoveryMs!).toBeLessThan(slow.data.halfRecoveryMs!);
    expect(fast.data.finalConcentration).toBeLessThan(baseline.data.finalConcentration);

    // K_d changes occupancy only, never the concentration time course.
    const lowerAffinity = runNeurochemSimulation(getNeurochemPreset('lower-affinity').parameters, DEFAULT_NEUROCHEM_SETTINGS);
    expect(lowerAffinity.data.concentrations).toEqual(baseline.data.concentrations);
    expect(lowerAffinity.data.peakConcentration).toBe(baseline.data.peakConcentration);
    expect(lowerAffinity.data.peakOccupancy).toBeLessThan(baseline.data.peakOccupancy);

    // Release magnitude raises concentration and occupancy.
    const strong = runNeurochemSimulation(withParams({ releaseMagnitude: 4 }), DEFAULT_NEUROCHEM_SETTINGS);
    expect(strong.data.peakConcentration).toBeGreaterThan(baseline.data.peakConcentration);
    expect(strong.data.peakOccupancy).toBeGreaterThan(baseline.data.peakOccupancy);

    // Release timing translates the response without changing its shape.
    const shifted = runNeurochemSimulation(withParams({ releaseStartMs: 300 }), DEFAULT_NEUROCHEM_SETTINGS);
    expect(shifted.data.peakConcentration).toBeCloseTo(baseline.data.peakConcentration, 12);
    expect(shifted.data.timeToPeakMs).toBe(350);
    expect(Math.max(...shifted.data.concentrations.slice(0, 301))).toBe(0);
    expect(shifted.data.halfRecoveryMs! - baseline.data.halfRecoveryMs!).toBe(200);

    // Longer pulse gives a higher peak because clearance begins later relative to release end.
    const longer = runNeurochemSimulation(withParams({ releaseDurationMs: 100 }), DEFAULT_NEUROCHEM_SETTINGS);
    expect(longer.data.peakConcentration).toBeGreaterThan(baseline.data.peakConcentration);
    expect(longer.data.timeToPeakMs).toBe(200);

    // Half-recovery reports "not reached" when decay is slow and the window is short.
    const notRecovered = runNeurochemSimulation(
      withParams({ clearanceRatePerS: 0.1 }),
      MS(1, 1000),
    );
    expect(notRecovered.data.peakConcentration).toBeGreaterThan(0);
    expect(notRecovered.data.halfRecoveryMs).toBeNull();
    expect(notRecovered.data.finalConcentration).toBeGreaterThan(0.5 * notRecovered.data.peakConcentration);
  });

  it('bounds receptor occupancy in [0, 1), is monotonic in concentration, and decreases with K_d', () => {
    expect(receptorOccupancy(0, 0.5)).toBe(0);
    expect(receptorOccupancy(0.5, 0.5)).toBeCloseTo(0.5, 12);
    expect(receptorOccupancy(5, 0.5)).toBeLessThan(1);
    expect(receptorOccupancy(5, 0.5)).toBeGreaterThan(0.9);
    let previous = -1;
    for (let c = 0; c <= 10; c += 0.25) {
      const theta = receptorOccupancy(c, 0.5);
      expect(theta).toBeGreaterThanOrEqual(0);
      expect(theta).toBeLessThan(1);
      expect(theta).toBeGreaterThan(previous);
      previous = theta;
    }
    expect(receptorOccupancy(2, 2)).toBeLessThan(receptorOccupancy(2, 0.5));
    expect(receptorOccupancy(2, 2)).toBeCloseTo(receptorOccupancy(4, 4), 12); // depends on C / K_d
    expect(concentrationForOccupancy(0.5, 0.5)).toBeCloseTo(0.5, 12);
    expect(concentrationForOccupancy(0.75, 1.5)).toBeCloseTo(4.5, 12);

    const baseline = runNeurochemSimulation(DEFAULT_NEUROCHEM_PARAMETERS, DEFAULT_NEUROCHEM_SETTINGS);
    for (let index = 0; index < baseline.data.occupancies.length; index += 1) {
      const theta = baseline.data.occupancies[index]!;
      expect(theta).toBeGreaterThanOrEqual(0);
      expect(theta).toBeLessThan(1);
    }
  });

  it('is deterministic and keeps the batch model contract pure', () => {
    const a = runNeurochemSimulation(DEFAULT_NEUROCHEM_PARAMETERS, DEFAULT_NEUROCHEM_SETTINGS);
    const b = runNeurochemSimulation(DEFAULT_NEUROCHEM_PARAMETERS, DEFAULT_NEUROCHEM_SETTINGS);
    expect(a).toEqual(b);
    expect(neurochemModel.initialize(DEFAULT_NEUROCHEM_PARAMETERS, 0).data.result).toEqual(a);
    expect(neurochemModel.validate(DEFAULT_NEUROCHEM_PARAMETERS).valid).toBe(true);
    const state = neurochemModel.initialize(DEFAULT_NEUROCHEM_PARAMETERS, 0);
    expect(neurochemModel.step(state, 1, DEFAULT_NEUROCHEM_PARAMETERS)).toBe(state);
    expect(neurochemModel.getResults(state)).toEqual(a);
    expect(() => neurochemModel.step(state, 0, DEFAULT_NEUROCHEM_PARAMETERS)).toThrow(RangeError);
    expect(() => neurochemModel.step(state, -1, DEFAULT_NEUROCHEM_PARAMETERS)).toThrow(RangeError);
    const summary = summarizeNeurochemResult(a);
    expect(summary.randomness).toBe('none');
    expect(summary.stepCount).toBe(2000);
    expect(summary.releaseEndMs).toBe(150);
    expect(summary.halfRecoveryMs).toBe(a.data.halfRecoveryMs);
    expect(summary.peakOccupancy).toBe(a.data.peakOccupancy);
  });

  it('keeps concentration finite and nonnegative across presets and parameter extremes', () => {
    const configs: Array<[NeurochemParameters, { dt: number; duration: number; unit: 'ms' }]> = [
      ...NEUROCHEM_PRESETS.map(
        (preset) => [preset.parameters, MS(1, 2000)] as [NeurochemParameters, { dt: number; duration: number; unit: 'ms' }],
      ),
      [
        withParams({ releaseMagnitude: 10, releaseStartMs: 0, releaseDurationMs: 500, clearanceRatePerS: 0.1, receptorKd: 0.05 }),
        MS(2, 5000),
      ],
      [
        withParams({ releaseMagnitude: 10, releaseStartMs: 2500, releaseDurationMs: 500, clearanceRatePerS: 20, receptorKd: 5 }),
        MS(0.2, 3000),
      ],
      [withParams({ releaseMagnitude: 0.1, clearanceRatePerS: 20 }), MS(2, 200)],
    ];
    for (const [params, settings] of configs) {
      expect(validateNeurochemConfiguration(params, settings).valid, JSON.stringify({ params, settings })).toBe(true);
      const result = runNeurochemSimulation(params, settings);
      expect(result.data.concentrations).toHaveLength(result.data.stepCount + 1);
      expect(result.data.occupancies).toHaveLength(result.data.stepCount + 1);
      for (const c of result.data.concentrations) {
        expect(Number.isFinite(c)).toBe(true);
        expect(c).toBeGreaterThanOrEqual(0);
      }
      for (const theta of result.data.occupancies) {
        expect(theta).toBeGreaterThanOrEqual(0);
        expect(theta).toBeLessThan(1);
      }
      for (const c of result.data.concentrations) {
        expect(c).toBeLessThanOrEqual(result.data.peakConcentration + 1e-12);
      }
    }
  });

  it('validates parameters, the release window, time resolution, and step limits', () => {
    expect(validateNeurochemParameters(DEFAULT_NEUROCHEM_PARAMETERS).valid).toBe(true);

    const invalidParams: Array<[Partial<NeurochemParameters>, string]> = [
      [{ releaseMagnitude: -0.1 }, 'releaseMagnitude'],
      [{ releaseMagnitude: 10.1 }, 'releaseMagnitude'],
      [{ releaseMagnitude: Number.NaN }, 'releaseMagnitude'],
      [{ releaseStartMs: -1 }, 'releaseStartMs'],
      [{ releaseStartMs: 5001 }, 'releaseStartMs'],
      [{ releaseDurationMs: 4 }, 'releaseDurationMs'],
      [{ releaseDurationMs: 501 }, 'releaseDurationMs'],
      [{ clearanceRatePerS: 0.05 }, 'clearanceRatePerS'],
      [{ clearanceRatePerS: 25 }, 'clearanceRatePerS'],
      [{ receptorKd: 0.01 }, 'receptorKd'],
      [{ receptorKd: 6 }, 'receptorKd'],
      [{ receptorKd: Number.POSITIVE_INFINITY }, 'receptorKd'],
    ];
    for (const [patch, path] of invalidParams) {
      const check = validateNeurochemParameters(withParams(patch));
      expect(check.valid, JSON.stringify(patch)).toBe(false);
      expect(check.issues.map((issue) => issue.path), JSON.stringify(patch)).toContain(path);
    }

    const settingsCases: Array<[{ dt: number; duration: number; unit: string }, string]> = [
      [{ dt: 0.05, duration: 1000, unit: 'ms' }, 'dt'],
      [{ dt: 3, duration: 1000, unit: 'ms' }, 'dt'],
      [{ dt: Number.NaN, duration: 1000, unit: 'ms' }, 'dt'],
      [{ dt: 1, duration: 50, unit: 'ms' }, 'duration'],
      [{ dt: 1, duration: 6000, unit: 'ms' }, 'duration'],
      [{ dt: 0.3, duration: 100, unit: 'ms' }, 'duration'],
      [{ dt: 0.1, duration: 5000, unit: 'ms' }, 'dt'], // 50,000 steps > 25,000
      [{ dt: 1, duration: 1000, unit: 's' }, 'unit'],
    ];
    for (const [settings, path] of settingsCases) {
      const check = validateNeurochemSettings(DEFAULT_NEUROCHEM_PARAMETERS, settings as never);
      expect(check.valid, JSON.stringify(settings)).toBe(false);
      expect(check.issues.map((issue) => issue.path), JSON.stringify(settings)).toContain(path);
    }

    // The release pulse must finish inside the simulated duration.
    const windowCheck = validateNeurochemConfiguration(
      withParams({ releaseStartMs: 1900, releaseDurationMs: 200 }),
      MS(1, 2000),
    );
    expect(windowCheck.valid).toBe(false);
    expect(windowCheck.issues.map((issue) => issue.path)).toContain('releaseStartMs');
    const startCheck = validateNeurochemConfiguration(withParams({ releaseStartMs: 250, releaseDurationMs: 50 }), MS(1, 200));
    expect(startCheck.valid).toBe(false);
    expect(startCheck.issues.map((issue) => issue.path)).toContain('releaseStartMs');
    // Exactly fitting pulse is valid.
    expect(validateNeurochemConfiguration(withParams({ releaseStartMs: 150, releaseDurationMs: 50 }), MS(1, 200)).valid).toBe(true);
    // Boundary time resolution and maximum step count.
    expect(validateNeurochemConfiguration(DEFAULT_NEUROCHEM_PARAMETERS, MS(0.1, 2500)).valid).toBe(true);
    expect(5000 / 0.2).toBe(NEUROCHEM_MAX_STEPS);
    expect(validateNeurochemConfiguration(DEFAULT_NEUROCHEM_PARAMETERS, MS(0.2, 5000)).valid).toBe(true);
    expect(validateNeurochemConfiguration(DEFAULT_NEUROCHEM_PARAMETERS, MS(2, 5000)).valid).toBe(true);

    expect(() =>
      runNeurochemSimulation(withParams({ releaseStartMs: 1950, releaseDurationMs: 100 }), MS(1, 2000)),
    ).toThrow(/Invalid NEUROCHEM configuration/);
    expect(() => runNeurochemSimulation(withParams({ receptorKd: 0 }), MS(1, 1000))).toThrow(/Invalid NEUROCHEM configuration/);
  });

  it('provides validated presets, model metadata, and verified references', () => {
    expect(NEUROCHEM_PRESETS.map((preset) => preset.id)).toEqual([
      'baseline',
      'brief-pulse',
      'slow-clearance',
      'fast-clearance',
      'lower-affinity',
    ]);
    for (const preset of NEUROCHEM_PRESETS) {
      expect(validateNeurochemConfiguration(preset.parameters, DEFAULT_NEUROCHEM_SETTINGS).valid, preset.id).toBe(true);
      expect(preset.description.length, preset.id).toBeGreaterThan(20);
    }
    expect(getNeurochemPreset('baseline').parameters).toEqual(DEFAULT_NEUROCHEM_PARAMETERS);
    expect(getNeurochemPreset('brief-pulse').parameters.releaseMagnitude).toBe(4);
    expect(getNeurochemPreset('brief-pulse').parameters.releaseDurationMs).toBe(20);
    expect(getNeurochemPreset('slow-clearance').parameters.clearanceRatePerS).toBe(0.6);

    expect(NEUROCHEM_EXPERIMENT_ID).toBe('neurochem-n01-release-occupancy');
    expect(neurochemModel.id).toBe('neurochem-release-occupancy');
    expect(neurochemModel.version).toBe('1.0.0');
    expect(neurochemModel.parameters.map((spec) => spec.key)).toEqual([
      'releaseMagnitude',
      'releaseStartMs',
      'releaseDurationMs',
      'clearanceRatePerS',
      'receptorKd',
    ]);
    expect(neurochemModel.references).toEqual(['kandel-2021', 'purves-neuroscience', 'destexhe-1994']);
    for (const referenceId of neurochemModel.references) {
      expect(requireReference(referenceId).title.length).toBeGreaterThan(5);
    }
    expect(neurochemModel.limitations.length).toBeGreaterThanOrEqual(5);
    expect(neurochemModel.limitations.join(' ')).toMatch(/arbitrary/i);
    expect(neurochemModel.limitations.join(' ')).toMatch(/does not model binding kinetics|does not model/i);
  });
});
