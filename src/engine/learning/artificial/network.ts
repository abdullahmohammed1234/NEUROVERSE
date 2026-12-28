import { mulberry32 } from '../../../utils/random';
import type { ArtificialActivation, ArtificialDataset } from './parameters';

/**
 * Pure feedforward-network mathematics: activations, deterministic Xavier
 * initialisation, forward pass, mean-squared-error loss, backpropagation
 * gradients, and full-batch gradient descent. No React, DOM, or state.
 */

export interface ArtificialLayer {
  /** weights[j][i]: weight from input i to unit j. */
  readonly weights: readonly (readonly number[])[];
  /** biases[j]: bias of unit j. */
  readonly biases: readonly number[];
}

export interface ArtificialNetwork {
  readonly inputDim: number;
  readonly hiddenDim: number;
  readonly outputDim: number;
  readonly activation: ArtificialActivation;
  readonly hidden: ArtificialLayer;
  readonly output: ArtificialLayer;
}

export interface ForwardPass {
  readonly hiddenPre: readonly number[];
  readonly hiddenActivation: readonly number[];
  readonly outputPre: readonly number[];
  readonly outputActivation: readonly number[];
}

export interface DatasetSample {
  readonly input: readonly number[];
  readonly target: readonly number[];
  readonly label: string;
}

export interface NetworkGradients {
  readonly hidden: ArtificialLayer;
  readonly output: ArtificialLayer;
}

export interface TrainingOutcome {
  readonly network: ArtificialNetwork;
  readonly initialLoss: number;
  readonly finalLoss: number;
  readonly lossHistory: readonly number[];
}

export const ARTIFICIAL_BOUNDARY_RESOLUTION = 33;

/** Logistic sigmoid σ(z). */
export function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

export function activate(name: ArtificialActivation, z: number): number {
  return name === 'sigmoid' ? sigmoid(z) : Math.tanh(z);
}

/** Derivative f′(z) of the selected activation. */
export function activationDerivative(name: ArtificialActivation, z: number): number {
  if (name === 'sigmoid') {
    const a = sigmoid(z);
    return a * (1 - a);
  }
  const a = Math.tanh(z);
  return 1 - a * a;
}

function makeLayer(fanIn: number, fanOut: number, limit: number, random: () => number): ArtificialLayer {
  const weights: number[][] = [];
  for (let j = 0; j < fanOut; j += 1) {
    const row: number[] = [];
    for (let i = 0; i < fanIn; i += 1) {
      row.push((random() * 2 - 1) * limit);
    }
    weights.push(row);
  }
  return { weights, biases: new Array<number>(fanOut).fill(0) };
}

/**
 * Deterministic Xavier-uniform initialisation. The mulberry32(seed) stream is
 * consumed in the fixed order: hidden weights (row-major), output weights
 * (row-major). All biases start at zero. Limit L = sqrt(6 / (fanIn + fanOut)).
 */
export function createNetwork(
  inputDim: number,
  hiddenDim: number,
  outputDim: number,
  activation: ArtificialActivation,
  seed: number,
): ArtificialNetwork {
  const random = mulberry32(seed);
  const hiddenLimit = Math.sqrt(6 / (inputDim + hiddenDim));
  const outputLimit = Math.sqrt(6 / (hiddenDim + outputDim));
  const hidden = makeLayer(inputDim, hiddenDim, hiddenLimit, random);
  const output = makeLayer(hiddenDim, outputDim, outputLimit, random);
  return { inputDim, hiddenDim, outputDim, activation, hidden, output };
}

function layerForward(
  layer: ArtificialLayer,
  activation: ArtificialActivation,
  input: readonly number[],
): { pre: number[]; activation: number[] } {
  const pre: number[] = [];
  const active: number[] = [];
  for (let j = 0; j < layer.weights.length; j += 1) {
    const row = layer.weights[j] as readonly number[];
    let sum = layer.biases[j] as number;
    for (let i = 0; i < row.length; i += 1) {
      sum += (row[i] as number) * (input[i] as number);
    }
    pre.push(sum);
    active.push(activate(activation, sum));
  }
  return { pre, activation: active };
}

/** Forward pass through hidden and output layers. */
export function forwardNetwork(network: ArtificialNetwork, input: readonly number[]): ForwardPass {
  const hidden = layerForward(network.hidden, network.activation, input);
  const output = layerForward(network.output, network.activation, hidden.activation);
  return {
    hiddenPre: hidden.pre,
    hiddenActivation: hidden.activation,
    outputPre: output.pre,
    outputActivation: output.activation,
  };
}

/** Per-sample squared error E = Σ_j (a_j − y_j)². */
export function sampleSquaredError(output: readonly number[], target: readonly number[]): number {
  let sum = 0;
  for (let j = 0; j < target.length; j += 1) {
    const diff = (output[j] as number) - (target[j] as number);
    sum += diff * diff;
  }
  return sum;
}

/** Mean squared-error loss L = (1/(2N)) Σ_n Σ_j (a_j − y_j)². */
export function computeLoss(network: ArtificialNetwork, samples: readonly DatasetSample[]): number {
  let total = 0;
  for (const sample of samples) {
    const pass = forwardNetwork(network, sample.input);
    total += sampleSquaredError(pass.outputActivation, sample.target);
  }
  return total / (2 * Math.max(1, samples.length));
}

/**
 * Full-batch gradients of the mean squared-error loss:
 *   output δ_j = (a_j − y_j) f′(z_j),        ∂L/∂w_ji = (1/N) Σ_n δ_j a_i^hidden
 *   hidden δ_i = f′(z_i) Σ_j w_ji δ_j,       ∂L/∂w_ik = (1/N) Σ_n δ_i x_k
 * Biases use the same δ with input 1.
 */
export function computeGradients(
  network: ArtificialNetwork,
  samples: readonly DatasetSample[],
): NetworkGradients {
  const n = samples.length;
  const hiddenWeightGrad = network.hidden.weights.map((row) => new Array<number>(row.length).fill(0));
  const hiddenBiasGrad = new Array<number>(network.hiddenDim).fill(0);
  const outputWeightGrad = network.output.weights.map((row) => new Array<number>(row.length).fill(0));
  const outputBiasGrad = new Array<number>(network.outputDim).fill(0);

  for (const sample of samples) {
    const pass = forwardNetwork(network, sample.input);

    // Output-layer deltas.
    const outputDelta: number[] = [];
    for (let j = 0; j < network.outputDim; j += 1) {
      const a = pass.outputActivation[j] as number;
      const y = sample.target[j] as number;
      outputDelta.push((a - y) * activationDerivative(network.activation, pass.outputPre[j] as number));
    }

    // Output-layer gradients.
    for (let j = 0; j < network.outputDim; j += 1) {
      const delta = outputDelta[j] as number;
      const gradRow = outputWeightGrad[j] as number[];
      for (let i = 0; i < network.hiddenDim; i += 1) {
        gradRow[i] = (gradRow[i] as number) + delta * (pass.hiddenActivation[i] as number);
      }
      outputBiasGrad[j] = (outputBiasGrad[j] as number) + delta;
    }

    // Hidden-layer deltas: f′(z_i) Σ_j w_ji δ_j.
    const hiddenDelta: number[] = [];
    for (let i = 0; i < network.hiddenDim; i += 1) {
      let sum = 0;
      for (let j = 0; j < network.outputDim; j += 1) {
        const row = network.output.weights[j] as readonly number[];
        sum += (row[i] as number) * (outputDelta[j] as number);
      }
      hiddenDelta.push(
        activationDerivative(network.activation, pass.hiddenPre[i] as number) * sum,
      );
    }

    // Hidden-layer gradients.
    for (let i = 0; i < network.hiddenDim; i += 1) {
      const delta = hiddenDelta[i] as number;
      const gradRow = hiddenWeightGrad[i] as number[];
      for (let k = 0; k < network.inputDim; k += 1) {
        gradRow[k] = (gradRow[k] as number) + delta * (sample.input[k] as number);
      }
      hiddenBiasGrad[i] = (hiddenBiasGrad[i] as number) + delta;
    }
  }

  const scale = 1 / Math.max(1, n);
  return {
    hidden: {
      weights: hiddenWeightGrad.map((row) => row.map((value) => value * scale)),
      biases: hiddenBiasGrad.map((value) => value * scale),
    },
    output: {
      weights: outputWeightGrad.map((row) => row.map((value) => value * scale)),
      biases: outputBiasGrad.map((value) => value * scale),
    },
  };
}

function applyGradients(
  layer: ArtificialLayer,
  gradients: ArtificialLayer,
  learningRate: number,
): ArtificialLayer {
  return {
    weights: layer.weights.map((row, j) =>
      row.map((value, i) => value - learningRate * ((gradients.weights[j] as readonly number[])[i] as number)),
    ),
    biases: layer.biases.map((value, j) => value - learningRate * (gradients.biases[j] as number)),
  };
}

/**
 * Full-batch gradient descent. Returns a new network; the input is not
 * mutated. `lossHistory[k]` is the loss after epoch k + 1 (after the update).
 */
export function trainNetwork(
  network: ArtificialNetwork,
  samples: readonly DatasetSample[],
  learningRate: number,
  epochs: number,
): TrainingOutcome {
  const initialLoss = computeLoss(network, samples);
  let current = network;
  const lossHistory: number[] = [];
  for (let epoch = 0; epoch < epochs; epoch += 1) {
    const gradients = computeGradients(current, samples);
    current = {
      ...current,
      hidden: applyGradients(current.hidden, gradients.hidden, learningRate),
      output: applyGradients(current.output, gradients.output, learningRate),
    };
    const loss = computeLoss(current, samples);
    if (!Number.isFinite(loss)) {
      throw new RangeError('Training diverged to a non-finite loss. Reduce the learning rate.');
    }
    lossHistory.push(loss);
  }
  return {
    network: current,
    initialLoss,
    finalLoss: lossHistory[lossHistory.length - 1] as number,
    lossHistory,
  };
}

/**
 * Deterministic teaching sets. `xor` is defined only for 2 inputs and 1 output.
 * `two-cluster` places two samples of each class along the diagonal (0.15 and
 * 0.35 for class 0; 0.65 and 0.85 for class 1 in every input dimension).
 */
export function buildDataset(
  dataset: ArtificialDataset,
  inputDim: number,
  outputDim: number,
): DatasetSample[] {
  if (dataset === 'xor') {
    if (inputDim !== 2 || outputDim !== 1) {
      throw new RangeError('The XOR dataset requires 2 inputs and 1 output.');
    }
    return [
      { input: [0, 0], target: [0], label: '0, 0' },
      { input: [0, 1], target: [1], label: '0, 1' },
      { input: [1, 0], target: [1], label: '1, 0' },
      { input: [1, 1], target: [0], label: '1, 1' },
    ];
  }
  const makeTarget = (classIndex: number): number[] => {
    const target = new Array<number>(outputDim).fill(0);
    if (outputDim === 1) {
      target[0] = classIndex;
    } else {
      target[classIndex % outputDim] = 1;
    }
    return target;
  };
  const makeInput = (value: number): number[] => new Array<number>(inputDim).fill(value);
  const samples: DatasetSample[] = [];
  for (let classIndex = 0; classIndex < 2; classIndex += 1) {
    for (const offset of [0.15, 0.35]) {
      const value = classIndex === 0 ? offset : 1 - offset;
      samples.push({
        input: makeInput(value),
        target: makeTarget(classIndex),
        label: `Class ${classIndex + 1} · x = ${value}`,
      });
    }
  }
  return samples;
}

/** Predicted class index: threshold 0.5 for one output, argmax otherwise. */
export function predictClass(output: readonly number[]): number {
  if (output.length === 1) return (output[0] as number) >= 0.5 ? 1 : 0;
  let best = 0;
  for (let j = 1; j < output.length; j += 1) {
    if ((output[j] as number) > (output[best] as number)) best = j;
  }
  return best;
}

/** Target class index: threshold 0.5 for one target, argmax otherwise. */
export function targetClass(target: readonly number[]): number {
  return predictClass(target);
}

/**
 * Decision-boundary grid for 2-input networks over [min, max]² with
 * `resolution` × `resolution` cells. `values[iy * resolution + ix]` is the
 * activation of output unit 1 at x = min + ix·step, y = min + iy·step.
 */
export function evaluateDecisionBoundary(
  network: ArtificialNetwork,
  min = -0.25,
  max = 1.25,
  resolution = ARTIFICIAL_BOUNDARY_RESOLUTION,
): { readonly resolution: number; readonly min: number; readonly max: number; readonly values: number[] } {
  if (network.inputDim !== 2) {
    throw new RangeError('A decision-boundary grid needs a 2-input network.');
  }
  const step = (max - min) / (resolution - 1);
  const values: number[] = [];
  for (let iy = 0; iy < resolution; iy += 1) {
    const y = min + iy * step;
    for (let ix = 0; ix < resolution; ix += 1) {
      const x = min + ix * step;
      const pass = forwardNetwork(network, [x, y]);
      values.push(pass.outputActivation[0] as number);
    }
  }
  return { resolution, min, max, values };
}
