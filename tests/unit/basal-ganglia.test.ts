import { describe, expect, it } from 'vitest';
import {
  BASAL_GANGLIA_CONNECTIONS,
  BASAL_GANGLIA_EXPERIMENT_ID,
  BASAL_GANGLIA_MAX_STEPS,
  BASAL_GANGLIA_MODEL_ID,
  BASAL_GANGLIA_POPULATION_IDS,
  BASAL_GANGLIA_PRESETS,
  DEFAULT_BASAL_GANGLIA_PARAMETERS,
  DEFAULT_BASAL_GANGLIA_SETTINGS,
  basalGangliaDerivatives,
  basalGangliaModel,
  dopamineFactors,
  effectiveConnections,
  effectiveWeight,
  eulerBasalGangliaStep,
  externalInputs,
  getBasalGangliaPreset,
  netInput,
  rectifiedActivation,
  runBasalGangliaSimulation,
  summarizeBasalGangliaResult,
  validateBasalGangliaConfiguration,
  validateBasalGangliaParameters,
  validateBasalGangliaSettings,
  zeroActivities,
  type BasalGangliaActivities,
  type BasalGangliaParameters,
} from '@/engine/networks/basal-ganglia';
import { requireReference } from '@/research';

const MS = (dt: number, duration: number) => ({ dt, duration, unit: 'ms' as const });

function withParams(overrides: Partial<BasalGangliaParameters>): BasalGangliaParameters {
  return {
    corticalInput: overrides.corticalInput ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.corticalInput,
    directPathwayGain: overrides.directPathwayGain ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.directPathwayGain,
    indirectPathwayGain: overrides.indirectPathwayGain ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.indirectPathwayGain,
    subthalamicDrive: overrides.subthalamicDrive ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.subthalamicDrive,
    dopamineModulation: overrides.dopamineModulation ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.dopamineModulation,
  };
}

function finalActivities(overrides: Partial<BasalGangliaParameters>, duration = 3000): BasalGangliaActivities {
  const result = runBasalGangliaSimulation(withParams(overrides), MS(1, duration));
  return result.data.finalActivities;
}

function allValues(result: ReturnType<typeof runBasalGangliaSimulation>): number[] {
  const values: number[] = [];
  for (const id of BASAL_GANGLIA_POPULATION_IDS) values.push(...result.data.activities[id]);
  return values;
}

describe('NEUROPATH basal ganglia rate model', () => {
  it('defines a well-formed seven-population topology with explicit connection signs', () => {
    expect(BASAL_GANGLIA_POPULATION_IDS).toEqual([
      'cortex',
      'direct',
      'indirect',
      'gpe',
      'stn',
      'output',
      'thalamus',
    ]);
    expect(new Set(BASAL_GANGLIA_POPULATION_IDS).size).toBe(7);
    expect(BASAL_GANGLIA_CONNECTIONS.length).toBe(11);
    const ids = new Set<string>();
    for (const connection of BASAL_GANGLIA_CONNECTIONS) {
      expect(ids.has(connection.id), connection.id).toBe(false);
      ids.add(connection.id);
      expect(BASAL_GANGLIA_POPULATION_IDS).toContain(connection.from);
      expect(BASAL_GANGLIA_POPULATION_IDS).toContain(connection.to);
      expect(connection.from).not.toBe(connection.to);
      if (connection.sign === 'excitatory') {
        expect(connection.baseWeight, connection.id).toBeGreaterThan(0);
        expect(connection.transmitter).toBe('glutamate');
      } else {
        expect(connection.baseWeight, connection.id).toBeLessThan(0);
        expect(connection.transmitter).toBe('GABA');
      }
    }
    // Every population takes part in at least one connection.
    for (const id of BASAL_GANGLIA_POPULATION_IDS) {
      expect(
        BASAL_GANGLIA_CONNECTIONS.some((connection) => connection.from === id || connection.to === id),
        id,
      ).toBe(true);
    }
  });

  it('does not reverse any connection sign for supported parameters and gains', () => {
    const samples: BasalGangliaParameters[] = [
      DEFAULT_BASAL_GANGLIA_PARAMETERS,
      withParams({ directPathwayGain: 2, indirectPathwayGain: 2, subthalamicDrive: 2, dopamineModulation: 1.5 }),
      withParams({ directPathwayGain: 0, indirectPathwayGain: 0, subthalamicDrive: 0, dopamineModulation: 0 }),
      withParams({ directPathwayGain: 0.5, indirectPathwayGain: 1.7, dopamineModulation: 0.35 }),
    ];
    for (const params of samples) {
      for (const connection of BASAL_GANGLIA_CONNECTIONS) {
        const weight = effectiveWeight(connection, params);
        if (connection.sign === 'excitatory') expect(weight, `${connection.id} at ${JSON.stringify(params)}`).toBeGreaterThanOrEqual(0);
        else expect(weight, `${connection.id} at ${JSON.stringify(params)}`).toBeLessThanOrEqual(0);
        if (connection.baseWeight !== 0 && params.directPathwayGain > 0 && params.indirectPathwayGain > 0 && params.subthalamicDrive > 0 && params.dopamineModulation > 0) {
          expect(Math.sign(weight), connection.id).toBe(Math.sign(connection.baseWeight));
        }
      }
    }
  });

  it('computes pathway factors and effective weights from the documented formulas', () => {
    expect(dopamineFactors(1)).toEqual({ direct: 1, indirect: 1 });
    expect(dopamineFactors(0)).toEqual({ direct: 0, indirect: 1.5 });
    expect(dopamineFactors(1.5)).toEqual({ direct: 1.5, indirect: 0.75 });
    expect(dopamineFactors(0.35).indirect).toBeCloseTo(1.325, 12);

    const params = withParams({
      directPathwayGain: 1.5,
      indirectPathwayGain: 0.5,
      subthalamicDrive: 2,
      dopamineModulation: 0.4,
    });
    const weights = new Map(effectiveConnections(params).map((connection) => [connection.id, connection.weight]));
    expect(weights.get('cortex-to-direct')).toBeCloseTo(0.7 * 1.5 * 0.4, 12);
    expect(weights.get('cortex-to-indirect')).toBeCloseTo(0.7 * 0.5 * (1.5 - 0.5 * 0.4), 12);
    expect(weights.get('cortex-to-stn')).toBeCloseTo(0.6 * 2, 12);
    // Fixed connections are unchanged by parameters.
    for (const connection of BASAL_GANGLIA_CONNECTIONS) {
      if (['cortex-to-direct', 'cortex-to-indirect', 'cortex-to-stn'].includes(connection.id)) continue;
      expect(weights.get(connection.id)).toBe(connection.baseWeight);
    }
    // At baseline every effective weight equals its base weight.
    for (const connection of BASAL_GANGLIA_CONNECTIONS) {
      expect(effectiveWeight(connection, DEFAULT_BASAL_GANGLIA_PARAMETERS)).toBe(connection.baseWeight);
    }
    expect(externalInputs(params)).toEqual({
      cortex: 1,
      direct: 0,
      indirect: 0,
      gpe: 0.3,
      stn: 0.4,
      output: 0.3,
      thalamus: 1,
    });
  });

  it('reproduces hand-computed explicit Euler steps and the documented derivatives', () => {
    const params = { ...DEFAULT_BASAL_GANGLIA_PARAMETERS };
    const zero = zeroActivities();
    expect(rectifiedActivation(-2)).toBe(0);
    expect(rectifiedActivation(1.5)).toBe(1.5);

    const first = eulerBasalGangliaStep(zero, params, 1);
    expect(first.cortex).toBeCloseTo(0.1, 12);
    expect(first.direct).toBe(0);
    expect(first.indirect).toBe(0);
    expect(first.gpe).toBeCloseTo(0.015, 12);
    expect(first.stn).toBeCloseTo(0.02, 12);
    expect(first.output).toBeCloseTo(0.02, 12);
    expect(first.thalamus).toBeCloseTo(0.1, 12);

    // Step 2 by hand from the first state.
    const second = eulerBasalGangliaStep(first, params, 1);
    expect(second.cortex).toBeCloseTo(0.195, 12); // 0.1 + 0.1·((1 + 0.5·0.1) − 0.1)
    expect(second.direct).toBeCloseTo(0.07 / 15, 12); // (1/15)·(0.7·0.1)
    expect(second.output).toBeCloseTo(0.04053333333333333, 12); // 0.02 + (1/15)·((0.3 + 1.4·0.02) − 0.02)

    // The Euler step agrees with r + Δt · dr/dt from basalGangliaDerivatives.
    const derivatives = basalGangliaDerivatives(first, params);
    for (const id of BASAL_GANGLIA_POPULATION_IDS) {
      expect(second[id]).toBeCloseTo(first[id] + 1 * derivatives[id], 12);
    }
    // Net input is the external input plus every effective weight times its presynaptic activity.
    const expectedDirectNet = 0 + effectiveWeight(BASAL_GANGLIA_CONNECTIONS.find((c) => c.id === 'cortex-to-direct')!, params) * first.cortex;
    expect(netInput('direct', first, params)).toBeCloseTo(expectedDirectNet, 12);
  });

  it('runs from r(0) = 0 over the requested time grid and reports a consistent summary', () => {
    const settings = MS(0.5, 1000);
    const result = runBasalGangliaSimulation(DEFAULT_BASAL_GANGLIA_PARAMETERS, settings);
    expect(result.modelId).toBe(BASAL_GANGLIA_MODEL_ID);
    expect(result.modelVersion).toBe('1.0.0');
    expect(result.seed).toBe(0);
    expect(result.completed).toBe(true);
    expect(result.data.randomness).toBe('none');
    expect(result.data.stepCount).toBe(2000);
    expect(result.data.timesMs).toHaveLength(2001);
    expect(result.data.timesMs[0]).toBe(0);
    expect(result.data.timesMs[2000]).toBeCloseTo(1000, 9);
    for (const id of BASAL_GANGLIA_POPULATION_IDS) {
      const series = result.data.activities[id];
      expect(series, id).toHaveLength(2001);
      expect(series[0], id).toBe(0);
      expect(series[series.length - 1], id).toBe(result.data.finalActivities[id]);
    }
    const summary = summarizeBasalGangliaResult(result);
    expect(summary.randomness).toBe('none');
    expect(summary.stepCount).toBe(2000);
    expect(summary.finalActivities).toHaveLength(7);
    expect(summary.meanActivities).toHaveLength(7);
    expect(summary.peakActivities).toHaveLength(7);
    expect(summary.finalActivities[0]).toBeCloseTo(result.data.finalActivities.cortex, 12);
    expect(summary.finalActivities[5]).toBeCloseTo(result.data.finalActivities.output, 12);
    for (let index = 0; index < 7; index += 1) {
      expect(summary.peakActivities[index]).toBeGreaterThanOrEqual(summary.meanActivities[index]!);
      expect(summary.peakActivities[index]).toBeGreaterThanOrEqual(summary.finalActivities[index]!);
    }
  });

  it('is deterministic and its batch model contract is pure', () => {
    const a = runBasalGangliaSimulation(DEFAULT_BASAL_GANGLIA_PARAMETERS, MS(1, 1000));
    const b = runBasalGangliaSimulation(DEFAULT_BASAL_GANGLIA_PARAMETERS, MS(1, 1000));
    expect(a.data.timesMs).toEqual(b.data.timesMs);
    for (const id of BASAL_GANGLIA_POPULATION_IDS) {
      expect(a.data.activities[id]).toEqual(b.data.activities[id]);
    }
    expect(basalGangliaModel.initialize(DEFAULT_BASAL_GANGLIA_PARAMETERS, 0).data.result).toEqual(a);
    expect(basalGangliaModel.validate(DEFAULT_BASAL_GANGLIA_PARAMETERS).valid).toBe(true);
    const state = basalGangliaModel.initialize(DEFAULT_BASAL_GANGLIA_PARAMETERS, 0);
    expect(basalGangliaModel.step(state, 1, DEFAULT_BASAL_GANGLIA_PARAMETERS)).toBe(state);
    expect(basalGangliaModel.getResults(state)).toEqual(a);
    expect(() => basalGangliaModel.step(state, 0, DEFAULT_BASAL_GANGLIA_PARAMETERS)).toThrow(RangeError);
    expect(() => basalGangliaModel.step(state, Number.NaN, DEFAULT_BASAL_GANGLIA_PARAMETERS)).toThrow(RangeError);
  });

  it('keeps activity finite and nonnegative across presets, extremes, and supported timesteps', () => {
    const configs: Array<[BasalGangliaParameters, { dt: number; duration: number; unit: 'ms' }]> = [
      ...BASAL_GANGLIA_PRESETS.map((preset) => [preset.parameters, MS(1, 3000)] as [BasalGangliaParameters, { dt: number; duration: number; unit: 'ms' }]),
      [
        withParams({ corticalInput: 2, directPathwayGain: 2, indirectPathwayGain: 2, subthalamicDrive: 2, dopamineModulation: 1.5 }),
        MS(2, 5000),
      ],
      [
        withParams({ corticalInput: 0, directPathwayGain: 0, indirectPathwayGain: 0, subthalamicDrive: 0, dopamineModulation: 0 }),
        MS(2, 5000),
      ],
      [
        withParams({ corticalInput: 2, directPathwayGain: 0, indirectPathwayGain: 2, subthalamicDrive: 2, dopamineModulation: 0 }),
        MS(0.25, 1000),
      ],
      [DEFAULT_BASAL_GANGLIA_PARAMETERS, MS(0.25, 5000)],
    ];
    for (const [params, settings] of configs) {
      expect(validateBasalGangliaConfiguration(params, settings).valid).toBe(true);
      const result = runBasalGangliaSimulation(params, settings);
      for (const value of allValues(result)) {
        expect(Number.isFinite(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(100);
      }
    }
    // Euler nonnegativity argument: Δt ≤ 2 ms < every τ_i (min 10 ms).
    const oneStep = eulerBasalGangliaStep(
      { cortex: 0, direct: 0, indirect: 0, gpe: 0, stn: 0, output: 0, thalamus: 0 },
      DEFAULT_BASAL_GANGLIA_PARAMETERS,
      2,
    );
    for (const id of BASAL_GANGLIA_POPULATION_IDS) expect(oneStep[id]).toBeGreaterThanOrEqual(0);
  }, 30000);

  it('settles toward a fixed point of the rate equations at baseline and converges with smaller timesteps', () => {
    const settled = runBasalGangliaSimulation(DEFAULT_BASAL_GANGLIA_PARAMETERS, MS(1, 3000));
    const derivatives = basalGangliaDerivatives(settled.data.finalActivities, DEFAULT_BASAL_GANGLIA_PARAMETERS);
    for (const id of BASAL_GANGLIA_POPULATION_IDS) {
      expect(Math.abs(derivatives[id]), `${id} derivative near equilibrium`).toBeLessThan(1e-3);
    }
    const coarse = finalActivities({}, 1000);
    const fine = runBasalGangliaSimulation(DEFAULT_BASAL_GANGLIA_PARAMETERS, MS(0.5, 1000)).data.finalActivities;
    const finer = runBasalGangliaSimulation(DEFAULT_BASAL_GANGLIA_PARAMETERS, MS(0.25, 1000)).data.finalActivities;
    const veryCoarse = runBasalGangliaSimulation(DEFAULT_BASAL_GANGLIA_PARAMETERS, MS(2, 1000)).data.finalActivities;
    const distance = (a: BasalGangliaActivities, b: BasalGangliaActivities) =>
      BASAL_GANGLIA_POPULATION_IDS.reduce((sum, id) => sum + Math.abs(a[id] - b[id]), 0);
    expect(distance(fine, finer)).toBeLessThan(0.02);
    expect(distance(coarse, finer)).toBeLessThan(0.06);
    expect(distance(veryCoarse, finer)).toBeGreaterThanOrEqual(distance(fine, finer));
    expect(distance(veryCoarse, finer)).toBeLessThan(0.4);
  });

  it('shows the qualitative differences implied by the equations across configurations', () => {
    const baseline = finalActivities({});
    // Baseline has all seven populations active.
    for (const id of BASAL_GANGLIA_POPULATION_IDS) expect(baseline[id], id).toBeGreaterThan(0.1);

    const reducedDopamine = getBasalGangliaPreset('reduced-dopamine').parameters;
    const reduced = finalActivities(reducedDopamine);
    expect(reduced.direct).toBeLessThan(baseline.direct);
    expect(reduced.indirect).toBeGreaterThan(baseline.indirect);
    expect(reduced.gpe).toBeLessThan(baseline.gpe);
    expect(reduced.output).toBeGreaterThan(baseline.output);
    expect(reduced.thalamus).toBeLessThan(baseline.thalamus);
    expect(reduced.cortex).toBeLessThan(baseline.cortex);

    const strongerDirect = finalActivities(getBasalGangliaPreset('stronger-direct').parameters);
    expect(strongerDirect.direct).toBeGreaterThan(baseline.direct);
    expect(strongerDirect.output).toBeLessThan(baseline.output);
    expect(strongerDirect.thalamus).toBeGreaterThan(baseline.thalamus);
    expect(strongerDirect.cortex).toBeGreaterThan(baseline.cortex);

    const weakerDirect = finalActivities(getBasalGangliaPreset('weaker-direct').parameters);
    expect(weakerDirect.direct).toBeLessThan(baseline.direct);
    expect(weakerDirect.output).toBeGreaterThan(baseline.output);
    expect(weakerDirect.thalamus).toBeLessThan(baseline.thalamus);

    const strongerIndirect = finalActivities(getBasalGangliaPreset('stronger-indirect').parameters);
    expect(strongerIndirect.indirect).toBeGreaterThan(baseline.indirect);
    expect(strongerIndirect.gpe).toBeLessThan(baseline.gpe);
    expect(strongerIndirect.stn).toBeGreaterThan(baseline.stn);
    expect(strongerIndirect.output).toBeGreaterThan(baseline.output);
    expect(strongerIndirect.thalamus).toBeLessThan(baseline.thalamus);

    const highStn = finalActivities({ subthalamicDrive: 1.6 });
    expect(highStn.stn).toBeGreaterThan(baseline.stn);
    expect(highStn.output).toBeGreaterThan(baseline.output);
    expect(highStn.thalamus).toBeLessThan(baseline.thalamus);

    // Monotonic direction of the dopamine manipulation across its range (this reduced model).
    const lowDopamine = finalActivities({ dopamineModulation: 0.35 });
    const highDopamine = finalActivities({ dopamineModulation: 1.4 });
    expect(lowDopamine.output).toBeGreaterThan(baseline.output);
    expect(highDopamine.output).toBeLessThan(baseline.output);
    expect(lowDopamine.thalamus).toBeLessThan(highDopamine.thalamus);
    // Higher cortical input raises cortex and both striatal populations.
    const highCortex = finalActivities({ corticalInput: 2 });
    expect(highCortex.cortex).toBeGreaterThan(baseline.cortex);
    expect(highCortex.direct).toBeGreaterThan(baseline.direct);
    expect(highCortex.indirect).toBeGreaterThan(baseline.indirect);
  });

  it('stays finite, nonnegative, and bounded at every corner of the supported parameter box', () => {
    const levels = [0, 2];
    const dopamineLevels = [0, 1.5];
    let lowest = Number.POSITIVE_INFINITY;
    let highest = 0;
    let allFinite = true;
    let corners = 0;
    for (const corticalInput of levels) {
      for (const directPathwayGain of levels) {
        for (const indirectPathwayGain of levels) {
          for (const subthalamicDrive of levels) {
            for (const dopamineModulation of dopamineLevels) {
              const params = withParams({
                corticalInput,
                directPathwayGain,
                indirectPathwayGain,
                subthalamicDrive,
                dopamineModulation,
              });
              expect(validateBasalGangliaConfiguration(params, MS(2, 5000)).valid).toBe(true);
              const result = runBasalGangliaSimulation(params, MS(2, 5000));
              for (const id of BASAL_GANGLIA_POPULATION_IDS) {
                for (const value of result.data.activities[id]) {
                  if (!Number.isFinite(value)) allFinite = false;
                  if (value < lowest) lowest = value;
                  if (value > highest) highest = value;
                }
              }
              corners += 1;
            }
          }
        }
      }
    }
    expect(corners).toBe(32);
    expect(allFinite).toBe(true);
    expect(lowest).toBeGreaterThanOrEqual(0);
    // The measured maximum over all corners is about 5.25 a.u.; the bound keeps it well below 10.
    expect(highest).toBeGreaterThan(5);
    expect(highest).toBeLessThan(10);
  }, 30000);

  it('validates parameters, settings, step limits, and rejects invalid configurations', () => {
    const valid = validateBasalGangliaParameters(DEFAULT_BASAL_GANGLIA_PARAMETERS);
    expect(valid.valid).toBe(true);
    expect(valid.issues).toEqual([]);

    const invalidParams: Array<[Partial<BasalGangliaParameters>, string]> = [
      [{ corticalInput: -0.1 }, 'corticalInput'],
      [{ corticalInput: 2.1 }, 'corticalInput'],
      [{ corticalInput: Number.NaN }, 'corticalInput'],
      [{ directPathwayGain: -0.5 }, 'directPathwayGain'],
      [{ directPathwayGain: 2.5 }, 'directPathwayGain'],
      [{ indirectPathwayGain: 3 }, 'indirectPathwayGain'],
      [{ subthalamicDrive: Number.POSITIVE_INFINITY }, 'subthalamicDrive'],
      [{ dopamineModulation: 1.6 }, 'dopamineModulation'],
      [{ dopamineModulation: -0.1 }, 'dopamineModulation'],
    ];
    for (const [patch, path] of invalidParams) {
      const check = validateBasalGangliaParameters(withParams(patch));
      expect(check.valid, JSON.stringify(patch)).toBe(false);
      expect(check.issues.map((issue) => issue.path), JSON.stringify(patch)).toContain(path);
    }

    const settingsCases: Array<[{ dt: number; duration: number; unit: string }, string]> = [
      [{ dt: 0.2, duration: 1000, unit: 'ms' }, 'dt'],
      [{ dt: 2.5, duration: 1000, unit: 'ms' }, 'dt'],
      [{ dt: Number.NaN, duration: 1000, unit: 'ms' }, 'dt'],
      [{ dt: 1, duration: 50, unit: 'ms' }, 'duration'],
      [{ dt: 1, duration: 6000, unit: 'ms' }, 'duration'],
      [{ dt: 0.3, duration: 100, unit: 'ms' }, 'duration'], // 100 / 0.3 is not an integer
      [{ dt: 1, duration: 1000, unit: 's' }, 'unit'],
    ];
    for (const [settings, path] of settingsCases) {
      const check = validateBasalGangliaSettings(DEFAULT_BASAL_GANGLIA_PARAMETERS, settings as never);
      expect(check.valid, JSON.stringify(settings)).toBe(false);
      expect(check.issues.map((issue) => issue.path), JSON.stringify(settings)).toContain(path);
    }

    // Boundary values are accepted, including exactly the maximum step count.
    expect(validateBasalGangliaConfiguration(withParams({ corticalInput: 0, dopamineModulation: 0 }), MS(0.25, 5000)).valid).toBe(true);
    expect(validateBasalGangliaConfiguration(withParams({ corticalInput: 2, dopamineModulation: 1.5 }), MS(2, 5000)).valid).toBe(true);
    expect(5000 / 0.25).toBe(BASAL_GANGLIA_MAX_STEPS);
    expect(validateBasalGangliaConfiguration(withParams({ corticalInput: 2 }), MS(0.25, 5000)).valid).toBe(true);

    expect(() => runBasalGangliaSimulation(withParams({ corticalInput: 5 }), MS(1, 1000))).toThrow(/Invalid NEUROPATH configuration/);
    expect(() => runBasalGangliaSimulation(DEFAULT_BASAL_GANGLIA_PARAMETERS, MS(1, 5))).toThrow(/Invalid NEUROPATH configuration/);
  });

  it('provides validated presets, model metadata, and verified references', () => {
    expect(BASAL_GANGLIA_PRESETS.map((preset) => preset.id)).toEqual([
      'baseline',
      'reduced-dopamine',
      'stronger-direct',
      'weaker-direct',
      'stronger-indirect',
    ]);
    for (const preset of BASAL_GANGLIA_PRESETS) {
      expect(validateBasalGangliaParameters(preset.parameters).valid, preset.id).toBe(true);
      expect(preset.description.length, preset.id).toBeGreaterThan(30);
    }
    expect(getBasalGangliaPreset('baseline').parameters).toEqual(DEFAULT_BASAL_GANGLIA_PARAMETERS);
    expect(getBasalGangliaPreset('reduced-dopamine').parameters.dopamineModulation).toBe(0.35);
    expect(getBasalGangliaPreset('reduced-dopamine').description).toMatch(/not a model of Parkinson/i);

    expect(BASAL_GANGLIA_EXPERIMENT_ID).toBe('neuropath-n01-basal-ganglia');
    expect(basalGangliaModel.id).toBe('neuropath-basal-ganglia');
    expect(basalGangliaModel.version).toBe('1.0.0');
    expect(basalGangliaModel.parameters.map((spec) => spec.key)).toEqual([
      'corticalInput',
      'directPathwayGain',
      'indirectPathwayGain',
      'subthalamicDrive',
      'dopamineModulation',
    ]);
    expect(basalGangliaModel.references).toEqual([
      'albin-1989',
      'delong-1990',
      'gerfen-surmeier-2011',
      'kandel-2021',
      'purves-neuroscience',
    ]);
    for (const referenceId of basalGangliaModel.references) {
      expect(requireReference(referenceId).title.length).toBeGreaterThan(5);
    }
    expect(basalGangliaModel.limitations.length).toBeGreaterThanOrEqual(5);
    expect(basalGangliaModel.limitations.join(' ')).toMatch(/not a model of Parkinson/i);
    expect(basalGangliaModel.limitations.join(' ')).toMatch(/no clinical or predictive validity/i);
    expect(DEFAULT_BASAL_GANGLIA_SETTINGS).toEqual({ dt: 1, duration: 1000, unit: 'ms' });
  });
});
