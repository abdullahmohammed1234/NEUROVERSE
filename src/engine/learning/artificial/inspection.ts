import {
  computeGradients,
  computeLoss,
  forwardNetwork,
  trainNetwork,
  type ArtificialNetwork,
  type DatasetSample,
  type NetworkGradients,
  type TrainingOutcome,
} from './network';

/**
 * Read-only inspection helpers for the M7 neural-network playground.
 *
 * These helpers do not implement or alter a model. They expose the existing
 * forward pass, full-batch gradients, and one-epoch gradient-descent update
 * from `network.ts` in a structured form for visual inspection. Every
 * numerical value is computed by the existing engine functions.
 */

export interface WeightedInputTerm {
  /** Index of the source unit in the previous layer. */
  readonly sourceIndex: number;
  /** Connection weight w[j][i]. */
  readonly weight: number;
  /** Source input x[i] (input value or hidden activation). */
  readonly input: number;
  /** Product w[j][i] · x[i] before adding the bias. */
  readonly contribution: number;
}

export interface UnitInspection {
  /** Zero-based unit index within its layer. */
  readonly index: number;
  readonly bias: number;
  readonly weightedInputs: readonly WeightedInputTerm[];
  /** Weighted sum plus bias, z = Σ w·x + b. */
  readonly preActivation: number;
  /** Activation a = f(z). */
  readonly activation: number;
}

export interface ForwardInspection {
  readonly input: readonly number[];
  readonly hiddenUnits: readonly UnitInspection[];
  readonly outputUnits: readonly UnitInspection[];
  readonly hiddenPre: readonly number[];
  readonly hiddenActivation: readonly number[];
  readonly outputPre: readonly number[];
  readonly outputActivation: readonly number[];
}

/** Full-batch gradient and the resulting one-epoch gradient-descent update. */
export interface TrainingStepInspection {
  readonly gradients: NetworkGradients;
  /** Actual change applied to each parameter: next − current = −η · gradient. */
  readonly weightUpdates: NetworkGradients;
  readonly lossBefore: number;
  readonly lossAfter: number;
  readonly nextNetwork: ArtificialNetwork;
}

/** Exact weights after a number of full-batch epochs from a starting network. */
export interface WeightSnapshot {
  readonly epoch: number;
  readonly loss: number;
  readonly network: ArtificialNetwork;
}

export interface TrainingRunInspection {
  readonly initialLoss: number;
  readonly finalLoss: number;
  readonly lossHistory: readonly number[];
  readonly finalNetwork: ArtificialNetwork;
  readonly snapshots: readonly WeightSnapshot[];
}

/** Deep copy a network so stored snapshots cannot be changed by later edits. */
export function cloneArtificialNetwork(network: ArtificialNetwork): ArtificialNetwork {
  return {
    inputDim: network.inputDim,
    hiddenDim: network.hiddenDim,
    outputDim: network.outputDim,
    activation: network.activation,
    hidden: {
      weights: network.hidden.weights.map((row) => [...row]),
      biases: [...network.hidden.biases],
    },
    output: {
      weights: network.output.weights.map((row) => [...row]),
      biases: [...network.output.biases],
    },
  };
}

function validateInput(network: ArtificialNetwork, input: readonly number[]): void {
  if (input.length !== network.inputDim) {
    throw new RangeError(
      `Input vector must contain exactly ${network.inputDim} value${network.inputDim === 1 ? '' : 's'}.`,
    );
  }
  if (input.some((value) => !Number.isFinite(value))) {
    throw new RangeError('Every input value must be a finite number.');
  }
}

/**
 * Inspect one real forward pass. Per-unit weighted terms are derived from the
 * current network arrays and the source values; pre-activations and
 * activations are taken directly from `forwardNetwork`.
 */
export function inspectForwardPass(
  network: ArtificialNetwork,
  input: readonly number[],
): ForwardInspection {
  validateInput(network, input);
  const pass = forwardNetwork(network, input);
  const inputSnapshot = [...input];

  const hiddenUnits: UnitInspection[] = network.hidden.weights.map((row, unitIndex) => {
    const weightedInputs: WeightedInputTerm[] = row.map((weight, sourceIndex) => {
      const source = inputSnapshot[sourceIndex] as number;
      return {
        sourceIndex,
        weight,
        input: source,
        contribution: weight * source,
      };
    });
    return {
      index: unitIndex,
      bias: network.hidden.biases[unitIndex] as number,
      weightedInputs,
      preActivation: pass.hiddenPre[unitIndex] as number,
      activation: pass.hiddenActivation[unitIndex] as number,
    };
  });

  const outputUnits: UnitInspection[] = network.output.weights.map((row, unitIndex) => {
    const weightedInputs: WeightedInputTerm[] = row.map((weight, sourceIndex) => {
      const source = pass.hiddenActivation[sourceIndex] as number;
      return {
        sourceIndex,
        weight,
        input: source,
        contribution: weight * source,
      };
    });
    return {
      index: unitIndex,
      bias: network.output.biases[unitIndex] as number,
      weightedInputs,
      preActivation: pass.outputPre[unitIndex] as number,
      activation: pass.outputActivation[unitIndex] as number,
    };
  });

  return {
    input: inputSnapshot,
    hiddenUnits,
    outputUnits,
    hiddenPre: [...pass.hiddenPre],
    hiddenActivation: [...pass.hiddenActivation],
    outputPre: [...pass.outputPre],
    outputActivation: [...pass.outputActivation],
  };
}

function layerDelta(
  next: { readonly weights: readonly (readonly number[])[]; readonly biases: readonly number[] },
  current: { readonly weights: readonly (readonly number[])[]; readonly biases: readonly number[] },
): { readonly weights: number[][]; readonly biases: number[] } {
  return {
    weights: next.weights.map((row, j) =>
      row.map((value, i) => value - ((current.weights[j] as readonly number[])[i] as number)),
    ),
    biases: next.biases.map((value, j) => value - (current.biases[j] as number)),
  };
}

/**
 * Run exactly one full-batch gradient-descent epoch through the existing
 * training function, and expose its gradients and the actual parameter change.
 */
export function inspectTrainingStep(
  network: ArtificialNetwork,
  samples: readonly DatasetSample[],
  learningRate: number,
): TrainingStepInspection {
  if (samples.length === 0) {
    throw new RangeError('At least one training sample is required.');
  }
  if (!Number.isFinite(learningRate) || learningRate <= 0) {
    throw new RangeError('Learning rate must be a finite number greater than zero.');
  }
  const gradients = computeGradients(network, samples);
  const outcome: TrainingOutcome = trainNetwork(network, samples, learningRate, 1);
  const nextNetwork = cloneArtificialNetwork(outcome.network);
  const weightUpdates: NetworkGradients = {
    hidden: layerDelta(nextNetwork.hidden, network.hidden),
    output: layerDelta(nextNetwork.output, network.output),
  };
  return {
    gradients: {
      hidden: {
        weights: gradients.hidden.weights.map((row) => [...row]),
        biases: [...gradients.hidden.biases],
      },
      output: {
        weights: gradients.output.weights.map((row) => [...row]),
        biases: [...gradients.output.biases],
      },
    },
    weightUpdates,
    lossBefore: outcome.initialLoss,
    lossAfter: outcome.finalLoss,
    nextNetwork,
  };
}

/**
 * Run a full-batch training segment and return the exact loss history, final
 * network, and a small set of exact weight snapshots taken from prefixes of
 * the same run. A zero-epoch segment returns the unchanged starting network.
 */
export function inspectTrainingRun(
  network: ArtificialNetwork,
  samples: readonly DatasetSample[],
  learningRate: number,
  epochs: number,
  snapshotCount = 6,
): TrainingRunInspection {
  if (samples.length === 0) {
    throw new RangeError('At least one training sample is required.');
  }
  if (!Number.isInteger(epochs) || epochs < 0) {
    throw new RangeError('Epoch count must be a non-negative integer.');
  }
  if (!Number.isFinite(learningRate) || learningRate <= 0) {
    throw new RangeError('Learning rate must be a finite number greater than zero.');
  }

  const initialLoss = computeLoss(network, samples);
  if (epochs === 0) {
    const snapshot: WeightSnapshot = { epoch: 0, loss: initialLoss, network: cloneArtificialNetwork(network) };
    return {
      initialLoss,
      finalLoss: initialLoss,
      lossHistory: [],
      finalNetwork: cloneArtificialNetwork(network),
      snapshots: snapshotCount > 0 ? [snapshot] : [],
    };
  }

  const outcome = trainNetwork(network, samples, learningRate, epochs);
  const finalNetwork = cloneArtificialNetwork(outcome.network);

  const wanted = Math.max(2, Math.trunc(snapshotCount));
  const targetEpochs = new Set<number>([0, epochs]);
  const interior = Math.max(0, wanted - 2);
  for (let step = 1; step <= interior; step += 1) {
    targetEpochs.add(Math.round((step * epochs) / (interior + 1)));
  }
  const ordered = [...targetEpochs].filter((value) => value >= 0 && value <= epochs).sort((a, b) => a - b);

  const snapshots: WeightSnapshot[] = ordered.map((target) => {
    if (target === 0) {
      return { epoch: 0, loss: initialLoss, network: cloneArtificialNetwork(network) };
    }
    if (target === epochs) {
      return { epoch: epochs, loss: outcome.finalLoss, network: cloneArtificialNetwork(finalNetwork) };
    }
    const prefix = trainNetwork(network, samples, learningRate, target);
    return {
      epoch: target,
      loss: prefix.finalLoss,
      network: cloneArtificialNetwork(prefix.network),
    };
  });

  return {
    initialLoss,
    finalLoss: outcome.finalLoss,
    lossHistory: [...outcome.lossHistory],
    finalNetwork,
    snapshots,
  };
}
