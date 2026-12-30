# NEUROVERSE — Scientific Methodology

This document describes the mathematical and computational methods actually implemented in NEUROVERSE 1.0.0, their assumptions, and where each implementation is a simplified teaching approximation rather than a complete scientific model. It matches the source code in `src/engine/` and the detailed notes in `docs/science/`. Equation rendering uses standard notation; the application itself uses plain text and accessible MathML-free labels for readability.

## 1. Scope and integrity rules

NEUROVERSE registers **ten models** (all version 1.0.0) across eight model laboratories; NEUROSCAPE is an anatomy explorer and registers no model. The engine specification version is 0.2.0 and the application version is 1.0.0.

The scientific rules applied throughout the project are:

1. **Models are simplified and say so.** Every laboratory shows its assumptions, numerical method and limitations next to its results.
2. **No fabricated results.** No curve, metric or table appears before a run. A failed or invalid run produces an explicit error or a missing value, never a substituted one.
3. **Explicit randomness only.** Randomness uses the deterministic `mulberry32` generator from an explicit seed. Deterministic modes consume no randomness and record `seedUsed: null`.
4. **Synthetic data are labelled.** WAVES and Signal Lab outputs are synthetic; the label "Synthetic signal · Educational model · Not clinical EEG" is shown in every state.
5. **Grounded interpretation.** Interpretation text is tied to the model definition and observed output. It does not claim biological or clinical meaning that the model cannot support.
6. **Verified references only.** Scientific references are stable IDs in `src/research/referenceRegistry.ts`; 36 entries are curated and checked. No citation is generated or invented at runtime.
7. **Reproducibility has a scope.** A seeded run repeats with the same configuration on the same runtime. Bit-identical output across platforms, browsers or engine versions is not guaranteed.

### Established science versus simplified implementation

| Topic | Established scientific concept | What NEUROVERSE implements |
|---|---|---|
| Neuron excitability | Hodgkin–Huxley (1952) conductance-based action potentials | Leaky integrate-and-fire point neuron with exact subthreshold integration, hard threshold and refractory clamp |
| Synaptic plasticity | Timing-dependent plasticity (Markram et al. 1997; Bi & Poo 1998; Caporale & Dan 2008) | Single pair-based additive STDP rule with all-to-all pairing and hard bounds |
| Associative memory | Hopfield (1982) recurrent attractor networks | Fully connected binary Hopfield network, one-shot Hebbian weights, asynchronous update, seeded cue corruption |
| Artificial networks | Multilayer perceptrons and backpropagation (Rumelhart, Hinton & Williams 1986) | One-hidden-layer sigmoid/tanh network, full-batch gradient descent, fixed teaching sets |
| Spiking networks | Current-based synaptic drive of spiking neurons (Maass 1997; Gerstner et al. 2014) | Fixed 3→2 current-based exponential synapses driving LIF output neurons |
| Neural coding | Rate and temporal coding are complementary | Two constructed 400 ms spike trains and a half-open window rate comparison |
| Decision making | Sequential sampling and diffusion models (Ratcliff 1978; Ratcliff & McKoon 2008; Gold & Shadlen 2007; Bogacz et al. 2006) | One-dimensional drift diffusion with Euler–Maruyama integration, symmetric bounds and timeouts |
| Basal ganglia | Direct/indirect pathway balance and dopamine modulation (Albin et al. 1989; DeLong 1990; Gerfen & Surmeier 2011) | Seven-population rectified rate circuit with eleven sign-fixed connections and a dopamine gain factor |
| Neural signals | Discrete Fourier analysis and windowing (Cooley & Tukey 1965; Harris 1978; Oppenheim & Schafer 2010) | Synthetic sinusoid-plus-noise signals, radix-2 FFT, Hann/Hamming/rectangular windows, amplitude spectrum, PSD, STFT, zero-phase frequency mask |
| Neurotransmission | Release, clearance and receptor binding (Kandel et al. 2021; Destexhe et al. 1994) | Single-compartment first-order clearance and equilibrium occupancy in arbitrary units |
| Neuroanatomy | Regional anatomy and systems-level connectivity (Kandel et al. 2021; Purves et al. 2018) | Curated 10-region schematic dataset with 18 typed connections and 5 guided paths; not an atlas |

## 2. NEUROGENESIS — Leaky integrate-and-fire neuron (`neurogenesis-lif`)

### Equations

For a single isopotential compartment with injected current `I(t)`:

```
τ_m · dV/dt = −(V − V_rest) + R · I(t)
```

- `V`: membrane potential (mV)
- `V_rest`, `V_th`, `V_reset`: resting, threshold and reset potentials (mV)
- `τ_m`: membrane time constant (ms)
- `R`: membrane resistance (MΩ)
- `τ_ref`: refractory period (ms)
- `I(t)`: piecewise-constant injected current (nA); `MΩ × nA = mV`, so units are consistent.

For a constant current over an interval `Δt`, the engine uses the **exact subthreshold solution** rather than Euler integration:

```
V_∞ = V_rest + R·I
V(t + Δt) = V_∞ + (V(t) − V_∞) · exp(−Δt / τ_m)
```

A crossing can occur inside the step only when `V_∞ > V_th` and `V(t) < V_th`. The crossing offset is

```
t_cross = −τ_m · ln( (V_th − V_∞) / (V(t) − V_∞) )
```

and is accepted only when the ratio is finite and strictly between 0 and 1. The spike is recorded at the interpolated time `t + t_cross`, the voltage resets to `V_reset`, and the refractory clamp starts. The refractory interval `[t_spike, t_spike + τ_ref)` is half-open; the voltage is held at `V_reset` during it, and integration resumes from `V_reset` immediately after it. If `V_∞ = V_th`, the neuron approaches threshold asymptotically and produces no spike.

### Defaults and assumptions

| Parameter | Default | Unit |
|---|---:|---|
| Resting potential | −70 | mV |
| Spike threshold | −55 | mV |
| Reset potential | −75 | mV |
| Membrane resistance | 10 | MΩ |
| Membrane time constant | 20 | ms |
| Refractory period | 2 | ms |

Input is either a step current or a rectangular pulse; the default step run produces 8 spikes. Parameters are illustrative teaching values, not universal constants. **Simplifications:** no ion-channel kinetics, action-potential waveform, dendrites, synaptic conductances, adaptation or noise. The value of the model is that its subthreshold dynamics have a closed-form solution that can be checked analytically (LIF foundations: Abbott 1999; Gerstner et al. 2014; biophysical context: Hodgkin & Huxley 1952; Kandel et al. 2021).

## 3. MEMORA — Pair-based STDP (`memora-stdp`)

With `Δt = t_post − t_pre`:

```
Δw = +A_+ · exp(−Δt / τ_+)     for Δt > 0   (potentiation)
Δw = −A_− · exp( Δt / τ_−)     for Δt < 0   (depression)
Δw = 0                          for Δt = 0
w_new = clip(w + Δw, w_min, w_max)
```

Defaults are illustrative: `A_+ = A_− = 0.05`, `τ_+ = τ_− = 20 ms`, initial weight 0.5, bounds `[0, 1]`. The live single-pair view evaluates the rule directly: at `Δt = +10 ms`, `Δw = +0.0303` and `w = 0.5303`.

The recorded protocol applies **all-to-all pairing**: every presynaptic spike is paired with every postsynaptic spike, ordered by the later spike with ties broken by presynaptic then postsynaptic, and the weight is clipped after every pair. With default pre-spike times `[10, 30, 50]` ms and post-spike times `[25, 45, 65]` ms, the protocol has 9 pairs (6 potentiating, 3 depressing) and ends at weight ≈ 0.4992.

**Simplifications:** one phenomenological pair rule, additive amplitude, hard bounds and a single synapse. Triplet rules, nearest-neighbour pairing, weight-dependent plasticity, calcium dynamics and neuromodulation are not modelled. Background: Hebb (1949); Bliss & Lømo (1973); Markram et al. (1997); Bi & Poo (1998); Song, Miller & Abbott (2000); Caporale & Dan (2008).

## 4. MEMORA — Hopfield associative memory (`memora-hopfield`)

Patterns are bipolar vectors `x^μ ∈ {−1, +1}^N` on even grids (workspace selector 6, 8, 10, 12; valid grid sizes 4–12), with up to 6 stored patterns. Weights are one-shot Hebbian:

```
w_ij = (1/N) · Σ_μ x_i^μ x_j^μ   for i ≠ j,   w_ii = 0,   w_ij = w_ji
```

The local field is `h_i = Σ_j w_ij s_j`, and asynchronous updates set `s_i ← sign(h_i)`, keeping the current state when `h_i = 0`. The energy is

```
E = −(1/2) · Σ_i Σ_j w_ij s_i s_j
```

Under asynchronous updates, a flip never increases the energy under the documented tie rule; synchronous updates have no such guarantee. A retrieval cue is produced from the target pattern by flipping each bit independently with probability `p` using `mulberry32(seed)`. Retrieval reports **exact recall only when the retrieved pattern equals the target bit for bit**; convergence to a stable pattern is reported separately and is not treated as recall. Metrics include retrieval accuracy, Hamming distance and the energy trace.

**Simplifications:** binary units, symmetric weights, a small number of patterns, no plasticity during retrieval and no spiking. Capacity and interference are teaching demonstrations for a small `N`, not a study of human memory. Background: Hopfield (1982); Amit, Gutfreund & Sompolinsky (1985); Hertz, Krogh & Palmer (1991).

## 5. NEUROSYNTH — Artificial feedforward network (`neurosynth-artificial-network`)

A fully connected network with 1–4 inputs, one hidden layer of 1–8 units, and 1–4 outputs, with sigmoid or tanh activation in both layers:

```
a_j = f( Σ_i w_ji x_i + b_j )
L = (1 / (2N)) · Σ_n Σ_j (a_j^(n) − y_j^(n))^2
w ← w − η · ∂L/∂w        (full-batch gradient descent, one update per epoch)
```

Weights start from deterministic Xavier-uniform initialisation, `w ~ U[−L, L]` with `L = √(6 / (fanIn + fanOut))`, drawn from `mulberry32(initSeed)` in the order hidden weights then output weights; biases start at zero. Backpropagation uses the analytic gradients of the loss. Defaults: 2 inputs, 4 hidden units, 1 output, tanh, XOR dataset, learning rate `η = 0.5`, 800 epochs, initialisation seed 7. The default run reaches 100 % accuracy on the four XOR samples. Two fixed four-sample teaching sets are available: XOR (2 inputs, 1 output) and two diagonal clusters (any supported dimensions, one-hot targets). Results show initial and final loss, a sampled loss curve, accuracy, parameter count, a prediction table and, for two-input networks, a 33 × 33 decision-boundary grid over `[−0.25, 1.25]^2`.

**Simplifications:** one hidden layer, fixed noise-free samples, no regularisation, no stochastic gradients, no convolutional or recurrent structure. It is a teaching example, not a model of the brain or a benchmark. The Network Playground additionally visualises the actual arrays (forward activations, pre-activations, gradients, weight updates and epoch training) without adding a new model. Background: McCulloch & Pitts (1943); Rosenblatt (1958); Rumelhart, Hinton & Williams (1986); Hertz, Krogh & Palmer (1991).

## 6. NEUROSYNTH — Current-based spiking network (`neurosynth-spiking-network`)

Three input spike trains (regular or seeded Poisson, 5–200 Hz; defaults 40, 80, 120 Hz) drive two output neurons through current-based exponential synapses:

```
τ_s · dI_s/dt = −I_s,   I_s(t^+) = I_s(t^−) + w,   τ_s = 10 ms,   w in nA
```

For a step `Δt`, the synaptic current at the step end is evaluated with the exact recurrence

```
I_k = I_(k−1) · exp(−Δt/τ_s) + Σ_{t_e ∈ (t_(k−1), t_k]} w · exp(−(t_k − t_e)/τ_s)
```

and injected over the step ending at `t_k` into the project's LIF engine (rest −70 mV, threshold −55 mV, reset −75 mV, `R = 10 MΩ`, `τ_m = 20 ms`, `τ_ref = 2 ms`). The regular input is deterministic and consumes no randomness; Poisson trains use `mulberry32(seed)`. The default 200 ms regular run gives 8 / 16 / 24 input spikes, 14 / 0 output spikes, and a first output-1 spike at approximately 18.64 ms.

**Simplifications:** current-based rather than conductance-based synapses, fixed synaptic weights, fixed architecture, no plasticity, and sub-step input spike timing approximated at the step end. Background: Maass (1997); Destexhe, Mainen & Sejnowski (1994); Gerstner et al. (2014).

## 7. NEUROSYNTH — Rate versus spike-timing coding (`neurosynth-rate-vs-timing`)

A firing-rate estimate in a half-open observation window `[t_start, t_start + T)` is

```
r = N / (T / 1000)        [Hz],   N = number of spikes with t_start ≤ t_i < t_start + T
```

while the timing description is the spike-time set `S = {t_1, …, t_n}` (with interspike intervals). Two constructed 400 ms trains each contain 8 spikes: a regular train at 25, 75, …, 375 ms and a bursty train at 20, 30, 40, 50, 300, 310, 320, 330 ms. Over the whole window both read 20 Hz. Over `0–100 ms`, the regular train reads 2 spikes / 20 Hz and the bursty train 4 spikes / 40 Hz; over `200–300 ms` the bursty train reads 0 Hz. A fixed reference sweep covers 0–100, 0–200, 0–400, 100–400 and 200–300 ms. The section explains that rate and timing descriptions are complementary, not mutually exclusive. Background: Gerstner et al. (2014); Dayan & Abbott (2001).

## 8. COGNITION — Drift diffusion model (`cognition-ddm`)

The continuous two-choice evidence-accumulation process is

```
dx = v · dt + σ · dW_t,    x(0) = (2z − 1) · a,    decision when x ≥ +a or x ≤ −a
```

with drift `v` (evidence/s), diffusion `σ` (evidence/√s), boundary separation `a`, relative starting point `z ∈ (0.05, 0.95)`, non-decision time `t_er`, timestep `dt`, maximum duration, trial count and seed. Integration is Euler–Maruyama:

```
x_(k+1) = x_k + v·Δt + σ·√Δt · ε_k
ε_k = √(−2 ln u_1) · cos(2π u_2)
```

where `u_1, u_2` are successive draws from `mulberry32(seed)` (Box–Muller cosine form, two draws per step, shared across trials in order). Decision time is `k·Δt` at the first step at which a boundary is reached; reaction time is `DT + t_er` for completed trials. A trial that reaches neither boundary by the maximum duration **times out**: its decision and reaction times are `null`, and it is excluded from decision-time and reaction-time statistics while remaining in the timeout count and proportion. With `σ = 0` no random numbers are drawn; the run is deterministic and the seed is marked unused. Step limits: at most 100,000 steps per trial and 2,000,000 steps in total.

Defaults: `v = 1.2` ev/s, `σ = 1.5` ev/√s, `a = 1.2` ev, `z = 0.5`, `t_er = 250 ms`, 100 trials, seed 42, `Δt = 1 ms`, maximum 2000 ms. The default multi-trial run gives 81 upper, 17 lower and 2 timeouts, mean decision time 553.11 ms and mean reaction time 803.11 ms (over the 98 completed trials); trial 1 reaches the upper bound at DT 1256 ms (RT 1506 ms).

**Simplifications:** one decision variable, symmetric constant boundaries, constant parameters within a trial, independent trials and no within-step interpolation. Competing accumulators, across-trial variability and urgency signals are not modelled. Simulations are not participant data. Background: Ratcliff (1978); Ratcliff & McKoon (2008); Gold & Shadlen (2007); Bogacz et al. (2006).

## 9. NEUROPATH — Reduced basal ganglia rate circuit (`neuropath-basal-ganglia`)

Seven populations (cortex, direct striatum, indirect striatum, GPe, STN, GPi/SNr, thalamus) follow the rectified rate equation

```
τ_i · dr_i/dt = −r_i + max(0, Σ_j w_ij r_j + I_i)
```

with eleven sign-fixed connections and explicit Euler integration with an integer step count (Δt 0.25–2 ms, duration 100–5000 ms, at most 20,000 steps). Parameters: cortical input `u`, direct-pathway gain `g_D1`, indirect-pathway gain `g_D2`, STN drive `g_STN`, and effective dopamine modulation `d`. Dopamine scales cortical drive to the direct striatum by `d` and to the indirect striatum by `1.5 − 0.5·d`. Five presets: Baseline, Reduced dopamine modulation (`d = 0.35`), Stronger direct-pathway drive, Weaker direct-pathway drive and Stronger indirect-pathway drive. The model is deterministic (`randomness: 'deterministic'`, seed 0 for schema compatibility).

Defaults: `u = g_D1 = g_D2 = g_STN = d = 1`, `Δt = 1 ms`, 1000 ms, `r(0) = 0`. The baseline settles at cortex 1.288, direct 0.902, indirect 0.770, GPe 0.330, STN 0.808, GPi/SNr 0.529 and thalamus 0.577 a.u. The reduced-dopamine preset raises GPi/SNr output to ≈ 1.094 and lowers thalamus to ≈ 0.125 a.u.

**General neural circuit builder.** The Circuit Builder uses the same deterministic rectified-rate model with a general network:

```
r_i ← r_i + (Δt / τ_i) · ( max(0, Σ_j w_ij r_j + I_i) − r_i )
```

with activity clamped at zero after each step. Signed connections store a weight magnitude and an excitatory (+w) or inhibitory (−w) sign. Constraints: up to 10 populations and 24 connections; weight magnitude 0.05–2; `τ` 5–50 ms; external input and initial activity 0–2 a.u.; unique IDs and names; distinct endpoints; no duplicate or self-connections; supported timestep and duration values with at most 20,000 steps. Every proposed edit is validated before it is applied, so an invalid circuit never reaches the engine. The basal ganglia baseline preset reproduces the fixed model exactly at baseline parameters; two smaller presets (cortico-thalamic relay, reciprocal cortex–thalamus loop) are included. Builder runs never write per-lab history.

**Simplifications:** lumped populations, no spiking, no oscillations or delays, no plasticity, no motor output and no disease model. It is **not a model of Parkinson's disease** and not for clinical use. Background: Albin, Young & Penney (1989); DeLong (1990); Gerfen & Surmeier (2011); Kandel et al. (2021).

## 10. WAVES — Synthetic neural signals and spectral analysis (`waves-synthetic-spectrum`)

### Signal generation

Samples are generated at `t_n = n / f_s`, `n = 0 … N−1`, with `N = f_s · T`:

```
x(t_n) = Σ_k A_k · sin(2π f_k t_n + φ_k) + ε(t_n)
```

Sample rates are 256, 512, 1024 and 2048 Hz; durations are 1, 2, 4 and 8 s. Every combination gives a power-of-two `N` (256–16384), so the radix-2 FFT is applied directly without zero-padding. Nyquist is `f_s/2`; frequency resolution is `Δf = f_s/N = 1/T`. When `σ > 0`, each sample consumes two successive `mulberry32(seed)` draws and adds `ε = σ·√(−2 ln u_1)·cos(2π u_2)`; when `σ = 0`, no random number is drawn.

### Windowing, FFT, amplitude spectrum and PSD

The full record is multiplied by a **periodic** window: Hann `w[n] = 0.5(1 − cos(2πn/N))` (coherent gain 0.5), Hamming `0.54 − 0.46 cos(2πn/N)` (gain 0.54), or rectangular (gain 1). The windowed DFT is

```
X[k] = Σ_(n=0)^(N−1) w[n] x[n] e^(−i 2π k n / N),    f_k = k f_s / N
```

With `c_k = 1` for DC and Nyquist and `c_k = 2` otherwise:

```
single-sided amplitude:   A[k] = c_k · |X[k]| / (N · CG)
single-sided PSD:         P[k] = c_k · |X[k]|² / ( f_s · Σ_n w[n]² )   [mV²/Hz]
```

The amplitude spectrum is not a power density; the PSD integrates (over frequency) to approximate the window-weighted mean-square amplitude. Peak detection on the amplitude spectrum uses local maxima excluding DC, keeps peaks of at least 15 % of the strongest non-DC bin, and returns the six strongest peaks sorted by frequency (frequencies at bin centres, ±Δf/2 of a true component).

### Frequency bands, filtering and spectrogram

Band power sums the PSD over half-open bins and multiplies by `Δf`:

| Band | Range (Hz) | Bin rule |
|---|---|---|
| Delta | 0.5–4 | `0.5 ≤ f_k < 4` |
| Theta | 4–8 | `4 ≤ f_k < 8` |
| Alpha | 8–13 | `8 ≤ f_k < 13` |
| Beta | 13–30 | `13 ≤ f_k < 30` |
| Gamma | 30–100 | `30 ≤ f_k < 100` |

A bin on a boundary belongs to the upper band. Bins between DC and 0.5 Hz and above 100 Hz are reported as **Unassigned**, so shares sum to 100 %. These boundaries are conventional approximations, not markers of a mental state or function.

The optional filter is a **zero-phase raised-cosine frequency mask** applied to the FFT bins of the whole record (1 Hz half-width per edge, 2 Hz transition; band-pass gain is 0.5 at each cutoff), then inverse-transformed; the real part is the analysed signal. It is circular (edge wrap-around is possible), does not delay the signal, and is applied before all statistics, spectra and the spectrogram. A band must be at least 2 Hz wide.

The spectrogram is an STFT of the analysed signal: periodic Hann window of `L = f_s/2` samples (0.5 s), hop `L/4` (0.125 s), full frames only, frame-centre times 0.25 s to `T − 0.25 s`, bin spacing `Δf_STFT = 2 Hz`, and single-sided coherent-gain-corrected amplitudes displayed on a −60 to 0 dB colour scale relative to the maximum cell. With the default 2 s record at 512 Hz there are 13 frames (window 256 samples, hop 64).

Defaults: 6, 10 and 25 Hz components with amplitudes 0.7, 1.0 and 0.4 mV, noise 0.15 mV, seed 7, sample rate 512 Hz, duration 2 s, Hann window, no filter. The detected peaks are 6, 10 and 25 Hz with 10 Hz dominant.

**Simplifications:** stationary sums of at most four sinusoids plus white Gaussian noise; not clinical EEG, not volume-conducted EEG and not a cortical-column model. The Jansen–Rit model (Jansen & Rit 1995) is a deferred future direction, not implemented. Background: Cooley & Tukey (1965); Harris (1978); Oppenheim & Schafer (2010); Nunez & Srinivasan (2006); Buzsáki & Draguhn (2004).

## 11. Signal Lab — Multichannel signal analysis

Signal Lab (inside WAVES) builds **two to four** independent synthetic channels from 1–3 sinusoids per channel plus optional seeded Gaussian noise, with per-channel names and optional metadata notes (for example, a synthetic-proxy description — never a clinical label). It supports weighted mixing, windowed FFT amplitude/PSD (using the WAVES signal utilities), conventional band summaries, spectrogram comparison, the zero-phase raised-cosine filter, a seeded noise-level experiment and a synthetic event-related averaging demonstration. All data are synthetic. Sampling, Nyquist, resolution, windowing, leakage, filtering and averaging limits are stated in the interface.

For every unordered channel pair `(A, B)`, the **mean-centred normalized cross-correlation** is evaluated at integer lags with at least 50 % overlap (`|lag| ≤ floor(N/2)`):

```
r_AB(lag) = Σ_t (A[t] − Ā)(B[t + lag] − B̄) / sqrt( Σ_t (A[t] − Ā)² · Σ_t (B[t] − B̄)² )
```

The best lag maximises `|r_AB|`; ties break to the smaller `|lag|` and then to the negative lag. A positive lag means the pattern in A appears later in B (B follows A). The zero-lag coefficient is shown alongside the best lag. Zero-variance signals report an undefined coefficient instead of inventing a value. Cross-correlation here is a descriptive similarity measure for synthetic signals only; it is **not** evidence of anatomical or functional connectivity or of directed influence.

Exports: JSON (`neuroverse.signal-lab`, export schema 1) with configuration, provenance, frequency assumptions and the current summary when up to date; CSV of analysed samples (time in s, amplitude in mV); and research packages. Imports are validated as data only, replace the form, clear displayed results and require an explicit Run.

## 12. NEUROCHEM — Neurotransmitter release, clearance and receptor occupancy (`neurochem-release-occupancy`)

```
dC/dt = R(t) − k_c · C,    R(t) = R on [t_on, t_on + T_p), otherwise 0
θ = C / (K_d + C)
```

`C` is concentration (a.u.), `R` the release magnitude (a.u./s), `k_c` the first-order clearance rate (1/s), `K_d` the dissociation constant (a.u.) and `θ` the equilibrium receptor occupancy (fraction). Each step is solved **exactly** for constant `R`, splitting intervals at the pulse edges:

- during release: `C(t + Δt) = R/k_c + (C(t) − R/k_c)·exp(−k_c Δt)`
- after release: `C(t + Δt) = C(t)·exp(−k_c Δt)`

Defaults: `R = 2` a.u./s, `t_on = 100 ms`, `T_p = 50 ms`, `k_c = 2` /s, `K_d = 0.5` a.u., `Δt = 1 ms`, duration 2000 ms. The default run reaches a peak concentration of 0.09516 a.u. at 150 ms, peak occupancy 15.99 %, half-recovery 497 ms and final concentration 0.002353 a.u. With zero release, concentration and occupancy stay at zero throughout and half-recovery is reported as not reached. Five presets are provided: Baseline, Brief high release, Slow clearance, Fast clearance and Lower receptor affinity.

A separate tabs section adds six qualitative neurotransmitter profiles (dopamine, serotonin, acetylcholine, GABA, glutamate, norepinephrine), an ionotropic-versus-metabotropic receptor guide and a labelled schematic. Profiles are teaching content, not model parameters.

**Simplifications:** one compartment, one rectangular pulse, first-order clearance, instantaneous equilibrium occupancy, no reuptake, enzymes, diffusion, desensitisation or downstream signalling; arbitrary units (a.u.), not doses or measured concentrations; not medical advice. Background: Kandel et al. (2021); Destexhe, Mainen & Sejnowski (1994); Purves et al. (2018).

## 13. NEUROSCAPE — Curated anatomy and connectivity explorer

NEUROSCAPE has no equation and no model registration. It is a curated dataset (`BRAIN_REGIONS`, `BRAIN_CONNECTIONS`, `BRAIN_GUIDED_PATHS`) paired with a lazy 3D viewer and an accessible list-based navigator.

- **10 regions:** four cortical lobes, cerebellum, brainstem, hippocampus, amygdala, thalamus and basal ganglia. Nine are represented bilaterally and the brainstem is midline.
- **Structure classes:** cortical lobe, cerebellum, brainstem or deep structure. The class, hemisphere wording and display-centre mean appear in region detail and in the WebGL fallback.
- **18 connections:** 14 anatomical, 3 simplified educational pathways and 1 functional association (hippocampus · parietal lobe, explicitly labelled as *not* a direct anatomical connection).
- **5 guided paths:** basal ganglia loop, visual streams, cerebellar loop, hippocampal loop and amygdala network.
- **Display-coordinate caveat:** coordinates are schematic display units, not millimetres and not MNI or Talairach space.
- **Atlas consistency audit:** checks internal consistency only (unique IDs, complete metadata, valid group/class combinations, mirrored bilateral shapes, midline placement, finite in-bounds display centres and radii, valid distinct connection endpoints, connection-type wording, valid guided-path references). It does not validate anatomy against a stereotaxic atlas or clinical source.

The 3D viewer is a procedural schematic (folded cortical shell, cerebellum, brainstem and deep-structure volumes) rendered with Three.js and React Three Fiber in a lazy chunk. When WebGL is unavailable, a complete non-3D navigator and atlas summary remain usable. **NEUROSCAPE must not be used for diagnosis, surgery or any clinical decision.**

## 14. Parameter sweeps, replicate statistics and sensitivity

### One-dimensional sweeps

Parameter Lab sweeps only an explicit allowlist of scientifically meaningful numeric parameters per model (`SWEEP_PARAMETER_METADATA`): model version, unit, bounds, precision/integer rule, constraints, supported metrics and interpretation notes. Identifiers, seeds, timestamps, counters and non-numeric fields are excluded. Every point calls the real experiment adapter with only the swept parameter changed and all other parameters fixed. At most 25 points per sweep. Each point stores the actual value, seed applied and used, status, error if any, metrics, actual summary, and execution metadata. Failed points receive no substituted values and break chart lines. Points are drawn only from the actual sampled grid; no interpolation is added.

**Seed policy and replicates.** For stochastic models the user chooses a fixed or incrementing seed policy and a replicate count of 1–5. With `R` replicates, replicate `r` at point `i` uses:

```
fixed policy:        seed = baseSeed + r
incrementing policy: seed = baseSeed + i · R + r
```

Deterministic models accept only one replicate, because repeating an identical deterministic configuration produces identical output and is not an independent sample. When `R > 1`, each point reports per-metric `n` (completed finite replicates), mean, sample standard deviation (denominator `n − 1`, only when `n ≥ 2`), median, minimum, maximum and a labelled two-sided descriptive 95 % t-interval (tabulated critical values for 1–30 degrees of freedom). Point metrics and plotted values are the mean over completed replicates. Failed replicates are never imputed. Charts show uncertainty bands when intervals exist; a statistics table lists every replicate summary. These intervals are descriptive summaries of simulated runs, not biological confidence intervals.

**Sensitivity.** Adjacent-point finite differences `Δy/Δx` are computed on the sampled grid. Normalized sensitivity `(Δy/y_left)/(Δx/x_left)` is reported only when both left-hand reference values are non-zero. Sensitivity is a local slope on the chosen grid; it is not causation. A normalized sensitivity ranking orders output metrics by mean absolute normalized sensitivity, with the number of intervals used, maximum absolute normalized sensitivity and net direction.

### Two-parameter grids

A grid varies two approved parameters together (2–8 points per axis, at most 25 cells, row-major with X outer and Y inner), using the same seeded point runner and replicate policy. Cells store actual status, values, per-cell metrics (mean over replicates when multi-seed), replicate summaries and instrumented errors. Failed or missing cells are shown with hatching and explicit messages; nothing is interpolated. Derived summaries:

- marginal means over completed finite cells on each axis;
- main-effect ranges (maximum minus minimum marginal mean) and a largest-marginal-range indicator;
- an additive residual `max |cell − (grand mean + X effect + Y effect)|`, computed **only for complete grids**.

Grids are exported and imported as `neuroverse.two-parameter-sweep` JSON only; they are not added to the sweep library and never write run history. Sweeps and grids validate inputs, keep provenance (model ID/version, parameter metadata snapshot, seed policy, replicate count, app and engine versions, references, limitations) and run synchronously in the browser.

**Limits:** grids with fewer than three points per axis cannot resolve curvature; the summaries are descriptive, not causal or formal interaction tests; and a two-point sweep demonstrates a local slope only.

## 15. Reproducibility, provenance and research packages

- **Records.** Every run builds a reproducibility record with model ID and version, parameters, settings, seed, randomness policy (`none`, `deterministic` or `seeded`), engine spec version, application version and execution status. Saved experiments are schema-1 records with parameters, settings, initial condition, seed, stored outputs, summary, compact chart series, limitations and reference IDs.
- **Seeded randomness.** Only `mulberry32` is used, and only where a model consumes randomness (Hopfield cue flips, WAVES/Signal Lab noise, artificial-network initialisation, Poisson spike trains, DDM increments). Zero-noise or deterministic modes draw nothing and record `seedUsed: null`.
- **Experiment export/import.** The `neuroverse.experiment` envelope (export schema 1) includes the application version, engine spec version, export timestamp and the complete record. Import parses JSON as data only, validates strictly and never executes a model. Valid imports are labelled **Imported · not recomputed**; only an explicit **Recompute** runs the current engine and labels the record **Recomputed**. Files from unavailable models or model versions are preserved as **Archived** records (inspection only; recompute and duplicate are disabled).
- **Comparison.** Two experiment records are compared directly only when both are completed, share the same model ID and version, and pass output-schema checks. The comparison shows actual metrics, numeric summary deltas (B − A), differing configuration rows and differences between stored compact series. Different models or versions are refused with an explanation; no cross-model metric is invented. Sweep comparison similarly requires matching model, version, swept parameter, sampled grid and metric schema.
- **Research packages.** `neuroverse.research-package` schema 1 bundles identity, research question and hypothesis, configuration, seed/randomness policy, stored outputs and compact series (at most 240 points per series), provenance, methods, limitations, references and an optional Markdown report (at most 200,000 characters). Subjects can be a saved experiment, a Signal Lab configuration or a circuit configuration. Limits: 1,500,000 characters per package and 16 packages in the local library.
- **Configuration hash.** The hash is 64-bit FNV-1a over canonical JSON of the configuration only (sorted keys, `undefined` omitted, arrays in order, domain-separation tags per subject kind), rendered as 16 lowercase hex characters. It is an **integrity check, not a cryptographic signature**. A mismatch between stored and recomputed hash rejects the import. Stored outputs are checked by output validation and recompute comparison, not by this hash.
- **Origin labels.** `original` (Original stored results), `imported` (Imported stored results), `recomputed` (Recomputed results, with `recomputeMatchesStored`) and `archived` (Archived / unsupported stored results). Importing a package clears any prior recomputation claim (`recomputedAt`, `recomputeMatchesStored`), adds a provenance note that the claim was not verified on import, and regenerates a carried report from the normalised imported provenance. Explicit recompute re-runs the engine on the packaged configuration, compares fresh and stored outputs with relative/absolute tolerance 1e-9, replaces stored outputs, keeps the package ID and records whether they matched. A mismatch is shown as a warning, never hidden.
- **Storage isolation.** Per-lab history (`neuroverse.history`, 12 per model, 36 total) is separate from experiments (24), sweeps (24), protocols (24), circuits (24), research packages (16) and challenges. No tool silently writes into another tool's store.

## 16. Selected verified references

The complete set of 36 verified references is browsable in NEUROGUIDE and defined in `src/research/referenceRegistry.ts`. Key works used by the models above:

- Abbott, L. F. (1999). Lapicque's introduction of the integrate-and-fire model neuron (1907). doi:10.1016/S0361-9230(99)00161-6
- Albin, R. L., Young, A. B., & Penney, J. B. (1989). The functional anatomy of basal ganglia disorders. doi:10.1016/0166-2236(89)90074-X
- Amit, D. J., Gutfreund, H., & Sompolinsky, H. (1985). Storing infinite numbers of patterns in a spin-glass model of neural networks. doi:10.1103/PhysRevLett.55.1530
- Bi, G.-Q., & Poo, M.-M. (1998). doi:10.1523/JNEUROSCI.18-24-10464.1998
- Bliss, T. V. P., & Lømo, T. (1973). doi:10.1113/jphysiol.1973.sp010273
- Bogacz, R., Brown, E., Moehlis, J., Holmes, P., & Cohen, J. D. (2006). doi:10.1037/0033-295X.113.4.700
- Buzsáki, G., & Draguhn, A. (2004). Neuronal oscillations in cortical networks. doi:10.1126/science.1099745
- Caporale, N., & Dan, Y. (2008). Spike timing-dependent plasticity: a Hebbian learning rule. doi:10.1146/annurev.neuro.31.060407.125639
- Cooley, J. W., & Tukey, J. W. (1965). An algorithm for the machine calculation of complex Fourier series. doi:10.1090/S0025-5718-1965-0178586-1
- Dayan, P., & Abbott, L. F. (2001). Theoretical Neuroscience: Computational and Mathematical Modeling of Neural Systems.
- DeLong, M. R. (1990). Primate models of movement disorders of basal ganglia origin. doi:10.1016/0166-2236(90)90110-V
- Destexhe, A., Mainen, Z. F., & Sejnowski, T. J. (1994). doi:10.1007/BF00961734
- Gerfen, C. R., & Surmeier, D. J. (2011). Modulation of striatal projection systems by dopamine. doi:10.1146/annurev-neuro-061010-113641
- Gerstner, W., Kistler, W. M., Naud, R., & Paninski, L. (2014). Neuronal Dynamics: From Single Neurons to Networks and Models of Cognition. doi:10.1017/CBO9781107447615
- Gold, J. I., & Shadlen, M. N. (2007). The neural basis of decision making. doi:10.1146/annurev.neuro.29.051605.113038
- Harris, F. J. (1978). On the use of windows for harmonic analysis with the discrete Fourier transform. doi:10.1109/PROC.1978.10837
- Hebb, D. O. (1949). The Organization of Behavior: A Neuropsychological Theory.
- Hertz, J. A., Krogh, A. S., & Palmer, R. G. (1991). Introduction to the Theory of Neural Computation. doi:10.1201/9780429499661
- Hodgkin, A. L., & Huxley, A. F. (1952). A quantitative description of membrane current and its application to conduction and excitation in nerve. doi:10.1113/jphysiol.1952.sp004764
- Hopfield, J. J. (1982). Neural networks and physical systems with emergent collective computational abilities. doi:10.1073/pnas.79.8.2554
- Jansen, B. H., & Rit, V. G. (1995). doi:10.1007/BF00199471 (deferred future direction; not used by a current model)
- Kandel, E. R., Koester, J. D., Mack, S. H., & Siegelbaum, S. A. (2021). Principles of Neural Science.
- Maass, W. (1997). Networks of spiking neurons: The third generation of neural network models. doi:10.1016/S0893-6080(97)00011-7
- Markram, H., Lübke, J., Frotscher, M., & Sakmann, B. (1997). Regulation of synaptic efficacy by coincidence of postsynaptic APs and EPSPs. doi:10.1126/science.275.5297.213
- McCulloch, W. S., & Pitts, W. (1943). A logical calculus of the ideas immanent in nervous activity. doi:10.1007/BF02478259
- Nunez, P. L., & Srinivasan, R. (2006). Electric Fields of the Brain: The Neurophysics of EEG. doi:10.1093/acprof:oso/9780195050387.001.0001
- Oppenheim, A. V., & Schafer, R. W. (2010). Discrete-Time Signal Processing.
- Purves, D., et al. (2018). Neuroscience.
- Ratcliff, R. (1978). A theory of memory retrieval. doi:10.1037/0033-295X.85.2.59
- Ratcliff, R., & McKoon, G. (2008). The diffusion decision model: theory and data for two-choice decision tasks. doi:10.1162/neco.2008.12-06-420
- Rosenblatt, F. (1958). doi:10.1037/h0042519
- Rumelhart, D. E., Hinton, G. E., & Williams, R. J. (1986). Learning representations by back-propagating errors. doi:10.1038/323533a0
- Song, S., Miller, K. D., & Abbott, L. F. (2000). Competitive Hebbian learning through spike-timing-dependent synaptic plasticity. doi:10.1038/78829

The reference registry also contains entries for visual attention, neural oscillations, disease-related basal ganglia literature, signal-processing texts and related neuroscience sources that support NEUROGUIDE context and challenge explanations. Their verified DOIs and URLs are linked in NEUROGUIDE only where the registry records them.

## 17. What the methodology does not claim

- These models are **not** peer-reviewed research contributions, clinical tools or validated substitutes for research-grade simulators.
- Simulated outputs are not measurements of any person, brain or patient.
- Fitted parameter interpretations in the DDM, basal ganglia and neurochemistry sections are teaching context, not diagnoses or treatment guidance.
- Statistical summaries from Parameter Lab (uncertainty bands, sensitivity rankings, marginal means, additive residuals) describe the sampled simulated runs only.
- Where this document uses an established scientific concept, the implementation remains a deliberate simplification; the table in section 1 and [LIMITATIONS.md](LIMITATIONS.md) state the gap explicitly.
