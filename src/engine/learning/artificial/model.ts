import type {
  SimulationModel,
  SimulationResult,
  SimulationSettings,
  SimulationState,
} from '../../core/simulation';
import {
  ARTIFICIAL_EXPERIMENT_ID,
  ARTIFICIAL_MODEL_ID,
  ARTIFICIAL_MODEL_NAME,
  ARTIFICIAL_MODEL_VERSION,
  ARTIFICIAL_PARAMETER_SPECS,
  artificialSettingsFor,
  validateArtificialConfiguration,
  validateArtificialParameters,
  validateArtificialSettings,
  type ArtificialActivation,
  type ArtificialDataset,
  type ArtificialNetworkParameters,
} from './parameters';
import {
  ARTIFICIAL_BOUNDARY_RESOLUTION,
  buildDataset,
  computeLoss,
  createNetwork,
  evaluateDecisionBoundary,
  forwardNetwork,
  predictClass,
  sampleSquaredError,
  targetClass,
  trainNetwork,
  type ArtificialNetwork,
  type DatasetSample,
} from './network';

/**
 * NEUROSYNTH Model A — batch artificial network model.
 *
 * `initialize` performs deterministic initialisation, full-batch training for
 * the configured epochs, and evaluation of predictions plus (for 2-input
 * networks) a decision-boundary grid. Like other batch models, `step` advances
 * nothing. Randomness is limited to the seeded Xavier initialisation:
 * mulberry32(initSeed), so a run is reproducible on the same runtime.
 */

export interface ArtificialPrediction {
  readonly sampleIndex: number;
  readonly label: string;
  readonly input: readonly number[];
  readonly target: readonly number[];
  readonly output: readonly number[];
  readonly prediction: number;
  readonly correct: boolean;
  /** Per-sample squared error Σ_j (a_j − y_j)². */
  readonly error: number;
}

export interface ArtificialDecisionBoundary {
  readonly resolution: number;
  readonly min: number;
  readonly max: number;
  /** Row-major grid, index = iy * resolution + ix; output unit 1 activation. */
  readonly values: readonly number[];
  /** Index of the output unit shown (always 0 = first output unit). */
  readonly outputIndex: number;
}

export interface ArtificialNetworkResultData {
  readonly inputDim: number;
  readonly hiddenDim: number;
  readonly outputDim: number;
  readonly activation: ArtificialActivation;
  readonly dataset: ArtificialDataset;
  readonly learningRate: number;
  readonly epochs: number;
  readonly initSeed: number;
  readonly parameterCount: number;
  readonly sampleCount: number;
  readonly initialLoss: number;
  readonly finalLoss: number;
  readonly accuracy: number;
  readonly lossHistory: readonly number[];
  readonly predictions: readonly ArtificialPrediction[];
  readonly decisionBoundary: ArtificialDecisionBoundary | null;
  readonly network: ArtificialNetwork;
  readonly seedUsed: number;
  readonly randomness: 'seeded';
  readonly modelParameters: ArtificialNetworkParameters;
}

export type ArtificialSimulationResult = SimulationResult<ArtificialNetworkResultData>;

/** Compact JSON-serializable summary stored in reproducibility records and history. */
export interface ArtificialNetworkRunSummary {
  readonly inputDim: number;
  readonly hiddenDim: number;
  readonly outputDim: number;
  readonly activation: ArtificialActivation;
  readonly dataset: ArtificialDataset;
  readonly learningRate: number;
  readonly epochs: number;
  readonly initSeed: number;
  readonly seedUsed: number;
  readonly randomness: 'seeded';
  readonly parameterCount: number;
  readonly sampleCount: number;
  readonly initialLoss: number;
  readonly finalLoss: number;
  readonly accuracy: number;
  readonly predictions: readonly {
    readonly output: readonly number[];
    readonly prediction: number;
  }[];
  readonly errors: readonly number[];
  readonly decisions: readonly boolean[];
}

export interface ArtificialSimulationState {
  readonly params: ArtificialNetworkParameters;
  readonly settings: SimulationSettings;
  readonly result: ArtificialSimulationResult;
}

export type ArtificialState = SimulationState<ArtificialSimulationState>;

export function countParameters(network: ArtificialNetwork): number {
  const hidden = network.inputDim * network.hiddenDim + network.hiddenDim;
  const output = network.hiddenDim * network.outputDim + network.outputDim;
  return hidden + output;
}

function copyParameters(params: ArtificialNetworkParameters): ArtificialNetworkParameters {
  return { ...params };
}

function evaluatePredictions(
  network: ArtificialNetwork,
  samples: readonly DatasetSample[],
): ArtificialPrediction[] {
  return samples.map((sample, sampleIndex) => {
    const pass = forwardNetwork(network, sample.input);
    const output = [...pass.outputActivation];
    const prediction = predictClass(output);
    return {
      sampleIndex,
      label: sample.label,
      input: [...sample.input],
      target: [...sample.target],
      output,
      prediction,
      correct: prediction === targetClass(sample.target),
      error: sampleSquaredError(output, sample.target),
    };
  });
}

function buildArtificialResult(
  params: ArtificialNetworkParameters,
  settings: SimulationSettings,
): ArtificialSimulationResult {
  const paramsSnapshot = copyParameters(params);
  const settingsSnapshot: SimulationSettings = { ...settings };
  const samples = buildDataset(paramsSnapshot.dataset, paramsSnapshot.inputDim, paramsSnapshot.outputDim);
  const initialNetwork = createNetwork(
    paramsSnapshot.inputDim,
    paramsSnapshot.hiddenDim,
    paramsSnapshot.outputDim,
    paramsSnapshot.activation,
    paramsSnapshot.initSeed,
  );
  const trained = trainNetwork(initialNetwork, samples, paramsSnapshot.learningRate, paramsSnapshot.epochs);
  const predictions = evaluatePredictions(trained.network, samples);
  const correctCount = predictions.filter((item) => item.correct).length;
  const decisionBoundary: ArtificialDecisionBoundary | null =
    paramsSnapshot.inputDim === 2
      ? {
          ...evaluateDecisionBoundary(trained.network, -0.25, 1.25, ARTIFICIAL_BOUNDARY_RESOLUTION),
          outputIndex: 0,
        }
      : null;

  return {
    modelId: ARTIFICIAL_MODEL_ID,
    modelVersion: ARTIFICIAL_MODEL_VERSION,
    seed: paramsSnapshot.initSeed,
    settings: settingsSnapshot,
    completed: true,
    data: {
      inputDim: paramsSnapshot.inputDim,
      hiddenDim: paramsSnapshot.hiddenDim,
      outputDim: paramsSnapshot.outputDim,
      activation: paramsSnapshot.activation,
      dataset: paramsSnapshot.dataset,
      learningRate: paramsSnapshot.learningRate,
      epochs: paramsSnapshot.epochs,
      initSeed: paramsSnapshot.initSeed,
      parameterCount: countParameters(trained.network),
      sampleCount: samples.length,
      initialLoss: trained.initialLoss,
      finalLoss: trained.finalLoss,
      accuracy: correctCount / Math.max(1, samples.length),
      lossHistory: trained.lossHistory,
      predictions,
      decisionBoundary,
      network: trained.network,
      seedUsed: paramsSnapshot.initSeed,
      randomness: 'seeded',
      modelParameters: paramsSnapshot,
    },
  };
}

export function summarizeArtificialResult(
  result: ArtificialSimulationResult,
): ArtificialNetworkRunSummary {
  const data = result.data;
  return {
    inputDim: data.inputDim,
    hiddenDim: data.hiddenDim,
    outputDim: data.outputDim,
    activation: data.activation,
    dataset: data.dataset,
    learningRate: data.learningRate,
    epochs: data.epochs,
    initSeed: data.initSeed,
    seedUsed: data.seedUsed,
    randomness: 'seeded',
    parameterCount: data.parameterCount,
    sampleCount: data.sampleCount,
    initialLoss: data.initialLoss,
    finalLoss: data.finalLoss,
    accuracy: data.accuracy,
    predictions: data.predictions.map((item) => ({
      output: [...item.output],
      prediction: item.prediction,
    })),
    errors: data.predictions.map((item) => item.error),
    decisions: data.predictions.map((item) => item.correct),
  };
}

/** Batch initialisation: validate and compute the complete training result. */
export function initializeArtificialSimulation(
  params: ArtificialNetworkParameters,
  settings: SimulationSettings = artificialSettingsFor(params),
): ArtificialState {
  const validation = validateArtificialConfiguration(params, settings);
  if (!validation.valid) {
    const reasons = validation.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(' ');
    throw new Error(`Invalid artificial network configuration. ${reasons}`);
  }
  const result = buildArtificialResult(params, settings);
  return {
    time: 0,
    step: 0,
    data: {
      params: result.data.modelParameters,
      settings: { ...result.settings },
      result,
    },
  };
}

/** Batch model: training is atomic, so `step` advances nothing. */
export function stepArtificialSimulation(
  state: ArtificialState,
  dt: number,
  _params: ArtificialNetworkParameters,
): ArtificialState {
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new RangeError('Timestep dt must be a finite number greater than zero.');
  }
  return state;
}

export function getArtificialResults(state: ArtificialState): ArtificialSimulationResult {
  return state.data.result;
}

/** Run the complete training experiment. Pure and deterministic for one runtime. */
export function runArtificialSimulation(
  params: ArtificialNetworkParameters,
  settings: SimulationSettings = artificialSettingsFor(params),
): ArtificialSimulationResult {
  return initializeArtificialSimulation(params, settings).data.result;
}

export const artificialNetworkModel: SimulationModel<
  ArtificialNetworkParameters,
  ArtificialSimulationResult,
  ArtificialState
> = {
  id: ARTIFICIAL_MODEL_ID,
  name: ARTIFICIAL_MODEL_NAME,
  version: ARTIFICIAL_MODEL_VERSION,
  description:
    'Small fully connected feedforward network (input → one hidden layer → output) with sigmoid or tanh activation, deterministic Xavier-uniform initialisation, explicit mean-squared-error loss, and full-batch backpropagation with gradient descent. Shows training loss, predictions, and a 2-input decision boundary.',
  parameters: ARTIFICIAL_PARAMETER_SPECS,
  references: ['rumelhart-hinton-williams-1986', 'mcculloch-pitts-1943', 'rosenblatt-1958', 'dayan-abbott-2001'],
  limitations: [
    'A small fully connected feedforward network is a simplified artificial learning system, not a model of how the brain learns.',
    'Backpropagation is a mathematical gradient computation; it does not claim that biological synapses implement it.',
    'Training uses full-batch gradient descent on four fixed noise-free samples. It is not stochastic minibatch training and has no validation split.',
    'The teaching sets (XOR and two diagonal clusters) are selected to show non-linear separation, not to represent real data.',
    'Only sigmoid and tanh activations with one hidden layer are supported; no softmax, dropout, regularisation, momentum, or adaptive optimisers.',
    'XOR training can settle in a local minimum depending on initialisation and learning rate. The seed fixes initialisation, and results can differ across runtimes only through floating-point rounding.',
  ],
  validate(params: ArtificialNetworkParameters) {
    return validateArtificialParameters(params);
  },
  initialize(params: ArtificialNetworkParameters, _seed: number) {
    return initializeArtificialSimulation(params, artificialSettingsFor(params));
  },
  step(state: ArtificialState, dt: number, params: ArtificialNetworkParameters) {
    return stepArtificialSimulation(state, dt, params);
  },
  getResults(state: ArtificialState) {
    return getArtificialResults(state);
  },
};

/** Re-exported helpers used by tests and documentation. */
export { ARTIFICIAL_EXPERIMENT_ID, computeLoss, validateArtificialSettings };
