import { artificialNetworkModel } from '@/engine/learning/artificial';
import { rateTimingModel } from '@/engine/networks/rate-coding';
import { spikingNetworkModel } from '@/engine/networks/spiking';
import { defineModelGuide, type ModelGuide } from './types';

const ARTIFICIAL_GUIDE: ModelGuide = defineModelGuide(
  artificialNetworkModel,
  'neurosynth',
  'NEUROSYNTH',
  {
    docPath: 'docs/science/neurosynth-artificial-network.md',
    concept:
      'A small fully connected feedforward artificial neural network with one hidden layer, sigmoid or tanh activation, explicit mean-squared-error loss, and full-batch backpropagation with gradient descent.',
    biologicalMeaning:
      'Artificial networks take loose inspiration from neurons and synapses, but this model is a mathematical function approximator trained by gradient descent. It is not a model of how the brain learns; backpropagation is not claimed to be biologically implemented.',
    equations: [
      'z_j = Σ_i w_ji x_i + b_j;   a_j = f(z_j)   (same activation f in hidden and output layers)',
      'L = (1/(2N)) Σ_n Σ_j (a_j^(n) − y_j^(n))²',
      'Output delta: δ_j = (a_j − y_j) · f′(z_j)',
      'Hidden delta: δ_i = f′(z_i) · Σ_j w_ji δ_j',
      '∂L/∂w_ji = (1/N) Σ_n δ_j^(n) a_i^(n);   ∂L/∂b_j = (1/N) Σ_n δ_j^(n);   w ← w − η ∂L/∂w once per epoch',
    ],
    variables: [
      { symbol: 'x_i', meaning: 'Input feature i', unit: 'dimensionless' },
      { symbol: 'a_j', meaning: 'Activation of unit j', unit: 'dimensionless' },
      { symbol: 'w_ji', meaning: 'Weight from unit i to unit j', unit: 'dimensionless' },
      { symbol: 'b_j', meaning: 'Bias of unit j', unit: 'dimensionless' },
      { symbol: 'y_j', meaning: 'Target output', unit: 'dimensionless' },
      { symbol: 'η', meaning: 'Learning rate for full-batch gradient descent', unit: 'dimensionless' },
      { symbol: 'N', meaning: 'Number of training samples (4 in the fixed teaching sets)', unit: 'samples' },
      { symbol: 'L', meaning: 'Mean squared error loss (1/(2N) sum of squared errors)', unit: 'dimensionless' },
    ],
    assumptions: [
      'Only one hidden layer, fully connected, with sigmoid or tanh activation in both layers; no softmax, dropout, regularisation, momentum, or adaptive optimiser.',
      'Training is deterministic full-batch gradient descent on four fixed noise-free teaching samples, not stochastic minibatch training.',
      'XOR requires 2 inputs and 1 output; two-cluster uses four samples at (0.15, …, 0.15), (0.35, …, 0.35), (0.65, …, 0.65), and (0.85, …, 0.85), with one-hot targets for outputDim > 1.',
      'Weights start from Xavier-uniform draws in [−L, +L], L = sqrt(6/(fanIn + fanOut)), from mulberry32(initSeed); biases start at zero.',
      'Accuracy is measured only on the four teaching samples; there is no validation or test split.',
    ],
    numericalMethod:
      'Batch forward pass, analytic backpropagation gradients averaged over the four samples, and one gradient-descent weight update per epoch. Training and evaluation are atomic (batch model). Randomness comes only from seeded Xavier initialisation and can differ across runtimes through floating-point rounding.',
    outputs: [
      'Initial and final loss and the complete epoch loss history.',
      'Predictions, output activations, classes, correctness, and per-sample squared errors for the four teaching samples.',
      'Accuracy, parameter count, architecture, activation, dataset, epochs, learningRate, and seed.',
      'For 2-input networks, a 33 × 33 decision-boundary grid over [−0.25, 1.25]² for output unit 1.',
    ],
    outputInterpretation: [
      'A falling loss means the optimiser reduced mean squared error on the training set; it does not establish generalisation.',
      'Accuracy 100% on XOR or two-cluster means all four teaching samples were classified correctly under the prediction rule (threshold 0.5 for one output, argmax otherwise).',
      'XOR can settle in a local minimum depending on initialisation and learning rate; a poor final loss is a real training outcome, not an error in the run.',
      'The decision boundary visualises output unit 1 across a grid for 2-input networks; it is not a biological receptive field.',
    ],
    parameterNotes: {
      inputDim: {
        meaning: 'Number of input features (1–4).',
        increase: 'Adds input units and input weights; two-cluster supports several dimensions, while XOR requires exactly 2.',
        decrease: 'Reduces input features; XOR is invalid below 2.',
        caveat: 'With the XOR dataset, inputDim must be 2 and outputDim must be 1.',
      },
      hiddenDim: {
        meaning: 'Number of units in the single hidden layer (1–8).',
        increase: 'Adds hidden units and parameters, increasing capacity but also compute; optimisation outcome can change.',
        decrease: 'Reduces capacity; too few hidden units can prevent fitting XOR.',
        caveat: 'There is no general rule that more hidden units improves the final loss for a fixed seed and learning rate.',
      },
      outputDim: {
        meaning: 'Number of output units (1–4).',
        increase: 'Adds output units and parameters; with two-cluster uses one-hot targets at class mod outputDim.',
        decrease: 'Reduces output units; XOR requires exactly 1.',
        caveat: 'For XOR, outputDim must be 1; with multiple outputs, accuracy uses argmax.',
      },
      activation: {
        meaning: 'Activation function applied to both hidden and output layers.',
        increase: 'Not numeric; sigmoid outputs (0, 1) while tanh outputs (−1, 1), changing gradients and training dynamics.',
        decrease: 'Not applicable: categorical choice.',
        caveat: 'Sigmoid and tanh are not interchangeable for a given seed; the better choice depends on data and initialisation.',
      },
      dataset: {
        meaning: 'Fixed teaching set: XOR or two-cluster.',
        increase: 'Not numeric; XOR is non-linearly separable and requires the hidden layer; two-cluster works in several dimensions.',
        decrease: 'Not applicable: categorical choice.',
        caveat: 'The dataset must match the dimensions (XOR needs 2 inputs and 1 output). Neither set represents real data.',
      },
      learningRate: {
        meaning: 'Step size η for full-batch gradient descent.',
        increase: 'Updates weights more strongly per epoch, which can speed learning or destabilise training and produce a worse final loss.',
        decrease: 'Takes smaller steps; may converge slowly within the epoch budget.',
        caveat: 'Must lie between 0.001 and 1. The best value depends on architecture, activation, and seed; no monotonic improvement is guaranteed.',
      },
      epochs: {
        meaning: 'Number of full-batch training passes (one weight update per epoch).',
        increase: 'Allows more optimisation steps; can lower loss further or overshoot depending on the learning rate.',
        decrease: 'Fewer updates; may end before convergence.',
        caveat: 'Epochs also set the time axis of the loss curve; the loss history includes the initial and post-epoch values.',
      },
      initSeed: {
        meaning: 'Seed for deterministic Xavier-uniform weight initialisation.',
        increase: 'Chooses a different reproducible starting point; no monotonic scientific direction.',
        decrease: 'Chooses another reproducible starting point; seed 0 is valid.',
        caveat: 'Not a scientific parameter. Results can still vary across runtimes through floating-point rounding.',
      },
    },
  },
);

const SPIKING_GUIDE: ModelGuide = defineModelGuide(
  spikingNetworkModel,
  'neurosynth',
  'NEUROSYNTH',
  {
    docPath: 'docs/science/neurosynth-spiking-network.md',
    concept:
      'A small current-based spiking network: three input neurons send regular or seeded Poisson spike trains to two output neurons through exponential current synapses. The output neurons are integrated by the existing LIF engine.',
    biologicalMeaning:
      'The model shows how spike trains are converted into postsynaptic current and then into output spikes through a threshold-reset neuron. It is a hand-built feedforward circuit with fixed parameters, not a cortical circuit or a learning network.',
    equations: [
      'τ_s dI_s/dt = −I_s;   I_s(t⁺) = I_s(t⁻) + w   for each presynaptic spike (τ_s = 10 ms)',
      'I_k = I_(k−1) · exp(−Δt/τ_s) + Σ_{t_e ∈ (t_(k−1), t_k]} w · exp(−(t_k − t_e)/τ_s)',
      'Output neuron: LIF with inject current I_syn = Σ_inputs I_s (fixed V_rest −70, V_th −55, V_reset −75 mV, R 10 MΩ, τ_m 20 ms, τ_ref 2 ms)',
      'Regular train: spike m at (m + 0.5)·1000/rate ms, strictly before duration',
      'Poisson train: inter-arrival −ln(1 − u)·1000/rate ms from mulberry32(seed) in input order',
    ],
    variables: [
      { symbol: 'I_s', meaning: 'Synaptic current from one input', unit: 'nA' },
      { symbol: 'τ_s', meaning: 'Fixed synaptic current decay constant (10 ms)', unit: 'ms' },
      { symbol: 'w', meaning: 'Weight of one input→output connection (positive excitatory, negative inhibitory)', unit: 'nA' },
      { symbol: 'r_i', meaning: 'Mean firing rate of input i', unit: 'Hz' },
      { symbol: 'Δt', meaning: 'Simulation timestep', unit: 'ms' },
      { symbol: 't_e', meaning: 'Presynaptic spike arrival time within the step', unit: 'ms' },
    ],
    assumptions: [
      'Exactly three input trains and two output neurons; topology is fixed by the weight parameters.',
      'Synapses are current-based with a fixed 10 ms exponential decay; there is no conductance reversal potential or short-term plasticity.',
      'Inhibitory weights are simply negative currents; there is no separate inhibitory population or shunting inhibition.',
      'Synaptic current is held constant over each LIF timestep; sub-step input timing is absorbed into the boundary current, so smaller dt resolves it more finely.',
      'Output neurons do not adapt, oscillate, or connect to each other, and they do not learn.',
    ],
    numericalMethod:
      'Batch simulation. Synaptic current follows an exact exponential recurrence per timestep, summing input spikes in (t_(k−1), t_k]. That current is injected into the existing LIF engine (exact subthreshold integration with interpolated threshold crossings) for each output neuron. Regular input trains are deterministic; Poisson trains use seeded mulberry32.',
    outputs: [
      'Input and output spike times, output spike counts, output rates over the whole duration, and first output-spike times.',
      'Output membrane-potential traces and synaptic-current traces sampled at each timestep.',
      'Seed used and randomness mode (regular: none, seedUsed null; Poisson: seeded with the seed).',
    ],
    outputInterpretation: [
      'More output spikes reflect more frequent threshold crossings of that output neuron under the configured inputs and weights.',
      'An output rate is spike count divided by duration in seconds over the whole window; it is not an instantaneous rate.',
      'First-spike time shows when the integrated synaptic current first drove an output neuron across threshold; null means no spike occurred.',
      'Because synaptic current is held across a timestep and output neurons share the fixed LIF rule, differences between outputs come from their input weights and spike trains only.',
    ],
    parameterNotes: {
      inputMode: {
        meaning: 'Regular deterministic input trains or seeded Poisson random timing.',
        increase: 'Not numeric; Poisson timing adds trial-to-trial variability controlled by seed, while regular trains are perfectly spaced.',
        decrease: 'Not applicable: categorical choice.',
        caveat: 'In Poisson mode the seed is consumed; in regular mode the seed is recorded but unused and seedUsed is null.',
      },
      rate1Hz: {
        meaning: 'Mean firing rate of input 1, Hz.',
        increase: 'Delivers spikes more often to outputs 1 and 2 through w11 and w12, increasing excitatory or inhibitory drive depending on weight sign.',
        decrease: 'Delivers spikes less often, reducing that input’s drive.',
        caveat: 'The effect on output firing depends on the sign of the connected weights and on the other inputs.',
      },
      rate2Hz: {
        meaning: 'Mean firing rate of input 2, Hz.',
        increase: 'Increases drive through w21 and w22; effect depends on those weight signs and other inputs.',
        decrease: 'Reduces input-2 drive.',
        caveat: 'Must lie between 5 and 200 Hz; output response is nonlinear because of threshold and reset.',
      },
      rate3Hz: {
        meaning: 'Mean firing rate of input 3, Hz.',
        increase: 'Increases drive through w31 and w32; effect depends on those weight signs and other inputs.',
        decrease: 'Reduces input-3 drive.',
        caveat: 'Must lie between 5 and 200 Hz; the default w32 is inhibitory (−2 nA).',
      },
      w11: {
        meaning: 'Synaptic weight from input 1 to output 1, nA per spike.',
        increase: 'Makes each input-1 spike add more positive current to output 1; if positive, tends to increase output-1 spiking.',
        decrease: 'Reduces excitatory drive or makes the weight more inhibitory if it crosses zero.',
        caveat: 'Range −10 to +10 nA. The effect depends on input-1 rate and on the other weights converging on output 1.',
      },
      w21: {
        meaning: 'Synaptic weight from input 2 to output 1, nA per spike.',
        increase: 'Raises positive current per input-2 spike at output 1; if positive, tends to increase output-1 spiking.',
        decrease: 'Lowers or reverses drive to output 1; negative values can suppress spikes.',
        caveat: 'Range −10 to +10 nA; threshold and reset make the response nonlinear.',
      },
      w31: {
        meaning: 'Synaptic weight from input 3 to output 1, nA per spike.',
        increase: 'Raises per-spike current from the fastest default input to output 1.',
        decrease: 'Lowers or reverses that drive.',
        caveat: 'Range −10 to +10 nA; depends on input-3 rate and the other weights to output 1.',
      },
      w12: {
        meaning: 'Synaptic weight from input 1 to output 2, nA per spike.',
        increase: 'Raises positive current per input-1 spike at output 2; if positive, tends to increase output-2 spiking.',
        decrease: 'Lowers or reverses drive to output 2.',
        caveat: 'Range −10 to +10 nA; output 2 integrates w12, w22, and w32 together.',
      },
      w22: {
        meaning: 'Synaptic weight from input 2 to output 2, nA per spike.',
        increase: 'Raises per-spike current from input 2 to output 2.',
        decrease: 'Lowers or reverses that drive.',
        caveat: 'Range −10 to +10 nA; depends on the other weights and input rates.',
      },
      w32: {
        meaning: 'Synaptic weight from input 3 to output 2, nA per spike (default −2 nA, inhibitory).',
        increase: 'Moves the weight toward zero and then positive, weakening inhibition and eventually adding excitation to output 2.',
        decrease: 'Strengthens negative (inhibitory) current at output 2, tending to suppress its spiking.',
        caveat: 'Range −10 to +10 nA; with strong excitatory drive from other inputs, more inhibition may be needed to change spiking.',
      },
      seed: {
        meaning: 'Seed for mulberry32 Poisson input trains; unused for regular input.',
        increase: 'Selects a different reproducible Poisson spike pattern; no monotonic scientific direction.',
        decrease: 'Selects another reproducible pattern; seed 0 is valid.',
        caveat: 'A reproducibility control, not a scientific parameter; it is not used in regular mode.',
      },
    },
  },
);

const RATE_TIMING_GUIDE: ModelGuide = defineModelGuide(rateTimingModel, 'neurosynth', 'NEUROSYNTH', {
  docPath: 'docs/science/rate-vs-spike-coding.md',
  concept:
    'A constructed comparison of two 400 ms spike trains with the same total spike count (8) but different temporal patterns: a regular train and a bursty train. A chosen observation window gives a firing-rate estimate r = N/T; the spike-time sets remain different.',
  biologicalMeaning:
    'Rate coding and spike-timing coding are complementary descriptions of neural activity. This example shows that equal whole-window rates do not imply identical spike patterns, and that a rate estimate depends on the window used to count spikes.',
  equations: [
    'Regular train: spikes at 25, 75, 125, 175, 225, 275, 325, 375 ms',
    'Bursty train: spikes at 20, 30, 40, 50, 300, 310, 320, 330 ms',
    'Window [start, start + duration) is half-open; N = number of spikes in the window',
    'r = N / (T / 1000) Hz; whole-window r = 8 / 0.4 s = 20 Hz for both trains',
  ],
  variables: [
    { symbol: 'N', meaning: 'Number of spikes inside the observation window', unit: 'spikes' },
    { symbol: 'T', meaning: 'Observation window length', unit: 'ms' },
    { symbol: 'r', meaning: 'Firing-rate estimate', unit: 'Hz' },
    { symbol: 'S', meaning: 'Spike-time set {t_1, …, t_n}', unit: 'ms' },
  ],
  assumptions: [
    'Two hand-constructed spike trains over 400 ms, not recorded or simulated neural activity.',
    'No noise, refractory constraints, or correlations between neurons; only one pair of patterns is shown.',
    'A half-open window with a 1e-9 ms boundary tolerance decides membership.',
    'Rate is a single-window estimate r = N/T; the window is chosen by the user and must be justified in real analyses.',
  ],
  numericalMethod:
    'Pure counting in a half-open window plus direct arithmetic for rate and interspike intervals. A fixed reference sweep over several windows is computed alongside the selected window. No simulation or random numbers are used.',
  outputs: [
    'Counts and rates in the selected window for both trains.',
    'Whole-window counts and rates (8 spikes, 20 Hz each).',
    'Spike times and interspike intervals for both trains.',
    'Equality flags for count and rate in the chosen window, plus the fixed reference window sweep.',
  ],
  outputInterpretation: [
    'Equal rates in a window mean N/T matched there; they do not mean the spike-time patterns match.',
    'Changing the window changes N and can separate trains with identical whole-window rates; for example, window 0–100 ms gives 2 spikes / 20 Hz for the regular train and 4 spikes / 40 Hz for the bursty train.',
    'The interspike interval lists show the timing structure directly: regular intervals are evenly spaced while bursty intervals cluster.',
    'Rate and timing descriptions are complementary in real neurons; this constructed example does not claim they are mutually exclusive.',
  ],
  parameterNotes: {
    windowStartMs: {
      meaning: 'Inclusive start of the observation window, ms.',
      increase: 'Moves the window later in the 400 ms record, changing which spikes are counted and possibly excluding early bursts.',
      decrease: 'Moves the window earlier, potentially including early burst spikes.',
      caveat: 'Must be 0–390 ms and start + duration must not exceed 400 ms; count changes depend on spike positions.',
    },
    windowDurationMs: {
      meaning: 'Length T of the half-open observation window, ms.',
      increase: 'Widens the window, usually including more spikes and averaging over more of the pattern.',
      decrease: 'Narrows the window, making the rate estimate more sensitive to local bursts or gaps.',
      caveat: 'Must be 10–400 ms and the window must end by 400 ms; a longer window can reduce rate differences between trains.',
    },
  },
});

export const NETWORK_GUIDES: readonly ModelGuide[] = [ARTIFICIAL_GUIDE, SPIKING_GUIDE, RATE_TIMING_GUIDE];
