# NEUROVERSE — Features

NEUROVERSE 1.0.0 includes ten laboratories and a set of cross-cutting research, reproducibility, accessibility and presentation capabilities. Every feature below is implemented and reachable in the production build. Scientific framing and limits are in [SCIENTIFIC_METHODOLOGY.md](SCIENTIFIC_METHODOLOGY.md) and [LIMITATIONS.md](LIMITATIONS.md).

## 1. Ten laboratories

### 01 · NEUROGENESIS — Cellular & Circuit Neuroscience

- Leaky integrate-and-fire neuron with editable resting potential, threshold, reset, membrane resistance, time constant, refractory period, current protocol (step or pulse), current amplitude, onset and duration.
- Exact subthreshold integration with interpolated threshold crossings, reset and a half-open refractory clamp.
- Computed membrane-potential trace with threshold markers, injected-current figure and spike-time figure; no plot before a run.
- Inline validation with specific messages; parameter edits mark the previous result **outdated** instead of hiding it.
- Run record (model version, parameters, engine version, deterministic policy), live history (12 per model, 36 total) with reopen/recompute and side-by-side comparison of two runs.
- Reference plates: membrane circuit, neuron schematic and a lazy-loaded 3D spatial view with a non-WebGL text fallback.
- Scientific notes with equations, assumptions, limitations and verified references; contextual Guide link to NEUROGUIDE.

### 02 · MEMORA — Learning & Memory

- **STDP studio:** live single-pair rule, learning-window figure, editable A+/A−, τ+/τ−, initial weight, bounds, pre/post spike times; all-to-all protocol with 9 pairs at defaults; pair table (desktop table and compact mobile list), metrics, protocol trace, history with reopen and compare.
- **Hopfield associative memory:** editable bipolar pattern editor with presets, store/remove patterns (up to 6), seeded cue corruption with adjustable flip probability and seed, asynchronous retrieval, target/corrupted/retrieved grids, energy trace, exact-recall verdict, metrics and history.
- **Memory research notes** explaining what STDP and Hopfield models do and do not say about human memory.

### 03 · NEUROSYNTH — Biological & Artificial Networks

- **Artificial feedforward network:** 1–4 inputs, 1 hidden layer of 1–8 units, 1–4 outputs, sigmoid or tanh; XOR and two-cluster teaching sets; full-batch backpropagation with deterministic Xavier initialisation; loss curve, decision-boundary grid, prediction table and metrics; history.
- **Network Playground:** visualises the actual network with selectable neurons and connections by pointer or keyboard; forward pass with pre-activations and activations; per-epoch training; analytic gradients, weight updates and loss trace; explicit comparison with spiking and rate-versus-timing demonstrations.
- **Current-based spiking network:** three regular or seeded Poisson input trains drive two LIF output neurons through exponential current synapses; input/output rasters, membrane traces, synaptic currents, counts/rates and history.
- **Rate vs timing:** two constructed 400 ms trains compared over a half-open observation window with a reference window sweep and explicit complementarity notes.

### 04 · COGNITION — Cognitive Neuroscience

- Drift diffusion model with editable drift rate, noise, boundary separation, starting point, non-decision time, trial count, timestep, maximum duration and seed.
- **Run single trial** (one evidence trajectory, decision and reaction time) and **Run N trials** (upper/lower/timeout counts and proportions, completed-only mean and median times, distribution plots, trial-level table of up to 500 trials).
- Timeouts are counted and excluded from time statistics; zero-noise runs are deterministic and mark the seed unused.
- History with reopen/recompute, metrics comparison and scientific notes with equations and limits.

### 05 · NEUROPATH — Computational Neurology · Educational

- Seven-population, eleven-connection basal ganglia rate circuit with presets (Baseline, Reduced dopamine, Stronger direct drive, Weaker direct drive, Stronger indirect drive).
- Population-activity plot with interactive legend and selected-population highlight, time plot, effective-connectivity diagram computed from displayed parameters, summary metrics, all-population table and history with compare.
- Explicit educational warning: not a model of Parkinson's disease and not for clinical use.
- **Circuit Builder:** constrained editable rate network (up to 10 populations, 24 signed connections, validated edits, undo/redo, reset, three presets), selectable SVG graph, per-node and per-edge inspector, run with activity plot and actual population table, effective weights, separate circuit library (24 records) with save/reopen/delete confirmation, JSON export/import, and research-package save/download. Builder runs are deterministic and never write per-lab history.

### 06 · NEUROSCAPE — Neuroanatomy & Connectomics

- Curated schematic atlas: 10 regions, 18 typed connections (14 anatomical, 3 simplified educational pathways, 1 functional association) and 5 guided paths.
- Lazy WebGL 3D viewer (Three.js + React Three Fiber) with a procedural folded cortical shell, cerebellum, brainstem and deep-structure volumes; zoom, reset view, highlighted connections, hover label with region name/structure class/hemisphere, rendering on demand and reduced-motion behaviour.
- Complete non-3D fallback when WebGL is unavailable, with navigator, structure class, hemisphere wording, connection summary and atlas audit.
- Keyboard-accessible region navigator (arrow/Home/End), search, group filters, connection-type filters with counts, incoming/outgoing/reciprocal grouping, step-through guided tours with focusable controls (Left/Right/Home/End) and directional arrows.
- Region detail with function, nuance, structure class, hemisphere representation, mean display centre in schematic units, explicit not-millimetres/not-MNI caveat, and references.
- Atlas consistency audit panel showing counts and internal issues only, with scope cautions. NEUROSCAPE is not a simulation and stores no history.

### 07 · WAVES — Neural Signals & Electrophysiology

- Synthetic signal generator (1–4 sinusoids with editable frequency, amplitude and phase, 256–2048 Hz sample rates, 1–8 s durations, seeded Gaussian noise, Hann/Hamming/rectangular windows).
- Radix-2 FFT with single-sided amplitude and PSD spectra, detected peak list, conventional band powers and shares, zero-phase raised-cosine band-pass/band-stop filtering, STFT spectrogram with dB legend and honest text fallback, time-axis zoom, metrics and history.
- **Signal Lab:** 2–4 independently configurable synthetic channels with names and optional metadata; weighted mixing; windowed spectral analysis; spectrogram comparison; zero-phase filtering; seeded noise experiments; synthetic event-related averaging; pairwise mean-centred normalized cross-correlation at integer lags with best lag, zero-lag coefficient and non-connectivity caveats; JSON/CSV transfer with strict data-only import; research packages.
- The label **Synthetic signal · Educational model · Not clinical EEG** is pinned in every state.

### 08 · NEUROCHEM — Molecular & Synaptic Neuroscience

- Release–clearance–occupancy model with release magnitude, start, duration, clearance rate, dissociation constant, timestep and duration; five presets; exact exponential integration splitting at pulse edges.
- Release, concentration and occupancy panels, θ = 0.5 guide, peak/time/half-recovery metrics, derived quantities and zero-release case; history with reopen and compare.
- Three-tab companion content: Transmission model, Neurotransmitter profiles (dopamine, serotonin, acetylcholine, GABA, glutamate, norepinephrine) and Receptors & signalling (ionotropic vs metabotropic guide and labelled receptor schematic).
- All concentrations in arbitrary units; explicitly not medical advice.

### 09 · DISCOVERY — Research Methods & Reproducibility

- **Experiment Studio:** configure any of the ten registered models through its actual schema; title, question/hypothesis, description, parameters, initial conditions, editable/derived timestep and duration; model validation blocks Run with specific messages; Run → Save as two explicit steps.
- **Experiment Library:** separate local store (24 records); search, filter by laboratory/model, sort, open A–G report, compare, recompute, duplicate configuration without results, export JSON, import with strict validation and archived-version handling, delete with focus-managed confirmation.
- **Comparison Studio:** compatible same-model experiment and sweep comparison with refusal rules, derived numeric deltas, differing configuration rows and provenance warnings; no cross-model metric.
- **Parameter Lab:** one-dimensional sweeps over an approved parameter allowlist for all ten models (≤ 25 points), explicit seed policy, 1–5 seeded replicates with mean/SD/median/min/max/95 % t-interval, uncertainty bands, statistics table, finite-difference sensitivity and ranked metrics; two-parameter grids (2–8 points per axis, ≤ 25 cells) with heatmaps, failed-cell hatching, marginal means, main-effect ranges, additive residuals for complete grids, cell table and JSON-only export/import; separate sweep library (24 records).
- **Experiment Designer:** versioned research protocols captured from question to planned analysis; saved protocols can prepopulate Studio without running or copying results; Markdown and JSON export.
- **Research Packages:** create a package from a saved experiment, inspect its metadata, provenance, configuration hash, stored outputs and report; explicit recompute with match/mismatch reporting; import packages strictly as data with origin labels (Original, Imported, Recomputed, Archived); download JSON and Markdown; delete with confirmation; separate library of 16 packages.
- **Research Report Studio:** A–G report plus optional H Research protocol, I Comparison and derived statistics, J Related sweeps and K Analyst notes; Markdown copy/download, JSON export and print-friendly output that hides application chrome; reports state they are not peer-reviewed research.
- **NeuroChallenges:** eight guided challenges (available from DISCOVERY and `/challenges`) validated against actual engine outputs, with attempt history, explanations after attempts, verified references and local progress; no leaderboard.
- **Reports:** A–G sections built from stored values only (identity, model, methods, results, grounded interpretation, limitations, references), explicit observation-versus-interpretation wording and provenance warnings.

### 10 · NEUROGUIDE — Scientific Explanation & Reference

- Deterministic, local companion with no AI service, network call or API key.
- Guides for all ten registered models: concept, equations and variables, assumptions, numerical method, outputs, every configurable parameter from the real schema, limitations and verified references.
- Guides for all ten laboratories, including workflow and reproducibility rules for DISCOVERY and the explorer scope of NEUROSCAPE.
- NEUROSCAPE atlas guide built from the live anatomy registry: region and connection entries, direction, incident connections and nuance notes; deep links for models, labs, sections, regions and connections.
- Searchable registry of 36 verified references grouped into research literature and books/reference texts, with links only for verified DOIs/URLs.
- Contextual **Guide** link in every laboratory workspace header that opens the matching NEUROGUIDE entry.

## 2. Cross-cutting platform capabilities

### Seeded reproducibility and provenance

- Only the deterministic `mulberry32` generator is used, from explicit seeds; deterministic models declare it and consume no randomness.
- Every run records model ID/version, parameters, settings, seed/randomness policy, engine spec version (0.2.0), application version (1.0.0) and execution status.
- Stale results are always marked **outdated** after a relevant parameter change; nothing is silently recomputed.
- Reopening a history entry recomputes the model and checks whether the stored summary matches; experiments and packages support explicit recompute with a match/mismatch report.
- Seeded runs repeat with the same configuration on the same runtime; bit-identical output across platforms is not claimed.

### Import and export

- Versioned JSON envelopes: `neuroverse.experiment` (export schema 1), `neuroverse.research-package` (schema 1), `neuroverse.two-parameter-sweep`, `neuroverse.signal-lab` (export schema 1), `neuroverse.protocol`, `neuroverse.circuit`, `neuroverse.research-report`.
- All imports are parsed as data only, strictly validated with the real domain validators and never executed automatically. Malformed, tampered, oversized or duplicate files are rejected with explicit messages that do not change existing data.
- Files from unavailable models, engine versions or package subjects are preserved as archived records for inspection; recompute is disabled for them.
- CSV export of analysed Signal Lab samples; Markdown report download/copy; browser print / Save as PDF.

### Local storage and resilience

- Separate browser-local stores with schema versions and caps: run history (12 per model, 36 total), experiments (24), sweeps (24), protocols (24), circuits (24), research packages (16), challenge progress and preferences. NEUROSCAPE stores nothing.
- Invalid or corrupt entries are dropped during sanitisation while valid entries are kept.
- When storage is blocked, unavailable or over quota, the app keeps working in memory and shows a persistent warning naming the affected stores, with retry on focus/visibility/storage events and a manual retry button; recovery is announced when saving works again.

### Accessibility

- Automated axe-core scans using WCAG 2.2 A/AA tags with **no excludes and no rule suppressions**. Final audit coverage: **145 scans** across public pages, all ten laboratories, mobile layouts, the navigation drawer, keyboard-focused states, validation errors, dialogs, report views, storage warnings and Phase 2 states in light and dark themes.
- Confirmation dialogs (`role="alertdialog"`) move focus to Cancel, close on Escape and restore focus to the opener; tested in the browser for Research Packages, Parameter Lab sweeps, Circuit Builder library records, Experiment Designer protocols and the mobile navigation drawer.
- Skip link to main content; keyboard-operable tabs, switchers, sliders (range inputs are native), charts with focusable scroll regions where horizontal scrolling is needed, and text alternatives on primary figures.
- Labelled native form controls with `aria-invalid` and error associations; live status regions for run feedback and import results.
- Reduced-motion support disables smooth scrolling and animation; light and dark themes are designed separately with accessible contrast.
- Validation status: automated scans pass with zero violations; screen readers, browser zoom, forced colours and physical touch devices were not manually verified (see [LIMITATIONS.md](LIMITATIONS.md)).

### Responsive design

- Layouts verified from **360 px to 1440 px**. Final audit: 360 px inspection of Research Packages (empty, populated library, inspector), Parameter Lab (multi-seed 1D sweep, 2D grid), Signal Lab (two- and four-channel results), Circuit Builder (baseline, selected node, results) and NEUROSCAPE (3D viewer, guided navigation, WebGL fallback) in light and dark themes, with **0 px horizontal page overflow**, no console errors and no clipping or overlap defects.
- Mobile bottom dock with a laboratory switcher panel and theme control; sticky desktop headers; two-column desktop workspaces collapse to a single column.
- Wide charts and dense tables scroll inside labelled, keyboard-focusable regions rather than widening the page; mobile-friendly compact lists are used for the STDP pair table and the Hopfield and LIF feature layouts where needed.

### Presentation and design

- "Scientific Editorialism" design system: warm paper, graphite ink, neural jade and signal orange in the light theme, with a separately designed dark "evening reading room" theme.
- Self-hosted Instrument Serif, DM Sans and IBM Plex Mono (Fontsource); hand-built SVG plots and 2D canvas visualisations; consistent figure frames, captions and table styles.
- Landing page, laboratory registry, science, documentation, research, about, privacy and terms pages, plus a 404 page.
- Honest empty states, explicit synthetic and schematic labels, visible model limitations, and no placeholder curves.

### Performance and loading

- Every page except the landing page is lazy-loaded. Each laboratory workspace, its model engine and its visualisation code live in separate chunks; models register when their laboratory chunk loads.
- Opening one laboratory does not download another laboratory's workspace or simulation code. Three.js and React Three Fiber load only when the NEUROGENESIS spatial reference view or the NEUROSCAPE 3D viewer mounts.
- The production build is a static bundle (Vite 8, 269 modules) with no backend, database, telemetry or external AI service.
