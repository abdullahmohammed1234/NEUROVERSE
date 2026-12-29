# Artificial Feedforward Network with Backpropagation (`neurosynth-artificial-network`)

**Model ID:** `neurosynth-artificial-network` · **Version:** `1.0.0` · **Laboratory:** NEUROSYNTH
**Experiment ID:** `neurosynth-n01-artificial-network` · **Engine spec:** `0.2.0` · **App version:** `1.0.0`

This document describes NEUROSYNTH Model A, the small artificial feedforward network in NEUROVERSE. It matches the implementation in `src/engine/learning/artificial/` (`parameters.ts`, `network.ts`, `model.ts`) and the **Artificial network** section of the NEUROSYNTH workspace in `src/laboratories/neurosynth/ArtificialSection.tsx`.

## 1. Purpose and scope

The model is a **teaching example of supervised learning in an artificial network**. It shows how an explicit loss function, backpropagation, and gradient descent change the weights of a fully connected network, and how a trained two-input network separates its inputs.

It is an artificial learning system inspired by neural networks. It is **not** a model of how the brain learns, and backpropagation is a gradient computation, not a claim about biological synapses. The network has one hidden layer, one activation function shared by both layers (sigmoid or tanh), and two fixed, noise-free teaching sets of four samples.

## 2. Mathematical formulation

### 2.1 Architecture and forward pass

The network has `inputDim` inputs, `hiddenDim` hidden units, and `outputDim` outputs, fully connected between adjacent layers. Every unit computes

\[
z_j = \sum_i w_{ji} x_i + b_j, \qquad a_j = f(z_j)
\]

for both the hidden layer and the output layer. The selected activation \(f\) is used in **both** layers:

| Activation | \(f(z)\) | \(f'(z)\) |
|---|---|---|
| Logistic sigmoid | \(\sigma(z) = \dfrac{1}{1 + e^{-z}}\) | \(\sigma(z)\,(1 - \sigma(z))\) |
| Hyperbolic tangent | \(\tanh(z)\) | \(1 - \tanh^2(z)\) |

### 2.2 Loss

For `N` samples, the loss is the mean squared error

\[
L = \frac{1}{2N} \sum_{n=1}^{N} \sum_{j=1}^{\text{outputDim}} \bigl(a_j^{(n)} - y_j^{(n)}\bigr)^2
\]

The per-sample squared error shown in the prediction table is \(E^{(n)} = \sum_j (a_j^{(n)} - y_j^{(n)})^2\), and `L = (1/(2N)) · Σ_n E^(n)`.

### 2.3 Backpropagation

Output-layer deltas, hidden-layer deltas, and full-batch gradients are

\[
\delta_j^{\text{out}} = (a_j - y_j)\, f'(z_j), \qquad
\delta_i^{\text{hid}} = f'(z_i) \sum_j w_{ji}\,\delta_j^{\text{out}},
\]

\[
\frac{\partial L}{\partial w_{ji}} = \frac{1}{N} \sum_{n=1}^{N} \delta_j^{(n)} a_i^{(n)}, \qquad
\frac{\partial L}{\partial b_j} = \frac{1}{N} \sum_{n=1}^{N} \delta_j^{(n)},
\]

where \(a_i\) is the presynaptic input (hidden activation for the output layer, sample input for the hidden layer). Biases use the same delta with input 1.

### 2.4 Gradient update

Each epoch performs **one full-batch update** after all samples have been processed:

\[
w \leftarrow w - \eta\,\frac{\partial L}{\partial w}, \qquad b \leftarrow b - \eta\,\frac{\partial L}{\partial b}
\]

with learning rate \(\eta\). Predictions use the updated network after the last epoch.

### 2.5 Prediction and error

For one output, the predicted class is `1` when the activation is \(\ge 0.5\), otherwise `0`. For several outputs, the predicted class is the index of the largest activation (argmax). A prediction is correct when the predicted class equals the target class computed by the same rule.

## 3. Parameter definitions and units

| Parameter | Key | Unit | Range | Meaning |
|---|---|---|---|---|
| Input units | `inputDim` | units | integer 1–4 | Number of input features |
| Hidden units | `hiddenDim` | units | integer 1–8 | Units in the single hidden layer |
| Output units | `outputDim` | units | integer 1–4 | Number of output units |
| Activation | `activation` | — | `sigmoid`, `tanh` | Activation used by both layers |
| Dataset | `dataset` | — | `xor`, `two-cluster` | Deterministic teaching set |
| Learning rate | `learningRate` | — | 0.001–1 | Gradient-descent step size \(\eta\) |
| Epochs | `epochs` | epochs | integer 1–2000 | Full-batch passes (one update per epoch) |
| Initialisation seed | `initSeed` | — | integer 0–4294967295 | Seed for Xavier-uniform initialisation |

Settings are `{ dt: 1, duration: epochs, unit: 'steps' }`; the time axis is training epochs, not physical time. The parameter count shown in results is `inputDim·hiddenDim + hiddenDim + hiddenDim·outputDim + outputDim`.

## 4. Defaults and settings

| Setting | Default |
|---|---|
| Architecture | 2 inputs → 4 hidden units → 1 output |
| Activation | `tanh` |
| Dataset | `xor` |
| Learning rate | 0.5 |
| Epochs | 800 |
| Initialisation seed | 7 |
| Settings | `{ dt: 1, duration: 800, unit: 'steps' }` |

### 4.1 Teaching sets

Both datasets contain four noise-free samples:

- **XOR** (`xor`): inputs `(0,0) → 0`, `(0,1) → 1`, `(1,0) → 1`, `(1,1) → 0`. Requires `inputDim = 2` and `outputDim = 1`.
- **Two clusters** (`two-cluster`): two samples per class along the diagonal in every input dimension: class 0 at `0.15` and `0.35`, class 1 at `0.65` and `0.85`. For one output the target is `0` or `1`; for several outputs the target is one-hot at `class mod outputDim`.

## 5. Numerical method

- **Training is atomic and batch.** `initializeArtificialSimulation` validates, initialises, trains for `epochs` epochs, evaluates all predictions, and computes the decision-boundary grid when `inputDim === 2`. `stepArtificialSimulation` validates `dt` and returns the state unchanged.
- **Loss history.** `lossHistory[k]` is the loss after epoch `k + 1` (after the update). `initialLoss` is computed before the first update; `finalLoss` is the last entry.
- **Divergence guard.** If the loss after an update is not finite, training throws `RangeError` and asks for a smaller learning rate.
- **Decision boundary.** Only when `inputDim === 2`, the engine evaluates output unit 1 on a 33 × 33 grid over `[−0.25, 1.25]²` (step 1.5/32). Grid values are stored row-major as `values[iy · 33 + ix]`.
- **No hidden state.** Gradients and updates build new arrays and objects; inputs are not mutated.

## 6. Initialization

Weights are drawn from a **deterministic Xavier-uniform** distribution. With fan-in and fan-out of a layer,

\[
L = \sqrt{\frac{6}{\text{fanIn} + \text{fanOut}}}, \qquad w \sim U[-L, +L].
\]

The `mulberry32(initSeed)` stream is consumed in the fixed order **hidden weights (row-major), then output weights (row-major)**. The engine draws each weight as `(random() · 2 − 1) · L`. All biases start at **zero**. Hidden and output layers use separate limits \(L_{\text{hid}} = \sqrt{6/(\text{inputDim}+\text{hiddenDim})}\) and \(L_{\text{out}} = \sqrt{6/(\text{hiddenDim}+\text{outputDim})}\).

## 7. Randomness and reproducibility

- Randomness is limited to the seeded initialisation: `mulberry32(initSeed)` from `src/utils/random.ts`. The result declares `randomness: 'seeded'` and `seedUsed = initSeed`; the simulation result stores `seed = initSeed`.
- The reproducibility record stores `seed: initSeed`, `randomness: 'seeded'`, and `initialConditions: { initialization: 'xavier-uniform', initSeed }`.
- The same configuration and seed reproduce the same weights, loss history, predictions, and grid on the same runtime. Small floating-point differences across runtimes or engines are possible and are not claimed to be bit-for-bit identical.
- Reopening a history entry reruns the engine from the stored parameters and settings and compares the compact summary (losses, accuracy, outputs, prediction classes, errors, correctness) with relative/absolute tolerance `1e-9` (`summariesMatch`).
- Changing the seed changes the initial weights and can change the training path.

## 8. Validation rules

All checks return issue paths in `ValidationResult`; errors block the run.

- `inputDim`, `hiddenDim`, `outputDim`: integers in 1–4, 1–8, and 1–4.
- `activation`: `sigmoid` or `tanh`. `dataset`: `xor` or `two-cluster`.
- XOR compatibility: with `dataset = 'xor'`, `inputDim` must be 2 and `outputDim` must be 1 (with 2 inputs but another output count the issue is reported on `outputDim`; other dimension mismatches are reported on `dataset`).
- `learningRate`: finite and in 0.001–1. The upper bound keeps full-batch training stable.
- `epochs`: integer 1–2000. `initSeed`: integer 0–4294967295.
- Settings: `unit` must be `'steps'`, `dt` must equal 1, and `duration` must be an integer 1–2000 equal to `epochs`.
- `runArtificialSimulation` throws on an invalid configuration; the workspace blocks Run and shows field-level messages.

## 9. Expected qualitative behaviour

- **Default XOR run** (2–4–1 tanh, η = 0.5, 800 epochs, seed 7): XOR is not linearly separable, so a hidden layer is required. With the default configuration, training reaches accuracy 100 % (all four predictions correct) and the loss falls substantially from its initial value.
- **Learning rate and epochs:** small learning rates or few epochs leave the loss high; too large a rate can diverge and is blocked by the guard, and the allowed range is capped at 1.
- **Local minima:** XOR training can settle in a local minimum depending on initialisation and learning rate. The seed fixes the initialisation; changing the seed can change the outcome.
- **Decision boundary:** the 33 × 33 grid of output-unit-1 activation shows how the tuned network divides the plane; the grid is drawn only for 2-input networks.
- **Generic dimensions:** with `two-cluster`, any supported input/output shape trains and reports predictions, per-sample errors, and accuracy; one-hot targets are used when `outputDim > 1`.

## 10. Verification tests

Unit tests: `tests/unit/artificial-network.test.ts` (13 tests):

- stable model identity and parameter schema;
- numerical sigmoid/tanh values and derivatives;
- hand-checked forward pass and per-sample squared error;
- loss definition over `2N`;
- backpropagation gradients compared with finite differences for sigmoid and tanh networks;
- deterministic Xavier-uniform initialisation with zero biases;
- small deterministic regression case with a decreasing loss;
- default tanh XOR run that solves all four samples and shows loss falling over epochs;
- identical results for the same seed and different results for another seed;
- generic dimensions and one-hot targets with the two-cluster dataset;
- finite 33 × 33 decision-boundary grid for 2-input networks only;
- rejection of invalid dimensions, datasets, parameters, seeds, and settings;
- batch `initialize`, `step`, and `getResults` consistency, purity, and summary.

Additional coverage: `tests/unit/history-m3.test.ts` (history codec, round trip, tamper rejection, caps, determinism, reopen), `tests/unit/model-registry.test.ts`, `tests/integration/neurosynth-workspace.test.tsx` (empty state, default XOR run, history/compare/reopen/outdated, invalid blocking, two-cluster/sigmoid/multi-output, Reset), `tests/e2e/smoke.spec.ts` (artificial default run, invalid architecture, reopen after reload).

## 11. Scientific references

- `rumelhart-hinton-williams-1986` — Rumelhart, Hinton & Williams (1986), backpropagation learning in multi-layer networks.
- `mcculloch-pitts-1943` — McCulloch & Pitts (1943), threshold units as a historical basis for artificial neurons.
- `rosenblatt-1958` — Rosenblatt (1958), the perceptron as a historical single-layer learning model.
- `dayan-abbott-2001` — Dayan & Abbott (2001), textbook background on neural networks and learning.

All four references are checked entries in `src/research/referenceRegistry.ts`.

## 12. Assumptions and limitations

The model's registered `limitations` list is shown next to the results and stored in every record:

1. A small fully connected feedforward network is a simplified artificial learning system, not a model of how the brain learns.
2. Backpropagation is a mathematical gradient computation; it does not claim that biological synapses implement it.
3. Training uses full-batch gradient descent on four fixed noise-free samples. It is not stochastic minibatch training and has no validation split.
4. The teaching sets (XOR and two diagonal clusters) are selected to show non-linear separation, not to represent real data.
5. Only sigmoid and tanh activations with one hidden layer are supported; no softmax, dropout, regularisation, momentum, or adaptive optimisers.
6. XOR training can settle in a local minimum depending on initialisation and learning rate. The seed fixes initialisation, and results can differ across runtimes only through floating-point rounding.

Additional scope notes: activations and targets are dimensionless, the “time” axis is epochs, and no generalisation error is measured.
