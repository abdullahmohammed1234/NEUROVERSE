# Current-Based Spiking Network with LIF Output Neurons (`neurosynth-spiking-network`)

**Model ID:** `neurosynth-spiking-network` · **Version:** `1.0.0` · **Laboratory:** NEUROSYNTH
**Experiment ID:** `neurosynth-n02-spiking-network` · **Engine spec:** `0.2.0` · **App version:** `1.0.0`

This document describes NEUROSYNTH Model B, the small current-based spiking network in NEUROVERSE. It matches `src/engine/networks/spiking/` (`parameters.ts`, `model.ts`) and the **Spiking network** section of the NEUROSYNTH workspace in `src/laboratories/neurosynth/SpikingSection.tsx`.

## 1. Purpose and scope

The model shows how **discrete presynaptic spikes drive postsynaptic neurons through current-based synapses** and how the postsynaptic membrane integrates that current with the project's existing LIF engine. It is a small hand-built feedforward circuit: three input spike trains (regular or Poisson) drive two output neurons.

It illustrates a spiking-network mechanism. It is **not** a cortical circuit, not a model of brain wiring, and does not demonstrate learning. Synapses are current-based and exponential; output neurons integrate with the same LIF threshold, reset, and refractory rule used in NEUROGENESIS.

## 2. Mathematical formulation

### 2.1 Synaptic model

Each input→output connection is a current-based exponential synapse with weight \(w\) (nA) and shared decay constant \(\tau_s = 10\) ms:

\[
\tau_s \frac{dI_s}{dt} = -I_s, \qquad I_s(t^+) = I_s(t^-) + w \quad \text{for each presynaptic spike.}
\]

An output neuron receives the summed synaptic current from its three inputs:

\[
I_{\text{syn}}(t) = \sum_{i=1}^{3} I_{s,i}(t).
\]

### 2.2 Output neurons (shared LIF engine)

Each output neuron is integrated by the LIF engine (`initializeLifSimulation`, `stepLif`, `getLifResults`) with the synaptic current held constant over each LIF step as its injected current. The fixed LIF parameters are:

| Symbol | Meaning | Value | Unit |
|---|---|---|---|
| \(V_{\text{rest}}\) | Resting potential | −70 | mV |
| \(V_{\text{th}}\) | Spike threshold | −55 | mV |
| \(V_{\text{reset}}\) | Reset potential | −75 | mV |
| \(R\) | Membrane resistance | 10 | MΩ |
| \(\tau_m\) | Membrane time constant | 20 | ms |
| \(\tau_{\text{ref}}\) | Refractory period | 2 | ms |

Because \(R I\) is in mV when \(R\) is in MΩ and \(I\) in nA, the subthreshold dynamics are the same LIF equations documented in `docs/science/lif-neuron-model.md` (exact subthreshold solution, interpolated threshold crossings, half-open refractory clamp). The synaptic current is replaced at every step, so only the passive and threshold/reset constants are used.

### 2.3 Discrete synaptic current recurrence

With timestep \(\Delta t =\) `settings.dt` (default 1 ms), the current over step \(k\) (from \(t_{k-1}\) to \(t_k = k\Delta t\)) is

\[
I_k = I_{k-1}\, e^{-\Delta t / \tau_s} + \sum_{t_e \in (t_{k-1},\, t_k]} w\, e^{-(t_k - t_e)/\tau_s}.
\]

The resulting \(I_k\) is held constant over the LIF step from \(t_{k-1}\) to \(t_k\). Because \(I_k\) includes every input spike in \((t_{k-1}, t_k]\), it is evaluated at the step end and then applied across the step ending at \(t_k\); a sub-step input spike can therefore affect the output membrane before its exact arrival time. This is a first-order end-boundary approximation of continuous drive, and smaller \(\Delta t\) resolves sub-step timing more finely.

### 2.4 Output firing rate

For each output neuron, output rate is the spike count divided by the duration in seconds: \(r = N_{\text{spikes}} / (\text{duration}/1000)\) Hz.

## 3. Parameter definitions and units

Units: time in ms, rate in Hz (spikes/s), weight and synaptic current in nA, membrane potential in mV (MΩ × nA = mV).

| Parameter | Key | Unit | Range | Default |
|---|---|---|---|---|
| Input spike trains | `inputMode` | — | `regular`, `poisson` | `regular` |
| Input 1 rate | `rate1Hz` | Hz | 5–200 | 40 |
| Input 2 rate | `rate2Hz` | Hz | 5–200 | 80 |
| Input 3 rate | `rate3Hz` | Hz | 5–200 | 120 |
| Weight input 1 → output 1 | `w11` | nA | −10–10 | 1 |
| Weight input 2 → output 1 | `w21` | nA | −10–10 | 1.5 |
| Weight input 3 → output 1 | `w31` | nA | −10–10 | 2 |
| Weight input 1 → output 2 | `w12` | nA | −10–10 | 1 |
| Weight input 2 → output 2 | `w22` | nA | −10–10 | 1.5 |
| Weight input 3 → output 2 | `w32` | nA | −10–10 | −2 |
| Poisson seed | `seed` | — | integer 0–4294967295 | 11 |

Weights are listed in output-major order: `w11, w21, w31` feed output 1; `w12, w22, w32` feed output 2. Positive weights are excitatory and negative weights inhibitory.

## 4. Defaults and settings

| Setting | Default |
|---|---|
| Inputs → outputs | 3 inputs → 2 output neurons |
| Input mode | Regular |
| Input rates | 40, 80, 120 Hz |
| Weights (output 1) | 1, 1.5, 2 nA |
| Weights (output 2) | 1, 1.5, −2 nA |
| Seed | 11 |
| Timestep `dt` | 1 ms (allowed 0.25–2 ms) |
| Duration | 200 ms (allowed 20–1000 ms) |
| Maximum steps | 4000 (`duration / dt`) |

The fixed LIF parameters and \(\tau_s = 10\) ms are constants, not user parameters.

## 5. Numerical method

1. Validate parameters and settings.
2. Generate the three input spike trains for the selected duration.
3. For each output neuron, compute the synaptic current trace with the documented recurrence (`computeSynapticCurrentTrace`, holding one current value per step).
4. Initialise a LIF simulation at resting potential and call `stepLif` once per step with a constant-current protocol whose amplitude is that step's synaptic current.
5. Read spike times, voltage samples (at \(t = k\Delta t\), length `stepCount + 1`), and splay the currents with a leading zero (`synapticCurrentsNa[0] = 0`) for plotting.
6. Return inputs, outputs, times, weights, rates, \(\tau_s\), `dtMs`, `durationMs`, `stepCount`, seed usage, and parameter snapshot.

The model is atomic: `initializeSpikingNetworkSimulation` computes the full result, `stepSpikingNetworkSimulation` validates `dt` and returns the state unchanged, and runs are synchronous. Output spikes inherit the LIF engine's interpolated crossing times, reset, and half-open refractory clamp.

## 6. Initialization

- **Output neurons** start at `restingPotential` (−70 mV) with no prior spikes and a LIF initial time of 0. The first step's synaptic current is the current over \((0, \Delta t]\).
- **Regular input trains** are deterministic: spike \(m\) of input \(i\) occurs at \((m + 0.5) \cdot 1000 / \text{rate}_i\) ms, for \(m = 0, 1, \ldots\), strictly before the duration. No random numbers are used.
- **Poisson input trains** are homogeneous Poisson processes with the selected rates, generated in input order 1, 2, 3. Each inter-arrival interval is \(-\ln(1 - u) \cdot 1000 / \text{rate}_i\) ms from successive `mulberry32(seed)` draws, starting at \(t = 0\). A guard limits each input to 100 000 draws.

## 7. Randomness and reproducibility

- **Regular mode:** no random numbers are drawn. The result declares `randomness: 'none'` and `seedUsed: null`; the simulation result stores `seed: 0` only for schema compatibility. The reproducibility record uses `randomness: 'deterministic'`, `seed: 0`, and `initialConditions: { inputMode: 'regular' }`.
- **Poisson mode:** `mulberry32(seed)` generates all three trains in input order. The result declares `randomness: 'seeded'` and `seedUsed = seed`; the record uses `randomness: 'seeded'`, `seed`, and `initialConditions: { inputMode: 'poisson' }`.
- The same configuration and seed reproduce the same spikes and voltages on the same runtime; results are not claimed to be bit-for-bit identical across platforms or engines.
- History entries store a compact summary (`inputMode`, rates, weights, seed usage, `dtMs`, `durationMs`, `tauSynMs`, input spike counts, output spike counts, output rates, first output spike times). Reopen reruns the engine and compares the recomputed summary with the stored summary using tolerance `1e-9`.
- The history codec enforces randomness agreement: a `'seeded'` summary needs a seeded record with the same seed, and a `'none'` summary needs `seedUsed: null` and a non-seeded record.

## 8. Validation rules

- `inputMode`: `regular` or `poisson`.
- Each rate: finite and in 5–200 Hz.
- Each weight: finite and in −10 to +10 nA.
- `seed`: integer 0–4294967295 (required by the schema even in regular mode, where it is unused).
- Settings: `unit` must be `'ms'`; `dt` finite and 0.25–2 ms; `duration` finite and 20–1000 ms; `duration / dt` must be an integer number of steps and at most 4000.
- `runSpikingNetworkSimulation` throws on an invalid configuration; the workspace blocks Run and shows field-level messages.

## 9. Expected qualitative behaviour

- **Default regular mode** (40/80/120 Hz, 200 ms, `dt = 1` ms): inputs fire 8, 16, and 24 spikes. Output 1 receives strong excitatory drive and fires 14 spikes, with its first spike at about 18.64 ms; output 2 has the same first two weights but a strong inhibitory third weight (−2 nA) and stays silent (0 spikes).
- **Default Poisson mode** (seed 11): the same rates generate different random trains (9, 19, 27 spikes), output 1 fires 15 spikes with its first spike near 15.97 ms, and output 2 stays silent.
- **Zero weights:** output neurons stay at rest and emit no spikes (pure LIF passive response).
- **Inhibitory weights:** negative weights can hyperpolarise or silence an output; making a weight less inhibitory or increasing excitatory drive raises firing.
- **Timestep:** smaller `dt` resolves sub-step spike timing more finely; the synaptic current is approximated as constant over each LIF step.
- **Rate interpretation:** output rate is a whole-duration estimate \(N/(\text{duration}/1000)\), not a windowed rate.

## 10. Verification tests

Unit tests: `tests/unit/spiking-network.test.ts` (10 tests):

- stable identity and valid fixed LIF parameter set;
- deterministic regular trains with documented half-period offsets;
- seeded Poisson trains: deterministic per seed, different across seeds;
- exact synaptic current decay and event increments;
- LIF reuse: zero weights leave output neurons at rest with no spikes;
- hand-driven LIF integration comparison for a fixed synaptic current and recorded spikes;
- default network with selective output firing (default counts and first-spike value);
- inhibitory silencing and stronger-drive effects;
- validation of parameters, settings, and configuration;
- timestep variations and batch `initialize`, `step`, `getResults` consistency.

Additional coverage: `tests/unit/history-m3.test.ts`, `tests/unit/model-registry.test.ts`, `tests/integration/neurosynth-workspace.test.tsx` (empty state, regular and Poisson runs, history, reopen), `tests/e2e/smoke.spec.ts` (desktop regular/Poisson run, invalid weight, mobile), and the responsive loop.

## 11. Scientific references

- `maass-1997` — Maass (1997), networks of spiking neurons as a model class.
- `gerstner-2014` — Gerstner et al. (2014), spiking neuron models and synaptic dynamics.
- `dayan-abbott-2001` — Dayan & Abbott (2001), textbook coverage of synaptic models and neural coding.
- `kandel-2021` — Kandel et al. (2021), principles of neural science background (synapses and neuronal signalling).

All four are checked entries in `src/research/referenceRegistry.ts`; `kandel-2021` has no DOI.

## 12. Assumptions and limitations

The model's registered `limitations` list is shown next to the results and stored in every record:

1. A hand-built feedforward network of three inputs and two output neurons. It is not a cortical circuit and says nothing about how the brain is wired.
2. Synapses are current-based and exponential with a fixed 10 ms decay. There is no conductance-based reversal potential, short-term plasticity, or inhibition beyond negative weights.
3. Input spikes arrive with no jitter beyond the selected train; Poisson trains are homogeneous and independent (no shared drive or correlations).
4. Synaptic current is held constant over each LIF timestep, so sub-step input timing is approximated. Smaller `dt` resolves it more finely.
5. Output neurons do not adapt, oscillate, or connect to each other; all spikes come from the shared LIF threshold and reset rule.
6. Output firing is a deterministic consequence of the inputs and weights (given the seed for Poisson mode). It does not demonstrate learning.

Additional scope notes: weights are in nA per spike (current amplitude, not conductance), the network has no plasticity, and the output rate is a simple spike count over the whole simulated duration.
