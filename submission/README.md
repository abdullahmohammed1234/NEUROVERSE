# NEUROVERSE

### The Science of Intelligence, Explored.

**An interactive computational neuroscience laboratory that runs entirely in the browser.**

| | |
|---|---|
| **Hackathon** | NeuroQuest — Exploring the Science of the Mind |
| **Project** | NEUROVERSE — The Science of Intelligence, Explored. |
| **Category** | Education technology · interactive computational neuroscience (web application) |
| **Status** | NEUROVERSE 1.0.0 — all ten laboratories complete and open |
| **Platform** | Browser-only static web app · React 19 · TypeScript · Vite · no backend, accounts or external AI |

---

## 1. Executive introduction

NEUROVERSE is an integrated computational neuroscience laboratory, not a collection of unrelated demonstrations. Ten laboratories share one scientific engine, one design language, one history policy and one reproducibility model. A learner can run a leaky integrate-and-fire neuron, inspect synaptic plasticity, retrieve a Hopfield pattern, train an artificial network, simulate a decision, trace a basal ganglia circuit, explore brain anatomy, analyse synthetic neural signals, study neurotransmitter clearance, design and record experiments, package them for another person, and read curated explanations with verified references — all in one browser workspace.

The platform is built on a simple principle: **a model is only as useful as its stated limits**. Every run shows its equations, assumptions, actual computed output and caveats together. No curve appears before a run. No value is interpolated, invented or hidden. Synthetic data are labelled as synthetic. Simplified models say what they are not.

**Start here:** [Project overview](PROJECT_OVERVIEW.md) · [Features](FEATURES.md) · [Scientific methodology](SCIENTIFIC_METHODOLOGY.md) · [Architecture](ARCHITECTURE.md) · [Limitations](LIMITATIONS.md) · [Screenshot guide](SCREENSHOT_GUIDE.md)

---

## 2. Problem and motivation

Neuroscience learners usually meet models in fragments. An equation appears in a lecture, a diagram appears in a textbook, a claim about memory or decision-making appears in an article, and a dataset appears in a separate exercise. These fragments are rarely connected in a way that lets a learner change an assumption, inspect the resulting output, compare configurations, and read the model's limits next to the result.

This gap matters for the science of the mind:

- **The gap between description and mechanism.** Statements about neurons, memory, attention and artificial intelligence are often discussed without a clear line between established findings, simplified analogies and speculation. Running a simplified model with visible assumptions makes that line concrete.
- **The gap between output and trust.** A plot can look convincing whether or not it came from a real computation. NEUROVERSE computes every displayed value from the shown configuration, records seeds and engine versions, marks stale results as outdated, and refuses to draw placeholder curves.
- **The gap between data and privacy.** Many teaching tools need accounts, servers or external datasets. NEUROVERSE runs entirely in the browser with local storage, no telemetry and synthetic data clearly labelled.
- **The gap between a result and a reproducible record.** A student who finds an interesting parameter setting should be able to save it, explain it, export it, re-import it and check that it reproduces. NEUROVERSE treats that workflow as part of the laboratory, not as an afterthought.

---

## 3. Project objectives

1. **Build one coherent laboratory across scales** — from a single neuron and a synapse, through circuits, signals and chemistry, to decisions and anatomy.
2. **Make every result real and inspectable** — pure TypeScript engine models, visible validation, explicit seeds and computation provenance.
3. **Teach honesty about models** — equations, assumptions and limitations inside every workspace, report and research package.
4. **Make reproducibility concrete** — versioned records, configuration hashes, origin labels, explicit recomputation, strict data-only import and portable research packages.
5. **Connect explanation to implementation** — NEUROGUIDE is generated from the real model metadata, parameter schemas, anatomy registry and a checked reference registry; no AI service is used.
6. **Be usable by everyone** — light and dark themes, keyboard operation, focus-managed dialogs, reduced motion, automated WCAG 2.2 A/AA scans without exclusions, and layouts verified from 360 px to 1440 px.
7. **Stay self-contained** — a static web build with no backend, no database, no cloud dependency and no runtime API keys.

---

## 4. The ten laboratories

| # | Laboratory | Domain | What a visitor can do |
|---|---|---|---|
| 01 | **NEUROGENESIS** | Cellular & Circuit Neuroscience | Run a leaky integrate-and-fire neuron with step or pulse current; inspect the computed membrane trace, spikes and injected current; edit parameters, compare runs and reopen history. |
| 02 | **MEMORA** | Learning & Memory | Explore the live STDP pair rule and an all-to-all protocol with 9 pairs; retrieve a corrupted Hopfield pattern with seeded cue flips; read memory research notes. |
| 03 | **NEUROSYNTH** | Biological & Artificial Networks | Train an artificial feedforward network and inspect its loss curve and decision regions; use the Network Playground to step forward passes and epochs; run a current-based spiking network; compare rate and timing codes. |
| 04 | **COGNITION** | Cognitive Neuroscience | Run a single drift-diffusion trial or 100 seeded trials; inspect evidence trajectories, choice counts, completed-only time statistics, timeouts and trial-level data. |
| 05 | **NEUROPATH** | Computational Neurology · Educational | Simulate a 7-population basal ganglia rate circuit with presets and effective connectivity; open the Circuit Builder to edit, validate, run, save and package general rate networks. |
| 06 | **NEUROSCAPE** | Neuroanatomy & Connectomics | Explore 10 brain regions, 18 typed connections and 5 guided paths in a 3D schematic or a complete non-WebGL navigator; inspect structure classes, display-coordinate caveats and the atlas consistency audit. |
| 07 | **WAVES** | Neural Signals & Electrophysiology | Generate synthetic neural-like signals; inspect FFT amplitude and PSD spectra, peaks, bands, filtering and a spectrogram; use the Signal Lab for 2–4 channel analysis and cross-correlation. |
| 08 | **NEUROCHEM** | Molecular & Synaptic Neuroscience | Simulate release, clearance and receptor occupancy with exact exponential steps; inspect release/concentration/occupancy panels and browse neurotransmitter profiles and receptor modes. |
| 09 | **DISCOVERY** | Research Methods & Reproducibility | Configure any registered model in Experiment Studio, save and compare experiments, run Parameter Lab sweeps and grids, design protocols, create and import research packages, and generate A–K reports. |
| 10 | **NEUROGUIDE** | Scientific Explanation & Reference | Read deterministic guides for all ten models and laboratories, NEUROSCAPE atlas notes and 36 verified references; jump from any workspace to its guide. |

All ten laboratories are **open**. NEUROSCAPE is an anatomy explorer and is not a simulation model. NEUROCHALLENGES (accessible from DISCOVERY and `/challenges`) adds eight objective-validated challenges over the same engines.

---

## 5. Major platform capabilities

- **Ten laboratories, ten registered models.** LIF, pair-based STDP, Hopfield associative memory, artificial feedforward network, current-based spiking network, rate-versus-timing comparison, drift diffusion, reduced basal ganglia rate circuit, release–clearance–occupancy and synthetic signal spectral analysis. All model versions are 1.0.0.
- **Experiment execution.** DISCOVERY runs the existing engines through typed adapters with real schema validation and keeps Run → Save as two explicit steps.
- **Seeded reproducibility.** Explicit `mulberry32` seeds, deterministic modes that consume no randomness, stored provenance, recomputation on reopen, and outdated-result marking on any configuration change.
- **Population of separate local libraries.** Run history (12 per model, 36 total), saved experiments (24), sweeps (24), protocols (24), circuits (24), research packages (16) and challenge progress. Libraries never write into one another.
- **Parameter sweeps and sensitivity.** One-dimensional sweeps over an approved allowlist for all ten models; 1–5 seeded replicates with mean, sample SD, median, min/max and a descriptive 95 % t-interval; uncertainty bands; finite-difference sensitivity and ranked metrics.
- **Two-parameter grids.** 2–8 points per axis, up to 25 cells; per-metric heatmaps with explicit failed-cell hatching, marginal means, main-effect ranges, additive residuals for complete grids and a cell table.
- **Multichannel Signal Lab.** Two to four synthetic channels with names and metadata, weighted mixing, windowed spectra, band summaries, spectrogram comparison, zero-phase filtering, seeded noise experiments, synthetic event-related averaging, pairwise normalized cross-correlation at integer lags, JSON/CSV transfer and research packages.
- **Interactive Circuit Builder.** Constrained circuit editor with a selectable SVG graph, per-node and per-edge inspector, validated edits, undo/redo, presets, deterministic runs, results table, circuit library, JSON transfer and packages.
- **Research packages.** Portable `neuroverse.research-package` schema-1 bundles for experiments, Signal Lab configurations and circuits, with a 16-hex FNV-1a configuration hash, four origin labels (Original, Imported, Recomputed, Archived), strict data-only import validation, explicit recompute with match/mismatch reporting, and an optional Markdown report.
- **Import/export workflows.** Versioned JSON for experiments, packages, sweeps, grids, protocols, circuits and reports; CSV for analysed Signal Lab samples; Markdown report download/copy; print-friendly reports via the browser print dialog.
- **Experiment comparison.** Compatible same-model experiments and sweeps only, with explicit refusal for incompatible pairs, derived numeric deltas and provenance warnings. No cross-model metric is invented.
- **Scientific interpretation.** Grounded interpretation text tied to model definitions and actual outputs; explicit observation-versus-interpretation wording in reports.
- **NEUROSCAPE anatomy explorer.** Lazy WebGL 3D schematic with a DOM hover label, region and connection navigation, keyboard tours, structure classes, display-coordinate caveats, consistency audit and a full non-WebGL fallback.
- **NEUROGUIDE.** Deterministic local companion with model guides, laboratory guides, atlas notes, deep links and 36 verified references; no AI service or network call.
- **NeuroChallenges.** Eight challenges validated against real engine output, with local progress, explanations after attempts and verified references.
- **Accessibility and responsive design.** Designed light and dark themes, keyboard operation, focus-managed confirmation dialogs, reduced-motion support, automated axe-core WCAG 2.2 A/AA scans without excludes or suppressions, and verified layouts from 360 px to 1440 px.

The full list is in [FEATURES.md](FEATURES.md).

---

## 6. Scientific methodology overview

NEUROVERSE implements established modelling ideas in deliberately simplified forms. The detailed equations, numerical methods and assumptions are in [SCIENTIFIC_METHODOLOGY.md](SCIENTIFIC_METHODOLOGY.md); the boundaries are in [LIMITATIONS.md](LIMITATIONS.md).

| Model | Core method | Established idea | Simplified in NEUROVERSE |
|---|---|---|---|
| `neurogenesis-lif` | τ_m dV/dt = −(V − V_rest) + RI; exact subthreshold update; interpolated threshold crossing; half-open refractory clamp | Integrate-and-fire neurons (Abbott 1999; Gerstner et al. 2014) | No ion channels, action-potential waveform or synapses |
| `memora-stdp` | Pair rule Δw = ±A exp(∓Δt/τ); all-to-all pairing; clip after each pair | Timing-dependent plasticity (Markram et al. 1997; Bi & Poo 1998; Caporale & Dan 2008) | Single additive pair rule, hard bounds, one synapse |
| `memora-hopfield` | Hebbian weights w_ij = (1/N)Σ x_i x_j; asynchronous sign update; energy E; seeded cue flips | Hopfield (1982) associative memory | Binary units, small N, at most 6 patterns, no plasticity |
| `neurosynth-artificial-network` | Fully connected 1-hidden-layer network; MSE loss; backpropagation; full-batch gradient descent; Xavier init | Feedforward networks and backpropagation (Rumelhart et al. 1986) | One hidden layer, fixed teaching sets, not a brain model |
| `neurosynth-spiking-network` | Exponential current synapses drive LIF outputs through the shared LIF engine | Current-based spiking networks (Maass 1997; Destexhe et al. 1994) | Fixed 3→2 wiring, fixed weights, no plasticity |
| `neurosynth-rate-vs-timing` | Half-open window rate r = N/(T/1000) versus spike-time sets on two constructed trains | Rate and temporal coding are complementary | Two fixed trains, one reference sweep |
| `cognition-ddm` | dx = v dt + σ dW; Euler–Maruyama; seeded Box–Muller draws; symmetric bounds; explicit timeouts | Diffusion decision models (Ratcliff 1978; Ratcliff & McKoon 2008) | One accumulator, constant within-trial parameters |
| `neuropath-basal-ganglia` | τ_i dr_i/dt = −r_i + max(0, Σ w_ij r_j + I_i); 7 populations; 11 sign-fixed connections; dopamine gain | Direct/indirect pathway balance (Albin et al. 1989; DeLong 1990; Gerfen & Surmeier 2011) | Lumped rate circuit; not a Parkinson's model |
| `waves-synthetic-spectrum` | Sinusoids + seeded noise; periodic window; radix-2 FFT; single-sided amplitude and PSD; peaks, bands, STFT, zero-phase mask | Fourier analysis and windowing (Cooley & Tukey 1965; Harris 1978) | Stationary synthetic mixture; not clinical EEG |
| `neurochem-release-occupancy` | dC/dt = R(t) − k_c C; θ = C/(K_d + C); exact exponential steps split at pulse edges | Release, clearance and receptor occupancy (Kandel et al. 2021) | One compartment, one pulse, equilibrium occupancy, arbitrary units |

**Sensitivity and statistics.** Parameter Lab reports adjacent-point finite-difference sensitivity and a normalized ranking, plus descriptive multi-seed summaries (mean, sample SD, median, min/max, 95 % t-interval with 1–30 degrees of freedom). These describe sampled simulated runs only; they are not causal or biological inference.

**Reproducibility.** Randomness comes only from `mulberry32` with explicit seeds. Deterministic modes draw nothing. Seeded runs repeat with the same configuration on the same runtime; bit-identical output across browsers or platforms is not claimed.

---

## 7. Technical architecture

![NEUROVERSE architecture diagram](assets/architecture-diagram.png)

NEUROVERSE separates four layers with strict dependency rules:

- **Application and UI** (`src/app`, `src/components`, `src/laboratories`, `src/stores`): React 19, TypeScript 7, React Router 7 lazy routes, Tailwind CSS 4, Zustand 5. Every page except the landing page is lazy; each laboratory workspace, its engine code and its visualisations load in separate chunks.
- **Scientific engine** (`src/engine`): pure TypeScript with no React and no DOM. Ten registered models share a model registry, validation conventions, explicit seeded PRNG and reproducibility record types. The spiking network reuses the LIF engine; the Circuit Builder's baseline reproduces the basal ganglia model.
- **Research and curated content** (`src/experiments`, `src/research`, `src/neuroguide`, stores): typed experiment adapters over the engines, comparison, reports, research packages, parameter sweeps and grids, 36 verified references, NEUROGUIDE guides and the NEUROSCAPE atlas.
- **Visualization** (`src/components/visualization`, `src/components/scientific`): hand-built SVG plots, 2D canvas, schematics and lazy 3D viewers (Three.js + React Three Fiber only on demand). Visualizations draw computed data only; they never calculate scientific results.

State is browser-local and separated by store with schema versions and caps. All writes go through a storage-status layer that detects blocked, unavailable or over-quota storage, keeps pending writes in memory, retries and announces recovery. The production build contains no backend, database, telemetry, API keys or external AI service.

Full details, directory map and testing architecture: [ARCHITECTURE.md](ARCHITECTURE.md). Repository-level notes: [`../README.md`](../README.md) and [`../docs/architecture/overview.md`](../docs/architecture/overview.md).

---

## 8. Reproducibility and experiment management

1. **Run.** Every model run validates its configuration, calls the pure engine and records model ID/version, parameters, settings, seed, randomness policy, app version (1.0.0), engine spec version (0.2.0) and status. Invalid configurations block Run with specific messages. Changing a parameter marks the previous result **outdated**.
2. **Save.** Saving is explicit. Run history stores up to 12 records per model and 36 in total. DISCOVERY's experiment library is separate (24 records) and keeps full configuration, stored outputs, compact chart series, summary, limitations and references.
3. **Compare.** Two experiments can be compared only when both are completed and share the same model ID and version. The comparison shows actual metrics, B − A deltas, differing configuration rows and differences between stored compact series. Incompatible pairs are refused with an explanation.
4. **Recompute.** Reopening a history entry recomputes it and compares the stored summary. Imported experiments and packages are labelled **Imported** / stored data; only an explicit **Recompute** runs the current engine and reports whether fresh outputs match the stored outputs.
5. **Package.** A research package bundles identity, research question and hypothesis, configuration, seed/randomness policy, a 16-hex FNV-1a configuration hash over canonical JSON, stored outputs and compact series (≤ 240 points per series), provenance, methods, limitations, references and an optional Markdown report. Packages exist for experiments, Signal Lab configurations and circuit configurations. Limits: 1,500,000 characters per package and 16 packages in the local library.
6. **Origin and import safety.** Origin is always shown as **Original stored results**, **Imported stored results**, **Recomputed results** or **Archived / unsupported stored results**. Import parses JSON as data only, validates with the real domain validators, verifies the configuration hash, rejects malformed, tampered, oversized or duplicate packages, and never executes a model automatically. Unsupported engine or model versions are kept for inspection only. Importing a package that claims a prior recomputation clears that claim, adds a provenance note and regenerates the carried report from the normalised imported provenance.
7. **Report.** Saved experiments produce an A–G report from stored values only: identity, model information, methods, results, grounded interpretation, limitations and references. Research Report Studio can append H research protocol, I comparison and derived statistics, J related sweeps and K analyst notes. Reports can be copied/downloaded as Markdown, exported as JSON and printed to PDF through the browser print dialog with application chrome hidden. Reports state that they are computational learning artifacts, not peer-reviewed research papers.
8. **Portability scope.** Everything is stored in the browser. Exporting JSON is the way to move or back up records. There is no cloud sync, account or server-side verification. The configuration hash is an integrity checksum, not a cryptographic signature.

---

## 9. Technology stack

| Layer | Technologies |
|---|---|
| UI | React 19.3, React DOM 19.3, TypeScript 7.1 (strict), Tailwind CSS 4.3, React Router 7.18, Zustand 5.1 |
| Visualization | Hand-built SVG plots, 2D canvas, d3-scale 4 for axes, Three.js 0.188 + React Three Fiber 9.8 (lazy chunks only) |
| Typography | Self-hosted Fontsource: Instrument Serif, DM Sans, IBM Plex Mono |
| Build | Vite 8.4, `@vitejs/plugin-react`, `@tailwindcss/vite` |
| Science | In-project pure TypeScript engines: LIF, STDP, Hopfield, feedforward network and backpropagation, spiking network, rate/timing, DDM, basal ganglia and circuit rate engine, WAVES FFT/STFT/filter, Signal Lab, NEUROCHEM, canonical hash |
| Testing | Vitest 5.1, Testing Library, jsdom 29; Playwright 1.66 with Chromium; axe-core via `@axe-core/playwright` 4.14 (development only) |
| Runtime services | None. No backend, database, accounts, cloud sync, analytics, telemetry, API keys or external AI. |

All runtime dependencies are open-source libraries; the scientific models and numerical routines are implemented in this repository.

---

## 10. Accessibility and responsive design

- **Automated WCAG 2.2 A/AA coverage.** axe-core scans use the `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22a` and `wcag22aa` tag set with **no excludes and no rule suppressions**. The final audit runs **145 scans** across public pages, all ten laboratories, mobile layouts, the navigation drawer, keyboard-focused states, validation errors, dialogs, report views, storage-write warnings and Phase 2 states in light and dark themes. **Zero violations** were found in the final run.
- **Dialogs and focus.** Confirmation dialogs use `role="alertdialog"`, move focus to Cancel on open, trap Tab, close on Escape and restore focus to the opener. This was browser-tested for Research Packages, Parameter Lab sweeps, Circuit Builder library records, Experiment Designer protocols and the mobile navigation drawer.
- **Keyboard and semantics.** Skip link to main content, keyboard-operable tabs and switchers, labelled native inputs with `aria-invalid` and error associations, live status regions, `role="img"` primary figures with descriptive labels, and labelled `tabindex="0"` scroll regions for wide charts and tables.
- **Themes and motion.** Separately designed light and dark palettes with verified contrast; `prefers-reduced-motion` disables smooth scrolling and animations.
- **Responsive layouts.** Verified from 360 px to 1440 px. The final 360 px audit inspected Research Packages (empty, populated library, inspector), Parameter Lab (multi-seed 1D sweep, 2D grid), Signal Lab (two- and four-channel results), Circuit Builder (baseline, selected node, simulation results) and NEUROSCAPE (3D viewer, guided navigation, WebGL fallback) in light and dark themes: **0 px horizontal page overflow**, no console errors, no clipped or overlapping content. Wide data tables scroll inside labelled, focusable regions; long native select labels can truncate visually while keeping their full value.
- **What automated scans do not cover.** Screen-reader operation, browser zoom, forced-colours mode, switch access, real touch devices and non-Chromium browsers were not manually verified. See [LIMITATIONS.md](LIMITATIONS.md).

---

## 11. Scientific limitations

NEUROVERSE is a teaching and research-exploration platform, not a clinical or research-grade simulator. The main limits are:

- **Simplified models.** LIF, STDP, Hopfield, artificial and spiking networks, rate-versus-timing, DDM, the basal ganglia circuit and NEUROCHEM each implement a narrow, documented teaching model. They must not be used for diagnosis, treatment or original scientific claims.
- **Synthetic data are not recordings.** WAVES and Signal Lab signals are sums of sinusoids plus seeded noise, labelled "Synthetic signal · Educational model · Not clinical EEG". DDM trials are simulated, not participant data.
- **Simplified neurotransmitter dynamics.** NEUROCHEM uses one release pulse, first-order clearance and equilibrium occupancy in arbitrary units; it is not a pharmacokinetic, dose or drug model and is not medical advice.
- **Reduced basal ganglia representation.** NEUROPATH is a lumped rate circuit with 7 populations and 11 connections, not a model of Parkinson's disease and not a clinical or predictive tool.
- **Schematic anatomy.** NEUROSCAPE is a simplified schematic with 10 lumped regions and 18 curated connections. Display coordinates are schematic units, not millimetres and not MNI/Talairach space. The audit checks internal consistency only, and functional associations are labelled as not anatomical.
- **Main-thread synchronous computation.** No Web Workers are used; sweeps, grids and long runs can pause the interface. Caps (25 points, 5 replicates, 25 grid cells, 20,000 circuit steps, DDM step limits) keep runs bounded.
- **Browser-local persistence; no cloud sync.** All data live in one browser profile on one device. Storage may be cleared, blocked or full; a warning banner explains the in-memory fallback and export options. There are no accounts or server backups.
- **No clinical diagnosis or treatment capability.** NEUROVERSE is not a medical device, accepts no patient data and gives no clinical advice.
- **No claim of peer-reviewed validation.** NEUROVERSE has not been peer-reviewed or clinically validated. Tests check numerical behaviour and consistency; the 36 verified references ground concepts, not this implementation.
- **WebGL and browser compatibility.** The 3D viewer is optional and has a full non-WebGL fallback. Automated browser tests run in Chromium only; Firefox, Safari/WebKit and real mobile devices were not verified. Seeded runs are repeatable on the same runtime, not guaranteed bit-identical across platforms.

The full list is in [LIMITATIONS.md](LIMITATIONS.md).

---

## 12. How to run the application locally

Requirements: **Node.js 20 or newer** and npm.

```bash
npm install
npm run dev            # development server at http://localhost:5173
npm run build          # typecheck + production build in dist/
npm run preview        # serve the production build at http://localhost:4173
```

Other useful commands:

```bash
npm run typecheck            # TypeScript strict check
npm test                     # Vitest unit and integration tests
npm run verify               # typecheck + Vitest + production build
npx playwright install chromium
npm run test:e2e             # Playwright against the dev server
npm run test:e2e:preview     # Playwright against the production preview (run build first)
```

**Verified in the final audit**

| Check | Result |
|---|---|
| `npm run verify` | Exit 0 — TypeScript strict check; **480 Vitest tests across 65 files** (367 unit in 41 files, 113 integration in 24 files) passed; production build succeeded (269 modules, Vite 8.4.6, built in ~0.8 s). |
| `npx playwright test --reporter=line` (development) | Exit 0 — **81 Chromium tests passed**, 0 failed, 0 skipped, 0 flaky. |
| `npx playwright test --config playwright.preview.config.ts --reporter=line` (production preview) | Exit 0 — **81 Chromium tests passed**, 0 failed, 0 skipped, 0 flaky. |
| Accessibility scans | **145 axe scans** (102 + 37 + 6), **0 violations**, no excludes or rule suppressions. |
| `git diff --check` | Exit 0 (only benign Git LF→CRLF notices from local Git settings). |

The browser suites cover desktop, mobile (390 × 844), responsive widths 360, 390, 430, 768 and 1280 px, keyboard and theme behaviour, lazy-chunk and Three.js isolation, synthetic labels, research packages, parameter grids and multi-seed statistics, Signal Lab metadata/cross-correlation/packages, Circuit Builder, NEUROSCAPE 3D and fallback, real WebGL hover/click/drag checks, and the axe suites in `tests/e2e/axe.spec.ts`, `tests/e2e/axe-phase2.spec.ts` and `tests/e2e/axe-dark.spec.ts`. The suites that record console and page errors (smoke, M5, M6–M13, Phase 2 and NEUROSCAPE hover) completed with none reported, and the screenshot and 360 px capture runs recorded no console errors.

---

## 13. Screenshot gallery

All images are genuine captures of the production preview build at **1440 × 1000** in the light theme, taken with Playwright (Chromium) using real controls and real model runs. Every image was opened and inspected. See [SCREENSHOT_GUIDE.md](SCREENSHOT_GUIDE.md) for a description of each state and how it was produced.

### 01 · Landing page
![NEUROVERSE landing page with headline, calls to action and neural-field centrepiece](screenshots/01-landing-page.png)

### 02 · NEUROGENESIS — leaky integrate-and-fire neuron
![NEUROGENESIS workspace after running the LIF neuron, showing the simulated membrane potential and parameters](screenshots/02-neurogenesis.png)

### 03 · MEMORA — spike-timing-dependent plasticity
![MEMORA STDP studio with the pair-rule learning window and recorded protocol status](screenshots/03-memora-stdp.png)

### 04 · MEMORA — Hopfield associative memory
![MEMORA Hopfield workspace showing target, corrupted cue and retrieved pattern grids](screenshots/04-memora-hopfield.png)

### 05 · NEUROSYNTH — artificial and biological networks
![NEUROSYNTH artificial feedforward network workspace with the computed training loss curve](screenshots/05-neurosynth.png)

### 06 · COGNITION — drift diffusion decision model
![COGNITION workspace showing the evidence-trajectory figure and diffusion parameters](screenshots/06-cognition.png)

### 07 · NEUROPATH — basal ganglia circuit activity
![NEUROPATH workspace showing population activity over time for the seven-population circuit](screenshots/07-neuropath.png)

### 08 · NEUROSCAPE — 3D brain anatomy explorer
![NEUROSCAPE 3D schematic brain with the hippocampus selected, region navigator and guided paths](screenshots/08-neuroscape.png)

### 09 · WAVES — synthetic neural signals and spectral analysis
![WAVES workspace showing the synthetic signal time series and amplitude spectrum with detected peaks](screenshots/09-waves.png)

### 10 · NEUROCHEM — neurotransmitter dynamics
![NEUROCHEM workspace showing release, concentration and receptor-occupancy panels over time](screenshots/10-neurochem.png)

### 11 · DISCOVERY — experiment configuration and execution
![DISCOVERY Experiment Studio results with computed spike count, firing rate and figures](screenshots/11-discovery.png)

### 12 · PARAMETER LAB — sweeps and sensitivity
![Parameter Lab results for a seeded Hopfield sweep with uncertainty bands and sensitivity charts](screenshots/12-parameter-lab.png)

### 13 · SIGNAL LAB — multichannel signal analysis
![Signal Lab results showing analysis summary, plot controls and the multichannel waveform figure](screenshots/13-signal-lab.png)

### 14 · CIRCUIT BUILDER — interactive circuit construction
![Circuit Builder showing the editable basal ganglia circuit graph and the selected Cortex population inspector](screenshots/14-circuit-builder.png)

### 15 · RESEARCH PACKAGES — reproducible research management
![Research Packages inspector showing provenance, configuration hash, stored summary and package actions](screenshots/15-research-packages.png)

### 16 · NEUROGUIDE — scientific explanations and documentation
![NEUROGUIDE Scientific Companion with the Hopfield model guide, equations and assumptions](screenshots/16-neuroguide.png)

---

## 14. Submission package contents

| File | Purpose |
|---|---|
| [`README.md`](README.md) | This primary document: introduction, problem, objectives, laboratories, capabilities, verification, gallery and run instructions. |
| [`PROJECT_OVERVIEW.md`](PROJECT_OVERVIEW.md) | What NEUROVERSE is, why interactive computational neuroscience matters, audience, use cases, how the ten laboratories connect and the link between biological and artificial intelligence. |
| [`SCIENTIFIC_METHODOLOGY.md`](SCIENTIFIC_METHODOLOGY.md) | Equations, numerical methods, assumptions and established-versus-simplified distinctions for all models, sweeps, statistics and reproducibility. |
| [`FEATURES.md`](FEATURES.md) | Complete inventory of laboratory and platform features. |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Layers, dependency rules, directory map, state and storage, model registry, experiment layer, packages, visualization, stack and testing architecture. |
| [`LIMITATIONS.md`](LIMITATIONS.md) | Explicit account of the model, data, runtime, clinical, validation and browser limits. |
| [`SCREENSHOT_GUIDE.md`](SCREENSHOT_GUIDE.md) | Index and description of every screenshot and the architecture diagram. |
| [`screenshots/`](screenshots/) | 16 genuine 1440 × 1000 PNG screenshots of the production build. |
| [`assets/architecture-diagram.png`](assets/architecture-diagram.png) | Rendered architecture overview accurate to the codebase. |

---

## 15. Conclusion and potential educational impact

NEUROVERSE shows that a browser-only application can be a serious scientific learning environment: ten laboratories built on real numerical engines, a strict separation between computation, visualisation and interface logic, reproducibility records that travel with the result, and explanations grounded in the models themselves.

Its potential educational impact comes from three properties:

1. **It makes assumptions visible.** A learner cannot see a Hopfield pattern, a decision trajectory or a basal ganglia time course without also seeing the conditions under which it was produced and what the model leaves out.
2. **It rewards good scientific habits.** Seeded runs, explicit recomputation, archived-version handling, refused comparisons and import validation model the behaviour of careful research practice in miniature.
3. **It is open to every learner.** No installation, account, payment or data upload is required. Synthetic data are labelled, the interface works with a keyboard, themes respect different viewing preferences, and the whole experience runs on a modest browser.

NEUROVERSE does not replace laboratory work, primary literature or supervised research. It gives learners a trustworthy place to start asking better questions — and a clear view of what the answers do and do not mean.

---

© 2026 NEUROVERSE. An independent student project for education and research. Not a medical device.
