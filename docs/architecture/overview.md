# NEUROVERSE Architecture Overview

This document describes how the application is organised, which rules keep the layers apart, and how scientific models plug into the M0 foundation. It reflects the codebase at **NEUROVERSE 1.0 / M6–M13** (app version 1.0.0, engine spec version 0.2.0). The M0–M5 sections below remain accurate for the preserved foundation; see `docs/experiments/research-tools.md` and the M6–M13 additions noted in the README and workspace entries below.

## 1. Goals

- A browser-first application with no backend, database, authentication, or external AI service.
- A clear split between the application, the scientific engine, the research layer, and the visualization layer.
- Honest status everywhere: planned scope, static references, and real computed results never look the same.
- Pure model contracts that can be reproduced from a record and moved to a Web Worker later.
- Enough structure to grow into ten laboratories without a large framework or unnecessary abstraction.

## 2. Layers and dependency rules

```
┌──────────────────────────────────────────────────────────────────────┐
│ Application layer   src/app, src/components, src/stores, src/hooks    │
│ Routing · layouts · navigation · preferences · experiments · guides  │
└───────────────┬───────────────────────────────┬──────────────────────┘
                │ reads                         │ renders
┌───────────────▼──────────────┐   ┌────────────▼─────────────────────┐
│ Research layer   src/research│   │ Visualization layer              │
│ References · principles      │   │ src/components/scientific        │
│ roadmap · provenance         │   │ src/components/visualization     │
└───────────────┬──────────────┘   └────────────┬─────────────────────┘
                │ cites by ID                    │ draws given data only
┌───────────────▼────────────────────────────────▼─────────────────────┐
│ Scientific engine        src/engine                                   │
│ Types · validation · reproducibility · registries · LIF · STDP ·      │
│ Hopfield · WAVES · artificial · spiking · rate/timing · DDM ·         │
│ basal ganglia circuit · NEUROCHEM release–clearance–occupancy.        │
│ No React, no DOM.                                                     │
└───────────────────────────────────────────────────────────────────────┘
```

Rules:

1. `src/engine` imports nothing from `src/app`, `src/components`, `src/research`, or `src/laboratories`. It also must not touch `window` or `document`.
2. Models are pure functions. `step(state, dt, params)` returns a new state and never mutates its input. Randomness, when a model uses it, comes only from a seed and a deterministic generator (`src/utils/random.ts`, `mulberry32`). LIF, STDP, rate-versus-timing, NEUROPATH's basal ganglia circuit and NEUROCHEM model, regular-mode spiking, and zero-noise DDM consume no randomness. Hopfield corruption, WAVES noise, artificial-network initialisation, Poisson spike trains, and DDM noise use seeded `mulberry32` only when their random feature is enabled.
3. Visualization components receive data and draw it. They never compute scientific results. Computation stays separate from rendering so it can later move to a Web Worker.
4. Research references are linked by stable string IDs. A model, note, or experiment cites `referenceIds`, never copied bibliographic objects.
5. Laboratories are defined once in `src/laboratories/registry.ts` and read by navigation, discovery, the workspace shell, and status pages. DISCOVERY (`src/experiments/`) and NEUROGUIDE (`src/neuroguide/`) read the laboratory registry, model registry metadata, actual parameter schemas, and verified reference registry; they never hardcode a separate copy of model equations, parameter ranges, or bibliographic data.
6. Built-in models register through idempotent per-laboratory functions `register<Lab>Models()` in `src/laboratories/<lab>/register.ts`, called at module top level by each model workspace (`NeurogenesisWorkspace`, `MemoraWorkspace`, `NeurosynthWorkspace`, `CognitionWorkspace`, `WavesWorkspace`, `NeuropathWorkspace`, `NeurochemWorkspace`). Registration therefore happens when that laboratory's lazy chunk loads, not at application startup. NEUROSCAPE is an explorer, not a simulation model, and registers nothing. `registerBuiltInModels()` in `src/app/bootstrap/registerModels.ts` registers all ten models and is kept for tests and tooling; `src/App.tsx` does not call it, so no simulation code is loaded at startup.

## 3. Directory map

| Path | Role | M5 state |
|------|------|----------|
| `src/app/router/` | Route table (`routes.tsx`) and browser router | Implemented |
| `src/app/providers/` | `ThemeProvider` applies the resolved theme to `<html>` | Implemented |
| `src/app/layout/` | `PublicLayout`, `WorkspaceLayout`, `ScrollToTop` | Implemented |
| `src/app/bootstrap/` | `registerModels.ts` registers all ten built-in models (idempotent; tests and tooling; not called by the app entry) | Implemented |
| `src/app/pages/` | Landing, discovery, laboratory page/status, science, about, research, documentation, legal drafts, 404 | Implemented |
| `src/components/ui/` | `Button`, `Badge`, `FigureFrame`, `Drawer`, `PageIntro`, `Icon`, `LabIcon`, `BrandMark`, `ErrorBoundary`, `PageLoading` | Implemented |
| `src/components/navigation/` | `SiteHeader`, `SiteFooter`, `ThemeToggle`, `LaboratorySwitcher`, `LaboratoryList`, `WorkspaceHeader`, `MobileDock` | Implemented |
| `src/components/scientific/` | `ExperimentWorkspace`, region headings, `ReferenceList`, `LabNumberField`, `LabHistoryPanel` (generic history panel for MEMORA, NEUROSYNTH, COGNITION, WAVES, NEUROPATH, and NEUROCHEM), `RunRecordCard` (shared run-record facts) | Implemented (M2–M4 additions) |
| `src/components/visualization/` | `NeuralFieldCanvas`, `NeuronSchematic`, `MembraneCircuitDiagram`, `LifPlots`, `NeuronSpatialView` (lazy), `StdpPlots`, `HopfieldGrid`, `WavesPlots`, `NeurosynthPlots` (loss, decision boundary, raster, membrane traces, rate/timing plot), `CognitionPlots` (evidence trajectory, RT/DT distributions), `BasalGangliaPlots` (activity, connectivity, selected population), `NeurochemPlots` (release, concentration, occupancy, recovery) | Implemented (M2–M4 additions) |
| `src/engine/core/` | Validation, simulation contracts, reference type, experiment metadata, reproducibility (`randomness` optional) | Implemented; unchanged in M2–M3 |
| `src/engine/registry/` | `ModelRegistry` class and application-wide `modelRegistry` | Implemented; ten built-ins registered lazily per model laboratory |
| `src/engine/neurons/lif/` | LIF parameter definitions, protocols, validation, types, model and runner | Implemented (M1); reused by NEUROSYNTH spiking network |
| `src/engine/synapses/stdp/` | STDP parameters, rule, all-to-all pair list, protocol simulation, summary, model contract | Implemented (M2) |
| `src/engine/networks/hopfield/` | Hopfield parameters, pattern encoding/presets, Hebbian weights, energy, seeded corruption, retrieval, summary, model contract | Implemented (M2) |
| `src/engine/learning/artificial/` | `parameters.ts` (defaults, specs, validation), `network.ts` (activations, Xavier init, forward pass, loss, backpropagation, full-batch training, datasets, prediction, boundary grid), `model.ts` (batch result, summary, contract) | Implemented (M3) |
| `src/engine/networks/spiking/` | `parameters.ts` (fixed LIF parameters, specs, validation), `model.ts` (input train generation, synaptic current recurrence, LIF reuse, summary, contract) | Implemented (M3) |
| `src/engine/networks/rate-coding/` | `parameters.ts` (constructed spike sets, window validation), `model.ts` (half-open counts, rate estimates, reference sweep, summary, contract) | Implemented (M3) |
| `src/engine/cognition/ddm/` | `parameters.ts` (defaults, specs, validation, step guards), `model.ts` (Box–Muller Gaussian, Euler–Maruyama, trials, trajectories, statistics, summary, contract) | Implemented (M3) |
| `src/engine/networks/basal-ganglia/` | NEUROPATH rate-circuit parameters, presets, effective weights and inputs, Euler step, model contract, summary | Implemented (M4) |
| `src/engine/synapses/neurochem/` | NEUROCHEM release–clearance–occupancy parameters, presets, exact pulse-edge integration, occupancy, model contract, summary | Implemented (M4) |
| `src/engine/signals/waves/` | WAVES parameters, `fft.ts`, `analysis.ts`, `filter.ts`, `spectrogram.ts`, model/summary | Implemented (M2) |
| `src/engine/{plasticity,statistics}/` | Future model modules | Reserved |
| `src/research/` | Reference registry (36 entries), validation, `brainAnatomy.ts` (NEUROSCAPE regions, connections, guided paths), `neurotransmitterProfiles.ts` (six profiles, receptor-mode guide), principles, roadmap | Implemented; 8 references added in M2, 5 in M3, 4 in M4 |
| `src/laboratories/` | Shared laboratory registry; `neurogenesis/`, `memora/`, `neurosynth/` (workspace, three sections, controls, format, register), `cognition/` (workspace, controls, register), `waves/`, `neuropath/` (workspace, controls, register), `neuroscape/` (explorer workspace + lazy `BrainViewer3D`), `neurochem/` (workspace, three tabs, profiles, receptor guide, register), `discovery/` (`DiscoveryWorkspace`, `ExperimentStudio`, `ExperimentLibrary`, `ExperimentReportView`, `ParameterFields`, `DiscoveryBits`), `neuroguide/` (`NeuroguideWorkspace`, `NeuroscapeAtlasGuide`, `GuideReferenceList`) | Implemented |
| `src/experiments/` | M5 DISCOVERY layer: `types.ts` (schema-1 `ExperimentRecord`, export envelope, draft), `catalog.ts` (ten model adapters, execute, validate, recompute, list), `compare.ts` (compatible-only comparison), `importExport.ts` (versioned export, strict validation/import, archive unavailable versions, library sanitize), `report.ts` (A–G Markdown/report builder), `index.ts` barrel | Implemented (M5) |
| `src/neuroguide/` | M5 NEUROGUIDE content layer: `types.ts`, `guides-cellular.ts`, `guides-networks.ts`, `guides-systems.ts` (model guide content), `modelGuides.ts` (joins curated content with live model metadata and parameter schemas), `labGuides.ts` (contextual questions for all ten laboratories) | Implemented (M5); pure data modules, no React, no network |
| `src/stores/` | `preferencesStore` (persisted theme), `experimentHistoryStore` (persisted shared history) with `historyCodecs.ts`, `experimentLibraryStore` (persisted DISCOVERY library under `neuroverse.experiments`, schema 1, 24 max), `workspaceStore` (ephemeral preview figure) | Implemented; history covers seven model laboratories (NEUROSCAPE stores nothing); DISCOVERY library is separate and never writes history |
| `src/services/` | Theme resolution and document application | Implemented |
| `src/hooks/` | `useTheme`, `useMediaQuery`, `useReducedMotion`, `usePageTitle` | Implemented |
| `src/types/` | `LaboratoryDefinition`, availability (`available` \| `preview` \| `in-development`), planned experiments | Implemented |
| `src/utils/` | `cn`, `mulberry32`, `clamp`, citation formatting, shared number/record formatting and `summariesMatch` (`format.ts`) | Implemented; shared format helpers moved in M4 |

## 4. Routes

| Path | Layout | Page | Notes |
|------|--------|------|-------|
| `/` | Public | Landing (eager) | Hero, neural field, laboratory discovery, planned experiments, principles, milestone |
| `/laboratories` | Public | Discovery (lazy) | All ten laboratories with real status; all ten are available (eight scientific or anatomical, plus DISCOVERY and NEUROGUIDE); no laboratory is in development |
| `/science` | Public | Science (lazy) | Approach, pipeline, commitments, integrity rules |
| `/about` | Public | About (lazy) | Purpose, non-goals, audience, roadmap |
| `/research` | Public | Research (lazy) | Checked references grouped by laboratory |
| `/documentation` | Public | Documentation (lazy) | Commands, layers, model extension steps, status |
| `/privacy`, `/terms` | Public | Draft legal pages (lazy) | Clearly marked drafts, no legal assurances |
| `/labs/:labId` | Workspace | `LaboratoryPage` (lazy) | NEUROGENESIS → LIF workspace; MEMORA → MEMORA workspace; NEUROSYNTH → NEUROSYNTH workspace; COGNITION → COGNITION workspace; NEUROPATH → NEUROPATH workspace; NEUROSCAPE → NEUROSCAPE explorer; WAVES → WAVES workspace; NEUROCHEM → NEUROCHEM workspace; DISCOVERY → Experiment Studio (`?tab=library`, `?tab=report&experiment=<id>`); NEUROGUIDE → Scientific Companion (`?model=`, `?lab=`, `?section=labs|atlas|references`, `?region=`, `?connection=`); unknown → 404 |
| `/workspace` | Workspace | Redirect | Redirects to `/labs/neurogenesis` |
| `*` | Public | 404 (lazy) | Outside the route map |

Every laboratory's canonical route is `/labs/<id>`.

## 5. State management

State is deliberately small; Zustand is used only where state is shared.

- **`usePreferencesStore`** (persisted): `theme: 'light' | 'dark' | 'system'`. Stored under `localStorage['neuroverse.preferences']` in Zustand's JSON format. An inline script in `index.html` reads the same key before first paint so the wrong theme never flashes.
- **`useExperimentHistoryStore`** (persisted): shared run history for NEUROGENESIS, MEMORA, NEUROSYNTH, COGNITION, WAVES, NEUROPATH, and NEUROCHEM under `localStorage['neuroverse.history']`, schema version 1. Every entry stores a frozen `ReproducibilityRecord`, a compact model-specific summary, and execution metadata (`computeTimeMs`, `stepCount`). Entries carry top-level `modelId` and `laboratoryId` discriminants after `sanitizeHistoryEntries`; legacy LIF entries without them are rebuilt from `record.modelId`. Caps are **12 entries per model and 36 in total**, newest first; the history panel header states this policy. `comparedIds` is in-memory only, never more than two, and always the same model. NEUROSCAPE has no model and writes no entries. See section 8.
- **`useExperimentLibraryStore`** (persisted): the separate M5 DISCOVERY experiment library under `localStorage['neuroverse.experiments']`, schema version 1, up to 24 saved experiments. Every stored record is re-validated on hydration by `sanitizeStoredExperiments`; invalid entries are dropped and valid records from unavailable model versions are re-archived. `addExperiment` rejects duplicate IDs and a full library instead of evicting; `replaceExperiment` updates a record in place after recomputation; `removeExperiment` deletes one after confirmation. It never reads or writes `neuroverse.history`.
- **`useWorkspaceStore`** (in memory): `previewFigure: 'neuron' | 'circuit' | 'spatial'`. Preserves the selected LIF reference plate while navigating between pages; resets on reload.
- Everything else is local component state or derived state (`useTheme` derives the resolved theme from the preference and `prefers-color-scheme`).

## 6. Theme system

- `src/services/theme.ts` holds the pure functions: `resolveTheme`, `getSystemPrefersDark`, `applyThemeToDocument`, and query constants.
- `ThemeProvider` (mounted once in `App`) resolves the theme and applies `data-theme` and `color-scheme` to `<html>`, plus the `theme-color` meta tag.
- CSS tokens are defined for `:root` (light) and `[data-theme='dark']`, then mapped to Tailwind utilities through `@theme inline` in `src/index.css`. Components use semantic classes such as `bg-paper`, `text-ink`, `text-muted`, `border-line`, `text-jade-text`, `text-orange-text`; they never hard-code theme colors, with the single exception of the signal-orange button text `#18252b`, chosen so contrast holds in both themes. LIF, STDP, Hopfield, WAVES, NEUROSYNTH, COGNITION, NEUROPATH, and NEUROCHEM figures use visualization tokens (`--viz-*`) plus the semantic tokens; the NEUROSCAPE 3D scene reads the same `--viz-*` tokens for its surfaces, nodes, lines, and labels.

## 7. Scientific engine

### 7.1 Core contracts (`src/engine/core`, re-exported from `src/engine`)

| Contract | File | Purpose |
|----------|------|---------|
| `ValidationIssue`, `ValidationResult`, helpers | `validation.ts` | Uniform validation output with `path`, `message`, `severity` (`error` fails, `warning` does not) |
| `SimulationParameterValue`, `SimulationParameters`, `SimulationParameterSpec` | `simulation.ts` | Parameter values and display metadata (label, unit, default, min/max/step/options) |
| `SimulationSettings` | `simulation.ts` | `dt`, `duration`, `unit`, optional `recordInterval` |
| `SimulationState<TData>` | `simulation.ts` | `{ time, step, data }` snapshot |
| `SimulationResult<TData>` | `simulation.ts` | Model id/version, seed, settings, completion flag, data |
| `SimulationModel<TParams, TResult, TState>` | `simulation.ts` | `validate`, `initialize`, `step`, `getResults`, plus `parameters`, `references`, `limitations` |
| `ScientificReference` | `reference.ts` | Bibliographic record with stable ID and laboratory tags |
| `ExperimentConfiguration<TParams>` | `experiment.ts` | Laboratory, model id/version, parameters, initial conditions, seed, settings |
| `ExperimentMetadata` | `experiment.ts` | Catalog entry with status (`planned`, `preview`, `available`, `deprecated`), milestone, references, limitations, topics |
| `validateExperimentConfiguration` | `experiment.ts` | Checks IDs, seed, time settings, and parameter values |
| `ReproducibilityRecord`, `createReproducibilityRecord`, `RandomnessMode` | `reproducibility.ts` | Frozen, cloned record of everything needed to rebuild a run |

`SimulationModel` is unchanged from M0, including for all M3 and M4 models; M5 adds no model and no contract change (DISCOVERY and NEUROGUIDE reuse the ten registered models). Each model module owns its own parameters, validation, numerical code, results types, and typed helpers; no generic integrator was added. NEUROSCAPE is intentionally not a `SimulationModel` and has no registry entry.

### 7.2 Built-in LIF model (`src/engine/neurons/lif/`)

- **ID/version:** `neurogenesis-lif` v1.0.0, registered for `neurogenesis` by `registerNeurogenesisModels()`.
- **Implementation:** `parameters.ts` defines `LifParameters`, defaults, specs, `inputCurrentAt`, `nextProtocolBoundaryAfter`, and validation. `model.ts` defines state/result types, `initializeLifSimulation`, pure `stepLif`, `getLifResults`, `runLifSimulation`, `summarizeLifResult`, and `lifNeuronModel`.
- **Numerics:** exact subthreshold update for piecewise-constant current segments; timesteps split at step/pulse boundaries; interpolated threshold crossings; reset and half-open refractory clamp `[t_spike, t_spike + τ_ref)` with `V = V_reset`; multiple spikes per timestep supported; duplicate and non-finite guards; substep cap 10 000.
- **State:** immutable snapshots with a chunked sample buffer (256 samples per chunk) and an append-only copied spike list.
- **Protocols:** constant, step (baseline/plateau/baseline), pulse (zero outside the pulse), right-continuous on half-open intervals.
- **Results:** full sample series, interpolated spike times, spike count, firing rate in Hz, inter-spike intervals, mean ISI (`null` with fewer than two spikes), final voltage, `randomness: 'none'`, and a parameter snapshot. The model declares `seed: 0` only for schema compatibility and records no random seed use.
- **Documentation:** `docs/science/lif-neuron-model.md`.

### 7.3 MEMORA — STDP model (`src/engine/synapses/stdp/`)

- **ID/version:** `memora-stdp` v1.0.0, experiment `memora-stdp-pair-protocol`, registered for `memora`.
- **Rule:** Δt = t_post − t_pre; Δw = +A₊·exp(−Δt/τ₊) for Δt > 0, −A₋·exp(Δt/τ₋) for Δt < 0, exactly 0 for Δt = 0; `w_new = clip(w + Δw, w_min, w_max)`. Pure functions: `stdpDeltaWeight`, `classifyStdpDeltaT`, `clipStdpWeight`, `applyStdpPair`, `evaluateStdpPair`.
- **Protocol:** `runStdpSimulation(params, settings, { seed = 0 })` pairs every presynaptic spike with every postsynaptic spike (all-to-all), sorts by the later spike time (ties by pre, then post), and clips after every pair. Result data holds the pair list, single-pair evaluation, counts, raw window sum versus observed change, weight trace, duration, timestep, and `randomness: 'none'`.
- **Determinism:** no randomness is consumed. The record declares `randomness: 'deterministic'` and stores `seed: 0` for schema compatibility only.
- **Summaries:** `summarizeStdpResult` stores the single-pair evaluation and protocol counts/weights (`StdpRunSummary`).
- **Documentation:** `docs/science/stdp-model.md`.

### 7.4 MEMORA — Hopfield associative memory (`src/engine/networks/hopfield/`)

- **ID/version:** `memora-hopfield` v1.0.0, experiment `memora-hopfield-recall`, registered for `memora`.
- **Model:** even grid L × L, L from 4 to 12 (N = L²), 1–6 bipolar patterns encoded as `+`/`-` rows joined by `/`, three orthogonal balanced presets (`defaultHopfieldPatterns`), symmetric weights `w_ij = (1/N) Σ_μ x_i^μ x_j^μ` with zero diagonal, local field `h_i`, sign update with `h_i = 0` keeping the current state, energy `E = −½ Σ_i Σ_j w_ij s_i s_j`, asynchronous cyclic sweeps or synchronous updates, convergence when a full iteration changes no state, iteration limit 1–100.
- **Corruption:** `mulberry32` draws in row-major order, one draw per neuron, flipping when `< p`; with p = 0 no draws occur (`randomness: 'none'`, `seedUsed: null`). With p > 0 the result is `'seeded'` and the seed is recorded.
- **Results:** patterns, target, cue, initial and retrieved patterns, flipped indices, bit errors before/after, accuracy `1 − bitErrorsAfter/N`, `exactRecall` only when `bitErrorsAfter === 0`, iterations, convergence, flips from cue, overlap, energy trace, initial/final energy, provenance. `summarizeHopfieldResult` keeps a compact summary.
- **Documentation:** `docs/science/associative-memory.md`.

### 7.5 WAVES — synthetic signals and spectral analysis (`src/engine/signals/waves/`)

- **ID/version:** `waves-synthetic-spectrum` v1.0.0, experiment `waves-n01-synthetic-spectrum`, registered for `waves`.
- **Files:** `fft.ts` (iterative radix-2 Cooley–Tukey FFT/IFFT, power-of-two guards), `analysis.ts` (signal generation with optional Box–Muller noise, time stats, periodic windows, windowed single-sided amplitude spectrum and PSD, peak detection, band powers), `filter.ts` (zero-phase raised-cosine frequency mask, circular over the full record), `spectrogram.ts` (STFT, Hann window, 0.5 s window, 0.125 s hop, 2 Hz spacing), `model.ts` (batch result builder, summary, `wavesModel`, `runWavesSimulation`), `parameters.ts` (defaults, specs, validation, `wavesSettingsFor`).
- **Contract behaviour:** WAVES is a batch model; `initialize` validates and computes the full result, `step` validates `dt` and returns an equivalent snapshot, and `runWavesSimulation` returns the result directly. Signal seed lives in `params.seed`; `seedUsed` is `null` and randomness `'none'` when σ = 0.
- **Supported configurations:** sample rates 256/512/1024/2048 Hz and durations 1/2/4/8 s keep N = fs·T a power of two, so no zero-padding is used.
- **Documentation:** `docs/science/synthetic-neural-signals.md`.

### 7.6 NEUROSYNTH — artificial feedforward network (`src/engine/learning/artificial/`)

- **ID/version:** `neurosynth-artificial-network` v1.0.0, experiment `neurosynth-n01-artificial-network`, registered for `neurosynth`.
- **Files:** `parameters.ts` (defaults, specs, validation, `artificialSettingsFor`), `network.ts` (sigmoid/tanh, derivatives, Xavier-uniform `createNetwork`, `forwardNetwork`, `sampleSquaredError`, `computeLoss`, `computeGradients`, `trainNetwork`, `buildDataset`, `predictClass`, `evaluateDecisionBoundary`), `model.ts` (batch result builder, summary, contract).
- **Math:** input → one hidden layer → output, \(z_j = \sum_i w_{ji} x_i + b_j\), \(a_j = f(z_j)\) in both layers; loss \(L = (1/(2N))\sum_n\sum_j (a_j - y_j)^2\); output and hidden deltas with gradients averaged over samples; full-batch gradient descent with one update per epoch. `lossHistory[k]` is the loss after epoch `k + 1`; a non-finite loss throws.
- **Initialisation:** Xavier-uniform weights in \([−L, +L]\) with \(L = \sqrt{6/(\text{fanIn}+\text{fanOut})}\), drawn from `mulberry32(initSeed)` in the order hidden weights (row-major), output weights (row-major); biases zero. Draw order is preserved in the implementation (biases are filled with zeros, not drawn).
- **Datasets:** XOR (requires 2 inputs, 1 output) and two-cluster (values 0.15, 0.35 for class 0 and 0.65, 0.85 for class 1 in every dimension; one-hot targets at `class mod outputDim` when `outputDim > 1`). Prediction is threshold 0.5 for one output and argmax otherwise.
- **Outputs:** predictions with activations, classes, correctness, per-sample squared error; accuracy; parameter count; 33 × 33 decision-boundary grid over \([−0.25, 1.25]^2\) for 2-input networks only (output unit 1 activation), using the trained network.
- **Contract behaviour:** batch model; `initialize` validates, trains, and evaluates; `step` validates `dt` and returns the state. Result `randomness: 'seeded'`, `seedUsed = initSeed`.
- **Documentation:** `docs/science/neurosynth-artificial-network.md`.

### 7.7 NEUROSYNTH — spiking network (`src/engine/networks/spiking/`)

- **ID/version:** `neurosynth-spiking-network` v1.0.0, experiment `neurosynth-n02-spiking-network`, registered for `neurosynth`.
- **Files:** `parameters.ts` (fixed `SPIKING_LIF_PARAMETERS`, specs, validation), `model.ts` (`generateInputSpikeTrains`, `computeSynapticCurrentTrace`, result builder, summary, contract).
- **Structure:** three input trains → two LIF output neurons; weights `w11, w21, w31` (output 1) and `w12, w22, w32` (output 2) in nA; fixed \(\tau_s = 10\) ms.
- **Synapses:** current-based exponential, \(\tau_s\,dI_s/dt = −I_s\), \(I_s(t^+) = I_s(t^-) + w\); discrete trace \(I_k = I_{k-1}e^{-\Delta t/\tau_s} + \sum_{t_e \in (t_{k-1}, t_k]} w\,e^{-(t_k - t_e)/\tau_s}\), evaluated at the step end and held constant over the LIF step ending at \(t_k\); sub-step timing is therefore approximate.
- **LIF reuse:** each output is integrated by `initializeLifSimulation` / `stepLif` / `getLifResults` with constant-current amplitude equal to the step's synaptic current; fixed LIF parameters \(V_{\text{rest}} = −70\), \(V_{\text{th}} = −55\), \(V_{\text{reset}} = −75\) mV, \(R = 10\) MΩ, \(\tau_m = 20\) ms, \(\tau_{\text{ref}} = 2\) ms. Threshold, reset, refractory, and interpolated spike times are therefore shared with NEUROGENESIS.
- **Input trains:** regular spikes at \((m + 0.5)\cdot 1000/\text{rate}\) ms (deterministic, no draws); Poisson inter-arrival intervals \(−\ln(1-u)\cdot 1000/\text{rate}\) ms from `mulberry32(seed)` in input order 1, 2, 3 with a 100 000-draw guard per input.
- **Outputs:** input spike times, output spike times, membrane voltages and synaptic currents at sample times, spike counts, whole-duration output rates, first-spike times, seed usage, and parameters. Result `randomness`: `'none'` with `seedUsed: null` in regular mode, `'seeded'` with `seedUsed = seed` in Poisson mode.
- **Documentation:** `docs/science/neurosynth-spiking-network.md`.

### 7.8 NEUROSYNTH — rate versus spike timing (`src/engine/networks/rate-coding/`)

- **ID/version:** `neurosynth-rate-vs-timing` v1.0.0, experiment `neurosynth-n03-rate-vs-timing`, registered for `neurosynth`.
- **Files:** `parameters.ts` (constructed spike sets, window bounds, validation), `model.ts` (`countSpikesInWindow`, `firingRateHz`, result builder, summary, contract).
- **Trains (400 ms):** regular at 25, 75, …, 375 ms; bursty at 20, 30, 40, 50, 300, 310, 320, 330 ms. Both hold 8 spikes → 20 Hz over the whole window.
- **Computation:** half-open window `[start, start + duration)` counted with a \(10^{-9}\) ms boundary tolerance; rate \(r = N / (T/1000)\) Hz; interspike intervals; equality flags `equalCountInWindow`, `equalRateInWindow`; fixed reference windows 0–100, 0–200, 0–400, 100–400, 200–300 ms; constant-stimulus descriptor 0–400 ms.
- **Contract behaviour:** batch model, fully deterministic; result `randomness: 'none'`, seed 0 for schema compatibility; record `randomness: 'deterministic'`.
- **Documentation:** `docs/science/rate-vs-spike-coding.md`.

### 7.9 COGNITION — drift diffusion model (`src/engine/cognition/ddm/`)

- **ID/version:** `cognition-ddm` v1.0.0, experiment `cognition-c01-drift-diffusion`, registered for `cognition`.
- **Files:** `parameters.ts` (defaults, specs, validation, `startingEvidenceFor`, `ddmStepsPerTrial`, step guards), `model.ts` (`nextStandardNormal`, `eulerMaruyamaStep`, `summarizeDdmTrials`, trial simulation, result builder, summary, contract).
- **Math:** \(dx = v\,dt + \sigma\,dW_t\), boundaries \(\pm a\), \(x(0) = (2z - 1)a\), Euler–Maruyama \(x_{k+1} = x_k + v\Delta t + \sigma\sqrt{\Delta t}\,\varepsilon_k\) with \(\Delta t = \text{dtMs}/1000\) s.
- **Gaussian draws:** Box–Muller cosine form with two `mulberry32(seed)` draws per step: \(u_1 = 1 - \text{draw}\), \(u_2 = \text{draw}\), \(\varepsilon = \sqrt{-2\ln u_1}\cos(2\pi u_2)\). Streams run across trials in trial order and steps in time order. With \(\sigma = 0\) no draws occur.
- **Decisions and timeouts:** after each update \(x \ge +a\) is upper and \(x \le −a\) is lower; decision time \(k\Delta t\) ms with no interpolation; reaction time \(DT + t_{er}\). A trial that crosses no boundary in `round(duration/dt)` steps is a timeout with `null` decision and reaction times; timeouts are never forced and are excluded from decision- and reaction-time statistics.
- **Statistics:** choice counts and proportions over all N trials; `upperProportionOfCompleted` over completed trials only; mean and median decision/reaction times over completed trials only (null when none completed). Trial table, distributions, and trial 1 trajectory are included in result data; the summary is compact.
- **Randomness metadata:** result `'seeded'` with `seedUsed = seed` when \(\sigma > 0\); `'none'` with `seedUsed: null` when \(\sigma = 0\). Record `'seeded'` or `'deterministic'` (seed 0) accordingly.
- **Limits:** 1–500 trials, `dt` 0.1–5 ms, duration 100–10 000 ms, at most 100 000 steps per trial and 2 000 000 steps per run.
- **Documentation:** `docs/science/drift-diffusion-model.md`.

### 7.10 NEUROPATH — reduced basal ganglia rate circuit (`src/engine/networks/basal-ganglia/`)

- **ID/version:** `neuropath-basal-ganglia` v1.0.0, experiment `neuropath-n01-basal-ganglia`, registered for `neuropath`.
- **Files:** `parameters.ts` (parameter IDs, defaults, specs, ranges, presets, `basalGangliaDerivatives`, validation, `basalGangliaSettingsFor`), `model.ts` (population and connection tables, `dopamineFactors`, `effectiveWeights`, `externalInputs`, pure Euler step, simulation runner, summary, contract), `index.ts` barrel.
- **Math:** seven populations (cortex, direct striatum, indirect striatum, GPe, STN, GPi/SNr, thalamus) with \(\tau_i\,dr_i/dt = -r_i + \max(0, \sum_j w_{ij} r_j + I_i)\); explicit Euler \(r_i \leftarrow r_i + (\Delta t/\tau_i)(\varphi(\text{net}_i) - r_i)\) applied synchronously from the previous state starting at \(r_i(0) = 0\). Eleven sign-fixed connections; cortical drive to direct striatum scales with \(g_{D1} \cdot d\), cortical drive to indirect striatum with \(g_{D2} \cdot (1.5 - 0.5d)\), cortical and tonic drive to STN with \(g_{STN}\). Five presets: baseline, reduced-dopamine (\(d = 0.35\)), stronger-direct (\(g_{D1} = 1.6\)), weaker-direct (\(g_{D1} = 0.5\)), stronger-indirect (\(g_{D2} = 1.6\)).
- **Contract behaviour:** per-step model (`initialize`, `step`, `getResults`), deterministic: result `randomness: 'none'`, record `'deterministic'` with seed 0 for schema compatibility, initial conditions `{ restingActivity: 0 }`. Settings: `dt` 0.25–2 ms, duration 100–5000 ms, integer step count, at most 20,000 steps.
- **Documentation:** `docs/science/basal-ganglia-rate-model.md`.

### 7.11 NEUROCHEM — release, clearance, and receptor occupancy (`src/engine/synapses/neurochem/`)

- **ID/version:** `neurochem-release-occupancy` v1.0.0, experiment `neurochem-n01-release-occupancy`, registered for `neurochem`.
- **Files:** `parameters.ts` (IDs, defaults, specs, ranges, presets, derived log-pulse helpers, validation attaching pulse-window errors to `releaseStartMs`), `model.ts` (`releaseRateAt`, `concentrationAfter`, exact-step simulation with pulse-edge splitting, occupancy, summary, contract), `index.ts` barrel.
- **Math:** \(dC/dt = R(t) - k_c\,C\) with a half-open rectangular pulse \(R(t) = R\) on \([t_{on}, t_{on} + T_p)\) and \(\theta = C/(K_d + C)\). Each interval is advanced with the closed form \(C e^{-k_c\Delta} + (R/k_c)(1 - e^{-k_c\Delta})\), split at pulse edges, so sample values do not depend on \(\Delta t\). Five presets: baseline, brief-pulse (\(R = 4\), \(T_p = 20\) ms), slow-clearance (\(k_c = 0.6\) /s), fast-clearance (\(k_c = 6\) /s), lower-affinity (\(K_d = 2\) a.u.).
- **Contract behaviour:** per-step model, deterministic: result `randomness: 'none'`, record `'deterministic'` with seed 0, initial conditions `{ initialConcentration: 0 }`. Settings: `dt` 0.1–2 ms, duration 100–5000 ms, integer step count, at most 25,000 steps, pulse inside the duration. All concentrations and constants in arbitrary model units (a.u.).
- **Documentation:** `docs/science/neurotransmission-model.md`.

### 7.12 Reproducibility metadata

`createReproducibilityRecord` takes the experiment configuration plus `experimentId`, `appVersion`, `references`, `limitations`, optional `results`, optional `recordedAt`, optional `randomness`, and produces a deeply frozen record:

```
schemaVersion: 1
engineVersion: "0.2.0"
recordedAt: ISO-8601 timestamp
appVersion: "1.0.0"
experimentId, laboratoryId, modelId, modelVersion
parameters, initialConditions, seed, settings
randomness?: "deterministic" | "seeded"
results: { completed, output } | null
references: reference IDs
limitations: strings
```

`randomness` is optional for backward compatibility with M0 records. Completed runs store a compact model-specific summary as `results.output` (no sample arrays). LIF, STDP, rate-versus-timing, NEUROPATH's basal ganglia circuit, and NEUROCHEM pass `randomness: 'deterministic'` with `seed: 0` (unused). Hopfield, WAVES, artificial networks, and DDM pass `'seeded'` with the recorded seed when randomness is active and `'deterministic'` with `seed: 0` otherwise; spiking networks pass `'seeded'` in Poisson mode and `'deterministic'` in regular mode. Results declare `'seeded'` or `'none'`, and `seedUsed` is `null` when no randomness was drawn. Inputs are cloned and the record frozen.

Reopen never trusts the record blindly. Each workspace restores the stored parameters/settings, reruns the engine, and compares the recomputed summary with the stored summary (`summariesMatch` in `src/laboratories/neurosynth/format.ts`, used by NEUROSYNTH and COGNITION with relative/absolute tolerance `1e-9`; `summariesMatch`/`stdpSummariesMatch`/`hopfieldSummariesMatch`/`wavesSummariesMatch` for the earlier models). The UI reports a match only when the recomputation agrees. Changing controls marks the displayed result outdated without touching history.

## 8. Registries

### Laboratory registry (`src/laboratories/registry.ts`)

Ten entries with: stable `id`, editorial `index`, `name`, `category`, `shortDescription`, `description`, `icon`, `route`, `availability` (`available` | `preview` | `in-development`), `milestone`, `topics`, `plannedExperiments`, optional `statusSummary` (required for open laboratories), optional `integrityNote`, `featured`. At M5, **all ten** laboratories are `available`: NEUROGENESIS (M1), MEMORA (M2), NEUROSYNTH (M3), COGNITION (M3), NEUROPATH (M4), NEUROSCAPE (M4), WAVES (M2), NEUROCHEM (M4), **DISCOVERY** (M5, Experiment Studio and separate 24-record library), and **NEUROGUIDE** (M5, grounded Scientific Companion). Eight are scientific or anatomical laboratories and two are integration and education laboratories; no laboratory is `in-development` in M5. NEUROSCAPE is available as a 3D explorer with its own `statusSummary` and an `integrityNote` stating that it is not a simulation model, has no model-registry entry, and keeps no history. DISCOVERY and NEUROGUIDE make no new simulation-model claims. M6–M13 are complete and live inside the existing laboratories: Parameter Lab, Neural Network Playground, Neural Signal Lab, NeuroChallenges, Experiment Designer, Comparison Studio, Research Report Studio, and NEUROATLAS. Unbuilt ideas such as excitatory–inhibitory balance, pattern-capacity and interference sweeps, learning in spiking networks, competing evidence accumulators, and the Jansen–Rit alpha rhythm remain listed as `Future` recommendations and are not implemented in NEUROVERSE 1.0. Helpers: `getLaboratory`, `isLaboratoryId`, `listLaboratoriesByAvailability`, `getAvailabilityMeta`, `getOpenLaboratory` (prefers an available lab, then a preview).

### Model registry (`src/engine/registry/modelRegistry.ts`)

- `ModelRegistry` class: `register`, `unregister`, `get`, `getModel`, `has`, `list` (sorted by ID), `listByLaboratory`, `clear`, `size`.
- `register({ model, laboratoryId })` validates the model definition first (kebab-case ID, semantic version, required methods, at least one reference, at least one limitation), rejects duplicate IDs, and stamps `registeredAt`.
- `modelRegistry` is the application-wide instance. Models register lazily through idempotent per-laboratory functions called at module top level by each workspace chunk: `registerNeurogenesisModels()`, `registerMemoraModels()`, `registerNeurosynthModels()`, `registerCognitionModels()`, `registerWavesModels()`, `registerNeuropathModels()`, `registerNeurochemModels()`. Each function checks `modelRegistry.has(id)` before registering. `registerBuiltInModels()` (`src/app/bootstrap/registerModels.ts`) registers all ten and is used by tests and tooling; the app entry does not call it. NEUROSCAPE has no registration function and no model; a unit test asserts that no registered model belongs to the `neuroscape` laboratory.
  - `neurogenesis-lif` → `neurogenesis`
  - `memora-stdp`, `memora-hopfield` → `memora`
  - `neurosynth-artificial-network`, `neurosynth-spiking-network`, `neurosynth-rate-vs-timing` → `neurosynth`
  - `cognition-ddm` → `cognition`
  - `neuropath-basal-ganglia` → `neuropath`
  - `neurochem-release-occupancy` → `neurochem`
  - `waves-synthetic-spectrum` → `waves`
- DISCOVERY does not register models. Its ten adapters in `src/experiments/catalog.ts` statically import each model's existing parameters, validation, runner, and summary helpers, so the DISCOVERY chunk can configure, validate, execute, and summarize any of the ten models through the same engine APIs without loading any laboratory workspace. NEUROGUIDE imports model metadata and schemas for its guides and runs no simulation.
- Tests that need isolation use their own `new ModelRegistry()`; integration tests render the app and exercise lazy self-registration. `AnySimulationModel` is the type-erased view stored in the registry.

### Research reference registry (`src/research/referenceRegistry.ts`)

- **36 references.** 19 were checked during M0; M1 added none; **8 were added and checked for M2**; **5 were added and checked for M3**; **4 were added and checked for M4**:
  - NEUROPATH / basal ganglia circuit, NEUROSCAPE basal ganglia and cerebellar loops, and the dopamine receptor profile: `albin-1989`, `delong-1990`, `gerfen-surmeier-2011` (M4 additions), alongside existing entries `kandel-2021`, `destexhe-1994`, `gerstner-2014`, and `dayan-abbott-2001`.
  - NEUROPATH / NEUROSCAPE anatomy and connectivity and NEUROCHEM profiles: `purves-neuroscience` (M4 addition; a book without a verified DOI, cited without one) alongside `kandel-2021`, `albin-1989`, `delong-1990`, and `gerfen-surmeier-2011`.
  - `neuropath-basal-ganglia` cites `albin-1989`, `delong-1990`, `gerfen-surmeier-2011`, `kandel-2021`, and `purves-neuroscience`. `neurochem-release-occupancy` cites `kandel-2021`, `purves-neuroscience`, and `destexhe-1994`; the six transmitter profiles also cite `gerfen-surmeier-2011` (dopamine). NEUROSCAPE attaches `kandel-2021`, `purves-neuroscience`, `albin-1989`, `delong-1990`, and `gerfen-surmeier-2011`.
  - M3 additions retained:
  - NEUROSYNTH / artificial network: `rumelhart-hinton-williams-1986` (backpropagation), `dayan-abbott-2001` (also NEUROSYNTH spiking and rate/timing, and COGNITION).
  - NEUROSYNTH / spiking and rate versus timing: `maass-1997` (MAASS 1997, spiking neuron networks), alongside M0 entries `gerstner-2014`, `buzsaki-draguhn-2004`, and `kandel-2021`.
  - COGNITION / DDM: `ratcliff-1978` (original diffusion account), `bogacz-2006` (formal analysis of two-choice decision models), alongside M0 entries `ratcliff-mckoon-2008` and `gold-shadlen-2007`.
  - `dayan-abbott-2001` is a book without a verified DOI and is cited without one.
  - Existing M0 entries `mcculloch-pitts-1943` and `rosenblatt-1958` are cited by the artificial-network model as historical background.
- M2 additions retained: `song-abbott-2000`, `caporale-dan-2008`, `amit-gutfreund-sompolinsky-1985`, `hertz-krogh-palmer-1991`, `cooley-tukey-1965`, `harris-1978`, `oppenheim-schafer-2010`, `buzsaki-draguhn-2004`.
- `oppenheim-schafer-2010`, `dayan-abbott-2001`, and `purves-neuroscience` are books without verified DOIs and are cited without one (`purves-neuroscience` carries its ISBN).
- The M0 reference `jansen-rit-1995` is tagged for `waves` as a future direction only (a Jansen–Rit alpha-rhythm model that is not implemented); WAVES does not cite or use it today.
- MEMORA's research notes cite 10 references (the combined STDP and Hopfield lists plus `hebb-1949` and `bliss-lomo-1973` as background), 9 of them with DOI links.
- `validateScientificReference` checks ID, kind, authors, year, title, source, DOI pattern, URL, laboratory tags, and optional fields; journal articles without a DOI or URL produce a warning.
- Query helpers: `listReferences(laboratoryId?)`, `listReferencesByLaboratory`, `getReference`, `requireReference`.
- Reference IDs never change once published. IDs are cited by `SimulationModel.references`, `ExperimentMetadata.referenceIds`, and UI notes.

### History codecs (`src/stores/historyCodecs.ts`)

- `ExperimentHistoryEntry` is a union of `LifHistoryEntry`, `StdpHistoryEntry`, `HopfieldHistoryEntry`, `WavesHistoryEntry`, `ArtificialHistoryEntry`, `SpikingHistoryEntry`, `RateTimingHistoryEntry`, `DdmHistoryEntry`, `BasalGangliaHistoryEntry`, and `NeurochemHistoryEntry`, with type guards for each. NEUROSCAPE has no entry type and no history codec because exploration is not an experiment.
- Validation treats storage as untrusted. For each entry it checks the id, resolves the model from the top-level discriminant or `record.modelId` (legacy LIF entries), validates the reproducibility-record envelope (schema 1, experiment/laboratory/model IDs, timestamps, references, limitations, completed results), runs the model's own parameter and settings validators, and sanitizes the summary with model-specific consistency checks (for example accuracy `= 1 − errors/N`, `exactRecall = (bitErrorsAfter === 0)`, STDP pair counts, WAVES sample counts and Nyquist, artificial prediction/error lengths, spiking rates `= count/(duration/1000)`, rate/timing equality flags, DDM count and proportion sums; for NEUROPATH, step count = duration / Δt, seven finite nonnegative final/mean/peak arrays with mean ≤ peak, final ≤ peak, and every value ≤ the maximum of the stored series; for NEUROCHEM, release window = start + duration inside the simulated duration, nonnegative finite samples, peak ≥ final, time-to-peak inside the window, occupancy equal to the closed-form \(C/(K_d + C)\) at the peak and final values and within [0, 1), and half-recovery null exactly when the peak is zero or no sample after the peak reaches 50% of peak). An entry-level summary, when present, must equal the summary derived from the record. Entries that fail any check are dropped, never repaired.
- Randomness consistency is enforced: a `'seeded'` summary needs record `randomness: 'seeded'` and the matching seed; a deterministic summary needs a non-seeded record (a missing record `randomness` is legacy `'deterministic'`). A p = 0 Hopfield, σ = 0 WAVES, σ = 0 DDM, or regular-mode spiking summary must have `seedUsed: null`.
- Caps: `MAX_HISTORY_ENTRIES_PER_MODEL = 12`, `MAX_TOTAL_HISTORY_ENTRIES = 36`, applied on add (newest first) and on sanitize. `addRun` drops the oldest entries over a cap and prunes `comparedIds`.
- `toggleCompare` keeps at most two runs of the same model; selecting a run of another model resets the selection to that run. Comparison panels come from a `LabHistoryAdapter` (metrics, differences, captions) and exist for STDP, Hopfield, WAVES, artificial network, spiking network, rate versus timing, DDM, the NEUROPATH basal ganglia circuit (seven final-activity metrics), and NEUROCHEM (six peak/recovery metrics); LIF keeps its dedicated comparison UI. Each model is still capped at 12 entries and the store at 36 in total, shared by the ten models.
- Storage read/write errors are caught; history still works in memory when storage is blocked or full.

## 9. Experiment workspace components

`src/components/scientific/ExperimentWorkspace.tsx` is the reusable layout for every laboratory's experiment page. It owns only the arrangement and landmarks:

- Header: eyebrow, title, description, status badges, simulation control positions (`controls`), and a note (`controlsNote`).
- Region 01 — Visualization (`lg:col-span-8`).
- Region 02 — Parameters (`lg:col-span-4`, spans two rows).
- Region 03 — Results (`lg:col-span-8`).
- Side panel (`lg:col-span-4`, optional): `sidePanel`, `sidePanelTitle`, `sidePanelIndex`.
- Region 04 — Scientific notes (full width).

The NEUROGENESIS workspace (`src/laboratories/neurogenesis/NeurogenesisWorkspace.tsx`) is unchanged from M1: computed LIF plots with clip-reveal playback, `LifControls`, four metrics, `HistoryPanel` in the side panel, notes, and static reference plates.

The MEMORA workspace (`src/laboratories/memora/MemoraWorkspace.tsx`) is one shell with a three-section switcher — **Synaptic plasticity**, **Associative memory**, **Memory research notes** — implemented as buttons with `aria-pressed`. Only the active section is mounted, so every view keeps a single `h1` and its own record landmarks.

- **Synaptic plasticity studio** (`StdpStudio.tsx`, `StdpControls.tsx`): live single-pair calculation from `evaluateStdpPair`, `StdpLearningWindowPlot` (window curve sampled from `stdpDeltaWeight`), `SinglePairTimeline`, parameter controls with inline validation and Restore defaults, a Run action for the multi-pair protocol, pair table with clip markers, `StdpWeightTrace`, metrics, record, and `LabHistoryPanel` with an STDP adapter. Below the `md` breakpoint the pair table is replaced by a compact list (`stdp-pair-list`, items `stdp-pair-item`) with the same information: pair number, classification, pre and post times, Δt, Δw, and weight before → after with clipping; the desktop table (`stdp-pair-table`) is shown from `md` and up.
- **Associative memory lab** (`HopfieldLab.tsx`, `HopfieldControls.tsx`): pattern editor and memory store (store up to 6, remove, select target), grid-size selector, seeded live cue preview, noise/seed/init/update/limit controls, `HopfieldGrid` (pattern compare and energy trace), metrics and exact-recall verdict, record, and `LabHistoryPanel` with a Hopfield adapter. If corruption parameters are invalid, the live cue preview shows an unavailable message instead of drawing a cue from rejected values.
- **Memory research notes** (`MemoryNotes.tsx`): equations, conventions, assumptions, a side-by-side STDP/Hopfield comparison, limits versus human memory, and `ReferenceList` for the 10 MEMORA references.
- The studio fills the workspace regions; the labs share `LabHistoryPanel` with `adapter` objects defined next to each lab.

The WAVES workspace (`src/laboratories/waves/WavesWorkspace.tsx`, `WavesControls.tsx`):

- **Label:** `waves-synthetic-label` — **Synthetic signal · Educational model · Not clinical EEG** — is pinned above the workspace in idle, running, outdated, and empty states.
- **Visualization:** `SignalTimePlot` (analysed signal plus faint raw trace when filtered; zoom presets Full, 1 s, 0.5 s, 0.25 s), `SpectrumPlot` (amplitude or PSD toggle), `SpectrogramCanvas` (real 2D canvas; text fallback when no 2D context exists). Before a run, an honest empty state explains what will appear.
- **Parameters:** component rows (1–4 sinusoids), sampling selectors, window, filter mode and cutoffs, noise level and seed, Restore defaults, inline validation.
- **Results:** four main metric cards, a secondary list (mean, samples, Δf/Nyquist, window and coherent gain, filter, noise, spectrogram frames, total PSD power, peaks detected), peak list, band table, status and outdated banners, record, and `LabHistoryPanel` with a WAVES adapter.
- **Scientific notes:** equations, definitions, limitations, verified references, and the synthetic-data statement.

The NEUROSYNTH workspace (`src/laboratories/neurosynth/NeurosynthWorkspace.tsx`) registers its three models at module top level and wraps three mounted-on-demand sections in a switcher with `aria-pressed`: **Artificial network** (`ArtificialSection.tsx`), **Spiking network** (`SpikingSection.tsx`), and **Rate vs timing** (`RateTimingSection.tsx`). Controls live in `NeurosynthControls.tsx`; figures in `NeurosynthPlots.tsx` (`ArtificialLossPlot`, `ArtificialDecisionBoundaryPlot`, `SpikingRasterPlot`, `SpikingMembranePlot`, `RateTimingPlot`); formatting and `summariesMatch` in `format.ts`. Each section has its own defaults, Run/Reset controls, validation, empty state, record, `LabHistoryPanel` adapter, and notes with `ReferenceList`. The spiking section shows the input and output raster, per-output membrane traces, synaptic currents, counts, rates, and first-spike times; the rate/timing section shows both spike trains with the selected window, counts and rates, intervals, equality flags, and the reference window sweep.

The COGNITION workspace (`src/laboratories/cognition/CognitionWorkspace.tsx`, `CognitionControls.tsx`) registers its model at module top level and uses one `ExperimentWorkspace` with two run actions: **Run single trial** and **Run N trials**. It shows the evidence trajectory plot (`EvidenceTrajectoryPlot`) with boundaries, starting evidence, decision/reaction-time bar and trial-1 trajectory; the multi-trial view adds choice counts and proportions, completed-only mean/median decision and reaction times, timeout share, `DdmDistributionsPlot`, and a trial-level table (one row per trial, `Timeout` for timeouts). Controls cover drift, noise, boundary separation, starting point, non-decision time, trials, timestep, maximum duration, and seed with inline validation, plus a density/parameter exploration note. The side panel holds the record (`RunRecordCard`) and `LabHistoryPanel` with a DDM adapter; notes list equations, timeout policy, assumptions, limitations, and the four verified references. Single-trial and multi-trial runs are both stored in the same history model with their mode derivable from the trial count.

The NEUROPATH model workspaces register their models at module top level and each lives in its own lazy chunk:

- **NEUROPATH workspace** (`src/laboratories/neuropath/NeuropathWorkspace.tsx`, `BasalGangliaControls.tsx`, `register.ts`): one `ExperimentWorkspace` labelled `NEUROPATH · Experiment P-01 · Model neuropath-basal-ganglia v1.0.0`, with five preset buttons (`bg-preset-<id>`), a preset description and effective-factor readout (`bg-dopamine-factors`), numeric controls for cortical input, direct gain, indirect gain, STN drive, effective dopamine modulation, timestep, and duration, inline validation, Run simulation / Reset / Restore defaults, and an educational warning that the model is not a model of Parkinson's disease. Figures come from `BasalGangliaPlots.tsx`: `PopulationActivityPlot` (`bg-activity-plot`) draws all seven series (`bg-series-<id>`) with legend buttons (`bg-legend-<id>`), the selected population highlighted and others dimmed; `EffectiveConnectivityDiagram` (`bg-circuit-diagram`) draws seven nodes (`bg-node-<id>`) and eleven edges (`bg-edge-<id>`) with effective weights computed from the displayed run's parameters; `SelectedPopulationPlot` (`bg-selected-plot`) shows the selected population with peak marker and dashed time mean. The `Selected population` combobox (`bg-selected-population`), legend, and diagram nodes share one view selection that does not invalidate a run. Results: summary metrics (`neuropath-summary-metrics`), all-population table (`neuropath-population-table`) of final, mean, and peak activity, `RunRecordCard`, and `LabHistoryPanel` with a basal ganglia adapter (seven final-activity metrics, parameter/settings differences). Notes repeat equations, presets, parameter effects, assumptions, eight limitations, and the five verified references.
- **NEUROSCAPE workspace** (`src/laboratories/neuroscape/NeuroscapeWorkspace.tsx`, lazy `BrainViewer3D.tsx`): no `ExperimentWorkspace`, no Run control, no record, and no history. The header carries the available badge and schematic caveat; the figure frame (`ns-3d-frame`) probes WebGL and renders either the lazy React Three Fiber viewer inside `Suspense` and an error boundary or the fallback (`ns-3d-fallback`); the camera bar offers Zoom in, Zoom out, and Reset view (`ns-camera-reset`). The region navigator has a search field, group filter (All regions, Cerebral cortex, Subcortical, Hindbrain, Brainstem), count status, and region buttons with `aria-pressed`. A region detail panel gives the location, functions, nuance, references, and counts of curated connections. The connection-type legend and the connection list (`ns-connections-list`, grouped by type) name each type and its line style. Guided-path buttons show the path title, description, caution note, and steps; region and connection buttons inside a path select or follow the path, and Clear guided path exits path mode. The 3D scene draws a procedural folded cortical shell with lobe labels, a shaped cerebellum and tapered brainstem, and coarse deep-structure volumes that appear with a translucent shell when a deep region or connection is selected; only the highlighted set gets curved tube connections (`CatmullRomCurve3`) coloured by connection type. Camera and highlight updates request a frame on demand (`frameloop="demand"`), geometry is disposed on update and unmount, and reduced motion removes camera easing.
- **NEUROCHEM workspace** (`src/laboratories/neurochem/NeurochemWorkspace.tsx`, `NeurochemProfiles.tsx`, `register.ts`): three tabs (`Transmission model`, `Neurotransmitter profiles`, `Receptors & signalling`) implementing the ARIA tabs pattern with roving `tabIndex`, ArrowLeft/ArrowRight/Home/End, `aria-selected`, `aria-controls`, and one `tabpanel`. The model tab is an `ExperimentWorkspace` labelled `NEUROPATH · Experiment C-01 · Model neurochem-release-occupancy v1.0.0` with five preset buttons (`nc-preset-<id>`), controls for release magnitude, release start, release duration, clearance rate, receptor \(K_d\), time resolution, and duration, Run simulation / Reset / Restore defaults, validation, and empty state (`neurochem-empty-state`). `NeurochemPlots.tsx` draws `ReleaseConcentrationOccupancyPlot` (`nc-overview-plot`) with three aligned panels (`nc-release-panel`, `nc-concentration-panel`, `nc-occupancy-panel`), pulse guides, and the \(\theta = 0.5\) guide, and `RecoveryPlot` (`nc-decay-plot`) with the half-recovery marker; zero release shows an explicit zero-concentration message instead of a decay curve. Results: summary metrics (`neurochem-summary-metrics`: peak concentration, peak occupancy, time to peak, half-recovery or the reason it is not reached), derived quantities (`neurochem-derived`), `RunRecordCard`, and `LabHistoryPanel` with a NEUROCHEM adapter (six metrics, differences). The profiles tab renders the six profile buttons (`nc-profile-tab-<id>`), a profile panel (`nc-profile-panel`) with synthesis, clearance, roles, circuit associations, receptor families, scientific nuance, references, and a shared caution. The receptors tab renders two mode cards (`nc-receptor-mode-ionotropic`, `nc-receptor-mode-metabotropic`) and the qualitative schematic (`nc-receptor-schematic`) with its caption that intermediate steps are omitted. The two teaching tabs compute nothing and add no history.

The M5 workspaces are also lazy chunks:

- **DISCOVERY workspace** (`src/laboratories/discovery/DiscoveryWorkspace.tsx`, `ExperimentStudio.tsx`, `ExperimentLibrary.tsx`, `ExperimentReportView.tsx`, `ParameterFields.tsx`, `DiscoveryBits.tsx`): the header carries the `Available · M5` badge, `10 registered models`, and a separate-library note; three section buttons show Studio, Library (with saved count), and Report. **Studio** captures title, research question or hypothesis, optional description, one of the ten registered models as radio cards (NEUROSCAPE excluded) with name, version, laboratory, description, parameter count, settings mode, seed mode, and key limitation, then renders the model's actual schema parameters (`parameter-fields`), initial condition, editable or derived settings, seed/randomness summary (`seed-summary`), a review rail with validation (`validation-errors`), and Run / Save / Open report (`run-experiment`, `save-experiment`, `open-report`). Actual results (`studio-results`) show engine-output metrics, stored-point figures (`ExperimentSeriesChart`), and grounded interpretation statements; nothing is saved until **Save experiment**. **Library** (`discovery-library`) provides search, laboratory and model filters, sort (newest, last executed, oldest, title), import file input with data-only validation and explicit errors/warnings, compatible or refused comparison (`library-comparison`, `comparison-incompatible`), saved entries with provenance badges (Completed, Imported · not recomputed, Recomputed, Archived), and actions Open report, Compare, Recompute, Duplicate config, Export JSON, and Delete with an inline `alertdialog` confirmation. **Report** (`experiment-report`) shows provenance badges, reproducibility/provenance warnings (`report-warnings`), and an A–G article (`#experiment-report-print`) with stored metrics, stored charts, and summary JSON; actions are Export JSON, Copy Markdown, Download Markdown, Print / Save PDF (`window.print()`), and Recompute & check summary. Reports state they are not peer-reviewed research papers. Report-only chrome and navigation carry `[data-print-hide]`; `@media print` in `src/index.css` forces light tokens, hides chrome, and prints the report article with its own header and footer.
- **NEUROGUIDE workspace** (`src/laboratories/neuroguide/NeuroguideWorkspace.tsx`, `NeuroscapeAtlasGuide.tsx`, `GuideReferenceList.tsx`): the header carries the `Available · M5` badge and counts of 10 model guides, 10 laboratory guides, and 36 verified references. Four section buttons (`neuroguide-tab-*`): **Model guides** (searchable index of 10 `neuroguide-model-item` buttons and a `neuroguide-model-detail` article with sections 01 Concept through 08 Scientific references, schema-driven `neuroguide-parameter-list` with per-key meaning/increase/decrease/caveat, limitations from metadata, resolved references, and links to the laboratory workspace and DISCOVERY), **Laboratory concepts** (searchable index of 10 `neuroguide-lab-item` buttons and a `neuroguide-lab-detail` article with contextual questions, related model cards, and references; NEUROSCAPE is labelled an explorer and links to the atlas; DISCOVERY and NEUROGUIDE explain their workflows), **NEUROSCAPE atlas** (`neuroscape-guide`, searchable Regions list of 10 and Connections list of 18 from `brainAnatomy.ts`, with `region-detail` and `connection-detail` panels), and **References** (`neuroguide-references`, searchable, grouped into Research literature, Books & reference texts, and Other verified resources). URL parameters `model`, `lab`, `region`, `connection`, and `section` drive the selection; `WorkspaceHeader` links every other laboratory to `/labs/neuroguide?lab=<labId>`.

All seven model workspaces compute synchronously, then display the single result object. Changing any control marks the previous result outdated; old numbers stay visible, labeled as previous run, and figures dim until Run recomputes. Reset clears the displayed run but keeps controls and history. NEUROSCAPE computes nothing and has no result, outdated, or history state. DISCOVERY computes only through existing engine calls on Run or explicit Recompute, never during import or report rendering; NEUROGUIDE never computes a model result.

## 10. Performance decisions

- **Route-level code splitting.** Only the landing page is in the initial bundle. Each page is lazy, and each laboratory workspace is its own lazy chunk with its own engine, plots, controls, and history adapter. `LaboratoryPage` is a thin shell that does not import any workspace, so there is no shared chunk containing all workspaces.
- **Per-laboratory engine chunks.** Shared and laboratory code imports domain modules and specific parameter modules (deep imports) rather than the root `@/engine` barrel, so Rollup can split engines per laboratory while keeping one shared history codec. The shared `registry` chunk holds the model registry, history codecs, `ExperimentWorkspace`, shared helpers, and D3 scales — no simulation code; the shared `parameters` chunk holds parameter/validator modules used by the history codecs and DISCOVERY; the `research` chunk holds the reference registry, NEUROSCAPE anatomy data, neurotransmitter profiles, and roadmap. The LIF engine is in its own `lif` chunk shared by NEUROGENESIS and NEUROSYNTH (the spiking network reuses it), with separate small engine chunks for DDM, rate coding, Hopfield, WAVES, the basal ganglia circuit, and NEUROCHEM. The NEUROPATH basal ganglia and NEUROCHEM engines live only in `NeuropathWorkspace` and `NeurochemWorkspace`. NEUROSYNTH, COGNITION, NEUROPATH, NEUROSCAPE, and NEUROCHEM workspace chunks load only when their route opens; opening NEUROGENESIS does not request those workspaces or model implementation files, and NEUROPATH and NEUROCHEM do not request the NEUROSCAPE viewer or Three.js (checked in the browser test). The M5 `DiscoveryWorkspace` chunk (141.18 kB → 37.12 kB gzip) carries the experiment layer and imports the ten model parameter/runner/summary modules it must configure and execute, but no laboratory workspace; the M5 `NeuroguideWorkspace` chunk (127.57 kB → 37.82 kB gzip) carries curated guide content, NEUROSCAPE anatomy data, references, and model metadata — no engine runner, no laboratory workspace, and no Three.js. Neither M5 chunk requests `BrainViewer3D`, `NeuronSpatialView`, or the Three.js vendor chunk (checked in the browser test). Shared number/record formatting and `summariesMatch` live in `src/utils/format.ts` so NEUROPATH does not import from the NEUROSYNTH laboratory folder.
- **Three.js is a lazy vendor chunk.** `react-three-fiber.esm` (Three.js plus React Three Fiber, 924.61 kB → 243.12 kB gzip) is referenced only by the two lazy 3D viewers, `BrainViewer3D` and `NeuronSpatialView`. It is fetched only when the NEUROGENESIS 3D reference view opens or when NEUROSCAPE actually mounts its viewer (WebGL present); no other laboratory requests it.
- **Lazy per-lab registration.** `src/App.tsx` does not import or call `registerBuiltInModels()`. Each workspace registers its models when its chunk loads, so simulation modules stay out of the entry bundle. DISCOVERY and NEUROGUIDE register no new models: DISCOVERY resolves the ten already-registered models (it imports the registration modules for the laboratories whose models it lists so that a direct DISCOVERY visit still finds them) and NEUROGUIDE reads the registered metadata without executing any engine.
- **Measured production build** (Vite 8, non-sourcemap; sizes before gzip → gzip): `index` JS 391.14 kB → 123.59 kB (React, React DOM, React Router, Zustand, landing, navigation, shared app shell); `app` 22.90 kB → 9.22 kB; `registry` 35.97 kB → 9.92 kB (history codecs, model registry, `ExperimentWorkspace`, D3 scales — no simulation code); `parameters` 53.78 kB → 14.24 kB (shared parameter/validator modules); `research` 53.00 kB → 16.55 kB (reference registry, NEUROSCAPE anatomy data, neurotransmitter profiles, roadmap); `DiscoveryWorkspace` 141.18 kB → 37.12 kB; `NeuroguideWorkspace` 127.57 kB → 37.82 kB; `LaboratoryPage` 9.82 kB → 3.20 kB; `NeuropathWorkspace` 47.05 kB → 13.77 kB; `NeurochemWorkspace` 55.90 kB → 15.46 kB; `NeuroscapeWorkspace` 25.68 kB → 6.67 kB; `CognitionWorkspace` 42.21 kB → 12.43 kB; `NeurogenesisWorkspace` 63.89 kB → 18.21 kB; `WavesWorkspace` 59.46 kB → 17.40 kB; `NeurosynthWorkspace` 91.27 kB → 22.03 kB; `MemoraWorkspace` 107.30 kB → 29.74 kB; shared engine chunks `lif` 4.88 kB → 2.24 kB, `hopfield` 10.82 kB → 4.10 kB, `rate-coding` 15.03 kB → 5.64 kB, `waves` 9.78 kB → 4.03 kB, `ddm` 5.48 kB → 2.36 kB, `basal-ganglia` 3.98 kB → 1.94 kB, `neurochem` 3.97 kB → 1.89 kB; lazy `BrainViewer3D` 6.56 kB → 2.90 kB and `NeuronSpatialView` 4.24 kB → 1.88 kB; lazy Three.js vendor chunk `react-three-fiber.esm` 924.61 kB → 243.12 kB (loaded only when a 3D view opens); CSS 53.53 kB → 10.78 kB. There is no shared `LaboratoryPage` chunk containing workspaces.
- **No render loops during computation.** All model runs complete synchronously and pass one result object to React state. The only per-frame work is the optional 2.5 s LIF playback clip update (none under reduced motion).
- **Small, bounded computations.** STDP has at most 64 pairs; Hopfield has at most 144 neurons × 100 iterations; WAVES has at most 16 384 samples with at most 61 full spectrogram frames; artificial networks have at most 4×8 + 8 + 8×4 + 4 = 76 parameter values and 2000 epochs on 4 samples; spiking networks have at most 4000 steps; DDM runs at most 500 trials and 2 000 000 total steps; the basal ganglia circuit runs at most 20,000 Euler steps over 7 populations and 11 connections; NEUROCHEM runs at most 25,000 exact scalar steps. These sizes are why no Web Worker was introduced.
- **Immutable LIF state.** LIF steps copy one 256-sample chunk plus references, avoiding repeated O(n²) array copies.
- **Compact persistence.** History stores compact summaries (no sample arrays), validated on read, capped at 12 per model and 36 total.
- **Canvas discipline.** The landing neural field sizes by `ResizeObserver`, caps device pixel ratio at 2, pauses when off-screen and under reduced motion. The WAVES spectrogram draws only computed STFT amplitudes.
- **No chart library.** D3 `scaleLinear` is used for axis ticks; everything else is SVG or Canvas.

## 11. Testing strategy

At NEUROVERSE 1.0 final verification: **413 Vitest tests across 51 files**, all passing (**309 unit in 31 files** and **104 integration in 20 files**), plus **49 Playwright browser tests across 4 files** (`tests/e2e/smoke.spec.ts` 22, `tests/e2e/m5.spec.ts` 11, `tests/e2e/m6-m13.spec.ts` 7, `tests/e2e/axe.spec.ts` 9) in Chromium. `npm run verify` runs the TypeScript strict check, Vitest, and the Vite production build. The unit suite covers the ten engines, numerical identities and invariants, validation, summaries, registries, references, history codecs, DISCOVERY experiment/sweep/protocol/report logic, NEUROGUIDE metadata grounding, and the NEUROSCAPE anatomy and geometry contracts. Integration tests exercise the real lazy workspace chunks through the route table, including navigation, accessibility basics, mobile navigation, all ten workspaces, the M6–M13 expansion, and the report and sweep tools. End-to-end tests cover browser flows, keyboard and theme behaviour, lazy-chunk isolation, synthetic labels, horizontal overflow at 360, 390, 430, 768, and 1280 px, and automated WCAG 2.2 A/AA Axe scans (55 page states across light/dark, mobile, and representative interactive states; no suppressions). See the test files for the current per-file inventory; this section no longer duplicates counts that drift between releases.

Vitest runs in jsdom with browser stubs in `tests/support/browserMocks.ts` (canvas disabled, rAF stubbed); `tests/setup.ts` resets stores and `localStorage` between tests and raises Testing Library's `asyncUtilTimeout` to 5 s for cold dynamic imports. App integration tests do not call `registerBuiltInModels()`; they exercise lazy self-registration through the real workspace chunks.

## 12. Deliberate omissions and known limits

- **M5 is delivered.** All ten laboratories are open. DISCOVERY is an experiment workflow over the ten registered models, not a new scientific model; NEUROGUIDE is a curated deterministic explanation layer with no AI service or network call. Neither adds scientific claims beyond the existing model metadata and verified references.
- **DISCOVERY limits.** Experiments are stored only in this browser (`neuroverse.experiments`, up to 24, never auto-evicted). Comparison is limited to the same model ID and version; cross-model or cross-version comparison is refused. Imported records are never executed automatically; unavailable model versions are preserved as archived records and cannot be recomputed. Reports are A–G learning artifacts, not peer-reviewed papers; PDF output uses the browser print dialog, with no bundled PDF library. Bit-identical output is not promised across platforms, browsers, or engine versions.
- **NEUROGUIDE limits.** All explanations are curated static data plus metadata/registry imports, deterministic and local. There is no chatbot, generative AI, network request, or runtime answer synthesis; it does not replace primary literature and makes no medical claims.
- **NEUROPATH** has no clinical validity. **NEUROPATH** is a reduced seven-population rate circuit with one effective dopamine parameter, no spiking, oscillations, or plasticity, explicit Euler, and illustrative constants; it is not a model of Parkinson's disease and must not be used for diagnosis, prognosis, or treatment. **NEUROSCAPE** is a simplified schematic with 10 regions (nine bilateral and one midline brainstem, with a procedural folded cortical shell and coarse deep-structure volumes) and 18 curated typed connections (14 anatomical, 3 simplified educational pathways, 1 functional association), not an atlas, scan, connectome, or surgical reference; it keeps no history and falls back to a complete non-3D navigator when WebGL is unavailable. **NEUROCHEM** is a single-pulse, first-order-clearance, single-site equilibrium-occupancy model in arbitrary units with no binding kinetics, transporters, enzymes, or receptor signalling; its neurotransmitter profiles and receptor guide are teaching summaries, not parameter sets or medical advice.
- **M6–M13 scope limits.** Parameter Lab sweeps one allowed parameter at a time (at most 25 points) without a worker; Signal Lab's event-related mode shows simulated averages, not recorded EEG; Network Playground teaches with a single hidden layer and fixed toy datasets; NeuroChallenges progress is local to the browser and its thresholds are pedagogical, not validated psychometrics; Experiment Designer, Comparison Studio, and Report Studio only use stored results and never execute models; NEUROATLAS still covers 10 regions and 18 connections. NEUROSCAPE renders a simplified schematic that is not to scale and does not replace anatomical imaging.
- **No Web Worker harness.** All current runs are small and synchronous; the pure engine remains worker-ready.
- **No export/import of run history and no cloud sync.** Per-lab history is local to the browser profile: at most 12 entries per model and 36 total; `comparedIds` is in-memory only. DISCOVERY export/import and Markdown download apply to the separate saved-experiment library only. No accounts, backend, database, or external AI service exist.
- **Local persistence failure handling.** Stores catch blocked or over-quota `localStorage` reads and writes and keep working in memory, but the UI does not yet show a save-failure warning, so a record saved while storage is full may not survive reload. Corrupt, malformed, or wrong-model-version records are dropped during sanitization (stored history from a different model version is not migrated); exported JSON files remain the portable backup for experiments and sweeps.
- **LIF** remains a deterministic point neuron with piecewise-constant current protocols only. Excitatory–inhibitory circuits remain an unimplemented future direction.
- **STDP** is a single phenomenological pair rule with all-to-all pairing and per-pair clipping only. Triplet rules, nearest-neighbour pairing, and weight dependence beyond hard bounds are not modelled.
- **Hopfield** is limited to even grids 4–12 (workspace selector 6, 8, 10, 12), up to 6 stored patterns, one-shot Hebbian weights, and no plasticity during retrieval. Capacity and interference sweeps remain an unimplemented future direction. Convergence is not treated as recall.
- **WAVES** generates stationary sums of at most four sinusoids plus optional white Gaussian noise. It is not clinical EEG, not volume-conducted EEG, and not a cortical-column model. The Jansen–Rit model remains an unimplemented future direction; sampling and windowing comparisons are available through Parameter Lab and Signal Lab.
- **NEUROSYNTH artificial network** has one hidden layer, sigmoid or tanh only, full-batch descent, and four fixed noise-free samples; it is a teaching example, not a model of the brain and not a benchmark. **Spiking network** is fixed at 3 inputs → 2 LIF outputs with current-based exponential synapses, fixed τ_s = 10 ms, no plasticity, and current held constant per step. **Rate vs timing** uses two constructed trains over 400 ms with one fixed reference sweep; it does not simulate noisy or correlated activity. Learning in spiking networks and coding-efficiency sweeps remain unimplemented future directions.
- **COGNITION DDM** uses Euler–Maruyama with no within-step interpolation, constant parameters within a trial, independent trials, seeded Box–Muller draws not guaranteed bit-for-bit across platforms, and timeouts excluded from time statistics. Competing accumulators and attention/gain modulation remain unimplemented future directions.
- The privacy and terms pages are honest drafts, not legal documents.
- Reference plates (neuron schematic, membrane circuit, 3D view) remain labeled static/illustrative, not computed results.
