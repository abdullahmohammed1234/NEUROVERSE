import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HOPFIELD_GRID_SIZE,
  DEFAULT_HOPFIELD_PARAMETERS,
  DEFAULT_HOPFIELD_SETTINGS,
  HOPFIELD_EXPERIMENT_ID,
  HOPFIELD_GRID_SIZES,
  HOPFIELD_MODEL_ID,
  buildHebbianWeights,
  corruptPattern,
  decodeHopfieldPatterns,
  defaultHopfieldPatterns,
  encodeHopfieldPatterns,
  getHopfieldResults,
  hopfieldEnergy,
  hopfieldLocalField,
  hopfieldModel,
  hopfieldNeuronCount,
  hopfieldNextState,
  initializeHopfieldSimulation,
  runHopfieldSimulation,
  stepHopfield,
  summarizeHopfieldResult,
  validateHopfieldConfiguration,
  validateHopfieldParameters,
  validateHopfieldSettings,
  type HopfieldParameters,
  type SimulationSettings,
} from '@/engine';

function makeParams(overrides: Partial<HopfieldParameters> = {}): HopfieldParameters {
  return {
    ...DEFAULT_HOPFIELD_PARAMETERS,
    patternsEncoded: encodeHopfieldPatterns(defaultHopfieldPatterns(DEFAULT_HOPFIELD_GRID_SIZE)),
    ...overrides,
  };
}

function smallParams(
  patterns: readonly (readonly number[])[],
  overrides: Partial<HopfieldParameters> = {},
): HopfieldParameters {
  const gridSize = overrides.gridSize ?? 4;
  return {
    gridSize,
    patternsEncoded: encodeHopfieldPatterns(patterns),
    targetIndex: 0,
    noiseProbability: 0,
    seed: 1,
    initMode: 'cue',
    updateMode: 'asynchronous',
    ...overrides,
  };
}

/** Independent double-sum energy definition E = −½ Σ_i Σ_j w_ij s_i s_j. */
function doubleSumEnergy(weights: readonly (readonly number[])[], state: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < state.length; i += 1) {
    for (let j = 0; j < state.length; j += 1) {
      sum += (weights[i]?.[j] ?? 0) * (state[i] as number) * (state[j] as number);
    }
  }
  return -0.5 * sum;
}

/** Independent mulberry32 copy for the seeded corruption test. */
function referenceMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Hopfield associative memory', () => {
  it('builds the Hebbian outer-product weights with 1/N normalisation and zero diagonal', () => {
    // N = 4, two patterns p1 = [+,+,+,+], p2 = [+,−,+,−].
    // w_ij = (p1_i p1_j + p2_i p2_j) / 4 for i ≠ j.
    const patterns = [
      [1, 1, 1, 1],
      [1, -1, 1, -1],
    ];
    const weights = buildHebbianWeights(patterns);
    expect(weights).toEqual([
      [0, 0, 0.5, 0],
      [0, 0, 0, 0.5],
      [0.5, 0, 0, 0],
      [0, 0.5, 0, 0],
    ]);

    // Independent check for every entry on a larger case (N = 6, three patterns).
    const n = 6;
    const randomish = [
      [1, 1, -1, 1, -1, -1],
      [1, -1, 1, -1, -1, 1],
      [-1, 1, 1, -1, 1, -1],
    ];
    expect(randomish).toHaveLength(3);
    const fullWeights = buildHebbianWeights(randomish);
    expect(fullWeights).toHaveLength(n);
    for (let i = 0; i < n; i += 1) {
      expect(fullWeights[i]).toHaveLength(n);
      for (let j = 0; j < n; j += 1) {
        if (i === j) {
          expect(fullWeights[i]![j]).toBe(0);
          continue;
        }
        let sum = 0;
        for (const pattern of randomish) sum += (pattern[i] as number) * (pattern[j] as number);
        expect(fullWeights[i]![j]).toBeCloseTo(sum / n, 15);
        expect(fullWeights[i]![j]).toBe(fullWeights[j]![i]);
      }
    }
    expect(() => buildHebbianWeights([])).toThrow(RangeError);
    expect(() => buildHebbianWeights([[1, -1], [1]])).toThrow(RangeError);
  });

  it('builds symmetric, zero-diagonal weights for the default 10×10 memory', () => {
    const weights = buildHebbianWeights(defaultHopfieldPatterns(10));
    expect(weights).toHaveLength(100);
    for (let i = 0; i < 100; i += 1) {
      expect(weights[i]![i]).toBe(0);
      for (let j = 0; j < 100; j += 1) {
        expect(weights[i]![j]).toBe(weights[j]![i]);
        expect(Math.abs(weights[i]![j] as number)).toBeLessThanOrEqual(3 / 100 + 1e-12);
      }
    }
  });

  it('provides three balanced, mutually orthogonal preset patterns for every supported grid size', () => {
    for (const gridSize of HOPFIELD_GRID_SIZES) {
      const patterns = defaultHopfieldPatterns(gridSize);
      expect(gridSize % 2).toBe(0);
      expect(patterns).toHaveLength(3);
      const n = hopfieldNeuronCount(gridSize);
      expect(n).toBe(gridSize * gridSize);
      for (const pattern of patterns) {
        expect(pattern).toHaveLength(n);
        expect(pattern.every((bit) => bit === 1 || bit === -1)).toBe(true);
        const balance = pattern.reduce((sum, bit) => sum + bit, 0);
        expect(balance).toBe(0);
      }
      for (let a = 0; a < patterns.length; a += 1) {
        for (let b = a + 1; b < patterns.length; b += 1) {
          let dot = 0;
          for (let index = 0; index < n; index += 1) {
            dot += (patterns[a]![index] as number) * (patterns[b]![index] as number);
          }
          expect(dot).toBe(0);
        }
      }
      const encoded = encodeHopfieldPatterns(patterns);
      expect(decodeHopfieldPatterns(encoded, gridSize)).toEqual(patterns);
    }
    expect(decodeHopfieldPatterns('++--', 4)).toBeNull(); // wrong length
    expect(decodeHopfieldPatterns('++-x/+--+', 2)).toBeNull(); // bad character
    expect(decodeHopfieldPatterns('', 4)).toBeNull();
  });

  it('computes the energy equal to the explicit double sum −½ Σ_i Σ_j w_ij s_i s_j', () => {
    const gridSize = 6;
    const weights = buildHebbianWeights(defaultHopfieldPatterns(gridSize));
    const n = gridSize * gridSize;
    const base = defaultHopfieldPatterns(gridSize)[0] as number[];
    const states = [
      [...base],
      base.map((bit, index) => (index % 5 === 0 ? -bit : bit)),
      base.map((bit, index) => (index < n / 2 ? bit : -bit)),
    ];
    for (const state of states) {
      expect(hopfieldEnergy(weights, state)).toBeCloseTo(doubleSumEnergy(weights, state), 12);
    }
    // Energy is invariant under global sign inversion.
    const inverted = base.map((bit) => -bit);
    expect(hopfieldEnergy(weights, inverted)).toBeCloseTo(hopfieldEnergy(weights, base), 12);
  });

  it('recalls an isolated stored pattern exactly from a clean cue', () => {
    const patterns = defaultHopfieldPatterns(4);
    const params = smallParams([patterns[0] as number[]]);
    const result = runHopfieldSimulation(params);

    expect(result.modelId).toBe(HOPFIELD_MODEL_ID);
    expect(result.modelVersion).toBe('1.0.0');
    expect(result.completed).toBe(true);
    expect(result.data.randomness).toBe('none');
    expect(result.data.seedUsed).toBeNull();
    expect(result.data.retrievedPattern).toEqual(patterns[0]);
    expect(result.data.bitErrorsBefore).toBe(0);
    expect(result.data.bitErrorsAfter).toBe(0);
    expect(result.data.retrievalAccuracy).toBe(1);
    expect(result.data.exactRecall).toBe(true);
    expect(result.data.converged).toBe(true);
    expect(result.data.iterations).toBe(1);
    expect(result.data.flipsFromCue).toBe(0);
    expect(result.data.overlapWithTarget).toBeCloseTo(1, 12);
    expect(result.data.energyFinal).toBeCloseTo(result.data.energyInitial, 12);
  });

  it('recovers an isolated stored pattern from a noisy cue and reports the flip counts', () => {
    const pattern = defaultHopfieldPatterns(4)[0] as number[];
    const params = smallParams([pattern], { noiseProbability: 0.2, seed: 11 });
    const corruption = corruptPattern(pattern, 0.2, 11);
    expect(corruption.flippedCount).toBeGreaterThan(0);
    expect(corruption.flippedCount).toBeLessThan(8);
    expect(corruption.seedUsed).toBe(11);
    expect(corruption.randomness).toBe('seeded');

    const result = runHopfieldSimulation(params);
    expect(result.data.cuePattern).toEqual(corruption.cue);
    expect(result.data.bitErrorsBefore).toBe(corruption.flippedCount);
    expect(result.data.retrievedPattern).toEqual(pattern);
    expect(result.data.exactRecall).toBe(true);
    expect(result.data.bitErrorsAfter).toBe(0);
    expect(result.data.retrievalAccuracy).toBe(1);
    expect(result.data.converged).toBe(true);
    expect(result.data.flipsFromCue).toBe(corruption.flippedCount);
    expect(result.data.seedUsed).toBe(11);
  });

  it('corrupts cues deterministically with mulberry32(seed) and draws nothing when p = 0', () => {
    const pattern = defaultHopfieldPatterns(6)[1] as number[];
    const none = corruptPattern(pattern, 0, 99);
    expect(none.cue).toEqual(pattern);
    expect(none.flippedIndices).toEqual([]);
    expect(none.flippedCount).toBe(0);
    expect(none.seedUsed).toBeNull();
    expect(none.randomness).toBe('none');

    const random = referenceMulberry32(7);
    const probability = 0.3;
    const expectedFlipped: number[] = [];
    const expectedCue = pattern.map((bit, index) => {
      if (random() < probability) {
        expectedFlipped.push(index);
        return -bit;
      }
      return bit;
    });
    const seeded = corruptPattern(pattern, probability, 7);
    expect(seeded.cue).toEqual(expectedCue);
    expect(seeded.flippedIndices).toEqual(expectedFlipped);
    expect(seeded.flippedCount).toBe(expectedFlipped.length);
    expect(seeded.flippedIndices.length).toBeGreaterThan(0);
    expect(seeded.seedUsed).toBe(7);
    expect(seeded.randomness).toBe('seeded');
    expect(corruptPattern(pattern, probability, 7)).toEqual(seeded);
    expect(corruptPattern(pattern, probability, 8).cue).not.toEqual(seeded.cue);

    expect(() => corruptPattern(pattern, -0.1, 1)).toThrow(RangeError);
    expect(() => corruptPattern(pattern, 0.2, -1)).toThrow(RangeError);
  });

  it('reproduces noisy retrieval exactly for the same seed and diverges for a different seed', () => {
    const params = makeParams({ noiseProbability: 0.2, seed: 5 });
    const first = runHopfieldSimulation(params);
    const second = runHopfieldSimulation(params);
    expect(second).toEqual(first);
    expect(first.data.randomness).toBe('seeded');
    expect(first.data.seedUsed).toBe(5);
    expect(first.data.bitErrorsBefore).toBeGreaterThan(0);

    const otherSeed = runHopfieldSimulation({ ...params, seed: 6 });
    expect(otherSeed.data.cuePattern).not.toEqual(first.data.cuePattern);
    expect(otherSeed.data.randomness).toBe('seeded');
    expect(otherSeed.data.seedUsed).toBe(6);

    // Deterministic when p = 0: the seed is recorded as unused.
    const deterministic = runHopfieldSimulation(
      { ...params, noiseProbability: 0 },
      DEFAULT_HOPFIELD_SETTINGS,
      { seed: 42 },
    );
    expect(deterministic.data.randomness).toBe('none');
    expect(deterministic.data.seedUsed).toBeNull();
    expect(deterministic.data.bitErrorsBefore).toBe(0);
    expect(deterministic.data.cuePattern).toEqual(deterministic.data.targetPattern);
  });

  it('never increases energy during asynchronous retrieval and converges before the limit', () => {
    const params = makeParams(); // defaults: 10×10, 3 presets, p = 0.2, seed 1, async, limit 20
    const result = runHopfieldSimulation(params);
    const data = result.data;

    expect(data.updateMode).toBe('asynchronous');
    expect(data.converged).toBe(true);
    expect(data.iterations).toBeGreaterThanOrEqual(1);
    expect(data.iterations).toBeLessThan(20);
    expect(data.energyTrace).toHaveLength(data.iterations + 1);
    expect(data.energyInitial).toBe(data.energyTrace[0]);
    expect(data.energyFinal).toBe(data.energyTrace[data.energyTrace.length - 1]);
    for (let index = 1; index < data.energyTrace.length; index += 1) {
      expect(data.energyTrace[index]!).toBeLessThanOrEqual(data.energyTrace[index - 1]! + 1e-12);
    }
    expect(data.bitErrorsBefore).toBeGreaterThan(0);
    expect(data.bitErrorsAfter).toBeLessThan(data.bitErrorsBefore);
    expect(data.exactRecall).toBe(true);
    expect(data.retrievalAccuracy).toBe(1 - data.bitErrorsAfter / data.neuronCount);

    // Several other seeds also keep async energy monotone.
    for (const seed of [2, 3, 4, 17]) {
      const run = runHopfieldSimulation({ ...params, seed });
      for (let index = 1; index < run.data.energyTrace.length; index += 1) {
        expect(run.data.energyTrace[index]!).toBeLessThanOrEqual(
          run.data.energyTrace[index - 1]! + 1e-12,
        );
      }
      expect(run.data.retrievalAccuracy).toBe(1 - run.data.bitErrorsAfter / run.data.neuronCount);
      expect(run.data.exactRecall).toBe(run.data.bitErrorsAfter === 0);
    }
  });

  it('does not claim recall when retrieval converges to the inverted pattern', () => {
    const pattern = defaultHopfieldPatterns(4)[0] as number[];
    const n = pattern.length;
    const params = smallParams([pattern], { initMode: 'inverted' });
    const result = runHopfieldSimulation(params);
    const data = result.data;

    expect(data.initialPattern).toEqual(pattern.map((bit) => -bit));
    expect(data.retrievedPattern).toEqual(pattern.map((bit) => -bit));
    expect(data.converged).toBe(true);
    expect(data.iterations).toBe(1);
    expect(data.exactRecall).toBe(false);
    expect(data.bitErrorsAfter).toBe(n);
    expect(data.retrievalAccuracy).toBe(0);
    expect(data.overlapWithTarget).toBe(-1);
    expect(data.flipsFromCue).toBe(n);
    expect(data.energyFinal).toBeCloseTo(data.energyInitial, 12);
  });

  it('stops at the iteration limit and reports whether retrieval converged', () => {
    const params = makeParams({ noiseProbability: 0.35, seed: 9 });
    const settings: SimulationSettings = { dt: 1, duration: 1, unit: 'steps' };
    const result = runHopfieldSimulation(params, settings);
    expect(result.completed).toBe(true);
    expect(result.data.iterationLimit).toBe(1);
    expect(result.data.iterations).toBe(1);
    expect(result.data.energyTrace).toHaveLength(2);

    const longer = runHopfieldSimulation(params, { dt: 1, duration: 2, unit: 'steps' });
    expect(longer.data.iterations).toBeLessThanOrEqual(2);
    expect(longer.completed).toBe(true);
    expect(longer.settings).toEqual({ dt: 1, duration: 2, unit: 'steps' });
    // A run that has not converged is reported honestly, without an exact-recall claim unless bits match.
    if (!longer.data.converged) {
      expect(longer.data.iterations).toBe(2);
      expect(longer.data.exactRecall).toBe(longer.data.bitErrorsAfter === 0);
    }
  });

  it('supports synchronous updates deterministically, and synchronous updates are not guaranteed to lower energy', () => {
    const params = makeParams({ updateMode: 'synchronous', noiseProbability: 0.2, seed: 3 });
    const first = runHopfieldSimulation(params);
    const second = runHopfieldSimulation(params);
    expect(second).toEqual(first);
    expect(first.data.updateMode).toBe('synchronous');
    expect(first.completed).toBe(true);
    expect(first.data.iterations).toBeLessThanOrEqual(first.data.iterationLimit);
    expect(first.data.energyTrace).toHaveLength(first.data.iterations + 1);
    expect(first.data.retrievalAccuracy).toBe(1 - first.data.bitErrorsAfter / first.data.neuronCount);
    expect(first.data.exactRecall).toBe(first.data.bitErrorsAfter === 0);

    // Counterexample for synchronous updates: a 4-neuron symmetric, zero-diagonal network
    // whose parallel update raises the energy from 2 to 4. The async guarantee therefore
    // does not extend to synchronous updates.
    const weights = [
      [0, 1, 1, 1],
      [1, 0, 1, 1],
      [1, 1, 0, -1],
      [1, 1, -1, 0],
    ];
    const state = [1, -1, -1, -1];
    const parallelUpdate = state.map((bit, index) =>
      hopfieldNextState(hopfieldLocalField(weights, state, index), bit),
    );
    expect(parallelUpdate).toEqual([-1, -1, 1, 1]);
    expect(hopfieldEnergy(weights, state)).toBe(2);
    expect(hopfieldEnergy(weights, parallelUpdate)).toBe(4);
    expect(hopfieldEnergy(weights, parallelUpdate)).toBeGreaterThan(hopfieldEnergy(weights, state));
  });

  it('keeps the current state when the local field is exactly zero (tie rule)', () => {
    expect(hopfieldNextState(0, 1)).toBe(1);
    expect(hopfieldNextState(0, -1)).toBe(-1);
    expect(hopfieldNextState(0.001, -1)).toBe(1);
    expect(hopfieldNextState(-0.001, 1)).toBe(-1);

    // Local field equals the explicit sum Σ_j w_ij s_j with w_ii skipped.
    const weights = buildHebbianWeights([[1, 1, -1, -1]]);
    const state = [1, -1, 1, -1];
    let expected = 0;
    for (let j = 0; j < state.length; j += 1) {
      if (j !== 2) expected += (weights[2]![j] as number) * (state[j] as number);
    }
    expect(hopfieldLocalField(weights, state, 2)).toBeCloseTo(expected, 12);

    // Drive one asynchronous sweep with custom symmetric zero-diagonal weights
    // where neurons 0 and 3 see a field of exactly zero.
    const customWeights = [
      [0, 0.5, 0.5, 0],
      [0.5, 0, 0, 0],
      [0.5, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    const tiedVector = [1, 1, -1, 1];
    expect(hopfieldLocalField(customWeights, tiedVector, 0)).toBe(0);
    expect(hopfieldLocalField(customWeights, tiedVector, 3)).toBe(0);

    const baseParams = smallParams([defaultHopfieldPatterns(4)[0] as number[]]);
    const base = initializeHopfieldSimulation(baseParams, DEFAULT_HOPFIELD_SETTINGS, 0);
    const tiedState = {
      ...base,
      data: {
        ...base.data,
        params: baseParams,
        weights: customWeights,
        stateVector: tiedVector,
        energySamples: [hopfieldEnergy(customWeights, tiedVector)],
        converged: false,
      },
    };
    const next = stepHopfield(tiedState, 1, baseParams);
    // Neuron 0 (tie) stays +1, neuron 1 (+ field) stays +1, neuron 2 flips −1 → +1,
    // neuron 3 (tie) stays +1. A tie rule that flipped at zero field would give −1 at 0 and 3.
    expect(next.data.stateVector).toEqual([1, 1, 1, 1]);
  });

  it('rejects invalid network, retrieval, and settings configurations', () => {
    const paramsPaths = (overrides: Partial<HopfieldParameters>) =>
      validateHopfieldParameters(makeParams(overrides)).issues.map((issue) => issue.path);

    expect(validateHopfieldParameters(makeParams()).valid).toBe(true);
    expect(paramsPaths({ gridSize: 5 })).toContain('gridSize'); // odd
    expect(paramsPaths({ gridSize: 2 })).toContain('gridSize'); // too small
    expect(paramsPaths({ gridSize: 14 })).toContain('gridSize'); // too large
    expect(paramsPaths({ gridSize: 8 })).toContain('patternsEncoded'); // old 10×10 patterns
    expect(
      validateHopfieldParameters(smallParams([[1, 1, 1, 1]], { patternsEncoded: '+++x' })).issues.map(
        (issue) => issue.path,
      ),
    ).toContain('patternsEncoded');
    expect(paramsPaths({ noiseProbability: 0.6 })).toContain('noiseProbability');
    expect(paramsPaths({ noiseProbability: -0.1 })).toContain('noiseProbability');
    expect(paramsPaths({ seed: -1 })).toContain('seed');
    expect(paramsPaths({ seed: 1.5 })).toContain('seed');
    expect(paramsPaths({ targetIndex: 3 })).toContain('targetIndex');
    expect(paramsPaths({ targetIndex: 1.5 })).toContain('targetIndex');
    expect(
      validateHopfieldParameters({
        ...makeParams(),
        initMode: 'random' as unknown as HopfieldParameters['initMode'],
      }).issues.map((issue) => issue.path),
    ).toContain('initMode');
    expect(
      validateHopfieldParameters({
        ...makeParams(),
        updateMode: 'parallel' as unknown as HopfieldParameters['updateMode'],
      }).issues.map((issue) => issue.path),
    ).toContain('updateMode');

    const settingsPaths = (settings: SimulationSettings) =>
      validateHopfieldSettings(settings).issues.map((issue) => issue.path);
    expect(settingsPaths({ dt: 1, duration: 20, unit: 'steps' })).toEqual([]);
    expect(settingsPaths({ dt: 1, duration: 20, unit: 'ms' })).toContain('unit');
    expect(settingsPaths({ dt: 2, duration: 20, unit: 'steps' })).toContain('dt');
    expect(settingsPaths({ dt: 1, duration: 0, unit: 'steps' })).toContain('duration');
    expect(settingsPaths({ dt: 1, duration: 101, unit: 'steps' })).toContain('duration');
    expect(settingsPaths({ dt: 1, duration: 1.5, unit: 'steps' })).toContain('duration');

    expect(validateHopfieldConfiguration(makeParams({ gridSize: 5 })).valid).toBe(false);
    expect(() => runHopfieldSimulation(makeParams({ gridSize: 5 }))).toThrow(
      /Invalid Hopfield configuration/,
    );
    expect(() =>
      runHopfieldSimulation(makeParams(), { dt: 1, duration: 0, unit: 'steps' }),
    ).toThrow(/Invalid Hopfield configuration/);
  });

  it('implements the SimulationModel contract with pure steps and the documented defaults', () => {
    const params = makeParams();
    expect(hopfieldModel.id).toBe(HOPFIELD_MODEL_ID);
    expect(hopfieldModel.validate(params).valid).toBe(true);
    expect(hopfieldModel.references.length).toBeGreaterThan(0);
    expect(hopfieldModel.limitations.length).toBeGreaterThan(0);
    expect(DEFAULT_HOPFIELD_PARAMETERS.gridSize).toBe(10);
    expect(DEFAULT_HOPFIELD_SETTINGS).toEqual({ dt: 1, duration: 20, unit: 'steps' });

    let state = initializeHopfieldSimulation(params, DEFAULT_HOPFIELD_SETTINGS, 0);
    expect(state.step).toBe(0);
    expect(state.data.iterations).toBe(0);
    expect(state.data.energySamples).toHaveLength(1);
    const initialVector = [...state.data.stateVector];

    const stepped = stepHopfield(state, 1, params);
    expect(stepped).not.toBe(state);
    expect(stepped.step).toBe(1);
    expect(stepped.data.iterations).toBe(1);
    expect(stepped.data.energySamples).toHaveLength(2);
    // Purity: the previous state keeps its vector and iteration count.
    expect(state.step).toBe(0);
    expect(state.data.iterations).toBe(0);
    expect(state.data.stateVector).toEqual(initialVector);
    expect(state.data.energySamples).toHaveLength(1);

    // Stepping a converged state returns it unchanged.
    let current = stepped;
    while (!current.data.converged && current.data.iterations < DEFAULT_HOPFIELD_SETTINGS.duration) {
      current = stepHopfield(current, 1, params);
    }
    expect(current.data.converged).toBe(true);
    const convergedAgain = stepHopfield(current, 1, params);
    expect(convergedAgain).toBe(current);
    expect(() => stepHopfield(state, 2, params)).toThrow(RangeError);

    // The contract path and the direct runner agree.
    const viaContract = getHopfieldResults(current);
    const direct = runHopfieldSimulation(params);
    expect(viaContract.data.retrievedPattern).toEqual(direct.data.retrievedPattern);
    expect(viaContract.data.iterations).toBe(direct.data.iterations);
    expect(viaContract.data.energyFinal).toBeCloseTo(direct.data.energyFinal, 12);
    expect(hopfieldModel.getResults(current).data.exactRecall).toBe(direct.data.exactRecall);
  });

  it('summarizes retrieval results into a compact JSON-serializable record', () => {
    const params = makeParams({ noiseProbability: 0.2, seed: 1 });
    const result = runHopfieldSimulation(params);
    const summary = summarizeHopfieldResult(result);
    expect(summary.gridSize).toBe(10);
    expect(summary.neuronCount).toBe(100);
    expect(summary.patternCount).toBe(3);
    expect(summary.targetIndex).toBe(0);
    expect(summary.noiseProbability).toBe(0.2);
    expect(summary.seedUsed).toBe(1);
    expect(summary.randomness).toBe('seeded');
    expect(summary.initMode).toBe('cue');
    expect(summary.updateMode).toBe('asynchronous');
    expect(summary.iterationLimit).toBe(20);
    expect(summary.cueBitErrors).toBe(result.data.bitErrorsBefore);
    expect(summary.bitErrorsAfter).toBe(result.data.bitErrorsAfter);
    expect(summary.retrievalAccuracy).toBe(result.data.retrievalAccuracy);
    expect(summary.iterations).toBe(result.data.iterations);
    expect(summary.converged).toBe(result.data.converged);
    expect(summary.exactRecall).toBe(result.data.exactRecall);
    expect(summary.energyFinal).toBe(result.data.energyFinal);
    expect(JSON.parse(JSON.stringify(summary))).toEqual(summary);
    expect(HOPFIELD_EXPERIMENT_ID).toBe('memora-hopfield-recall');
  });
});
