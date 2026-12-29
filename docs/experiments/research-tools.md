# Research tools M6–M13: schemas, storage, and scientific scope

This document describes the additive NEUROVERSE 1.0 research expansion. It does not change the ten registered model contracts, model equations, model versions (`1.0.0`), engine specification version (`0.2.0`), or existing storage schemas.

## Storage map

| Store | Key | Schema | Cap | Writer |
| --- | --- | --- | --- | --- |
| Per-model run history (M1–M4) | `neuroverse.history` | 1 | 12 per model, 36 total | Existing laboratory workspaces only |
| Experiment library (M5) | `neuroverse.experiments` | 1 | 24 | DISCOVERY Studio Save / import |
| Sweep library (M6) | `neuroverse.sweeps` | 1 | 24 sweeps, 25 points per sweep | PARAMETER LAB Save / import |
| Protocols (M10) | `neuroverse.protocols` | 1 | 24 | Experiment Designer Save |
| Challenge progress (M9) | `neuroverse.challenges` | 1 | Per-challenge entries, no leaderboard | NEUROCHALLENGES |

All stores are browser-local. Corrupted entries are dropped on hydration without deleting valid entries. New tools never write to `neuroverse.history` or silently change `neuroverse.experiments`.

## M6 Parameter Lab

- **Allowlist:** `SWEEP_PARAMETER_METADATA` in `src/experiments/sweep.ts` lists approved numeric parameters per model with version, unit, bounds, precision/integer rule, constraints, supported metrics, and interpretation notes. Identifiers, seeds, timestamps, counters, and non-numeric fields are excluded.
- **Execution:** every point calls the existing adapter (`executeExperiment` path) with only the swept parameter changed. Each point stores its actual parameter value, seed applied/used, status, error if any, metrics, actual compact summary, and execution metadata. Failed points receive no substituted values and break chart lines.
- **Sensitivity:** adjacent-point finite differences Δy/Δx; normalized sensitivity `(Δy/y_left)/(Δx/x_left)` only when both left-hand reference values are nonzero. These are local slopes on the chosen grid; the sweep samples the global range only at its points. Sensitivity is not causation.
- **Seeds:** deterministic models store "no randomness consumed"; seeded models use an explicit fixed base seed or incrementing seed policy. A single run per point is not a statistical estimate.

## M7 Network Playground

`src/engine/learning/artificial/inspection.ts` computes forward activations/pre-activations, prediction, target, MSE loss, analytic gradients, and updated weights from the actual feedforward network arrays. The playground exposes the existing feedforward architecture controls (1–4 inputs, 1–8 hidden units, 1–4 outputs) and visualises that data; it adds no model and no history writes. Artificial rate activations are contrasted with spike-based LIF activity in NEUROSYNTH, without claiming biological equivalence.

## M8 Signal Lab

`src/engine/signals/waves/signalLab.ts` builds two to four independent synthetic channels from sinusoids plus optional seeded Gaussian noise, supports weighted mixing, windowed FFT amplitude/PSD (reusing existing signal utilities where applicable), conventional band summaries, spectrogram comparison via the existing STFT, zero-phase filtering, a seeded noise-level experiment, and a synthetic event-related averaging demonstration. It clearly states sampling rate, Nyquist limit, frequency resolution, windowing/leakage, filter limits, and noise/averaging effects. All signals are synthetic; none are real EEG or ERP measurements.

## M9 NeuroChallenges

`src/challenges/` defines eight challenges over existing models and engines. Each has a research question, background, instructions, starting configuration, constraints, explicit objective function, actual-output validation, solution explanation after an attempt, and verified references from the existing registry. Progress supports not started, in progress, attempted, completed, reset, and revisit; no fake leaderboard exists.

## M10–M12 schemas

- **Protocol (`neuroverse.protocol`, schema 1):** plan fields, model ID/version, allowlisted independent variable and range, controlled variables and parameter ranges, initial conditions, explicit seed policy, planned analysis, expected limitations, timestamps. `protocolToDraft` loads a single studio configuration only; it copies no results and proves no hypothesis.
- **Sweep comparison:** refuses different model IDs, model versions, swept parameters, grids, and metric schemas with explicit reasons. Compatible comparisons report config/provenance differences and paired deltas labelled as derived statistics. Warnings cover imported records, differing seed policies, and differing app versions.
- **Research report (`neuroverse.research-report`, schema 1):** wraps the M5 A–G experiment record/report with optional H protocol, I comparison/derived statistics, J related sweeps, and K analyst notes. Values come only from stored records; no re-execution occurs. Reports state they are not peer-reviewed research and make no clinical claims.

## M13 NEUROATLAS

`src/laboratories/neuroscape/atlasHelpers.ts` derives incoming, outgoing, and reciprocal connection groups, type counts, keyboard region ordering, tour steps, and related links from the existing anatomy registry. The 10 regions, 18 connections, and classifications (14 anatomical, 3 simplified educational pathways, 1 functional association) are unchanged. Related model links are labelled contextual associations, not anatomical claims.

## Deferred

Two-dimensional sweeps, Web Workers, cross-model metrics, additional models (for example Jansen–Rit columns or excitatory–inhibitory circuits), accounts/cloud sync, and clinical features are not implemented.
