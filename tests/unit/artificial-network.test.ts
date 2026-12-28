import { describe, expect, it } from 'vitest';
import {
  ARTIFICIAL_EXPERIMENT_ID,
  ARTIFICIAL_MODEL_ID,
  ARTIFICIAL_MODEL_VERSION,
  ARTIFICIAL_PARAMETER_SPECS,
  DEFAULT_ARTIFICIAL_PARAMETERS,
  activate,
  activationDerivative,
  artificialNetworkModel,
  artificialSettingsFor,
  buildDataset,
  computeGradients,
  computeLoss,
  createNetwork,
  evaluateDecisionBoundary,
  forwardNetwork,
  predictClass,
  runArtificialSimulation,
  sampleSquaredError,
  sigmoid,
  summarizeArtificialResult,
  trainNetwork,
  validateArtificialConfiguration,
  validateArtificialParameters,
  validateArtificialSettings,
  type ArtificialNetwork,
  type ArtificialNetworkParameters,
} from '@/engine/learning/artificial';

const fast: ArtificialNetworkParameters = {
  ...DEFAULT_ARTIFICIAL_PARAMETERS,
  learningRate: 0.5,
  epochs: 300,
  initSeed: 7,
};

function manualNetwork(
  hiddenWeights: number[][],
  hiddenBiases: number[],
  outputWeights: number[][],
  outputBiases: number[],
  activation: 'sigmoid' | 'tanh',
): ArtificialNetwork {
  return {
    inputDim: hiddenWeights[0]?.length ?? 0,
    hiddenDim: hiddenWeights.length,
    outputDim: outputWeights.length,
    activation,
    hidden: { weights: hiddenWeights, biases: hiddenBiases },
    output: { weights: outputWeights, biases: outputBiases },
  };
}

describe('artificial feedforward network', () => {
  it('exposes a stable model identity and parameter schema', () => {
    expect(ARTIFICIAL_MODEL_ID).toBe('neurosynth-artificial-network');
    expect(ARTIFICIAL_MODEL_VERSION).toBe('1.0.0');
    expect(ARTIFICIAL_EXPERIMENT_ID).toBe('neurosynth-n01-artificial-network');
    expect(artificialNetworkModel.id).toBe(ARTIFICIAL_MODEL_ID);
    expect(ARTIFICIAL_PARAMETER_SPECS.map((spec) => spec.key)).toEqual([
      'inputDim',
      'hiddenDim',
      'outputDim',
      'activation',
      'dataset',
      'learningRate',
      'epochs',
      'initSeed',
    ]);
  });

  it('computes sigmoid and tanh activations and derivatives correctly', () => {
    expect(sigmoid(0)).toBe(0.5);
    expect(sigmoid(1)).toBeCloseTo(1 / (1 + Math.exp(-1)), 12);
    expect(activate('sigmoid', 0)).toBe(0.5);
    expect(activate('tanh', 0)).toBe(0);
    expect(activate('tanh', 0.5)).toBeCloseTo(Math.tanh(0.5), 12);

    for (const z of [-1.3, 0, 0.7, 2.2]) {
      const h = 1e-6;
      const numericSigmoid = (sigmoid(z + h) - sigmoid(z - h)) / (2 * h);
      const numericTanh = (Math.tanh(z + h) - Math.tanh(z - h)) / (2 * h);
      expect(activationDerivative('sigmoid', z)).toBeCloseTo(numericSigmoid, 6);
      expect(activationDerivative('tanh', z)).toBeCloseTo(numericTanh, 6);
    }
  });

  it('computes a hand-checked forward pass and per-sample squared error', () => {
    for (const activation of ['sigmoid', 'tanh'] as const) {
      const network = manualNetwork([[0.5]], [0.1], [[-0.4]], [0.2], activation);
      const pass = forwardNetwork(network, [2]);
      const hiddenPre = 0.5 * 2 + 0.1;
      const hiddenActivation = activate(activation, hiddenPre);
      const outputPre = -0.4 * hiddenActivation + 0.2;
      const outputActivation = activate(activation, outputPre);
      expect(pass.hiddenPre[0]).toBeCloseTo(hiddenPre, 12);
      expect(pass.hiddenActivation[0]).toBeCloseTo(hiddenActivation, 12);
      expect(pass.outputPre[0]).toBeCloseTo(outputPre, 12);
      expect(pass.outputActivation[0]).toBeCloseTo(outputActivation, 12);
    }

    expect(sampleSquaredError([0.5], [1])).toBeCloseTo(0.25, 12);
    expect(sampleSquaredError([0.2, 0.7], [0, 1])).toBeCloseTo(0.04 + 0.09, 12);
  });

  it('defines loss as the mean per-sample squared error over 2N', () => {
    const network = manualNetwork([[1]], [0], [[1]], [0], 'sigmoid');
    const samples = [
      { input: [0], target: [0], label: 'a' },
      { input: [1], target: [1], label: 'b' },
    ];
    // Hidden unit: h = σ(x); output unit: a = σ(h). Sample 0 has target 0, sample 1 has target 1.
    const a0 = sigmoid(sigmoid(0));
    const a1 = sigmoid(sigmoid(1));
    const expected = (a0 * a0 + (a1 - 1) * (a1 - 1)) / (2 * samples.length);
    expect(computeLoss(network, samples)).toBeCloseTo(expected, 12);
  });

  it('matches finite-difference gradients for sigmoid and tanh networks', () => {
    const samples = buildDataset('two-cluster', 2, 1);
    for (const activation of ['sigmoid', 'tanh'] as const) {
      const network = createNetwork(2, 3, 1, activation, 3);
      const analytic = computeGradients(network, samples);
      const epsilon = 1e-6;

      const lossWith = (mutate: (draft: { hidden: { weights: number[][]; biases: number[] }; output: { weights: number[][]; biases: number[] } }) => void): number => {
        const draft = {
          hidden: { weights: network.hidden.weights.map((row) => [...row]), biases: [...network.hidden.biases] },
          output: { weights: network.output.weights.map((row) => [...row]), biases: [...network.output.biases] },
        };
        mutate(draft);
        return computeLoss({ ...network, hidden: draft.hidden, output: draft.output }, samples);
      };

      for (let j = 0; j < 3; j += 1) {
        for (let i = 0; i < 2; i += 1) {
          const plus = lossWith((d) => {
            (d.hidden.weights[j] as number[])[i] = ((d.hidden.weights[j] as number[])[i] as number) + epsilon;
          });
          const minus = lossWith((d) => {
            (d.hidden.weights[j] as number[])[i] = ((d.hidden.weights[j] as number[])[i] as number) - epsilon;
          });
          const numeric = (plus - minus) / (2 * epsilon);
          expect(analytic.hidden.weights[j]?.[i], `${activation} hidden w[${j}][${i}]`).toBeCloseTo(numeric, 5);
        }
        const plus = lossWith((d) => {
          d.hidden.biases[j] = (d.hidden.biases[j] as number) + epsilon;
        });
        const minus = lossWith((d) => {
          d.hidden.biases[j] = (d.hidden.biases[j] as number) - epsilon;
        });
        expect(analytic.hidden.biases[j], `${activation} hidden b[${j}]`).toBeCloseTo((plus - minus) / (2 * epsilon), 5);
      }

      for (let i = 0; i < 3; i += 1) {
        const plus = lossWith((d) => {
          (d.output.weights[0] as number[])[i] = ((d.output.weights[0] as number[])[i] as number) + epsilon;
        });
        const minus = lossWith((d) => {
          (d.output.weights[0] as number[])[i] = ((d.output.weights[0] as number[])[i] as number) - epsilon;
        });
        expect(analytic.output.weights[0]?.[i], `${activation} output w[0][${i}]`).toBeCloseTo((plus - minus) / (2 * epsilon), 5);
      }
      const plusBias = lossWith((d) => {
        d.output.biases[0] = (d.output.biases[0] as number) + epsilon;
      });
      const minusBias = lossWith((d) => {
        d.output.biases[0] = (d.output.biases[0] as number) - epsilon;
      });
      expect(analytic.output.biases[0], `${activation} output b[0]`).toBeCloseTo((plusBias - minusBias) / (2 * epsilon), 5);
    }
  });

  it('initialises deterministically with Xavier-uniform weights and zero biases', () => {
    const a = createNetwork(2, 4, 1, 'tanh', 7);
    const b = createNetwork(2, 4, 1, 'tanh', 7);
    const c = createNetwork(2, 4, 1, 'tanh', 8);
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
    const hiddenLimit = Math.sqrt(6 / (2 + 4));
    const outputLimit = Math.sqrt(6 / (4 + 1));
    for (const row of a.hidden.weights) {
      for (const value of row) expect(Math.abs(value)).toBeLessThanOrEqual(hiddenLimit);
    }
    for (const row of a.output.weights) {
      for (const value of row) expect(Math.abs(value)).toBeLessThanOrEqual(outputLimit);
    }
    expect(a.hidden.biases.every((value) => value === 0)).toBe(true);
    expect(a.output.biases.every((value) => value === 0)).toBe(true);
  });

  it('trains a small deterministic regression case and reduces loss monotonically enough', () => {
    const samples = buildDataset('two-cluster', 2, 1);
    const start = createNetwork(2, 3, 1, 'sigmoid', 5);
    const outcome = trainNetwork(start, samples, 0.5, 400);
    expect(outcome.lossHistory).toHaveLength(400);
    expect(outcome.finalLoss).toBe(outcome.lossHistory[399]);
    expect(outcome.initialLoss).toBeCloseTo(computeLoss(start, samples), 12);
    expect(outcome.finalLoss).toBeLessThan(outcome.initialLoss * 0.6);
    expect(outcome.finalLoss).toBeLessThan(0.15);
    // A two-cluster sigmoid network classifies all four samples after training.
    const predictions = samples.map((sample) => predictClass(forwardNetwork(outcome.network, sample.input).outputActivation));
    expect(predictions).toEqual([0, 0, 1, 1]);
  });

  it('solves XOR with the default tanh configuration and shows loss falling over epochs', () => {
    const dataset = buildDataset('xor', 2, 1);
    expect(dataset.map((sample) => sample.target[0])).toEqual([0, 1, 1, 0]);
    const result = runArtificialSimulation({ ...DEFAULT_ARTIFICIAL_PARAMETERS, epochs: 400 });
    expect(result.data.accuracy).toBe(1);
    expect(result.data.finalLoss).toBeLessThan(0.01);
    expect(result.data.finalLoss).toBeLessThan(result.data.initialLoss * 0.05);
    expect(result.data.lossHistory).toHaveLength(400);
    expect(result.data.lossHistory[399]).toBeCloseTo(result.data.finalLoss, 12);
    // Loss is not required to fall at every single step, but it must fall over the run.
    expect(result.data.lossHistory[50] as number).toBeLessThan(result.data.initialLoss);
    expect(result.data.predictions.map((item) => item.prediction)).toEqual([0, 1, 1, 0]);
    expect(result.data.predictions.every((item) => item.correct)).toBe(true);
    expect(result.data.predictions.map((item) => item.error)).toEqual(
      result.data.predictions.map((item) => expect.closeTo(item.error, 12)),
    );
  });

  it('reproduces identically for the same seed and changes with another seed', () => {
    const a = runArtificialSimulation(fast);
    const b = runArtificialSimulation({ ...fast });
    expect(summarizeArtificialResult(a)).toEqual(summarizeArtificialResult(b));
    expect(runArtificialSimulation({ ...fast, initSeed: 8 }).data.initialLoss).not.toBe(a.data.initialLoss);
    expect(a.data.randomness).toBe('seeded');
    expect(a.data.seedUsed).toBe(7);
    expect(a.modelId).toBe(ARTIFICIAL_MODEL_ID);
    expect(a.modelVersion).toBe(ARTIFICIAL_MODEL_VERSION);
    expect(a.settings).toEqual({ dt: 1, duration: 300, unit: 'steps' });
  });

  it('supports generic input and output dimensions with the two-cluster dataset', () => {
    const result = runArtificialSimulation({
      ...DEFAULT_ARTIFICIAL_PARAMETERS,
      inputDim: 3,
      hiddenDim: 4,
      outputDim: 2,
      dataset: 'two-cluster',
      activation: 'tanh',
      epochs: 500,
      learningRate: 0.5,
      initSeed: 1,
    });
    expect(result.data.sampleCount).toBe(4);
    expect(result.data.predictions[0]?.input).toHaveLength(3);
    expect(result.data.predictions[0]?.output).toHaveLength(2);
    expect(result.data.predictions[0]?.target).toEqual([1, 0]);
    expect(result.data.decisionBoundary).toBeNull();
    const parameterCount = 3 * 4 + 4 + 4 * 2 + 2;
    expect(result.data.parameterCount).toBe(parameterCount);
    expect(result.data.finalLoss).toBeLessThan(result.data.initialLoss);
    const summary = summarizeArtificialResult(result);
    expect(summary.predictions).toHaveLength(4);
    expect(summary.predictions[0]?.output).toHaveLength(2);
    expect(summary.sampleCount).toBe(4);
  });

  it('builds a finite decision-boundary grid for 2-input networks only', () => {
    const result = runArtificialSimulation(fast);
    const boundary = result.data.decisionBoundary;
    expect(boundary).not.toBeNull();
    expect(boundary?.resolution).toBe(33);
    expect(boundary?.min).toBe(-0.25);
    expect(boundary?.max).toBe(1.25);
    expect(boundary?.values).toHaveLength(33 * 33);
    expect(boundary?.outputIndex).toBe(0);
    expect(boundary?.values.every((value) => Number.isFinite(value) && value >= -1 && value <= 1)).toBe(true);
    // The decision region separates the two XOR classes: (0,0) and (1,1) on one side.
    const network = result.data.network;
    const grid = evaluateDecisionBoundary(network, -0.25, 1.25, 33);
    const at = (x: number, y: number): number => {
      const step = 1.5 / 32;
      const ix = Math.round((x + 0.25) / step);
      const iy = Math.round((y + 0.25) / step);
      return grid.values[iy * 33 + ix] as number;
    };
    expect(Math.sign(at(0, 0))).toBe(Math.sign(at(1, 1)));
    expect(Math.sign(at(0, 0))).not.toBe(Math.sign(at(0, 1)));
  });

  it('rejects invalid dimensions, datasets, parameters, seeds, and settings', () => {
    const base = { ...DEFAULT_ARTIFICIAL_PARAMETERS };
    const cases: [Partial<ArtificialNetworkParameters>, string][] = [
      [{ inputDim: 0 }, 'inputDim'],
      [{ inputDim: 5 }, 'inputDim'],
      [{ inputDim: 1.5 }, 'inputDim'],
      [{ hiddenDim: 0 }, 'hiddenDim'],
      [{ hiddenDim: 9 }, 'hiddenDim'],
      [{ outputDim: 0 }, 'outputDim'],
      [{ outputDim: 5 }, 'outputDim'],
      [{ activation: 'relu' as never }, 'activation'],
      [{ dataset: 'spiral' as never }, 'dataset'],
      [{ inputDim: 3 }, 'dataset'],
      [{ outputDim: 2 }, 'outputDim'],
      [{ learningRate: 0 }, 'learningRate'],
      [{ learningRate: 1.5 }, 'learningRate'],
      [{ learningRate: Number.NaN }, 'learningRate'],
      [{ epochs: 0 }, 'epochs'],
      [{ epochs: 2001 }, 'epochs'],
      [{ epochs: 10.5 }, 'epochs'],
      [{ initSeed: -1 }, 'initSeed'],
      [{ initSeed: 4294967296 }, 'initSeed'],
    ];
    for (const [patch, path] of cases) {
      const result = validateArtificialParameters({ ...base, ...patch } as ArtificialNetworkParameters);
      expect(result.valid, JSON.stringify(patch)).toBe(false);
      expect(result.issues.some((issue) => issue.path === path), JSON.stringify(patch)).toBe(true);
    }
    expect(validateArtificialParameters(base).valid).toBe(true);
    // XOR is valid with 2 inputs and 1 output, and the error is attributed to outputDim when only it is wrong.
    const xorWrongOutput = validateArtificialParameters({ ...base, outputDim: 2 });
    expect(xorWrongOutput.issues.map((issue) => issue.path)).toContain('outputDim');
    expect(validateArtificialParameters({ ...base, dataset: 'two-cluster', inputDim: 4, outputDim: 4 }).valid).toBe(true);

    expect(validateArtificialSettings(base, artificialSettingsFor(base)).valid).toBe(true);
    expect(validateArtificialSettings(base, { dt: 2, duration: base.epochs, unit: 'steps' }).valid).toBe(false);
    expect(validateArtificialSettings(base, { dt: 1, duration: base.epochs + 1, unit: 'steps' }).valid).toBe(false);
    expect(validateArtificialSettings(base, { dt: 1, duration: base.epochs, unit: 'ms' }).valid).toBe(false);
    expect(validateArtificialConfiguration(base).valid).toBe(true);
    expect(() => runArtificialSimulation({ ...base, hiddenDim: 0 } as ArtificialNetworkParameters)).toThrow(/Invalid artificial network configuration/);
  });

  it('runs batch initialize, step, and getResults consistently', () => {
    const state = artificialNetworkModel.initialize(fast, 0);
    const stepped = artificialNetworkModel.step(state, 1, fast);
    expect(stepped).toBe(state);
    const result = artificialNetworkModel.getResults(state);
    expect(result.data.finalLoss).toBeCloseTo(runArtificialSimulation(fast).data.finalLoss, 12);
    expect(artificialNetworkModel.validate(fast).valid).toBe(true);
    expect(() => artificialNetworkModel.step(state, 0, fast)).toThrow();
  });
});
