import type {
  SimulationParameterSpec,
  SimulationParameters,
  SimulationSettings,
} from '../../core/simulation';
import {
  mergeValidationResults,
  validationIssue,
  validationResult,
  type ValidationIssue,
  type ValidationResult,
} from '../../core/validation';

/**
 * NEUROSYNTH Model A — small artificial feedforward network.
 *
 * Architecture: input layer (inputDim) → one hidden layer (hiddenDim, activation f)
 * → output layer (outputDim, same activation f). Every neuron computes
 *     z_j = Σ_i w_ji x_i + b_j,   a_j = f(z_j).
 *
 * Training: full-batch gradient descent on the mean squared error
 *     L = (1 / (2N)) Σ_n Σ_j (a_j^(n) − y_j^(n))².
 * With δ_j = (a_j − y_j) f′(z_j) at the output and
 * δ_i = f′(z_i) Σ_j w_ji δ_j at the hidden layer, the gradients are
 *     ∂L/∂w_ji = (1/N) Σ_n δ_j^(n) a_i^(n),   ∂L/∂b_j = (1/N) Σ_n δ_j^(n),
 * and each epoch applies w ← w − η ∂L/∂w once after all samples.
 *
 * Activation: logistic sigmoid σ(z) = 1 / (1 + e^(−z)) or tanh(z).
 * Both hidden and output layers use the selected activation.
 *
 * Initialisation: deterministic Xavier-uniform weights drawn from mulberry32
 * (seed = initSeed) in the fixed order hidden weights, hidden biases (zero),
 * output weights, output biases (zero). Weights lie in [−L, +L] with
 * L = sqrt(6 / (fanIn + fanOut)); biases start at 0.
 *
 * Datasets (four samples each, no sampling noise):
 * - xor: inputs {0,1}², target 0/1 (requires inputDim = 2, outputDim = 1).
 * - two-cluster: two samples per class near (0.15, …, 0.15) / (0.35, …, 0.35)
 *   and (0.65, …, 0.65) / (0.85, …, 0.85); for outputDim = 1 the target is
 *   0 or 1; for outputDim > 1 the target is one-hot at class mod outputDim.
 *
 * Units: activations, targets, and loss are dimensionless; the "time" axis is
 * training epochs, recorded as settings { dt: 1, duration: epochs, unit: 'steps' }.
 */

export const ARTIFICIAL_MODEL_ID = 'neurosynth-artificial-network';
export const ARTIFICIAL_MODEL_VERSION = '1.0.0';
export const ARTIFICIAL_MODEL_NAME = 'Artificial feedforward network with backpropagation';
export const ARTIFICIAL_EXPERIMENT_ID = 'neurosynth-n01-artificial-network';

export const ARTIFICIAL_ACTIVATIONS = ['sigmoid', 'tanh'] as const;
export const ARTIFICIAL_DATASETS = ['xor', 'two-cluster'] as const;
export const ARTIFICIAL_MIN_INPUT_DIM = 1;
export const ARTIFICIAL_MAX_INPUT_DIM = 4;
export const ARTIFICIAL_MIN_HIDDEN_DIM = 1;
export const ARTIFICIAL_MAX_HIDDEN_DIM = 8;
export const ARTIFICIAL_MIN_OUTPUT_DIM = 1;
export const ARTIFICIAL_MAX_OUTPUT_DIM = 4;
export const ARTIFICIAL_MIN_LEARNING_RATE = 0.001;
export const ARTIFICIAL_MAX_LEARNING_RATE = 1;
export const ARTIFICIAL_MIN_EPOCHS = 1;
export const ARTIFICIAL_MAX_EPOCHS = 2000;
export const ARTIFICIAL_MAX_SEED = 4294967295;

export type ArtificialActivation = (typeof ARTIFICIAL_ACTIVATIONS)[number];
export type ArtificialDataset = (typeof ARTIFICIAL_DATASETS)[number];

export interface ArtificialNetworkParameters extends SimulationParameters {
  /** Number of input units, 1..4. */
  inputDim: number;
  /** Number of hidden-layer units, 1..8. */
  hiddenDim: number;
  /** Number of output units, 1..4. */
  outputDim: number;
  /** Activation used by the hidden and output layers. */
  activation: ArtificialActivation;
  /** Deterministic teaching set. */
  dataset: ArtificialDataset;
  /** Gradient-descent learning rate η, 0.001..1. */
  learningRate: number;
  /** Number of full-batch training epochs, 1..2000. */
  epochs: number;
  /** Seed for deterministic Xavier-uniform initialisation. */
  initSeed: number;
}

export type ArtificialNetworkParameterKey = keyof ArtificialNetworkParameters & string;

export const DEFAULT_ARTIFICIAL_PARAMETERS: ArtificialNetworkParameters = {
  inputDim: 2,
  hiddenDim: 4,
  outputDim: 1,
  activation: 'tanh',
  dataset: 'xor',
  learningRate: 0.5,
  epochs: 800,
  initSeed: 7,
};

export const ARTIFICIAL_PARAMETER_SPECS: readonly SimulationParameterSpec<ArtificialNetworkParameterKey>[] = [
  {
    key: 'inputDim',
    label: 'Input units',
    description: 'Number of input features (1–4).',
    defaultValue: DEFAULT_ARTIFICIAL_PARAMETERS.inputDim,
    min: ARTIFICIAL_MIN_INPUT_DIM,
    max: ARTIFICIAL_MAX_INPUT_DIM,
    step: 1,
  },
  {
    key: 'hiddenDim',
    label: 'Hidden units',
    description: 'Number of units in the single hidden layer (1–8).',
    defaultValue: DEFAULT_ARTIFICIAL_PARAMETERS.hiddenDim,
    min: ARTIFICIAL_MIN_HIDDEN_DIM,
    max: ARTIFICIAL_MAX_HIDDEN_DIM,
    step: 1,
  },
  {
    key: 'outputDim',
    label: 'Output units',
    description: 'Number of output units (1–4).',
    defaultValue: DEFAULT_ARTIFICIAL_PARAMETERS.outputDim,
    min: ARTIFICIAL_MIN_OUTPUT_DIM,
    max: ARTIFICIAL_MAX_OUTPUT_DIM,
    step: 1,
  },
  {
    key: 'activation',
    label: 'Activation',
    description: 'Sigmoid or tanh, applied to hidden and output units.',
    defaultValue: DEFAULT_ARTIFICIAL_PARAMETERS.activation,
    options: ARTIFICIAL_ACTIVATIONS,
  },
  {
    key: 'dataset',
    label: 'Dataset',
    description: 'XOR (requires 2 inputs, 1 output) or two-cluster (any dimensions).',
    defaultValue: DEFAULT_ARTIFICIAL_PARAMETERS.dataset,
    options: ARTIFICIAL_DATASETS,
  },
  {
    key: 'learningRate',
    label: 'Learning rate',
    description: 'Full-batch gradient-descent step size η.',
    defaultValue: DEFAULT_ARTIFICIAL_PARAMETERS.learningRate,
    min: ARTIFICIAL_MIN_LEARNING_RATE,
    max: ARTIFICIAL_MAX_LEARNING_RATE,
    step: 0.01,
  },
  {
    key: 'epochs',
    label: 'Epochs',
    description: 'Number of full-batch training passes (one weight update per epoch).',
    defaultValue: DEFAULT_ARTIFICIAL_PARAMETERS.epochs,
    min: ARTIFICIAL_MIN_EPOCHS,
    max: ARTIFICIAL_MAX_EPOCHS,
    step: 10,
  },
  {
    key: 'initSeed',
    label: 'Initialisation seed',
    description: 'Seed for deterministic Xavier-uniform weight initialisation.',
    defaultValue: DEFAULT_ARTIFICIAL_PARAMETERS.initSeed,
    min: 0,
    max: ARTIFICIAL_MAX_SEED,
    step: 1,
  },
];

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/** Settings that describe the epoch axis of a run. */
export function artificialSettingsFor(params: ArtificialNetworkParameters): SimulationSettings {
  return { dt: 1, duration: params.epochs, unit: 'steps' };
}

/** Validate network dimensions, activation, dataset, learning rate, epochs, and seed. */
export function validateArtificialParameters(params: ArtificialNetworkParameters): ValidationResult {
  const issues: ValidationIssue[] = [];

  if (!isIntegerInRange(params.inputDim, ARTIFICIAL_MIN_INPUT_DIM, ARTIFICIAL_MAX_INPUT_DIM)) {
    issues.push(validationIssue('inputDim', 'Input dimension must be an integer from 1 to 4.'));
  }
  if (!isIntegerInRange(params.hiddenDim, ARTIFICIAL_MIN_HIDDEN_DIM, ARTIFICIAL_MAX_HIDDEN_DIM)) {
    issues.push(validationIssue('hiddenDim', 'Hidden dimension must be an integer from 1 to 8.'));
  }
  if (!isIntegerInRange(params.outputDim, ARTIFICIAL_MIN_OUTPUT_DIM, ARTIFICIAL_MAX_OUTPUT_DIM)) {
    issues.push(validationIssue('outputDim', 'Output dimension must be an integer from 1 to 4.'));
  }
  if (!ARTIFICIAL_ACTIVATIONS.includes(params.activation)) {
    issues.push(validationIssue('activation', 'Activation must be sigmoid or tanh.'));
  }
  if (!ARTIFICIAL_DATASETS.includes(params.dataset)) {
    issues.push(validationIssue('dataset', 'Dataset must be xor or two-cluster.'));
  }
  if (
    params.dataset === 'xor' &&
    params.inputDim === 2 &&
    params.outputDim !== 1
  ) {
    issues.push(
      validationIssue('outputDim', 'The XOR dataset needs exactly 1 output unit. Select two-cluster or use 1 output.'),
    );
  } else if (params.dataset === 'xor' && (params.inputDim !== 2 || params.outputDim !== 1)) {
    issues.push(
      validationIssue('dataset', 'The XOR dataset needs 2 inputs and 1 output. Use two-cluster for other dimensions.'),
    );
  }
  if (!isFiniteNumber(params.learningRate)) {
    issues.push(validationIssue('learningRate', 'Learning rate must be a finite number.'));
  } else if (
    params.learningRate < ARTIFICIAL_MIN_LEARNING_RATE ||
    params.learningRate > ARTIFICIAL_MAX_LEARNING_RATE
  ) {
    issues.push(
      validationIssue('learningRate', 'Learning rate must lie between 0.001 and 1 so training stays stable.'),
    );
  }
  if (!isIntegerInRange(params.epochs, ARTIFICIAL_MIN_EPOCHS, ARTIFICIAL_MAX_EPOCHS)) {
    issues.push(validationIssue('epochs', 'Epochs must be an integer from 1 to 2000.'));
  }
  if (!isIntegerInRange(params.initSeed, 0, ARTIFICIAL_MAX_SEED)) {
    issues.push(validationIssue('initSeed', 'Initialisation seed must be an integer from 0 to 4294967295.'));
  }

  return validationResult(issues);
}

/** Validate the epoch-axis simulation settings against the parameters. */
export function validateArtificialSettings(
  params: ArtificialNetworkParameters,
  settings: SimulationSettings,
): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (settings.unit !== 'steps') {
    issues.push(validationIssue('unit', 'Artificial-network runs use epochs (unit must be "steps").'));
  }
  if (!isFiniteNumber(settings.dt) || Math.abs(settings.dt - 1) > 1e-12) {
    issues.push(validationIssue('dt', 'Artificial-network settings use dt = 1 epoch.'));
  }
  if (!isIntegerInRange(settings.duration, ARTIFICIAL_MIN_EPOCHS, ARTIFICIAL_MAX_EPOCHS)) {
    issues.push(validationIssue('duration', 'Settings duration must be an integer epoch count from 1 to 2000.'));
  } else if (isIntegerInRange(params.epochs, ARTIFICIAL_MIN_EPOCHS, ARTIFICIAL_MAX_EPOCHS) && settings.duration !== params.epochs) {
    issues.push(validationIssue('duration', 'Settings duration must equal the configured epoch count.'));
  }
  return validationResult(issues);
}

/** Full validation of a runnable artificial-network configuration. */
export function validateArtificialConfiguration(
  params: ArtificialNetworkParameters,
  settings: SimulationSettings = artificialSettingsFor(params),
): ValidationResult {
  return mergeValidationResults(validateArtificialParameters(params), validateArtificialSettings(params, settings));
}
