import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ARTIFICIAL_PARAMETERS,
  artificialSettingsFor,
  buildDataset,
  computeGradients,
  computeLoss,
  createNetwork,
  forwardNetwork,
  runArtificialSimulation,
  trainNetwork,
  type ArtificialNetwork,
  type ArtificialNetworkParameters,
} from '@/engine/learning/artificial';
import {
  cloneArtificialNetwork,
  inspectForwardPass,
  inspectTrainingRun,
  inspectTrainingStep,
} from '@/engine/learning/artificial/inspection';

function expectLayerClose(actual: ArtificialNetwork, expected: ArtificialNetwork): void {
  expect(actual.inputDim).toBe(expected.inputDim);
  expect(actual.hiddenDim).toBe(expected.hiddenDim);
  expect(actual.outputDim).toBe(expected.outputDim);
  expect(actual.activation).toBe(expected.activation);
  actual.hidden.weights.forEach((row, j) => {
    row.forEach((value, i) => expect(value).toBeCloseTo(expected.hidden.weights[j]?.[i] ?? 0, 12));
  });
  actual.hidden.biases.forEach((value, j) => expect(value).toBeCloseTo(expected.hidden.biases[j] ?? 0, 12));
  actual.output.weights.forEach((row, j) => {
    row.forEach((value, i) => expect(value).toBeCloseTo(expected.output.weights[j]?.[i] ?? 0, 12));
  });
  actual.output.biases.forEach((value, j) => expect(value).toBeCloseTo(expected.output.biases[j] ?? 0, 12));
}

describe('network playground inspection helpers', () => {
  it('reports actual architecture and weighted inputs matching the engine forward pass', () => {
    for (const activation of ['sigmoid', 'tanh'] as const) {
      const network = createNetwork(2, 4, 1, activation, 7);
      const input = [0, 1];
      const expected = forwardNetwork(network, input);
      const inspection = inspectForwardPass(network, input);

      expect(inspection.input).toEqual(input);
      expect(inspection.hiddenUnits).toHaveLength(4);
      expect(inspection.outputUnits).toHaveLength(1);
      expect(inspection.hiddenPre).toEqual(expected.hiddenPre);
      expect(inspection.hiddenActivation).toEqual(expected.hiddenActivation);
      expect(inspection.outputPre).toEqual(expected.outputPre);
      expect(inspection.outputActivation).toEqual(expected.outputActivation);

      inspection.hiddenUnits.forEach((unit, j) => {
        expect(unit.index).toBe(j);
        expect(unit.weightedInputs).toHaveLength(2);
        expect(unit.bias).toBe(network.hidden.biases[j]);
        let sum = unit.bias;
        unit.weightedInputs.forEach((term, i) => {
          expect(term.sourceIndex).toBe(i);
          expect(term.weight).toBe(network.hidden.weights[j]?.[i]);
          expect(term.input).toBe(input[i]);
          expect(term.contribution).toBeCloseTo(term.weight * term.input, 12);
          sum += term.contribution;
        });
        expect(sum).toBeCloseTo(unit.preActivation, 12);
        expect(unit.preActivation).toBeCloseTo(expected.hiddenPre[j] as number, 12);
        expect(unit.activation).toBeCloseTo(expected.hiddenActivation[j] as number, 12);
      });

      inspection.outputUnits.forEach((unit, j) => {
        expect(unit.weightedInputs).toHaveLength(4);
        let sum = unit.bias;
        unit.weightedInputs.forEach((term, i) => {
          expect(term.weight).toBe(network.output.weights[j]?.[i]);
          expect(term.input).toBe(expected.hiddenActivation[i]);
          expect(term.contribution).toBeCloseTo(term.weight * term.input, 12);
          sum += term.contribution;
        });
        expect(sum).toBeCloseTo(unit.preActivation, 12);
        expect(unit.activation).toBeCloseTo(expected.outputActivation[j] as number, 12);
      });
    }

    const larger = createNetwork(3, 2, 2, 'sigmoid', 4);
    const inspection = inspectForwardPass(larger, [0.2, -0.4, 1.1]);
    expect(inspection.hiddenUnits).toHaveLength(2);
    expect(inspection.outputUnits).toHaveLength(2);
    expect(inspection.hiddenUnits[0]?.weightedInputs).toHaveLength(3);
    expect(inspection.outputUnits[1]?.weightedInputs).toHaveLength(2);
    expect(() => inspectForwardPass(larger, [0, 1])).toThrow(RangeError);
    expect(() => inspectForwardPass(larger, [0, Number.NaN, 1])).toThrow(RangeError);
  });

  it('exposes the real full-batch gradients and the actual one-epoch update without mutation', () => {
    const samples = buildDataset('two-cluster', 2, 1);
    for (const activation of ['sigmoid', 'tanh'] as const) {
      const network = createNetwork(2, 3, 1, activation, 5);
      const before = cloneArtificialNetwork(network);
      const learningRate = 0.4;
      const step = inspectTrainingStep(network, samples, learningRate);
      const expectedGradients = computeGradients(network, samples);
      const expectedOutcome = trainNetwork(network, samples, learningRate, 1);

      expect(step.lossBefore).toBeCloseTo(computeLoss(network, samples), 12);
      expect(step.lossBefore).toBeCloseTo(expectedOutcome.initialLoss, 12);
      expect(step.lossAfter).toBeCloseTo(expectedOutcome.finalLoss, 12);
      expectLayerClose(step.nextNetwork, expectedOutcome.network);
      expect(network).toEqual(before);

      step.nextNetwork.hidden.weights.forEach((row, j) => {
        row.forEach((after, i) => {
          const beforeWeight = network.hidden.weights[j]?.[i] as number;
          const gradient = step.gradients.hidden.weights[j]?.[i] as number;
          const update = step.weightUpdates.hidden.weights[j]?.[i] as number;
          expect(gradient).toBeCloseTo(expectedGradients.hidden.weights[j]?.[i] as number, 12);
          expect(update).toBeCloseTo(-learningRate * gradient, 12);
          expect(after).toBeCloseTo(beforeWeight + update, 12);
          expect(update).toBeCloseTo(after - beforeWeight, 12);
        });
        const beforeBias = network.hidden.biases[j] as number;
        const gradient = step.gradients.hidden.biases[j] as number;
        const update = step.weightUpdates.hidden.biases[j] as number;
        expect(gradient).toBeCloseTo(expectedGradients.hidden.biases[j] as number, 12);
        expect(update).toBeCloseTo(-learningRate * gradient, 12);
        expect(step.nextNetwork.hidden.biases[j] as number).toBeCloseTo(beforeBias + update, 12);
      });

      step.nextNetwork.output.weights.forEach((row, j) => {
        row.forEach((after, i) => {
          const beforeWeight = network.output.weights[j]?.[i] as number;
          const gradient = step.gradients.output.weights[j]?.[i] as number;
          const update = step.weightUpdates.output.weights[j]?.[i] as number;
          expect(gradient).toBeCloseTo(expectedGradients.output.weights[j]?.[i] as number, 12);
          expect(update).toBeCloseTo(-learningRate * gradient, 12);
          expect(after).toBeCloseTo(beforeWeight + update, 12);
        });
        const beforeBias = network.output.biases[j] as number;
        const gradient = step.gradients.output.biases[j] as number;
        const update = step.weightUpdates.output.biases[j] as number;
        expect(gradient).toBeCloseTo(expectedGradients.output.biases[j] as number, 12);
        expect(update).toBeCloseTo(-learningRate * gradient, 12);
        expect(step.nextNetwork.output.biases[j] as number).toBeCloseTo(beforeBias + update, 12);
      });
    }

    const network = createNetwork(2, 2, 1, 'tanh', 1);
    expect(() => inspectTrainingStep(network, [], 0.1)).toThrow(RangeError);
    expect(() => inspectTrainingStep(network, [buildDataset('xor', 2, 1)[0]!], 0)).toThrow(RangeError);
    expect(() => inspectTrainingStep(network, [buildDataset('xor', 2, 1)[0]!], Number.NaN)).toThrow(RangeError);
  });

  it('replays a training segment whose final network and loss history match the existing model run', () => {
    const params: ArtificialNetworkParameters = {
      ...DEFAULT_ARTIFICIAL_PARAMETERS,
      learningRate: 0.5,
      epochs: 50,
      initSeed: 7,
    };
    const result = runArtificialSimulation(params, artificialSettingsFor(params));
    const initial = createNetwork(2, 4, 1, 'tanh', 7);
    const samples = buildDataset('xor', 2, 1);
    const run = inspectTrainingRun(initial, samples, params.learningRate, params.epochs, 6);

    expect(run.initialLoss).toBeCloseTo(result.data.initialLoss, 12);
    expect(run.finalLoss).toBeCloseTo(result.data.finalLoss, 12);
    expect(run.lossHistory).toHaveLength(params.epochs);
    run.lossHistory.forEach((value, index) => {
      expect(value).toBeCloseTo(result.data.lossHistory[index] as number, 12);
    });
    expectLayerClose(run.finalNetwork, result.data.network);

    expect(run.snapshots[0]?.epoch).toBe(0);
    expect(run.snapshots[0]?.loss).toBeCloseTo(run.initialLoss, 12);
    expectLayerClose(run.snapshots[0]!.network, initial);
    expect(run.snapshots[run.snapshots.length - 1]?.epoch).toBe(params.epochs);
    expect(run.snapshots[run.snapshots.length - 1]?.loss).toBeCloseTo(run.finalLoss, 12);
    expectLayerClose(run.snapshots[run.snapshots.length - 1]!.network, run.finalNetwork);
    expect(run.snapshots.map((snapshot) => snapshot.epoch)).toEqual(
      [...run.snapshots.map((snapshot) => snapshot.epoch)].sort((a, b) => a - b),
    );
    expect(run.snapshots.length).toBeGreaterThanOrEqual(3);
    expect(run.snapshots.length).toBeLessThanOrEqual(6);
    for (const snapshot of run.snapshots) {
      if (snapshot.epoch === 0 || snapshot.epoch === params.epochs) continue;
      const prefix = trainNetwork(initial, samples, params.learningRate, snapshot.epoch);
      expect(snapshot.loss).toBeCloseTo(prefix.finalLoss, 12);
      expectLayerClose(snapshot.network, prefix.network);
    }

    const zero = inspectTrainingRun(initial, samples, params.learningRate, 0, 4);
    expect(zero.lossHistory).toEqual([]);
    expect(zero.finalLoss).toBeCloseTo(zero.initialLoss, 12);
    expectLayerClose(zero.finalNetwork, initial);
    expect(zero.snapshots).toHaveLength(1);
    expect(zero.snapshots[0]?.epoch).toBe(0);

    expect(() => inspectTrainingRun(initial, samples, params.learningRate, -1)).toThrow(RangeError);
    expect(() => inspectTrainingRun(initial, samples, params.learningRate, 1.5)).toThrow(RangeError);
    expect(() => inspectTrainingRun(initial, samples, 0, 2)).toThrow(RangeError);
    expect(() => inspectTrainingRun(initial, [], params.learningRate, 2)).toThrow(RangeError);
  });
});
