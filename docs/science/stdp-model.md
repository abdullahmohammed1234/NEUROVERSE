# Pair-Based Spike-Timing-Dependent Plasticity (`memora-stdp`)

**Model ID:** `memora-stdp` · **Version:** `1.0.0` · **Laboratory:** MEMORA
**Experiment ID:** `memora-stdp-pair-protocol` · **Engine spec:** `0.2.0` · **App version:** `1.0.0`

This document describes the M2 synaptic-plasticity model in NEUROVERSE. It matches the implementation in `src/engine/synapses/stdp/` and the Synaptic Plasticity Studio in `src/laboratories/memora/StdpStudio.tsx`.

## 1. Purpose and scope

The model is a **simplified, phenomenological, pair-based STDP rule** for a single synapse between one presynaptic and one postsynaptic neuron. The order and spacing of their spikes change the synaptic weight: a presynaptic spike shortly before a postsynaptic spike potentiates the synapse, and the reverse order depresses it.

It is **not** a universal description of synaptic plasticity. It summarises many biological mechanisms in two exponentials and deliberately omits calcium dynamics, receptor saturation and trafficking, triplet and higher-order interactions, neuromodulation, dendritic integration, and interactions with neighbouring synapses. The studio is an interactive teaching and experimentation tool for this rule, not a recording from a biological synapse.

## 2. Equations and units

Timing is defined explicitly as:

\[
\Delta t = t_{\mathrm{post}} - t_{\mathrm{pre}}
\]

The pair-based weight change is:

\[
\Delta w =
\begin{cases}
+A_+ \exp(-\Delta t / \tau_+), & \Delta t > 0 \quad\text{(pre before post: potentiation)}\\
-A_- \exp(\Delta t / \tau_-), & \Delta t < 0 \quad\text{(post before pre: depression)}\\
0, & \Delta t = 0
\end{cases}
\]

The weight after one pair is clipped to the configured bounds:

\[
w_{\mathrm{new}} = \operatorname{clip}(w + \Delta w,\; w_{\min},\; w_{\max})
\]

| Symbol | Meaning | Unit |
|---|---|---|
| \(t_{\mathrm{pre}}, t_{\mathrm{post}}\) | Single spike times (live pair) and spike-train times | ms |
| \(\Delta t\) | Timing difference \(t_{\mathrm{post}} - t_{\mathrm{pre}}\) | ms |
| \(A_+, A_-\) | Potentiation and depression amplitudes | dimensionless weight |
| \(\tau_+, \tau_-\) | Potentiation and depression time constants | ms |
| \(w, w_{\min}, w_{\max}\) | Synaptic weight and hard bounds | dimensionless weight |
| \(\Delta w\) | Weight change produced by one pair | dimensionless weight |

`stdpDeltaWeight(deltaTMs, params)` implements the window exactly, with `deltaTMs === 0` returning exactly zero. `classifyStdpDeltaT` returns `'potentiation'`, `'depression'`, or `'none'`. `applyStdpPair` returns `{ weightBefore, rawWeight, deltaWeight, weightAfter, clipped, classification }`; `evaluateStdpPair(params)` applies it to the live single pair `(initialWeight, postSpikeMs − preSpikeMs)`.

The sign convention, time constants, and exponential decay follow the experimental and review literature on timing-dependent plasticity [1, 2, 3, 4]; the explicit pair rule and its update formulation follow the textbook treatment in Gerstner et al. [5].

## 3. Parameters and defaults

Defaults are **illustrative teaching values**, not measured constants for a particular synapse. Every field is validated; errors disable Run and appear next to the control.

| Parameter | Key | Default | Unit | UI range |
|---|---|---:|---|---|
| Potentiation amplitude | `aPlus` | 0.05 | weight | 0.001 … 0.5 (step 0.005) |
| Depression amplitude | `aMinus` | 0.05 | weight | 0.001 … 0.5 |
| Potentiation time constant | `tauPlusMs` | 20 | ms | 1 … 100 |
| Depression time constant | `tauMinusMs` | 20 | ms | 1 … 100 |
| Initial weight | `initialWeight` | 0.5 | weight | 0 … 2 |
| Minimum weight | `minWeight` | 0 | weight | 0 … 2 |
| Maximum weight | `maxWeight` | 1 | weight | 0.01 … 2 |
| Presynaptic spike time (live) | `preSpikeMs` | 20 | ms | 0 … 100 |
| Postsynaptic spike time (live) | `postSpikeMs` | 30 | ms | 0 … 100 |
| Presynaptic spike train | `preTrainMs` | [10, 30, 50] | ms | 1–8 spikes in 0–100 |
| Postsynaptic spike train | `postTrainMs` | [25, 45, 65] | ms | 1–8 spikes in 0–100 |

Protocol settings (`DEFAULT_STDP_SETTINGS`): `dt = 1 ms`, `duration = 100 ms`, `unit = 'ms'`.

Validation (`validateStdpParameters`, `validateStdpSettings`, `validateStdpConfiguration`):

- All scalar parameters must be finite numbers (`NaN` and `±Infinity` are rejected).
- `aPlus > 0`, `aMinus > 0`, `tauPlusMs > 0`, `tauMinusMs > 0`.
- `minWeight >= 0`, `maxWeight > minWeight`, and `minWeight <= initialWeight <= maxWeight`.
- `0 <= preSpikeMs, postSpikeMs <= 100` (the protocol window).
- Each spike train must contain 1–8 finite times inside 0–100 ms and be **strictly increasing**.
- Settings must use `unit: 'ms'`, with `dt > 0`, `100 <= duration <= 1000`, and `dt <= duration`.

## 4. Two connected evaluations

### 4.1 Live single pair

The live calculation is separate from the recorded protocol and is never stored as a result. Changing any control recomputes it immediately (unless the rule scalars are invalid, in which case the live card and learning-window plot state honestly that they are unavailable). The live card shows:

- \(\Delta t = t_{\mathrm{post}} - t_{\mathrm{pre}}\), the classification, and the substituted formula, for example `Δw = +A+ · exp(−Δt / τ+) = 0.05 · exp(−10 / 20) = +0.0303`;
- the weight before and after, and the clipping expression (raw value within bounds, or the clipped result).

The learning-window figure (`StdpLearningWindowPlot`, Fig. M-01) samples the actual function `stdpDeltaWeight(Δt, params)` over −100 … +100 ms from the current parameters and marks the live pair. The spike timeline (`SinglePairTimeline`, Fig. M-02) marks the two spikes and their difference.

With the defaults (\(t_{\mathrm{pre}} = 20\) ms, \(t_{\mathrm{post}} = 30\) ms): \(\Delta t = +10\) ms, \(\Delta w = 0.05\,e^{-0.5} \approx +0.0303\), and \(w: 0.5 \to 0.5303\).

### 4.2 All-to-all multi-pair protocol

The recorded protocol uses the two explicit spike trains and **all-to-all pairing**:

1. Every presynaptic spike is paired with every postsynaptic spike exactly once. For spike counts \(n_{\mathrm{pre}}\) and \(n_{\mathrm{post}}\), the pair count is \(n_{\mathrm{pre}} \times n_{\mathrm{post}}\).
2. Pairs are applied in order of the later spike time \(\max(t_{\mathrm{pre}}, t_{\mathrm{post}})\); ties are ordered by presynaptic time, then postsynaptic time.
3. Each pair updates the weight by `applyStdpPair`, with **clipping after every pair**, so a bound can be reached mid-protocol.
4. The protocol trace (Fig. M-03) records the weight after every protocol timestep across 0–100 ms, plus the starting weight; several pairs inside one timestep collapse into one point.

No nearest-neighbour, triplet, or symmetric all-to-all variants are implemented; those conventions give different results. Because the pair list depends only on the spike times, results are **independent of the protocol timestep**; `dt` is fixed at 1 ms only to satisfy the shared simulation-settings contract and is recorded for completeness.

With the default trains (pre `[10, 30, 50]`, post `[25, 45, 65]`, symmetric parameters \(A_\pm = 0.05\), \(\tau_\pm = 20\) ms, \(w = 0.5\), bounds \([0, 1]\)):

| # | Pre (ms) | Post (ms) | Δt (ms) | Type | Δw | Weight before → after |
|---:|---:|---:|---:|---|---:|---|
| 1 | 10 | 25 | +15 | potentiation | +0.0236 | 0.5 → 0.5236 |
| 2 | 30 | 25 | −5 | depression | −0.0389 | 0.5236 → 0.4847 |
| 3 | 10 | 45 | +35 | potentiation | +0.0087 | 0.4847 → 0.4934 |
| 4 | 30 | 45 | +15 | potentiation | +0.0236 | 0.4934 → 0.5170 |
| 5 | 50 | 25 | −25 | depression | −0.0143 | 0.5170 → 0.5027 |
| 6 | 50 | 45 | −5 | depression | −0.0389 | 0.5027 → 0.4637 |
| 7 | 10 | 65 | +55 | potentiation | +0.0032 | 0.4637 → 0.4669 |
| 8 | 30 | 65 | +35 | potentiation | +0.0087 | 0.4669 → 0.4756 |
| 9 | 50 | 65 | +15 | potentiation | +0.0236 | 0.4756 → 0.4992 |

The table lists all nine pairs (6 potentiation, 3 depression, 0 zero, 0 clipped), with final weight ≈ 0.4992 (0.499223…) and observed change ≈ −0.0008. Row values are rounded for display. The engine recomputes this table independently of the UI; the test suite checks every pair against the analytical formula and pair ordering.

## 5. Results and weight clipping

`runStdpSimulation(params, settings, { seed = 0 })` validates the configuration and returns a `SimulationResult<StdpResultData>` with:

- `pairs`: every applied pair with `preTimeMs`, `postTimeMs`, `deltaTMs`, `classification`, `deltaWeight`, `weightBefore`, `rawWeight`, `weightAfter`, `clipped`;
- the single-pair evaluation at `(preSpikeMs, postSpikeMs)`;
- protocol aggregation: `pairCount`, `potentiationPairs`, `depressionPairs`, `zeroPairs`, `clippedPairs`, `protocolWeightBefore`, `protocolWeightAfter`, `protocolWeightChange`, and `netPairDeltaWeight` (the raw sum of window values before clipping);
- the weight trace and time axis for the protocol plot;
- `durationMs`, `dtMs`, `randomness: 'none'`, and a frozen copy of the parameters.

**Clipping is path-dependent.** The observed protocol change `protocolWeightAfter − protocolWeightBefore` can differ from `netPairDeltaWeight` whenever a bound is hit, because later pairs act on the clipped weight. The UI reports both and counts clipped pairs. The pair table shows a `clipped` marker on affected rows.

`summarizeStdpResult(result)` produces the compact `StdpRunSummary` stored in records and history: single-pair `deltaTMs`, `classification`, `pairDeltaWeight`, `pairWeightBefore`, `pairWeightAfter`, `pairClipped`, protocol counts and weights, and `randomness: 'none'`.

## 6. Reproducibility and history

Every Run builds a frozen record with `createReproducibilityRecord`:

```
schemaVersion: 1
engineVersion: "0.2.0"
recordedAt: ISO-8601 timestamp
appVersion: "1.0.0"
experimentId: "memora-stdp-pair-protocol"
laboratoryId: "memora"
modelId: "memora-stdp"
modelVersion: "1.0.0"
parameters: StdpParameters (rule, bounds, live spike times, both trains)
initialConditions: { initialWeight: <value> }
seed: 0                         // schema compatibility only; unused
randomness: "deterministic"
settings: { dt: 1, duration: 100, unit: "ms" }
results: { completed, output: StdpRunSummary }
references: ["markram-1997", "bi-poo-1998", "song-abbott-2000", "caporale-dan-2008", "gerstner-2014"]
limitations: five model-specific limits
```

STDP consumes **no randomness**. The result declares `randomness: 'none'`, the record declares `randomness: 'deterministic'`, and `seed: 0` is stored only because the schema requires a number; the UI labels it `0 (unused; schema requires a number)`.

Local history stores `StdpHistoryEntry` objects in the shared `neuroverse.history` store (schema version 1): at most 12 entries per model and 36 overall, sanitized on read, newest first, filtered by model in the MEMORA workspace. **Reopen** restores the stored parameters, recomputes the protocol deterministically, and compares every summary field (`stdpSummariesMatch`, tolerance `1e-9` relative); the UI reports a match only if the recomputation agrees. Changing any control marks the displayed run outdated without altering history. Runs can be compared side by side (same model only), with a table of differing parameters.

## 7. Assumptions and limitations

1. **Phenomenological pair rule.** Two exponentials summarise many mechanisms; there are no calcium variables, receptor kinetics, or spike-frequency adaptation. The rule is not claimed to describe every synapse or every form of plasticity.
2. **Pairing convention matters.** All-to-all with later-spike ordering and per-pair clipping is one documented choice. Nearest-neighbour pairing, triplet rules, and symmetric all-to-all windows would produce different changes.
3. **Hard weight bounds are imposed by hand.** Clipping is not derived from biology; the path-dependent difference between raw window sum and observed change is reported rather than hidden.
4. **One isolated synapse.** No dendrites, cell types, neighbouring synapses, network activity, or neuromodulation are represented; the studio does not claim that this rule alone explains learning or memory.
5. **Illustrative defaults.** The teaching parameter set is not a fit to experimental data.
6. **Live values versus recorded results.** The single-pair card is a live rule evaluation; only the multi-pair protocol is stored. Both come from the same pure functions.

## 8. Verification tests

- **Numerical and unit tests** (`tests/unit/stdp.test.ts`): sign convention (Δt > 0 potentiates, Δt < 0 depresses, Δt = 0 is exactly zero); analytical potentiation and depression values across amplitudes and time constants; clipping at both bounds and the path-dependent protocol; default single pair (+10 ms → +0.0303); default protocol (9 pairs, 6/3/0/0, final weight computed independently pair by pair); exact all-to-all pair ordering; dt independence; strict spike ordering; invalid parameters (non-finite, zero amplitudes/time constants, reversed bounds, initial weight outside bounds, non-increasing trains, out-of-window spikes, bad settings); determinism and purity; `SimulationModel` contract methods; compact summary.
- **Integration** (`tests/integration/memora-workspace.test.tsx`): live window and weight updates for timing, amplitudes, time constants, and clipping; invalid inputs block Run; Run shows metrics, 10-row table, trace, record, and history; outdated marking; reopen restores parameters and matches; Reset behavior; notes and references tab.
- **Browser** (`tests/e2e/smoke.spec.ts`): live values, window accessible description, invalid blocking, 9-pair run, reload persistence, reopen restoring `A+ = 0.1`, and mobile overflow checks.

## 9. References

1. Markram, H., Lübke, J., Frotscher, M., & Sakmann, B. (1997). Regulation of synaptic efficacy by coincidence of postsynaptic APs and EPSPs. *Science*, 275(5297), 213–215. doi:10.1126/science.275.5297.213
2. Bi, G.-Q., & Poo, M.-M. (1998). Synaptic modifications in cultured hippocampal neurons: dependence on spike timing, synaptic strength, and postsynaptic cell type. *Journal of Neuroscience*, 18(24), 10464–10472. doi:10.1523/JNEUROSCI.18-24-10464.1998
3. Song, S., Miller, K. D., & Abbott, L. F. (2000). Competitive Hebbian learning through spike-timing-dependent synaptic plasticity. *Nature Neuroscience*, 3(9), 919–926. doi:10.1038/78829
4. Caporale, N., & Dan, Y. (2008). Spike timing-dependent plasticity: a Hebbian learning rule. *Annual Review of Neuroscience*, 31, 25–46. doi:10.1146/annurev.neuro.31.060407.125639
5. Gerstner, W., Kistler, W. M., Naud, R., & Paninski, L. (2014). *Neuronal Dynamics: From Single Neurons to Networks and Models of Cognition*. Cambridge University Press. doi:10.1017/CBO9781107447615

All five references are verified entries in `src/research/referenceRegistry.ts` (checked against publisher, PubMed, and DOI records). The reference list, with links, also appears in the studio's Scientific notes.
