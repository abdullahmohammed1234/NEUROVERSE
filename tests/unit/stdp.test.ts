import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STDP_PARAMETERS,
  DEFAULT_STDP_SETTINGS,
  STDP_EXPERIMENT_ID,
  STDP_MODEL_ID,
  applyStdpPair,
  buildStdpPairs,
  classifyStdpDeltaT,
  clipStdpWeight,
  evaluateStdpPair,
  getStdpResults,
  initializeStdpSimulation,
  runStdpSimulation,
  stdpDeltaWeight,
  stdpModel,
  stepStdp,
  summarizeStdpResult,
  validateStdpConfiguration,
  validateStdpParameters,
  validateStdpSettings,
  type SimulationSettings,
  type StdpParameters,
} from '@/engine';

function makeParams(overrides: Partial<StdpParameters> = {}): StdpParameters {
  return {
    ...DEFAULT_STDP_PARAMETERS,
    preTrainMs: [...DEFAULT_STDP_PARAMETERS.preTrainMs],
    postTrainMs: [...DEFAULT_STDP_PARAMETERS.postTrainMs],
    ...overrides,
  };
}

/**
 * Independent reference: closed-form pair rule and all-to-all application,
 * written directly from the definition rather than calling engine helpers.
 */
function referenceProtocol(params: StdpParameters) {
  const pairs: { pre: number; post: number; event: number; deltaT: number }[] = [];
  for (const pre of params.preTrainMs) {
    for (const post of params.postTrainMs) {
      pairs.push({ pre, post, event: Math.max(pre, post), deltaT: post - pre });
    }
  }
  pairs.sort((a, b) => a.event - b.event || a.pre - b.pre || a.post - b.post);
  let weight = params.initialWeight;
  const rows = pairs.map((pair) => {
    const { deltaT } = pair;
    const deltaWeight =
      deltaT > 0
        ? params.aPlus * Math.exp(-deltaT / params.tauPlusMs)
        : deltaT < 0
          ? -params.aMinus * Math.exp(deltaT / params.tauMinusMs)
          : 0;
    const before = weight;
    const raw = before + deltaWeight;
    weight = Math.min(params.maxWeight, Math.max(params.minWeight, raw));
    return { ...pair, deltaWeight, before, after: weight, clipped: weight !== raw };
  });
  return { rows, finalWeight: weight };
}

describe('STDP pair-based rule', () => {
  it('uses Δt = t_post − t_pre with potentiation for positive timing and depression for negative timing', () => {
    const params = makeParams();
    expect(stdpDeltaWeight(10, params)).toBeGreaterThan(0);
    expect(stdpDeltaWeight(-10, params)).toBeLessThan(0);
    expect(stdpDeltaWeight(0, params)).toBe(0);

    expect(classifyStdpDeltaT(0.001)).toBe('potentiation');
    expect(classifyStdpDeltaT(-0.001)).toBe('depression');
    expect(classifyStdpDeltaT(0)).toBe('none');
    expect(() => stdpDeltaWeight(Number.NaN, params)).toThrow(RangeError);
    expect(() => classifyStdpDeltaT(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('follows the analytical potentiation and depression equations', () => {
    const params = makeParams({
      aPlus: 0.08,
      aMinus: 0.03,
      tauPlusMs: 15,
      tauMinusMs: 30,
      initialWeight: 0.4,
      minWeight: 0,
      maxWeight: 1,
    });

    for (const deltaT of [1, 5, 12, 25, 60]) {
      const expected = 0.08 * Math.exp(-deltaT / 15);
      expect(stdpDeltaWeight(deltaT, params)).toBeCloseTo(expected, 12);
      const update = applyStdpPair(0.4, deltaT, params);
      expect(update.deltaWeight).toBeCloseTo(expected, 12);
      expect(update.rawWeight).toBeCloseTo(0.4 + expected, 12);
      expect(update.weightAfter).toBeCloseTo(0.4 + expected, 12);
      expect(update.clipped).toBe(false);
      expect(update.classification).toBe('potentiation');
    }

    for (const deltaT of [-1, -5, -12, -25, -60]) {
      const expected = -0.03 * Math.exp(deltaT / 30);
      expect(expected).toBeLessThan(0);
      expect(stdpDeltaWeight(deltaT, params)).toBeCloseTo(expected, 12);
      const update = applyStdpPair(0.4, deltaT, params);
      expect(update.deltaWeight).toBeCloseTo(expected, 12);
      expect(update.weightAfter).toBeCloseTo(0.4 + expected, 12);
      expect(update.classification).toBe('depression');
    }
  });

  it('default single-pair evaluation matches the documented defaults (pre 20 ms, post 30 ms)', () => {
    const params = makeParams();
    const evaluation = evaluateStdpPair(params);
    expect(evaluation.deltaTMs).toBe(10);
    expect(evaluation.classification).toBe('potentiation');
    expect(evaluation.deltaWeight).toBeCloseTo(0.05 * Math.exp(-10 / 20), 12);
    expect(evaluation.weightBefore).toBeCloseTo(0.5, 12);
    expect(evaluation.weightAfter).toBeCloseTo(0.5 + 0.05 * Math.exp(-0.5), 12);
    expect(evaluation.clipped).toBe(false);

    // post before pre: depression
    const depressed = evaluateStdpPair(makeParams({ preSpikeMs: 30, postSpikeMs: 20 }));
    expect(depressed.deltaTMs).toBe(-10);
    expect(depressed.classification).toBe('depression');
    expect(depressed.deltaWeight).toBeCloseTo(-0.05 * Math.exp(-0.5), 12);
    expect(depressed.weightAfter).toBeCloseTo(0.5 - 0.05 * Math.exp(-0.5), 12);

    // equal spike times: zero change
    const simultaneous = evaluateStdpPair(makeParams({ preSpikeMs: 25, postSpikeMs: 25 }));
    expect(simultaneous.deltaTMs).toBe(0);
    expect(simultaneous.classification).toBe('none');
    expect(simultaneous.deltaWeight).toBe(0);
    expect(simultaneous.weightAfter).toBe(0.5);
    expect(simultaneous.clipped).toBe(false);
  });

  it('clips the new weight to [w_min, w_max] after an update', () => {
    const strongPotentiation = makeParams({
      aPlus: 0.2,
      initialWeight: 0.95,
      minWeight: 0,
      maxWeight: 1,
      preSpikeMs: 10,
      postSpikeMs: 11,
    });
    const upper = evaluateStdpPair(strongPotentiation);
    expect(upper.rawWeight).toBeGreaterThan(1);
    expect(upper.weightAfter).toBe(1);
    expect(upper.clipped).toBe(true);

    const strongDepression = makeParams({
      aMinus: 0.2,
      initialWeight: 0.05,
      minWeight: 0,
      maxWeight: 1,
      preSpikeMs: 11,
      postSpikeMs: 10,
    });
    const lower = evaluateStdpPair(strongDepression);
    expect(lower.rawWeight).toBeLessThan(0);
    expect(lower.weightAfter).toBe(0);
    expect(lower.clipped).toBe(true);

    // A non-zero lower bound is honoured as well.
    const bounded = makeParams({ minWeight: 0.2, maxWeight: 0.9, initialWeight: 0.21, aMinus: 0.3 });
    expect(clipStdpWeight(0.05, bounded)).toBe(0.2);
    expect(clipStdpWeight(1.4, bounded)).toBe(0.9);
    const floored = applyStdpPair(0.21, -10, bounded);
    expect(floored.weightAfter).toBe(0.2);
    expect(floored.clipped).toBe(true);
  });

  it('pairs every pre spike with every post spike once, ordered by later spike time then pre then post', () => {
    const params = makeParams();
    const pairs = buildStdpPairs(params.preTrainMs, params.postTrainMs);
    expect(pairs).toHaveLength(9);
    expect(pairs).toHaveLength(params.preTrainMs.length * params.postTrainMs.length);
    expect(pairs.map((pair) => [pair.preTimeMs, pair.postTimeMs])).toEqual([
      [10, 25],
      [30, 25],
      [10, 45],
      [30, 45],
      [50, 25],
      [50, 45],
      [10, 65],
      [30, 65],
      [50, 65],
    ]);
    for (const pair of pairs) {
      expect(pair.deltaTMs).toBe(pair.postTimeMs - pair.preTimeMs);
      expect(pair.eventTimeMs).toBe(Math.max(pair.preTimeMs, pair.postTimeMs));
    }
    for (let index = 1; index < pairs.length; index += 1) {
      const previous = pairs[index - 1]!;
      const current = pairs[index]!;
      const ordered =
        previous.eventTimeMs < current.eventTimeMs ||
        (previous.eventTimeMs === current.eventTimeMs &&
          (previous.preTimeMs < current.preTimeMs ||
            (previous.preTimeMs === current.preTimeMs && previous.postTimeMs <= current.postTimeMs)));
      expect(ordered).toBe(true);
    }
  });

  it('applies the default all-to-all protocol with clipping after each pair, matching an independent calculation', () => {
    const params = makeParams();
    const result = runStdpSimulation(params);
    const expected = referenceProtocol(params);
    const data = result.data;

    expect(result.modelId).toBe(STDP_MODEL_ID);
    expect(result.modelVersion).toBe('1.0.0');
    expect(result.completed).toBe(true);
    expect(result.settings).toEqual({ ...DEFAULT_STDP_SETTINGS });
    expect(data.randomness).toBe('none');
    expect(data.pairCount).toBe(9);
    expect(data.pairs.map((pair) => pair.preTimeMs)).toEqual(expected.rows.map((row) => row.pre));
    expect(data.pairs.map((pair) => pair.postTimeMs)).toEqual(expected.rows.map((row) => row.post));
    expect(data.pairs.map((pair) => pair.deltaTMs)).toEqual(expected.rows.map((row) => row.deltaT));
    for (let index = 0; index < expected.rows.length; index += 1) {
      const actual = data.pairs[index]!;
      const reference = expected.rows[index]!;
      expect(actual.deltaWeight).toBeCloseTo(reference.deltaWeight, 12);
      expect(actual.weightBefore).toBeCloseTo(reference.before, 12);
      expect(actual.weightAfter).toBeCloseTo(reference.after, 12);
      expect(actual.clipped).toBe(reference.clipped);
      expect(actual.classification).toBe(
        reference.deltaT > 0 ? 'potentiation' : reference.deltaT < 0 ? 'depression' : 'none',
      );
    }
    expect(data.potentiationPairs).toBe(6);
    expect(data.depressionPairs).toBe(3);
    expect(data.zeroPairs).toBe(0);
    expect(data.clippedPairs).toBe(0);
    expect(data.protocolWeightBefore).toBe(0.5);
    expect(data.protocolWeightAfter).toBeCloseTo(expected.finalWeight, 12);
    expect(data.protocolWeightChange).toBeCloseTo(expected.finalWeight - 0.5, 12);
    expect(data.netPairDeltaWeight).toBeCloseTo(
      expected.rows.reduce((sum, row) => sum + row.deltaWeight, 0),
      12,
    );
    expect(data.protocolWeightAfter).toBeLessThan(1);
    expect(data.protocolWeightAfter).toBeGreaterThan(0);
  });

  it('clips intermediate pair updates, so the observed change can differ from the raw window sum', () => {
    const params = makeParams({
      initialWeight: 0.98,
      minWeight: 0,
      maxWeight: 1,
      aPlus: 0.2,
      aMinus: 0.05,
      tauPlusMs: 20,
      tauMinusMs: 20,
      preTrainMs: [10, 20],
      postTrainMs: [11, 21],
    });
    const result = runStdpSimulation(params);
    const expected = referenceProtocol(params);
    expect(result.data.pairCount).toBe(4);
    expect(result.data.clippedPairs).toBeGreaterThan(0);
    result.data.pairs.forEach((pair, index) => {
      expect(pair.weightAfter).toBeGreaterThanOrEqual(params.minWeight);
      expect(pair.weightAfter).toBeLessThanOrEqual(params.maxWeight);
      expect(pair.weightAfter).toBeCloseTo(expected.rows[index]!.after, 12);
      expect(pair.clipped).toBe(pair.weightAfter !== pair.weightBefore + pair.deltaWeight);
    });
    expect(result.data.protocolWeightAfter).toBeCloseTo(expected.finalWeight, 12);
    expect(result.data.protocolWeightAfter).not.toBeCloseTo(
      params.initialWeight + result.data.netPairDeltaWeight,
      3,
    );
  });

  it('handles pairs at t = 0 and zero-timing pairs inside the protocol', () => {
    const params = makeParams({ preTrainMs: [0, 10], postTrainMs: [0, 20] });
    const result = runStdpSimulation(params);
    expect(result.data.pairCount).toBe(4);
    expect(result.data.zeroPairs).toBe(1);
    expect(result.data.potentiationPairs).toBe(2);
    expect(result.data.depressionPairs).toBe(1);
    const simultaneous = result.data.pairs.find((pair) => pair.preTimeMs === 0 && pair.postTimeMs === 0);
    expect(simultaneous?.deltaTMs).toBe(0);
    expect(simultaneous?.deltaWeight).toBe(0);
    expect(simultaneous?.classification).toBe('none');
    expect(result.data.protocolWeightAfter).toBeCloseTo(referenceProtocol(params).finalWeight, 12);
  });

  it('is deterministic and independent of the timestep dt', () => {
    const params = makeParams();
    const first = runStdpSimulation(params, { dt: 1, duration: 100, unit: 'ms' });
    const second = runStdpSimulation(params, { dt: 1, duration: 100, unit: 'ms' });
    expect(second).toEqual(first);

    for (const dt of [0.25, 0.5, 2, 5, 10, 25]) {
      const settings: SimulationSettings = { dt, duration: 100, unit: 'ms' };
      const result = runStdpSimulation(params, settings);
      expect(result.data.pairCount).toBe(first.data.pairCount);
      expect(result.data.pairs).toEqual(first.data.pairs);
      expect(result.data.protocolWeightAfter).toBeCloseTo(first.data.protocolWeightAfter, 12);
      expect(summarizeStdpResult(result)).toEqual(summarizeStdpResult(first));
      expect(result.settings.dt).toBe(dt);
    }
  });

  it('rejects invalid parameters, spike trains, and settings', () => {
    const pathsFor = (overrides: Partial<StdpParameters>) =>
      validateStdpParameters(makeParams(overrides)).issues.map((issue) => issue.path);

    expect(validateStdpParameters(makeParams()).valid).toBe(true);
    expect(pathsFor({ aPlus: 0 })).toContain('aPlus');
    expect(pathsFor({ aPlus: Number.NaN })).toContain('aPlus');
    expect(pathsFor({ aMinus: -0.01 })).toContain('aMinus');
    expect(pathsFor({ tauPlusMs: 0 })).toContain('tauPlusMs');
    expect(pathsFor({ tauMinusMs: -5 })).toContain('tauMinusMs');
    expect(pathsFor({ minWeight: -0.1 })).toContain('minWeight');
    expect(pathsFor({ minWeight: 0.8, maxWeight: 0.5 })).toContain('maxWeight');
    expect(pathsFor({ minWeight: 0, maxWeight: 1, initialWeight: 1.5 })).toContain('initialWeight');
    expect(pathsFor({ preSpikeMs: -1 })).toContain('preSpikeMs');
    expect(pathsFor({ postSpikeMs: 101 })).toContain('postSpikeMs');
    expect(pathsFor({ preTrainMs: [] })).toContain('preTrainMs');
    expect(pathsFor({ preTrainMs: [10, 30, 30] })).toContain('preTrainMs');
    expect(pathsFor({ preTrainMs: [30, 10] })).toContain('preTrainMs');
    expect(pathsFor({ preTrainMs: [10, 120] })).toContain('preTrainMs');
    expect(pathsFor({ preTrainMs: [0, 10, 20, 30, 40, 50, 60, 70, 80] })).toContain('preTrainMs');
    expect(pathsFor({ postTrainMs: [-5, 20] })).toContain('postTrainMs');
    expect(pathsFor({ postTrainMs: [10, Number.NaN] })).toContain('postTrainMs');

    const settingsIssues = (settings: SimulationSettings) =>
      validateStdpSettings(settings).issues.map((issue) => issue.path);
    expect(settingsIssues({ dt: 1, duration: 100, unit: 'ms' })).toEqual([]);
    expect(settingsIssues({ dt: 1, duration: 100, unit: 's' })).toContain('unit');
    expect(settingsIssues({ dt: 0, duration: 100, unit: 'ms' })).toContain('dt');
    expect(settingsIssues({ dt: 1, duration: 60, unit: 'ms' })).toContain('duration');
    expect(settingsIssues({ dt: 1, duration: 1200, unit: 'ms' })).toContain('duration');
    expect(settingsIssues({ dt: 200, duration: 100, unit: 'ms' })).toContain('dt');

    expect(validateStdpConfiguration(makeParams({ aPlus: 0 })).valid).toBe(false);
    expect(() => runStdpSimulation(makeParams({ aPlus: 0 }))).toThrow(/Invalid STDP configuration/);
    expect(() =>
      runStdpSimulation(makeParams(), { dt: 1, duration: 50, unit: 'ms' }),
    ).toThrow(/Invalid STDP configuration/);
  });

  it('implements the SimulationModel contract with pure steps and convergence to the recorded output', () => {
    const params = makeParams();
    expect(stdpModel.id).toBe(STDP_MODEL_ID);
    expect(stdpModel.validate(params).valid).toBe(true);
    expect(stdpModel.references.length).toBeGreaterThan(0);
    expect(stdpModel.limitations.length).toBeGreaterThan(0);

    let state = initializeStdpSimulation(params, { dt: 10, duration: 100, unit: 'ms' }, 0);
    expect(state.step).toBe(0);
    expect(state.time).toBe(0);
    expect(state.data.pairs).toHaveLength(0);

    const beforeStep = state;
    state = stepStdp(state, 10, params); // to 10 ms: no pair has occurred yet
    expect(state.time).toBe(10);
    expect(state.data.pairs).toHaveLength(0);
    expect(state.data.weight).toBe(0.5);
    // Purity: the previous state is untouched.
    expect(beforeStep.time).toBe(0);
    expect(beforeStep.data.pairs).toHaveLength(0);

    for (let index = 0; index < 2; index += 1) state = stepStdp(state, 10, params); // to 30 ms: pairs at 25 and 30
    expect(state.time).toBe(30);
    expect(state.data.pairs).toHaveLength(2);
    const partial = getStdpResults(state);
    expect(partial.completed).toBe(false);
    expect(partial.data.pairs).toHaveLength(2);

    for (let index = 0; index < 7; index += 1) state = stepStdp(state, 10, params); // to 100 ms
    expect(state.time).toBe(100);
    const completed = getStdpResults(state);
    expect(completed.completed).toBe(true);
    expect(completed.data.pairCount).toBe(9);
    expect(completed.data.protocolWeightAfter).toBeCloseTo(
      runStdpSimulation(params).data.protocolWeightAfter,
      12,
    );

    // The contract initialize/step path (default settings, dt = 1 ms) agrees too.
    let contractState = stdpModel.initialize(params, 0);
    for (let index = 0; index < 100; index += 1) contractState = stdpModel.step(contractState, 1, params);
    const contractResult = stdpModel.getResults(contractState);
    expect(contractResult.data.protocolWeightAfter).toBeCloseTo(
      runStdpSimulation(params).data.protocolWeightAfter,
      12,
    );
  });

  it('summarizes the protocol into a compact JSON-serializable record', () => {
    const result = runStdpSimulation(makeParams());
    const summary = summarizeStdpResult(result);
    expect(summary).toEqual({
      deltaTMs: 10,
      classification: 'potentiation',
      pairDeltaWeight: result.data.pairDeltaWeight,
      pairWeightBefore: 0.5,
      pairWeightAfter: result.data.pairWeightAfter,
      pairClipped: false,
      pairCount: 9,
      potentiationPairs: 6,
      depressionPairs: 3,
      zeroPairs: 0,
      clippedPairs: 0,
      protocolWeightBefore: 0.5,
      protocolWeightAfter: result.data.protocolWeightAfter,
      protocolWeightChange: result.data.protocolWeightChange,
      randomness: 'none',
    });
    expect(JSON.parse(JSON.stringify(summary))).toEqual(summary);
    expect(STDP_EXPERIMENT_ID).toBe('memora-stdp-pair-protocol');
  });
});
