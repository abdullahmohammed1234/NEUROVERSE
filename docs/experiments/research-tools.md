# Research tools M6–M13 and Phase 2: schemas, storage, and scientific scope

This document describes the additive NEUROVERSE research expansion and the Phase 2 refinements. It does not change the ten registered model contracts, model equations, model versions (`1.0.0`), engine specification version (`0.2.0`), or existing storage schemas.

## Storage map

| Store | Key | Schema | Cap | Writer |
| --- | --- | --- | --- | --- |
| Per-model run history (M1–M4) | `neuroverse.history` | 1 | 12 per model, 36 total | Existing laboratory workspaces only |
| Experiment library (M5) | `neuroverse.experiments` | 1 | 24 | DISCOVERY Studio Save / import |
| Sweep library (M6) | `neuroverse.sweeps` | 1 | 24 sweeps, 25 points per sweep | PARAMETER LAB Save / import; two-parameter grids are exported as JSON only and never saved here |
| Protocols (M10) | `neuroverse.protocols` | 1 | 24 | Experiment Designer Save |
| Challenge progress (M9) | `neuroverse.challenges` | 1 | Per-challenge entries, no leaderboard | NEUROCHALLENGES |
| Research packages (Phase 2) | `neuroverse.research-packages` | 1 | 16 packages | DISCOVERY → Packages, WAVES Signal Lab, NEUROPATH Circuit Builder |
| Circuit library (Phase 2) | `neuroverse.circuits` | 1 | 24 circuit records | NEUROPATH Circuit Builder Save / import |

All stores are browser-local. Corrupted entries are dropped on hydration without deleting valid entries. New tools never write to `neuroverse.history` or silently change `neuroverse.experiments`. When browser storage is unavailable or full, the app keeps working in memory and shows a persistent storage warning with retry and export guidance.

## M6 Parameter Lab (extended in Phase 2)

- **Allowlist:** `SWEEP_PARAMETER_METADATA` in `src/experiments/sweep.ts` lists approved numeric parameters per model with version, unit, bounds, precision/integer rule, constraints, supported metrics, and interpretation notes. Identifiers, seeds, timestamps, counters, and non-numeric fields are excluded.
- **Execution:** every point calls the existing adapter (`executeExperiment` path) with only the swept parameter changed. Each point stores its actual parameter value, seed applied/used, status, error if any, metrics, actual compact summary, and execution metadata. Failed points receive no substituted values and break chart lines.
- **Sensitivity:** adjacent-point finite differences Δy/Δx; normalized sensitivity `(Δy/y_left)/(Δx/x_left)` only when both left-hand reference values are nonzero. These are local slopes on the chosen grid; the sweep samples the global range only at its points. Sensitivity is not causation. A **normalized sensitivity ranking** orders the observed output metrics by mean absolute normalized sensitivity, with the number of intervals used, maximum absolute normalized sensitivity, and net direction per metric.
- **Seeds and replicates (new):** deterministic models store "no randomness consumed" and accept only one replicate; repeated runs at the same deterministic configuration are identical and are never treated as independent samples. For seeded models the user chooses an explicit fixed base seed or incrementing seed policy plus a replicate count of 1–5 (`MIN_SWEEP_REPLICATES = 1`, `MAX_SWEEP_REPLICATES = 5`). With `R = replicateCount`, replicate `r` (`0 … R−1`) at point `i` uses a deterministic seed: fixed policy → `baseSeed + r`; increment policy → `baseSeed + i × R + r`. With `R = 1`, single-seed behavior is unchanged.
- **Multi-seed statistics:** when `R > 1`, each point stores its replicate results and per-metric summaries: `n` (completed finite replicates), mean, sample standard deviation (`n − 1` denominator; reported only when `n ≥ 2`), median, min, max, and a labelled two-sided 95% t-interval (`t` critical values tabulated for degrees of freedom 1–30; no interval is reported when `n < 2` or `df > 30`). Point metrics and plotted values are the mean over completed replicates. Failed replicates are never imputed. The UI shows per-point response charts with uncertainty bands when intervals exist, and an expandable statistics table. These intervals are descriptive summaries of simulated runs, not biological confidence intervals.
- **Two-parameter grids (new):** `src/experiments/twoParameterSweep.ts` varies two approved parameters together while all other parameters stay fixed. Constraints: 2–8 points per axis, at most 25 cells (`MAX_TWO_PARAMETER_CELLS = 25`), integer point counts, unique values, valid ranges, and the same seed policy (replicates 1–5 for seeded models; deterministic models reject more than one replicate). Cells run row-major (X outer, Y inner) through the same seeded point runner. Results store each cell's actual status, values, per-cell metrics (mean over replicates when multi-seed), replicate summaries, main effects, and instrumented errors. Failed or missing cells are shown with hatching and explicit messages; no values are substituted or interpolated.
- **Grid sensitivity:** marginal means over completed finite cells on each axis, main-effect ranges (max − min of marginal means), and a largest-marginal-range indicator. An additive residual `max |cell − (grand mean + X effect + Y effect)|` is computed only for complete grids. These are descriptive, not causal, biological, or statistical interaction tests. Grids are validated and exported/imported as `neuroverse.two-parameter-sweep` JSON only; they are not added to the sweep library and never write history.
- **Provenance:** sweep and grid records keep the model ID/version, parameter metadata snapshot, seed policy, replicate count, app version, engine spec version, execution metadata, references, and limitations. Grid records also feed the research package layer with the same provenance conventions.
- **UI:** Parameter Lab has explicit "One-dimensional sweep" and "Two-parameter grid" modes (`parameter-mode-1d`, `parameter-mode-2d`); switching modes keeps the inactive mode's current results. See [Parameter Lab limitations](#parameter-lab-limitations).

## M7 Network Playground

`src/engine/learning/artificial/inspection.ts` computes forward activations/pre-activations, prediction, target, MSE loss, analytic gradients, and updated weights from the actual feedforward network arrays. The playground exposes the existing feedforward architecture controls (1–4 inputs, 1–8 hidden units, 1–4 outputs) and visualises that data; it adds no model and no history writes. Artificial rate activations are contrasted with spike-based LIF activity in NEUROSYNTH, without claiming biological equivalence.

## M8 Signal Lab (extended in Phase 2)

`src/engine/signals/waves/signalLab.ts` builds two to four independent synthetic channels from 1–3 sinusoids per channel plus optional seeded Gaussian noise, supports per-channel names and optional metadata notes (for example a synthetic-proxy description, never clinical meaning), weighted mixing, windowed FFT amplitude/PSD (reusing existing signal utilities where applicable), conventional band summaries, spectrogram comparison via the existing STFT, zero-phase filtering, a seeded noise-level experiment, and a synthetic event-related averaging demonstration. It clearly states sampling rate, Nyquist limit, frequency resolution, windowing/leakage, filter limits, and noise/averaging effects. All signals are synthetic; none are real EEG or ERP measurements.

- **Cross-correlation (new):** for every unordered channel pair (A, B), the mean-centred normalized cross-correlation is evaluated at integer lags with at least 50% overlap (`|lag| ≤ floor(N/2)`, so `maxLagSamples = floor(N/2)`). The best lag maximises `|coefficient|`; ties break to the smaller `|lag|` and then the negative lag. A positive lag means the pattern in A appears later in B (B follows A). Zero-variance signals report an undefined coefficient instead of inventing a value. The zero-lag coefficient is listed alongside the best lag. This is a descriptive similarity measure for synthetic signals only, not evidence of anatomical or functional connectivity or directional influence.
- **Export, import, and packages:** JSON export (`neuroverse.signal-lab`, export schema 1) contains the configuration, application/engine compatibility fields, provenance, frequency assumptions, and the current actual analysis summary when up to date. Import validates as data only, replaces the form, clears displayed results, and requires an explicit Run; malformed or incompatible files are rejected with explicit errors and keep the current form. CSV download exports analysed samples of the displayed result (time in s, amplitudes in mV, one row per sample). The full channel summary table shows each channel's metadata note when present. Saving a research package explicitly runs the generator once and stores configuration hash, compact samples, provenance, methods, limitations, and report; see [research-packages.md](research-packages.md).

## M9 NeuroChallenges

`src/challenges/` defines eight challenges over existing models and engines. Each has a research question, background, instructions, starting configuration, constraints, explicit objective function, actual-output validation, solution explanation after an attempt, and verified references from the existing registry. Progress supports not started, in progress, attempted, completed, reset, and revisit; no fake leaderboard exists.

## M10–M12 schemas

- **Protocol (`neuroverse.protocol`, schema 1):** plan fields, model ID/version, allowlisted independent variable and range, controlled variables and parameter ranges, initial conditions, explicit seed policy, planned analysis, expected limitations, timestamps. `protocolToDraft` loads a single studio configuration only; it copies no results and proves no hypothesis.
- **Sweep comparison:** refuses different model IDs, model versions, swept parameters, grids, and metric schemas with explicit reasons. Compatible comparisons report config/provenance differences and paired deltas labelled as derived statistics. Warnings cover imported records, differing seed policies, and differing app versions.
- **Research report (`neuroverse.research-report`, schema 1):** wraps the M5 A–G experiment record/report with optional H protocol, I comparison/derived statistics, J related sweeps, and K analyst notes. Values come only from stored records; no re-execution occurs. Reports state they are not peer-reviewed research and make no clinical claims.

## M13 NEUROATLAS (extended in Phase 2)

`src/laboratories/neuroscape/atlasHelpers.ts` derives incoming, outgoing, and reciprocal connection groups, type counts, keyboard region ordering, tour steps, and related links from the existing anatomy registry. The 10 regions, 18 connections, and classifications (14 anatomical, 3 simplified educational pathways, 1 functional association) are unchanged. Related model links are labelled contextual associations, not anatomical claims.

Phase 2 refinement adds:

- **Structure classes:** every region is mapped to one coarse teaching class — cortical lobe, cerebellum, brainstem, or deep structure (`BRAIN_STRUCTURE_CLASS_BY_ID` in `src/research/brainAnatomyAudit.ts`). Region-list subtext, detail badges, the region detail structure block, and the non-3D fallback summary all show the class and plain-language hemisphere representation ("Left and right hemispheres" or "Midline only").
- **Display-coordinate transparency:** region detail shows the mean of the stored display shape centres in schematic units, the number of display shapes, and the caveat that these are not millimetres and not MNI/Talairach coordinates.
- **Atlas consistency audit:** `auditBrainAtlas()` checks internal consistency only — unique IDs, complete metadata, valid group/class combinations, mirrored bilateral shapes, midline placement, finite in-bounds display centres and radii, valid distinct connection endpoints, connection-type wording, and valid guided-path references and connections. It does not validate anatomy against a stereotaxic atlas, scan, or connectome. The UI panel shows counts (10 regions, 4 lobes, 1 cerebellum, 1 brainstem, 4 deep structures, 9 bilateral, 1 midline, 18 connections, 14 anatomical, 3 educational, 1 functional, 5 guided paths), any issues, and the scope cautions.
- **Hover label and keyboard tours:** hovering a shape in the 3D view shows a DOM label (`ns-3d-hover`) with region name, structure class, and hemisphere; the label clears on drag or pointer leave. Guided-tour step controls are focusable as a group and support Left/Right, Home, and End keys with an explicit hint.
- **Fallback:** the non-3D fallback shows the selected region's structure class and hemisphere representation alongside the accessible connection summary, and keeps its full navigator coverage when WebGL is unavailable.

## Reproducible research packages (Phase 2)

See [research-packages.md](research-packages.md) for the full schema (`neuroverse.research-package`, schema 1), configuration hash rules, origin labels, import validation, explicit recompute, library limits, and limitations. In brief: packages bundle identity, question and hypothesis, model configuration, seed/randomness policy, configuration hash, stored outputs and compact series, provenance, methods, limitations, references, and an optional Markdown report for experiments, Signal Lab configurations, and circuit configurations. Files are validated as data only and never executed on import.

## NEUROPATH Circuit Builder (Phase 2)

`src/engine/networks/circuit/engine.ts` implements a general deterministic rate network using the same rectified-rate Euler equation as the reduced basal ganglia model:

`r_i ← r_i + (Δt / τ_i) · (max(0, Σ_j w_ij r_j + I_i) − r_i)`

with activity clamped at zero after each step. Signed connections store a positive weight magnitude and an excitatory (+w) or inhibitory (−w) sign. The **basal ganglia baseline preset** reproduces `runBasalGangliaSimulation` exactly at baseline parameters; two smaller educational presets (cortico-thalamic relay, reciprocal cortex–thalamus loop) are included.

- **Constraints:** up to 10 populations and 24 connections; supported population types only; unique IDs and names; distinct endpoints; no duplicate or self-connections; weight magnitude 0.05–2; time constant 5–50 ms; external input 0–2 a.u.; initial activity 0–2 a.u.; Δt from the allowed deterministic set; duration from the allowed set with at most 20,000 steps. The circuit editor validates every proposed change with `validateCircuitConfig` / `validateCircuitConfiguration` before applying it; invalid circuits never reach the engine.
- **Editor (`src/laboratories/neuropath/CircuitBuilder.tsx`):** opened from the NEUROPATH workspace ("Circuit builder"). It provides a selectable SVG graph with keyboard support, an inspector for editing the selected population or connection, add/remove forms, presets, Reset editor, undo/redo history, run with activity plot and actual population results table, effective weights, save/reopen the separate circuit library (`neuroverse.circuits`, schema 1, 24 records), JSON export/import, and research-package save/download. Edits after a run mark displayed results outdated. Builder runs never write per-lab history.
- **Scope:** deterministic, seed 0, no randomness. Simplified educational rate model, not fitted physiology and not a clinical or predictive tool. The fixed NEUROPATH workspace and its model contract are unchanged.

## Parameter Lab limitations

- Multi-seed replication applies only to stochastic models that consume a seed. A deterministic model cannot produce independent samples by repeating a run, so replicates above 1 are rejected for those models.
- Replicate counts are capped at 5 and two-parameter grids at 25 cells to keep runs local and responsive; larger studies would need offline execution or Web Workers (not implemented).
- Multi-seed uncertainty intervals are descriptive t-intervals over a small number of simulated replicates; they are not confidence intervals about any biological quantity and have no meaning for deterministic models.
- Sensitivity, rankings, marginal means, and additive residuals describe the sampled points/grid only; they do not prove causality, curvature, or biological interaction. Grids with fewer than three points per axis cannot resolve curvature.
- Grid cells run synchronously in the browser; cancellation stops scheduling further cells but cannot interrupt a cell already executing.

## Deferred

Web Workers, cross-model metrics, additional models (for example Jansen–Rit columns or editable circuits for other laboratories), cloud sync, and clinical features are not implemented.
