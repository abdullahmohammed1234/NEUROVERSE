# Drift Diffusion Model of Two-Choice Decisions (`cognition-ddm`)

**Model ID:** `cognition-ddm` · **Version:** `1.0.0` · **Laboratory:** COGNITION
**Experiment ID:** `cognition-c01-drift-diffusion` · **Engine spec:** `0.2.0` · **App version:** `1.0.0`

This document describes the COGNITION drift diffusion model (DDM) in NEUROVERSE. It matches `src/engine/cognition/ddm/` (`parameters.ts`, `model.ts`) and the COGNITION workspace in `src/laboratories/cognition/CognitionWorkspace.tsx`.

## 1. Purpose and scope

The DDM describes a **two-choice decision as noisy evidence accumulation toward one of two boundaries**. The model simulates one trial (to show a single evidence trajectory) or many independent trials (to show choice proportions, decision-time and reaction-time statistics, timeouts, distributions, and a trial-level table).

It is a simplified computational model of two-choice decision making, not a complete model of human cognition or of any single brain region. Simulated trials are model output, not data from participants; parameters are fitted constructs and do not map uniquely to psychological traits.

## 2. Mathematical formulation

### 2.1 Continuous process

\[
dx = v\,dt + \sigma\,dW_t
\]

with symmetric decision boundaries \(\pm a\), starting evidence

\[
x(0) = (2z - 1)\,a,
\]

where \(W_t\) is a standard Wiener process. A trial ends at the first boundary hit: \(x \ge +a\) is an **upper** decision and \(x \le -a\) is a **lower** decision.

### 2.2 Discrete approximation

With timestep \(\Delta t =\) `dtMs / 1000` seconds, the engine uses the Euler–Maruyama update

\[
x_{k+1} = x_k + v\,\Delta t + \sigma \sqrt{\Delta t}\;\varepsilon_k, \qquad \varepsilon_k \sim \mathcal{N}(0, 1)\ \text{i.i.d.}
\]

The Gaussian draw uses the Box–Muller cosine form with two successive `mulberry32(seed)` uniform draws per step:

\[
u_1 = 1 - \text{draw}_1 \in (0, 1], \quad u_2 = \text{draw}_2, \quad
\varepsilon = \sqrt{-2 \ln u_1}\,\cos(2\pi u_2).
\]

The first uniform is inverted so the logarithm is always finite.

### 2.3 Decisions, timeouts, and times

- After each update, \(x \ge +a\) is an upper decision and \(x \le -a\) a lower decision; the trial stops at that step. **Decision time** is \(k \cdot \Delta t\) ms with no within-step crossing interpolation.
- A trial that reaches neither boundary by the maximum duration (`stepsPerTrial = round(duration / dt)`) is a **timeout**. It is **not forced** to a boundary; its decision time and reaction time are `null`.
- **Reaction time** is \(RT = DT + t_{er}\) for completed trials only. Non-decision time \(t_{er}\) shifts reaction times but changes neither choice nor decision time.

### 2.4 Statistics

- Choice proportions use **all N trials**: `upperProportion`, `lowerProportion`, `timeoutProportion` (sum to 1). `upperProportionOfCompleted = upper / (upper + lower)`, or `null` when no trial completed.
- Mean and median decision time and reaction time use **completed trials only** (timeouts excluded). Both are `null` when no trial completed. The median of an even count averages the two middle values.
- `completedCount = upperCount + lowerCount`.

## 3. Parameter definitions and units

| Parameter | Key | Unit | Range | Meaning |
|---|---|---|---|---|
| Drift rate | `driftRate` | ev/s | −10–10 | Mean evidence accumulation rate \(v\) |
| Noise magnitude | `noiseSigma` | ev/√s | 0–10 | Diffusion magnitude \(\sigma\); 0 = deterministic |
| Boundary separation | `boundarySeparation` | ev | 0.1–5 | Half-separation \(a\); boundaries are \(\pm a\) |
| Starting point | `startingPoint` | fraction | 0.05–0.95 | Relative start \(z\); 0.5 is unbiased |
| Non-decision time | `nonDecisionTimeMs` | ms | 0–1000 | \(t_{er}\) added to completed reaction times |
| Trials | `trialCount` | trials | integer 1–500 | Number of independent trials |
| Random seed | `seed` | — | integer 0–4294967295 | Reproducibility seed; unused when \(\sigma = 0\) |

Settings: `dt` in ms (0.1–5), maximum duration in ms (100–10 000), `unit: 'ms'`. Limits: at most 100 000 steps per trial, and `trialCount × stepsPerTrial` at most 2 000 000. The seed is a reproducibility control, not a scientific parameter.

## 4. Defaults and settings

| Setting | Default |
|---|---|
| Drift rate \(v\) | 1.2 ev/s |
| Noise magnitude \(\sigma\) | 1.5 ev/√s |
| Boundary separation \(a\) | 1.2 ev (boundaries ±1.2) |
| Starting point \(z\) | 0.5 (starting evidence \(x(0) = 0\)) |
| Non-decision time \(t_{er}\) | 250 ms |
| Trials | 100 |
| Seed | 42 |
| Timestep | 1 ms |
| Maximum duration | 2000 ms (2000 steps per trial) |

The workspace offers **Run single trial** (one trajectory, trial 1 of the configuration) and **Run N trials** (multi-trial statistics, distributions, and trial table).

## 5. Numerical method

- Trials run in order 1…N, each starting at \(x(0) = (2z - 1)a\). The trial loop performs at most `stepsPerTrial` updates, stopping at the first boundary crossing.
- The Gaussian stream is shared across trials in trial order and steps in time order: every step of every trial consumes two draws when \(\sigma > 0\). When \(\sigma = 0\) no draws occur and the update is \(x \leftarrow x + v\Delta t\).
- The result stores every trial outcome (`trial`, `choice`, `steps`, `decisionTimeMs`, `reactionTimeMs`, `finalEvidence`), the complete trajectory of trial 1, the statistics object, and a compact summary.
- `initializeDdmSimulation` validates and simulates atomically; `stepDdmSimulation` validates `dt` and returns the state unchanged. Runs are synchronous and bounded by the step limits above.
- Decision time is reported at the first step boundary where the threshold is met; no interpolation is applied.

## 6. Initialization

- **Evidence:** every trial starts at \(x(0) = (2z - 1)a\). With \(z = 0.5\), \(x(0) = 0\); \(z > 0.5\) starts closer to the upper boundary.
- **Random stream:** `mulberry32(seed)` is created once per run before trial 1 and consumed sequentially across trials. Trial 1's trajectory starts at time 0 with evidence \(x(0)\).
- **Record:** `initialConditions: { startingEvidence, startingPoint }`.

## 7. Randomness and reproducibility

- With \(\sigma > 0\) the result declares `randomness: 'seeded'`, `seedUsed = seed`, and the simulation result stores `seed`. The record uses `randomness: 'seeded'` with the matching seed.
- With \(\sigma = 0\) no random numbers are drawn: result `randomness: 'none'`, `seedUsed: null`, simulation result `seed: 0`, record `randomness: 'deterministic'` with `seed: 0`, and the workspace marks the seed field unused.
- The same parameters, settings, and seed reproduce the same trials on the same runtime (same `mulberry32` and Box–Muller implementation). Results are **not** claimed to be bit-for-bit identical across platforms or JavaScript engines.
- The compact summary stores the counts, proportions, mean/median decision and reaction times, seed usage, and trial-1 outcome. Reopen reruns the engine and compares the summary with tolerance `1e-9`; history codecs enforce randomness agreement and reject inconsistent entries.
- History keeps 12 runs per model and 36 in total, newest first; old records are never mutated.

## 8. Validation rules

- `driftRate` finite, −10 to 10; `noiseSigma` finite, 0 to 10; `boundarySeparation` finite, 0.1 to 5.
- `startingPoint` finite, 0.05 to 0.95 (kept strictly inside the boundaries so \(x(0)\) is never on a boundary).
- `nonDecisionTimeMs` finite, 0 to 1000; `trialCount` integer 1–500; `seed` integer 0–4294967295.
- Settings: `unit` must be `'ms'`; `dt` finite and 0.1–5 ms; `duration` finite and 100–10 000 ms; `duration / dt` must be an integer number of steps and at most 100 000; `trialCount × stepsPerTrial` at most 2 000 000.
- `runDdmSimulation` throws on invalid configurations; the workspace blocks Run and shows field-level messages.

## 9. Expected qualitative behaviour

Verified reference outcomes for the default configuration (v = 1.2, σ = 1.5, a = 1.2, z = 0.5, ter = 250 ms, 100 trials, seed 42, dt = 1 ms, max 2000 ms):

| Quantity | Value |
|---|---|
| Choices | 81 upper, 17 lower, 2 timeouts (completed 98) |
| Proportions | upper 81 %, lower 17 %, timeout 2 %; upper of completed ≈ 82.65 % |
| Mean decision time (completed) | 553.11 ms |
| Median decision time (completed) | 455 ms |
| Mean reaction time (completed) | 803.11 ms (= 553.11 + 250) |
| Median reaction time (completed) | 705 ms (= 455 + 250) |
| Trial 1 | Upper, DT 1256 ms, RT 1506 ms |

Qualitative effects checked by tests:

- **Drift:** positive drift favours the upper boundary, negative drift favours the lower boundary.
- **Starting point:** \(z > 0.5\) increases upper choices and shortens their times; \(z < 0.5\) does the reverse.
- **Noise:** larger \(\sigma\) spreads decision times and increases the share of fast error choices; with \(\sigma = 0\) and \(v = 1.2\) the process is a deterministic ramp from 0 to +1.2, hitting the upper boundary at 1000 ms decision time and 1250 ms reaction time in every trial.
- **Boundary separation:** larger \(a\) gives slower, more accurate decisions (longer DT, fewer boundary crossings at fixed noise).
- **Non-decision time:** changing \(t_{er}\) shifts every completed reaction time by exactly that amount and leaves choices and decision times unchanged.
- **Timeouts:** with \(v = 0, \sigma = 0\) and \(z = 0.5\), no trial reaches a boundary; all trials time out, and mean/median times and `upperProportionOfCompleted` are `null`.

## 10. Verification tests

Unit tests: `tests/unit/ddm.test.ts` (12 tests):

- stable identity and default validation;
- exact Euler–Maruyama update equation;
- documented seeded Box–Muller Gaussian draws;
- step-by-step trail of trial 1 against the equation and reproducibility;
- zero-noise deterministic ramps, both boundaries, and reaction time;
- starting point \(x_0 = (2z - 1)a\) and bias;
- positive and negative drift effects on choices;
- distinct effects of noise, boundary separation, and non-decision time;
- honest timeout handling and exclusion from time statistics;
- consistent multi-trial outcomes, statistics, and first-trial trajectory;
- validation of every parameter and setting, including step-count guards;
- batch `initialize`, `step`, and `getResults` consistency.

Additional coverage: `tests/unit/history-m3.test.ts` (codec, round trip, tamper detection, caps, determinism, reopen), `tests/unit/model-registry.test.ts`, `tests/integration/cognition-workspace.test.tsx` (overview, empty state, single trial vs multi-trial, non-decision time, timeout exclusion, comparison, reopen, zero-noise, all-timeout, invalid blocking), `tests/e2e/smoke.spec.ts` (invalid starting point, single trial 1256/1506 ms, 100-trial counts, table with 101 rows and 2 timeouts, reload and reopen, theme toggle, mobile), and the responsive loop.

## 11. Scientific references

- `ratcliff-1978` — Ratcliff (1978), original sequential-sampling diffusion account of two-choice decisions and reaction-time distributions.
- `ratcliff-mckoon-2008` — Ratcliff & McKoon (2008), diffusion decision model theory and data.
- `bogacz-2006` — Bogacz et al. (2006), formal analysis of two-choice decision models and speed–accuracy trade-offs.
- `gold-shadlen-2007` — Gold & Shadlen (2007), neural basis of decision making.

All four are checked entries in `src/research/referenceRegistry.ts`.

## 12. Assumptions and limitations

The model's registered `limitations` list is shown next to the results and stored in every record:

1. A simplified two-choice evidence-accumulation model, not a complete model of human cognition or of any single brain region.
2. Euler–Maruyama is a discrete approximation. Decision times are reported at timestep boundaries with no within-step crossing interpolation, so timing accuracy is limited by `dt`.
3. The Gaussian increment is approximated by a seeded Box–Muller transform of `mulberry32` draws. Results are reproducible on the same runtime, not guaranteed bit-for-bit across platforms or engines.
4. Parameters are fitted constructs, not direct measures of psychological traits or neural activity; one parameter can affect several behavioural measures.
5. Drift, noise, boundaries, starting point, and non-decision time are constant within a trial. Time-varying stimulus evidence is not simulated.
6. Timeout trials are excluded from time and only reported as a proportion. A timeout is not a decision, and this implementation never forces one to a boundary.
7. Trials are independent and identically distributed. There is no learning, sequential adaptation, inter-trial variability in parameters, or practice effect.
