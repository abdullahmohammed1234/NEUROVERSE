# Associative Memory: Hopfield Network (`memora-hopfield`)

**Model ID:** `memora-hopfield` · **Version:** `1.0.0` · **Laboratory:** MEMORA
**Experiment ID:** `memora-hopfield-recall` · **Engine spec:** `0.2.0` · **App version:** `1.0.0`

This document describes the M2 associative-memory model in NEUROVERSE. It matches the implementation in `src/engine/networks/hopfield/` and the Associative Memory Lab in `src/laboratories/memora/HopfieldLab.tsx`.

## 1. Purpose and scope

The lab is a **Hopfield-style associative memory**: a recurrent network of binary (bipolar) neurons that stores several patterns in symmetric Hebbian weights and retrieves a stored pattern from a noisy or inverted cue. It demonstrates pattern completion and the dynamics of energy descent on a finite state space [1, 3].

It is a simplified computational model, clearly distinct from the STDP studio (no spike timing and no plasticity during retrieval), and it is **not a model of human memory**. Human memory is distributed across multiple systems, includes encoding, consolidation, reconsolidation, forgetting, and reconstruction, and is not described by binary attractors. See section 7.

## 2. Architecture and equations

### 2.1 State and storage

- Network size \(N = L^2\) neurons on an \(L \times L\) grid, with even \(L\) from 4 to 12 (the workspace selector offers 6, 8, 10, and 12).
- Bipolar neuron states \(s_i \in \{-1, +1\}\), stored row-major on the grid.
- \(P\) stored patterns \(x^\mu \in \{-1, +1\}^N\), \(\mu = 1 \ldots P\), with \(1 \le P \le 6\) in the workspace (three balanced, mutually orthogonal presets are loaded by default: quadrants, vertical split, horizontal split).
- Patterns are entered as `/`-separated strings of `+` and `-` characters (one sign per neuron) in the model parameters and decoded/encoded by `decodeHopfieldPatterns` / `encodeHopfieldPatterns`.

### 2.2 Hebbian weight construction

\[
w_{ij} = \frac{1}{N} \sum_{\mu=1}^{P} x_i^\mu x_j^\mu \quad (i \ne j), \qquad w_{ii} = 0
\]

`buildHebbianWeights` builds this matrix directly. The selected normalization is \(1/N\). The matrix is symmetric (\(w_{ij} = w_{ji}\)) with a zero diagonal, so there are no self-connections. Storage is deterministic and one-shot: patterns are not learned iteratively and weights do not change during retrieval [1, 2].

### 2.3 Update rule

The local field of neuron \(i\) is:

\[
h_i = \sum_{j} w_{ij} s_j
\]

`hopfieldLocalField(weights, state, i)` computes it. `hopfieldNextState(field, current)` applies the sign rule:

\[
s_i \leftarrow
\begin{cases}
+1, & h_i > 0\\
-1, & h_i < 0\\
s_i, & h_i = 0 \quad\text{(ties keep the current state)}
\end{cases}
\]

The tie rule is explicit and matters for the energy guarantee.

### 2.4 Update modes, convergence, and iteration limit

- **Asynchronous** (`updateMode: 'asynchronous'`, default): one sweep visits neurons in fixed row-major order \(0 \ldots N-1\); each neuron is updated immediately from the latest state of its neighbours (`stepHopfield` recomputes the local field at each visit).
- **Synchronous** (`updateMode: 'synchronous'`): every new state is computed at once from the previous state.
- **Iteration:** one sweep (asynchronous) or one parallel update (synchronous). The initial state is recorded as iteration 0.
- **Convergence:** declared when a full iteration produces **no state change**. Retrieval stops early on convergence; otherwise it stops at the iteration limit (`duration`, default 20 steps, valid 1–100).
- **Initialization** (`initMode`): `'cue'` starts from the corrupted cue; `'inverted'` starts from its sign-inverted copy (each \(+1 \leftrightarrow -1\)).

### 2.5 Energy

For the symmetric, zero-diagonal network:

\[
E(s) = -\frac{1}{2} \sum_{i} \sum_{j} w_{ij} s_i s_j = -\sum_{i<j} w_{ij} s_i s_j
\]

`hopfieldEnergy(weights, state)` evaluates this double sum directly. The energy trace stores \(E\) for the initial state and after every iteration.

**When energy is guaranteed not to increase.** Under asynchronous updates, flipping neuron \(i\) changes the energy by:

\[
\Delta E = 2 s_i h_i
\]

A flip happens only when \(h_i\) has the opposite sign to the current \(s_i\), so \(s_i h_i < 0\) and every single-neuron flip strictly decreases energy; when \(h_i = 0\) the tie rule keeps the state and \(\Delta E = 0\). With symmetric, zero-diagonal weights and this tie rule, energy therefore never increases under asynchronous updates, and a finite network must reach a fixed point in finite steps.

**Synchronous updates carry no such guarantee.** All neurons change together, energy can increase, and the network can enter a two-cycle; the iteration limit is a real stopping rule, not just a safety cap. The UI states this explicitly next to the energy plot and update selector. The unit tests include a concrete synchronous counterexample (energy increases from 2 to 4) and verify asynchronous non-increase at every flip.

### 2.6 Units and types

| Quantity | Meaning | Unit |
|---|---|---|
| \(x_i^\mu, s_i\) | Stored and retrieved bipolar states | −1 / +1 |
| \(w_{ij}\) | Symmetric Hebbian weights, \(1/N\) normalised | dimensionless |
| \(h_i\) | Local field | dimensionless |
| \(E\) | Network energy | dimensionless |
| Iterations | Sweeps or parallel updates | steps (discrete) |
| \(\Delta t\) | Iteration size, fixed | 1 step |

## 3. Parameters and defaults

Defaults are illustrative choices, not biological constants.

| Parameter | Key | Default | Validation / range |
|---|---|---|---|
| Grid size | `gridSize` | 10 (10×10, N = 100) | Even integer 4 … 12 |
| Stored patterns | `patternsEncoded` | 3 orthogonal presets | 1–6 valid `+`/`-` strings of length N |
| Target pattern | `targetIndex` | 0 (#1) | Integer 0 … P−1 |
| Flip probability | `noiseProbability` | 0.2 | 0 … 0.5 |
| Noise seed | `seed` | 1 | Integer 0 … 4294967295 |
| Retrieval initialization | `initMode` | `'cue'` | `'cue'` or `'inverted'` |
| Update mode | `updateMode` | `'asynchronous'` | `'asynchronous'` or `'synchronous'` |
| Iteration limit | `settings.duration` | 20 | Integer 1 … 100; `settings.dt = 1`, `unit = 'steps'` |

Changing the grid size resets memory to the three default orthogonal patterns for that grid. The memory store allows storing the editor pattern (up to 6 total; duplicates are allowed), removing patterns (at least one remains), and choosing the target pattern. The editor toggles individual cells between +1 and −1.

Validation (`validateHopfieldParameters`, `validateHopfieldSettings`, `validateHopfieldConfiguration`): finite values; even integer grid 4–12; 1–6 decodable patterns of the correct length; target index in range; flip probability in [0, 0.5]; integer seed in range; valid modes; `unit === 'steps'`, `dt === 1`, integer limit 1–100. Invalid configurations disable Run and show the reason; if the corruption parameters are invalid the live cue preview is replaced by an honest placeholder.

## 4. Seeded corruption

The cue is generated by `corruptPattern(targetPattern, noiseProbability, seed)`: each bit is flipped independently with probability \(p\) by drawing `mulberry32(seed)` in row-major order and flipping when `random() < p`. The generator is the project-wide deterministic PRNG in `src/utils/random.ts` [5].

- With \(p > 0\): the experiment declares **seeded** randomness, records the seed (`seedUsed`), and reopening the run reproduces the identical cue and trajectory.
- With \(p = 0\): **no random numbers are drawn**. The result declares `randomness: 'none'`, `seedUsed: null`, the record declares `randomness: 'deterministic'` with `seed: 0`, and the UI states that the seed field is unused.

The live cue preview is recomputed from the current target, flip probability, and seed before any run, and is explicitly labelled as a preview. Submitted-bit flips are marked with orange dots; retrieved bits that differ from the target are outlined in orange.

## 5. Metrics and results

`runHopfieldSimulation(params, settings, { seed = 0 })` validates, builds the weights, corrupts the cue, iterates asynchronous or synchronous updates up to the limit, and returns `SimulationResult<HopfieldResultData>` containing the stored patterns, target, cue, initial pattern, retrieved pattern, flipped (corrupted) indices, and:

| Metric | Definition |
|---|---|
| `bitErrorsBefore` (`cueBitErrors` in the summary) | Bits where the corrupted cue differs from the target (cue errors before retrieval) |
| `bitErrorsAfter` | Bits where the retrieved pattern differs from the target |
| `retrievalAccuracy` | \(1 - \text{bitErrorsAfter} / N\) (fraction of retrieved bits equal to the target) |
| `exactRecall` | `true` **only** when the retrieved pattern equals the target bit for bit (`bitErrorsAfter === 0`) |
| `iterations` | Number of iterations executed (at least 1: a full sweep confirms convergence, so an initial fixed point is counted as 1) |
| `converged` | A full iteration produced no state change |
| `energyTrace`, `energyInitial`, `energyFinal` | Energy at iteration 0 and after every iteration |
| `overlapWithTarget` | \((1/N) \sum_i s_i\, x_i^\mu\) for the target |
| `flipsFromCue` | Hamming distance between the retrieved pattern and the cue |
| `neuronCount`, `patternCount`, `targetIndex`, `gridSize`, `updateMode`, `initMode`, `iterationLimit`, `durationSteps`, `completed` | Network/run descriptors |
| `noiseProbability`, `seedUsed`, `randomness` | Corruption provenance |

**Exact recall is never claimed for a pattern that differs from the target.** A run that converges to another stored pattern, a complement, a mixture, or a spurious attractor is reported as `Not recalled` with its bit errors, even though it converged. The verdict text and the record both state that converging is not the same as recalling the target. For example, starting from the sign-inverted cue with \(p = 0\) settles on the complement of the target: accuracy 0%, exact recall No, converged Yes.

### 5.1 Expected behaviours to check

- **Isolated pattern:** a single stored pattern is a fixed point of the symmetric weights; a lightly corrupted cue returns to it.
- **Default configuration** (10×10, three orthogonal presets, target #1, p = 0.2, seed 1, asynchronous, limit 20): the seeded cue is recovered exactly and retrieval converges before the limit. (Tests compute the expected cue errors, iteration count, and energy from the engine; the UI is checked against those values.)
- **Capacity:** for random patterns the conventional Hopfield storage capacity is about \(0.138\,N\) patterns [4] — roughly 14 patterns at \(N = 100\). Balanced, mutually orthogonal presets are far more robust than random patterns. Interference grows with pattern count, and errors appear well before the asymptotic limit.
- **Spurious attractors:** besides the stored patterns, the dynamics can have other fixed points: mixture states built from an odd number of stored patterns, complements of stored patterns (the energy is even in \(s\), so \(-s\) is a fixed point whenever \(s\) is), and other spurious attractors. Whether a particular retrieval succeeds depends on cue overlap, update mode and order, tie handling, and initialization.
- **Synchronous updates:** can oscillate; the iteration limit stops the run and no energy guarantee is claimed.

`summarizeHopfieldResult(result)` produces the compact `HopfieldRunSummary` stored in records and history. It holds 17 fields: `gridSize`, `neuronCount`, `patternCount`, `targetIndex`, `noiseProbability`, `seedUsed`, `randomness`, `initMode`, `updateMode`, `iterationLimit`, `cueBitErrors` (from `bitErrorsBefore`), `bitErrorsAfter`, `retrievalAccuracy`, `iterations`, `converged`, `exactRecall`, and `energyFinal`. The full energy trace, overlap, and flips from the cue stay out of storage.

## 6. Reproducibility and history

Every Run creates a frozen record:

```
schemaVersion: 1
engineVersion: "0.2.0"
recordedAt: ISO-8601 timestamp
appVersion: "1.0.0"
experimentId: "memora-hopfield-recall"
laboratoryId: "memora"
modelId: "memora-hopfield"
modelVersion: "1.0.0"
parameters: HopfieldParameters (grid, patternsEncoded, target, p, seed, init, update)
initialConditions: { initPattern: "cue" | "inverted" }
seed: <seedUsed> or 0 when p = 0
randomness: "seeded" | "deterministic"
settings: { dt: 1, duration: <iteration limit>, unit: "steps" }
results: { completed, output: HopfieldRunSummary }
references: ["hopfield-1982", "hebb-1949", "hertz-krogh-palmer-1991", "amit-gutfreund-sompolinsky-1985"]
limitations: six model-specific limits
```

Local history uses the shared `neuroverse.history` store (schema 1): `HopfieldHistoryEntry` objects, capped at 12 per model and 36 overall, sanitized on read. Reopen restores all parameters (including the encoded patterns), reruns with the stored seed, and compares every summary field within relative tolerance `1e-9` (`hopfieldSummariesMatch`); the status line reports a match with the seed and same corrupted cue only when the recomputation agrees. Changing controls marks the result outdated without touching history. Two runs of the same model can be compared; the comparison lists differing parameters and settings, and notes that identical settings with the same seed repeat exactly.

## 7. Why this is not a model of human memory

1. **Binary abstraction.** Real neurons have continuous membrane potentials, spike timing, synapses with complex kinetics, and diverse cell types; here a neuron is a single ±1 state and a weight is a scalar.
2. **Symmetric weights and one energy function.** Cortical connectivity is directed and plastic; the model freezes symmetric weights and relies on an energy function for its convergence proof during asynchronous updates.
3. **Limited capacity and interference.** Only a few dozen patterns fit reliably at \(N = 100\), with graceful but real degradation. Human memory has vastly larger capacity and different failure modes.
4. **Spurious attractors.** Settling into a state that was never stored is a feature of the dynamics, not human recollection; convergence is not recall.
5. **Initialization and update scheme matter.** Outcomes depend on cue overlap, update order, ties, and synchronous versus asynchronous updates. The model does not separate these from "memory".
6. **Pattern completion is only an analogy.** Associative recall from a partial cue resembles one aspect of memory, but human memory includes encoding, consolidation, reconsolidation, forgetting, and reconstruction across distributed systems. Nothing in this lab supports claims about human memory, emotion, intelligence, or any person.

## 8. Verification tests

- **Numerical and unit tests** (`tests/unit/hopfield.test.ts`): Hebbian weights against direct outer products; symmetry; zero diagonal; decoding/encoding; default presets; deterministic storage; energy against the explicit double sum; local fields and sign rule; tie handling (h = 0 keeps the current state); asynchronous energy non-increase at every flip; synchronous counterexample where energy increases; isolated-pattern exact retrieval; corrupted-cue retrieval; accuracy and exact-recall definitions; convergence; iteration limit including non-convergence; deterministic seeded corruption and reproducibility; p = 0 consumes no randomness; invalid parameters; purity; compact summary; `SimulationModel` contract.
- **Integration** (`tests/integration/memora-workspace.test.tsx`): stored-pattern list, editor toggling, store/remove patterns, target switching, live seeded cue preview, Run with exact recall against independently computed values, energy trace and accessible description, outdated marking, seed change and second run, reopen restoring seed 1 and matching, invalid flip probability blocking Run, deterministic p = 0 run, and an inverted-cue run reported as not recalled (accuracy 0%, exact recall No).
- **Browser** (`tests/e2e/smoke.spec.ts`): store/remove a preset pattern, exact recall of the seeded cue, record and history, seed change and reopen, reload persistence, tabs, notes, and mobile overflow.

## 9. References

1. Hopfield, J. J. (1982). Neural networks and physical systems with emergent collective computational abilities. *Proceedings of the National Academy of Sciences*, 79(8), 2554–2558. doi:10.1073/pnas.79.8.2554
2. Hebb, D. O. (1949). *The Organization of Behavior: A Neuropsychological Theory*. Wiley. (Verified publisher record; no DOI; cited without DOI.)
3. Hertz, J., Krogh, A., & Palmer, R. G. (1991). *Introduction to the Theory of Neural Computation*. Addison-Wesley. doi:10.1201/9780429499661 (the DOI resolves to the later CRC Press reissue of the 1991 edition).
4. Amit, D. J., Gutfreund, H., & Sompolinsky, H. (1985). Storing infinite numbers of patterns in a spin-glass model of neural networks. *Physical Review Letters*, 55(14), 1530–1533. doi:10.1103/PhysRevLett.55.1530

All four references are verified entries in `src/research/referenceRegistry.ts`; Hebb (1949) appears in the workspace reference list without a DOI link because no DOI was verified, while Hertz et al. (1991) links to the CRC Press reissue DOI. The randomness convention (`mulberry32`) is implemented in `src/utils/random.ts`, not in the literature list.
