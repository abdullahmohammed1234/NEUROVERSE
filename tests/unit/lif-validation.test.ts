import { describe, expect, it } from 'vitest';
import type { SimulationSettings } from '@/engine/core';
import {
  DEFAULT_LIF_PARAMETERS,
  DEFAULT_LIF_SETTINGS,
  LIF_PARAMETER_SPECS,
  lifNeuronModel,
  runLifSimulation,
  validateLifConfiguration,
  validateLifInitialVoltage,
  validateLifParameters,
  validateLifSettings,
  type LifParameters,
} from '@/engine/neurons/lif';

function params(overrides: Partial<LifParameters> = {}): LifParameters {
  return { ...DEFAULT_LIF_PARAMETERS, ...overrides } as LifParameters;
}

function settings(overrides: Partial<SimulationSettings> = {}): SimulationSettings {
  return { ...DEFAULT_LIF_SETTINGS, ...overrides };
}

function paths(paramsValue: LifParameters, settingsValue: SimulationSettings = settings()): string[] {
  return validateLifConfiguration(paramsValue, settingsValue).issues.map((issue) => issue.path);
}

describe('LIF parameter validation', () => {
  it('accepts the documented defaults and exposes matching parameter specs', () => {
    expect(validateLifParameters(params()).valid).toBe(true);
    expect(validateLifParameters(params()).issues).toEqual([]);
    expect(validateLifSettings(settings()).valid).toBe(true);
    expect(validateLifConfiguration(params(), settings()).valid).toBe(true);
    expect(lifNeuronModel.validate(params()).valid).toBe(true);

    const defaults = Object.fromEntries(
      LIF_PARAMETER_SPECS.map((spec) => [spec.key, spec.defaultValue]),
    );
    expect(defaults).toEqual({ ...DEFAULT_LIF_PARAMETERS });
  });

  it('rejects invalid membrane time constants', () => {
    for (const value of [0, -10, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const check = validateLifParameters(params({ membraneTimeConstant: value }));
      expect(check.valid, `time constant ${value}`).toBe(false);
      expect(check.issues.map((issue) => issue.path)).toContain('membraneTimeConstant');
    }
  });

  it('rejects non-positive or non-finite membrane resistance', () => {
    for (const value of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const check = validateLifParameters(params({ membraneResistance: value }));
      expect(check.valid, `resistance ${value}`).toBe(false);
      expect(check.issues.map((issue) => issue.path)).toContain('membraneResistance');
    }
  });

  it('requires threshold to exceed both reset potential and resting potential', () => {
    const equalReset = validateLifParameters(params({ threshold: -75, resetPotential: -75 }));
    expect(equalReset.valid).toBe(false);
    expect(equalReset.issues.some((issue) => issue.path === 'threshold' && /reset potential/.test(issue.message))).toBe(true);

    const belowReset = validateLifParameters(params({ threshold: -80, resetPotential: -75 }));
    expect(belowReset.valid).toBe(false);

    const belowRest = validateLifParameters(
      params({ restingPotential: -60, threshold: -65, resetPotential: -75 }),
    );
    expect(belowRest.valid).toBe(false);
    expect(belowRest.issues.some((issue) => /resting potential/.test(issue.message))).toBe(true);

    // Reset above threshold is rejected through the same relationship.
    const resetAbove = validateLifParameters(params({ threshold: -55, resetPotential: -50 }));
    expect(resetAbove.valid).toBe(false);
  });

  it('rejects negative refractory periods and accepts zero', () => {
    expect(validateLifParameters(params({ refractoryPeriod: -0.1 })).valid).toBe(false);
    expect(paths(params({ refractoryPeriod: -0.1 }))).toContain('refractoryPeriod');
    expect(validateLifParameters(params({ refractoryPeriod: 0 })).valid).toBe(true);
  });

  it('rejects non-finite values in every numeric parameter', () => {
    const numericKeys = [
      'restingPotential',
      'threshold',
      'resetPotential',
      'membraneResistance',
      'membraneTimeConstant',
      'refractoryPeriod',
      'currentAmplitude',
      'baselineCurrent',
      'stepStart',
      'stepDuration',
      'pulseStart',
      'pulseDuration',
    ] as const;

    for (const key of numericKeys) {
      for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        const check = validateLifParameters(params({ [key]: bad }));
        expect(check.valid, `${key}=${bad}`).toBe(false);
        expect(check.issues.some((issue) => issue.path === key), `${key}=${bad} path`).toBe(true);
      }
    }
  });

  it('rejects an unknown input protocol and invalid protocol timing', () => {
    const badProtocol = validateLifParameters(
      params({ inputProtocol: 'ramp' as unknown as LifParameters['inputProtocol'] }),
    );
    expect(badProtocol.valid).toBe(false);
    expect(badProtocol.issues.map((issue) => issue.path)).toContain('inputProtocol');

    expect(paths(params({ stepDuration: 0 }))).toContain('stepDuration');
    expect(paths(params({ stepDuration: -5 }))).toContain('stepDuration');
    expect(paths(params({ stepStart: -1 }))).toContain('stepStart');
    expect(paths(params({ pulseDuration: 0 }))).toContain('pulseDuration');
    expect(paths(params({ pulseStart: -0.5 }))).toContain('pulseStart');
    expect(validateLifParameters(params({ currentAmplitude: -1 })).valid).toBe(true);
  });
});

describe('LIF simulation settings validation', () => {
  it('rejects invalid simulation durations', () => {
    for (const duration of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const check = validateLifSettings(settings({ duration }));
      expect(check.valid, `duration ${duration}`).toBe(false);
      expect(check.issues.map((issue) => issue.path)).toContain('duration');
    }
  });

  it('rejects invalid timesteps and a timestep longer than the duration', () => {
    for (const dt of [0, -0.1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const check = validateLifSettings(settings({ dt }));
      expect(check.valid, `dt ${dt}`).toBe(false);
      expect(check.issues.map((issue) => issue.path)).toContain('dt');
    }
    const tooLong = validateLifSettings(settings({ dt: 20, duration: 10 }));
    expect(tooLong.valid).toBe(false);
    expect(tooLong.issues.map((issue) => issue.path)).toContain('dt');
  });

  it('requires millisecond units and validates recordInterval when present', () => {
    const wrongUnit = validateLifSettings(settings({ unit: 's' }));
    expect(wrongUnit.valid).toBe(false);
    expect(wrongUnit.issues.map((issue) => issue.path)).toContain('unit');

    expect(validateLifSettings(settings({ recordInterval: 0 })).valid).toBe(false);
    expect(validateLifSettings(settings({ recordInterval: Number.NaN })).valid).toBe(false);
    expect(validateLifSettings(settings({ recordInterval: 1 })).valid).toBe(true);
  });

  it('validates initial conditions and rejects starting at or above threshold', () => {
    expect(validateLifInitialVoltage(-70, params()).valid).toBe(true);
    expect(validateLifInitialVoltage(-56, params()).valid).toBe(true);
    expect(validateLifInitialVoltage(-55, params()).valid).toBe(false);
    expect(validateLifInitialVoltage(-50, params()).valid).toBe(false);
    expect(validateLifInitialVoltage(Number.NaN, params()).valid).toBe(false);
    expect(validateLifInitialVoltage(Number.POSITIVE_INFINITY, params()).valid).toBe(false);

    const config = validateLifConfiguration(params(), settings(), -55);
    expect(config.valid).toBe(false);
    expect(config.issues.map((issue) => issue.path)).toContain('initialConditions.voltage');
  });

  it('blocks runs with an invalid configuration and explains why', () => {
    expect(() => runLifSimulation(params({ membraneTimeConstant: 0 }), settings())).toThrow(
      /Invalid LIF configuration.*membraneTimeConstant/,
    );
    expect(() => runLifSimulation(params(), settings({ dt: 0 }))).toThrow(/dt/);
    expect(() => runLifSimulation(params(), settings(), { initialVoltage: -40 })).toThrow(
      /initialConditions\.voltage/,
    );
    expect(() => runLifSimulation(params(), settings(), { seed: -1 })).toThrow(/Seed/);
  });
});
