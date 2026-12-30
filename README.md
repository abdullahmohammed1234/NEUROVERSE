# NEUROVERSE

**The Science of Intelligence, Explored.**

NEUROVERSE is an interactive computational neuroscience and biological intelligence laboratory that runs in the browser. It is a serious environment for exploring neurons, neural networks, memory, learning, cognition, brain systems, neural signals, neurotransmitters, and biological intelligence. It is not a generic dashboard, an AI chatbot, or a set of disconnected educational pages.

## What NEUROVERSE is and what problem it solves

NEUROVERSE is a browser-based teaching and exploration laboratory for computational neuroscience. It addresses a common gap in neuroscience education: learners meet equations, diagrams, and claims in separate places, with few safe ways to run simplified models, change assumptions, inspect actual numerical output, and read the limits of the model next to the result. NEUROVERSE keeps model code, validation, visualisation, and explicit limitations in one workspace, and it never fabricates curves or hides failed runs.

It is intended for students, educators, and curious readers who want hands-on, reproducible access to simplified models. It is not a clinical tool, a research-grade simulator for original scientific claims, or a replacement for primary literature. Every model is a deliberately limited teaching implementation; synthetic data are labelled as synthetic; and nothing runs on a server or calls an external AI service.

> **Status: NEUROVERSE 1.0.0 — Milestones M6–M13 complete; all ten laboratories are open.** Eight scientific or anatomical laboratories plus two integration and education laboratories are open. Seven laboratories run ten registered scientific models in the browser: **NEUROGENESIS** (leaky integrate-and-fire neuron, `neurogenesis-lif` v1.0.0), **MEMORA** (pair-based STDP studio `memora-stdp` v1.0.0, Hopfield-style associative memory `memora-hopfield` v1.0.0, and shared memory research notes), **NEUROSYNTH** (artificial feedforward network `neurosynth-artificial-network` v1.0.0, current-based spiking network `neurosynth-spiking-network` v1.0.0, and rate-versus-timing comparison `neurosynth-rate-vs-timing` v1.0.0), **COGNITION** (drift diffusion model `cognition-ddm` v1.0.0), **WAVES** (synthetic neural-like signals and spectral analysis, `waves-synthetic-spectrum` v1.0.0), **NEUROPATH** (reduced basal ganglia rate circuit, `neuropath-basal-ganglia` v1.0.0), and **NEUROCHEM** (release–clearance–receptor occupancy model `neurochem-release-occupancy` v1.0.0 with six neurotransmitter profiles and a receptor guide). **NEUROSCAPE** is a 3D brain anatomy and connectivity explorer that is not a simulation model and keeps no history. **DISCOVERY** is the M5 Experiment Studio: it configures the ten registered models through their actual schemas, calls the existing engines, keeps a separate local experiment library (`neuroverse.experiments`, schema 1, up to 24 saved experiments), compares compatible experiments only, exports and imports versioned JSON without auto-execution, and generates Markdown and print-friendly reports. **NEUROGUIDE** is the M5 grounded scientific companion: deterministic, local, curated explanations for all ten registered models and ten laboratories, NEUROSCAPE region and connection notes from the actual anatomy registry, and a searchable registry of the 36 verified references, with no AI service, network call, or API key. Per-laboratory run history (`neuroverse.history`, schema 1, 12 per model, 36 total) is unchanged. The M0 foundation and the M1–M4 workspaces are preserved.

---

## The ten laboratories

All ten laboratories live in one shared registry (`src/laboratories/registry.ts`). Every entry declares its real availability.

| # | Laboratory | Scientific category | What it covers | Status |
|---|------------|---------------------|----------------|--------|
| 01 | **NEUROGENESIS** | Cellular & Circuit Neuroscience | Neurons, synapses, electrical activity, and neural networks | **Available · M1** — LIF neuron simulation, computed plots, history and comparison |
| 02 | **MEMORA** | Learning & Memory | Memory, learning, synaptic plasticity, and associative recall | **Available · M2** — STDP studio, Hopfield associative memory, research notes, history |
| 03 | **NEUROSYNTH** | Biological & Artificial Networks | Biological neural networks compared with artificial neural networks | **Available · M3** — artificial feedforward network, current-based spiking network, rate vs timing, M7 Network Playground, history |
| 04 | **COGNITION** | Cognitive Neuroscience | Attention, perception, evidence accumulation, and decision-making | **Available · M3** — drift diffusion model, single trial and multi-trial statistics, history |
| 05 | **NEUROPATH** | Computational Neurology · Educational | Educational computational models of neurological conditions | **Available · M4** — reduced basal ganglia rate circuit, presets, effective connectivity, comparison, history |
| 06 | **NEUROSCAPE** | Neuroanatomy & Connectomics | Interactive exploration of brain anatomy and connectivity | **Available · M4** — 3D brain explorer: 10 regions, 18 typed connections, 5 guided paths, M13 NEUROATLAS keyboard/filter/tour enhancements (not a simulation, no history) |
| 07 | **WAVES** | Neural Signals & Electrophysiology | Neural signals, simulated EEG, and frequency analysis | **Available · M2** — synthetic signals, FFT/PSD, bands, spectrogram, filtering, history; M8 Signal Lab multi-channel analysis |
| 08 | **NEUROCHEM** | Molecular & Synaptic Neuroscience | Neurotransmitters, receptors, and synaptic communication | **Available · M4** — release–clearance–occupancy model, neurotransmitter profiles, receptor guide, history |
| 09 | **DISCOVERY** | Research Methods & Reproducibility | Experiment design, simulation configuration, and reproducible research | **Available · M5** — Experiment Studio over the ten registered models: run, save, compare compatible experiments, export/import versioned JSON, Markdown and print-friendly reports; separate local library (24 max); M6 Parameter Lab, M9 NeuroChallenges, M10 Designer, M11 Compare, and M12 Report Studio |
| 10 | **NEUROGUIDE** | Scientific Explanation & Reference | Scientific explanations, model interpretation, and research references | **Available · M5** — grounded guides for all ten models and ten laboratories, NEUROSCAPE atlas notes, searchable registry of 36 verified references; M6–M13 tool notes; no AI or network |

"Available" means the described functionality exists and its validation and tests pass. No laboratory is in development in NEUROVERSE 1.0. The M6–M13 research expansion lives inside the existing laboratories and DISCOVERY; proposed future directions are listed separately and are not implemented.

---

## What is implemented

**DISCOVERY — Experiment Studio (research methods and reproducibility, M5)**

- **Experiment design and execution.** A studio form captures title, research question or hypothesis, optional description, model selection from the ten registered models, actual schema parameters, model-specific initial conditions, and editable or derived timestep/duration. NEUROSCAPE is not listed because it is not a runnable model. Validation uses each model's existing validator and blocks Run with specific messages. Run calls the existing engine API for the selected model (`executeExperiment` in `src/experiments/catalog.ts`), stores real results, and keeps Run → Save as two explicit steps; nothing is saved until **Save experiment** is chosen.
- **Separate experiment library.** `localStorage['neuroverse.experiments']` (schema 1, up to 24 saved experiments) is separate from `neuroverse.history` (unchanged: schema 1, 12 per model, 36 total). DISCOVERY never writes run history; saving or importing an experiment never changes per-lab history. Library actions: search, filter by laboratory and model, sort (newest, last executed, oldest, title A–Z), open report, compare, recompute, duplicate configuration into the studio without copying results, export JSON, and delete with confirmation. The library is local to the browser.
- **Compatible comparison only.** Two records can be compared directly only when both are completed, use the same model ID and model version, and pass output schema checks. The comparison shows actual metrics, numeric summary deltas (B − A), differing configuration rows, and differences between stored chart series (labelled as compact stored points, not reruns). Different models or versions are refused with an explanation; no shared cross-model metric is invented.
- **Versioned JSON export and import.** Export uses the `neuroverse.experiment` envelope with export schema 1, export timestamp, application version, engine spec version, and the complete record (configuration, provenance, summary, compact output, reference IDs, limitations). Import parses JSON as data only, validates strictly, and never executes a model automatically. Valid imports are labelled **Imported · not recomputed**; recomputation happens only on explicit **Recompute**, which runs the current engine and labels the record **Recomputed**. Files from unavailable models or model versions are preserved as **Archived** records: their stored results stay visible, recompute and duplicate are disabled, and reports repeat the archive caveat. Malformed or tampered files are rejected with explicit errors.
- **Grounded reports.** Each saved experiment opens an A–G report built from stored values only: A Experiment identity, B Model information, C Methods, D Results (actual metrics, stored charts, summary JSON), E Interpretation (model-grounded statements with an explicit observation-versus-interpretation note), F Limitations, G References (resolved verified references with DOI/URL links only when recorded). Reports can be downloaded or copied as Markdown, exported as JSON, and printed via **Print / Save PDF** using print styles that hide application chrome. Reports state plainly that they are computational learning artifacts, not peer-reviewed research papers, and make no claim of scientific validation.
- **Reproducibility warnings.** The studio, library, and report warn when a record is imported, archived, recomputed, seeded (repeats on the same runtime, not guaranteed bit-identical across platforms), or stored under a different application or engine specification version.

**NEUROVERSE 1.0 — M6–M13 research expansion**

- **M6 PARAMETER LAB (DISCOVERY).** One-dimensional sweeps over an explicit allowlist of scientifically meaningful numeric parameters for all ten registered models (model version, range, unit, precision, constraints, supported metrics, and interpretation notes). Every point calls the real existing engine adapter with all other parameters fixed and an explicit seed policy. At most 25 points per sweep; validated ranges, duplicates/integer checks, progress, cancellation, actual-result charts and tables with no interpolation, finite-difference sensitivity with stated methods and limits, a normalized sensitivity ranking, and versioned export/import. Saved sweeps live in a separate `neuroverse.sweeps` store (schema 1, up to 24) and never write history or the experiment library. **Multi-seed replicates:** seeded models support 1–5 explicitly derived seeds per point (fixed → `baseSeed + r`; increment → `baseSeed + pointIndex × replicateCount + r`), with per-point mean, sample SD, median, min, max, n, and a labelled descriptive 95% t-interval (df 1–30), replicate statistics table, and uncertainty bands on response charts. Deterministic models reject more than one replicate because repeated identical runs are not independent samples. **Two-parameter grids:** vary two approved parameters together with 2–8 points per axis (at most 25 cells, row-major, same seeded point runner and replicate policy), rendering per-metric heatmaps with explicit missing/failed-cell hatching, marginal means, main-effect ranges, additive residuals for complete grids only, cell table, grounded interpretation, and JSON-only export/import (not added to the sweep library). Details: [docs/experiments/research-tools.md](docs/experiments/research-tools.md).
- **M7 NEURAL NETWORK PLAYGROUND (NEUROSYNTH).** Visualises the actual feedforward network architecture (1–4 inputs, 1–8 hidden units, 1–4 outputs; tanh or sigmoid), weighted connections, forward activations and pre-activations, prediction, target, MSE loss, analytic gradients, weight updates, and epoch-by-epoch training. Users can edit supported training inputs, step or train one/all epochs, inspect neurons and connections by pointer or keyboard focus, and read explicit comparisons with the spike-based LIF network and rate-versus-timing demonstrations. It is not a network editor, does not add a model, and writes no history.
- **M8 NEURAL SIGNAL LAB (WAVES).** Tabs inside WAVES add two to four independently configurable synthetic channels (name, optional metadata note, frequency components, amplitude, phase, seeded noise), sample rate, duration, window, optional weighted mixing, channel comparison, pairwise mean-centred normalized cross-correlation over integer lags with at least 50% overlap (best lag, zero-lag coefficient, explicit direction and non-connectivity caveats), windowed FFT amplitude/PSD, band summaries, spectrogram comparison, zero-phase filtering, seeded noise experiments, and an educational synthetic event-related averaging demonstration. All data are clearly labelled synthetic; sampling, Nyquist, resolution, windowing, leakage, filtering, and averaging limits are stated. Exports include JSON configuration/provenance/assumptions/current summary (`neuroverse.signal-lab`), CSV analysed samples, and research packages; JSON/CSV imports are validated as data only, replace the form, clear results, and never execute automatically. Signal Lab does not write history.
- **M9 NEUROCHALLENGES (DISCOVERY tab and `/challenges`).** Eight guided challenges — Make the Neuron Fire, Discover the STDP Window, Recover the Memory, Decode the Decision, Restore Circuit Balance, Recover the Signal, Explore Neurotransmitter Clearance, and Train the Network — validate actual engine outputs through explicit objective functions, record attempts/completion/reset/revisit in a separate local store (`neuroverse.challenges`, schema 1), unlock explanations after attempts, and link to relevant laboratories, NEUROGUIDE entries, and verified references. No leaderboard or fabricated activity is shown.
- **M10 EXPERIMENT DESIGNER (DISCOVERY).** Guides a research question, hypothesis, background, registered model, allowlisted independent variable, range, planned studio value, dependent variable/metric, controlled variables, initial conditions, seed policy, planned analysis, and expected limitations into a versioned protocol (`neuroverse.protocols`, schema 1, up to 24). Valid plans can prepopulate Experiment Studio configuration without running a model or copying results, and export as Markdown or `neuroverse.protocol` JSON. A protocol is a plan, not proof of a hypothesis.
- **M11 COMPARISON STUDIO (DISCOVERY).** Keeps M5 compatible same-model experiment comparison and adds explicit refusal for incompatible experiments and sweeps. Sweeps compare only when model, version, swept parameter, sampled grid, and metric schema match; results show configuration, seed, and provenance differences, paired deltas, and range summaries labelled as derived statistics, with warnings for imported records, differing seeds, and differing app versions. Cross-model comparison is not implemented and no shared metric is invented.
- **M12 RESEARCH REPORT STUDIO (DISCOVERY).** Keeps the M5 A–G report as the base and optionally appends H research protocol, I comparison and derived statistics, J related sweeps, and K analyst notes. Original computed, imported, recomputed, and derived values stay distinct; provenance is preserved; Markdown and extended `neuroverse.research-report` JSON export are supported; reports state they are not peer-reviewed research.
- **M13 NEUROATLAS (NEUROSCAPE).** Adds keyboard-accessible region selection (arrow/Home/End), incoming/outgoing/reciprocal connection grouping, connection-type filters with counts, step-through guided tours with prev/next and Left/Right/Home/End keys on a focusable control group, directional arrows, and contextual links to related models, laboratories, DISCOVERY tools, and NEUROGUIDE. Phase 2 refinement adds coarse structure classes (cortical lobe, cerebellum, brainstem, deep structure) in the navigator, detail badges, the fallback summary, and the 3D hover label; a region detail block with hemisphere representation, mean display centre in schematic units, and an explicit not-millimetres/not-MNI caveat; a DOM hover overlay for the 3D shapes; and an atlas consistency audit panel with counts, issues, and scope cautions. The audit checks internal consistency of the curated schematic data only, not stereotaxic accuracy. The existing 10 regions, 18 connections, three connection classifications, lazy 3D viewer, and non-3D fallback are preserved; no anatomical classification changed.
- **Reproducible research packages (Phase 2, DISCOVERY → Packages, Signal Lab, Circuit Builder).** Portable `neuroverse.research-package` schema-1 JSON bundles for saved experiments, Signal Lab configurations, and circuit configurations: identity, research question and hypothesis, model configuration, seed/randomness policy, 16-hex 64-bit FNV-1a configuration hash over canonical JSON (integrity check, not a cryptographic signature), stored outputs and compact series (at most 240 points per series), provenance, methods, limitations, references, and an optional Markdown report. Import is validated strictly as data only and never auto-executes; malformed files, hash mismatches, and duplicate IDs are rejected, and unsupported engine or model versions are archived for inspection only. Origin is labelled Original, Imported, Recomputed, or Archived; imported results stay stored data until an explicit Recompute succeeds, which records whether fresh outputs match the stored outputs. Library `neuroverse.research-packages` (schema 1, 16 packages, 1,500,000-character package limit) is separate from history, experiments, sweeps, protocols, and circuits. Details: [docs/experiments/research-packages.md](docs/experiments/research-packages.md).
- **NEUROPATH circuit builder (Phase 2).** A constrained editor opened from NEUROPATH adds a general deterministic rectified-rate network using the same explicit-Euler equation as the fixed basal ganglia model (up to 10 populations, 24 signed connections; weight magnitude 0.05–2, τ 5–50 ms, input and initial activity 0–2 a.u., at most 20,000 steps). It provides editable nodes and edges with validation before every change (invalid circuits never reach the engine), undo/redo, reset, presets (basal ganglia baseline reproducing the fixed model exactly at baseline parameters, cortico-thalamic relay, reciprocal loop), a selectable SVG graph, per-node and per-edge inspector, run with activity plot and actual population results table, effective weights, a separate circuit library (`neuroverse.circuits`, schema 1, 24 records) with save/reopen/delete confirmation, JSON export/import, and research-package save/download. Builder runs are deterministic (seed 0) and never write per-lab history. Details: [docs/science/basal-ganglia-rate-model.md](docs/science/basal-ganglia-rate-model.md).

**NEUROGUIDE — Scientific Companion (scientific explanation and reference)**

- **Grounded and deterministic.** No chatbot, AI service, network call, or API key. All content is local curated data (`src/neuroguide/`) plus live imports of actual model metadata, actual NEUROSCAPE anatomy data, and the verified reference registry. Nothing is generated at runtime from user text.
- **Model guides for all ten registered models.** Each guide covers concept and biological/computational meaning, equations, variables and units, assumptions, numerical method, outputs and how to read them, every configurable parameter from the actual schema with default, range/options, scientific meaning, direction notes with caveats, limitations from registered metadata, and verified references. Model guide search filters the ten-item index.
- **Laboratory concepts for all ten laboratories.** Contextual questions and answers for every laboratory, including DISCOVERY's workflow and reproducibility rules and NEUROGUIDE's own provenance. NEUROSCAPE is labelled an explorer, not a simulation model. Every laboratory workspace header has a contextual **Guide** link to `/labs/neuroguide?lab=<labId>` (hidden inside NEUROGUIDE).
- **NEUROSCAPE atlas guide.** Region and connection explanations come directly from `src/research/brainAnatomy.ts`: 10 regions and 18 typed connections, with type definitions, endpoints, direction, incident connections, nuance notes, and verified references. `/labs/neuroguide?region=<id>` and `?connection=<id>` open actual registry records.
- **References.** A searchable registry view lists all 36 verified references, grouped into research literature and books/reference texts, with links only for verified DOIs or URLs. Unresolved IDs, if any, are shown as unresolved, never as verified sources.
- **Deep links.** `/labs/neuroguide?model=<modelId>`, `?lab=<labId>`, `?section=labs|atlas|references`, `?region=<id>`, and `?connection=<id>` are supported. DISCOVERY links its selected model to its NEUROGUIDE guide and reports link to the model note.

**NEUROPATH, NEUROSCAPE, NEUROCHEM**

- **NEUROPATH — reduced basal ganglia rate circuit.** Seven populations (cortex, direct striatum, indirect striatum, GPe, STN, GPi/SNr, thalamus) with \(\tau_i\,dr_i/dt = -r_i + \max(0, \sum_j w_{ij} r_j + I_i)\), integrated by explicit Euler. Eleven sign-fixed connections; five parameters (cortical input \(u\), direct gain \(g_{D1}\), indirect gain \(g_{D2}\), STN drive \(g_{STN}\), effective dopamine modulation \(d\)); timestep and duration. Five presets: Baseline, Reduced dopamine modulation (\(d = 0.35\)), Stronger direct-pathway drive, Weaker direct-pathway drive, Stronger indirect-pathway drive. Figures: activity over time, effective connectivity from the run's parameters, and the selected population. Results: summary metrics, all-population table, reproducibility record, shared history with reopen and compare. Validated ranges (\(\Delta t\) 0.25–2 ms, duration 100–5000 ms, integer step count, ≤ 20,000 steps). Deterministic (`randomness: 'deterministic'`, seed 0 for schema compatibility). Default baseline settles at GPi/SNr output 0.529 a.u. and thalamus 0.577 a.u. It is an educational circuit model, **not** a model of Parkinson's disease and not for clinical use. A constrained circuit builder (Phase 2) adds editable rate-network circuits, presets, validation, undo/redo, save/reopen, and export/import. Details: [docs/science/basal-ganglia-rate-model.md](docs/science/basal-ganglia-rate-model.md).
- **NEUROSCAPE — 3D brain anatomy and connectivity explorer.** Ten regions (four cortical lobes, cerebellum, brainstem, hippocampus, amygdala, thalamus, basal ganglia) shown as a unified procedural folded cortical shell with a shaped cerebellum and tapered brainstem, plus coarse deep-structure volumes (nine regions are bilateral; the brainstem is midline), with locations, functions, nuance notes, and checked references. Eighteen connection entries in three explicit types: 14 anatomical, 3 simplified educational pathways, and 1 functional association (hippocampus · parietal lobe, explicitly not a direct anatomical edge). Five guided paths (basal ganglia loop, visual streams, cerebellar loop, hippocampal loop, amygdala network). Region search, group filter, region and connection lists, detail panel with structure-class badge, hemisphere wording, mean display centre in schematic units, and an explicit display-coordinate caveat, an atlas consistency audit panel, lazy-loaded React Three Fiber viewer (Three.js only on demand), a DOM hover label with region name, structure class, and hemisphere, zoom and Reset view, highlighted connection tubes, rendering on demand, reduced-motion behaviour, light/dark themes, WebGL fallback, and a complete non-3D navigator. **NEUROSCAPE is not a simulation model:** it has no model-registry entry, computes no run, and stores no history. Details: [docs/science/brain-anatomy-connectivity.md](docs/science/brain-anatomy-connectivity.md).
- **NEUROCHEM — release, clearance, and receptor occupancy.** \(dC/dt = R(t) - k_c C\) with a rectangular release pulse and \(\theta = C/(K_d + C)\), solved with exact exponential steps that split intervals at pulse edges. Parameters: release magnitude \(R\), release start, release duration, clearance rate \(k_c\), dissociation constant \(K_d\), timestep, and duration; all concentrations and constants are in arbitrary model units (a.u.). Five presets: Baseline, Brief high release, Slow clearance, Fast clearance, Lower receptor affinity. Figures: release, concentration, and occupancy panels over time with \(\theta = 0.5\) and pulse guides, plus recovery after peak. Results: peak concentration, peak occupancy, time to peak, half-recovery (or “—” when not reached), derived quantities, record, history, reopen, and compare. A separate three-tab switcher (Transmission model, Neurotransmitter profiles, Receptors & signalling) adds six teaching profiles (dopamine, serotonin, acetylcholine, GABA, glutamate, norepinephrine), an ionotropic-versus-metabotropic guide, and a qualitative receptor schematic. Exactly zero release gives zero concentration and occupancy throughout. Default run: peak 0.09516 a.u. at 150 ms, peak occupancy 15.99%, half-recovery 497 ms. Details: [docs/science/neurotransmission-model.md](docs/science/neurotransmission-model.md).

**NEUROSYNTH — Biological & Artificial Networks**

One workspace with a three-section switcher: **Artificial network**, **Spiking network**, and **Rate vs timing**. Only the active section is mounted.

- **Artificial feedforward network.** A small fully connected network (1–4 inputs, one hidden layer of 1–8 units, 1–4 outputs) with sigmoid or tanh activation in both layers. Training is full-batch gradient descent on the explicit mean squared error \(L = (1/(2N))\sum_n\sum_j (a_j - y_j)^2\) with backpropagation, one update per epoch. Weights start from deterministic Xavier-uniform initialisation using `mulberry32(initSeed)`, biases from zero. Two fixed four-sample teaching sets: XOR (2 inputs, 1 output) and two diagonal clusters (any dimensions, one-hot targets for several outputs). Results show initial and final loss, an epoch loss curve sampled from the run's loss history, accuracy, parameter count, a prediction table with output activations, predicted classes, and per-sample errors, and — for 2-input networks — a 33 × 33 decision-boundary grid over \([-0.25, 1.25]^2\) drawn from the trained network.
- **Current-based spiking network.** Three input spike trains (regular or seeded Poisson, 5–200 Hz) drive two output neurons through current-based exponential synapses with weights in nA: \(\tau_s\,dI_s/dt = -I_s\), \(I_s(t^+) = I_s(t^-) + w\), with fixed \(\tau_s = 10\) ms. The output neurons reuse the project's LIF engine (`initializeLifSimulation`, `stepLif`, `getLifResults`) with the synaptic current injected step by step. The discretised recurrence \(I_k = I_{k-1}e^{-\Delta t/\tau_s} + \sum_{t_e \in (t_{k-1}, t_k]} w\,e^{-(t_k-t_e)/\tau_s}\) is documented; regular trains are deterministic and consume no randomness, Poisson trains use `mulberry32(seed)`. Results show input and output spike rasters, membrane-potential traces, synaptic currents, spike counts, rates, and first-spike times.
- **Rate versus timing.** Two constructed 400 ms spike trains with the same total count (8 spikes, 20 Hz): a regular train at 25, 75, …, 375 ms and a bursty train at 20, 30, 40, 50, 300, 310, 320, 330 ms. The user selects a half-open observation window \([start, start + duration)\); the model reports counts, firing-rate estimates \(r = N/(T/1000)\), spike times and interspike intervals for both trains, equality flags, and a fixed reference sweep (0–100, 0–200, 0–400, 100–400, 200–300 ms). With the whole window both trains read 20 Hz, but the window `0–100 ms` gives 2 spikes / 20 Hz for the regular train and 4 spikes / 40 Hz for the bursty train. The section explains that rate coding and spike-timing coding are complementary, not mutually exclusive.
- **Reproducibility.** Artificial training is seeded by `initSeed` (`randomness: 'seeded'`). Spiking is deterministic in regular mode (`randomness: 'none'`, `seedUsed: null`) and seeded in Poisson mode. Rate-versus-timing is deterministic (`randomness: 'none'`, seed 0 for schema compatibility). Every run builds a reproducibility record and is kept in local history; reopening recomputes the run and compares the stored summary.

**COGNITION — Cognitive Neuroscience**

- **Drift diffusion model.** Two-choice evidence accumulation \(dx = v\,dt + \sigma\,dW_t\) with symmetric boundaries \(\pm a\), relative starting point \(z\) (\(x(0) = (2z - 1)a\)), non-decision time \(t_{er}\), timestep `dt`, maximum duration, trial count, and seed. Integration is Euler–Maruyama \(x_{k+1} = x_k + v\Delta t + \sigma\sqrt{\Delta t}\,\varepsilon_k\) with seeded Box–Muller Gaussian draws from `mulberry32(seed)` (two draws per step, shared across trials in order). Decision time is the first step boundary at which \(x \ge +a\) or \(x \le -a\); reaction time is \(DT + t_{er}\) for completed trials.
- **Honest timeouts.** A trial that reaches neither boundary by the maximum duration times out. It is never forced to a boundary; its decision and reaction times are `null`; it is excluded from decision-time and reaction-time statistics, and only contributes to timeout proportions and the timeout count.
- **Single trial and multi-trial views.** **Run single trial** shows one evidence trajectory with the boundaries, starting evidence, decision time, and reaction time. **Run N trials** (1–500) shows upper, lower, and timeout counts and proportions, upper share of completed trials, mean and median decision and reaction times over completed trials only, decision- and reaction-time distribution plots, and a trial-level table.
- **Parameter exploration.** Drift rate, noise magnitude, boundary separation, starting point, non-decision time, trial count, timestep (0.1–5 ms), maximum duration (100–10 000 ms), and seed are editable with inline validation. With \(\sigma = 0\) no random numbers are drawn: the run is deterministic, `seedUsed` is `null`, and the seed is marked unused. Step limits guard against runaway runs (at most 100 000 steps per trial and 2 000 000 steps in total).
- **Reproducibility.** Seeded runs record `randomness: 'seeded'` with the seed; zero-noise runs record `'deterministic'`. Results are reproducible on the same runtime and are not claimed to be bit-for-bit identical across platforms. Every run builds a reproducibility record and is kept in local history; reopening recomputes the run and compares the stored summary.

**Preserved from M0–M4**

- The original M0–M4 models and flows remain intact: NEUROGENESIS (LIF neuron), MEMORA (STDP studio, Hopfield associative memory, memory research notes), NEUROSYNTH (artificial network, spiking network, rate vs timing), COGNITION (DDM), and WAVES (synthetic signals, FFT/PSD, bands, spectrogram, filtering). M7 and M8 add opt-in Playground and Signal Lab sections inside NEUROSYNTH and WAVES without changing the existing model equations or history semantics.
- **One shared history store** (`localStorage['neuroverse.history']`, schema version 1): entries are discriminated by model and laboratory, validated with each model's own validators, and capped at **12 per model and 36 in total** (so seven model laboratories hold at most 12 records per each of the ten models, 36 total; NEUROSCAPE has no model and writes nothing, and the DISCOVERY experiment library is a separate store). Existing LIF, MEMORA, NEUROSYNTH, COGNITION, WAVES, NEUROPATH, and NEUROCHEM entries are preserved, including legacy entries without the discriminant fields.
- **Ten registered models** (all v1.0.0): `neurogenesis-lif`, `memora-stdp`, `memora-hopfield`, `neurosynth-artificial-network`, `neurosynth-spiking-network`, `neurosynth-rate-vs-timing`, `cognition-ddm`, `neuropath-basal-ganglia`, `neurochem-release-occupancy`, and `waves-synthetic-spectrum`. Models register themselves lazily from the workspace chunk that owns them (`register<Lab>Models()`), so opening NEUROGENESIS never downloads NEUROSYNTH, NEUROPATH, or NEUROCHEM code. NEUROSCAPE registers no model.
- **36 verified research references** (19 from M0, 8 added for M2, 5 added for M3, and 4 added and checked for M4: `albin-1989`, `delong-1990`, `gerfen-surmeier-2011`, and `purves-neuroscience`; M4 models and NEUROSCAPE also cite existing checked entries such as `kandel-2021`, `destexhe-1994`, `gerstner-2014`, and `dayan-abbott-2001`).
- The shared history panel header states the actual policy: **up to 12 kept per model · 36 total**.
- The MEMORA STDP pair table has a compact mobile list layout at widths below the `md` breakpoint; the desktop table is kept at `md` and wider. Both show the same pair information.
- M0 foundation retained: landing, discovery, workspace shell, laboratory switcher, theme control, mobile bottom dock, science/research/about/documentation pages, draft legal pages, light/dark themes, reduced-motion support, and no horizontal page overflow at 360, 390, 430, 768, and 1280 px.

**Not built yet (by design)**

- No cloud sync, accounts, backend, database, or external AI service. DISCOVERY export/import and Markdown download apply to saved experiment records and research packages; Signal Lab and Circuit Builder have their own JSON export/import; per-lab run history still has no export/import. Reports use the browser print dialog for PDF output; no PDF library is bundled.
- No cross-model or cross-version comparison in DISCOVERY; incompatible selections are refused with an explanation.
- No generated or AI-written explanations in NEUROGUIDE; content is curated and deterministic.
- No rhythmic-loop experiment, Parkinson's disease model, or clinical interpretation in NEUROPATH; M5 ships the same reduced rate circuit with an educational scope and cautious wording.
- No learning or plasticity in the basal ganglia circuit, no spiking or oscillatory dynamics, and no anatomy or patient data.
- No connectome, scan viewer, or tractography in NEUROSCAPE; the explorer has 10 schematic regions and 18 typed curated connections, not whole-brain coverage.
- No drug, dose, pharmacokinetic, or receptor-kinetics model in NEUROCHEM; the transmission model is a single release pulse with first-order clearance and equilibrium occupancy in arbitrary units.
- No Web Worker execution and no cross-model comparison; sweeps, grids, and comparisons stay within compatible same-model records, two-parameter grids are capped at 25 cells, and grid cells run synchronously in the browser.
- No Jansen–Rit cortical column model, excitatory–inhibitory circuits, learning in spiking networks, or additional model equations; earlier roadmap ideas remain proposed future directions and are not part of NEUROVERSE 1.0. The Jansen–Rit reference in the registry is tagged for a future WAVES model and is not used today.
- NeuroChallenges progress, protocol storage, and sweep storage are local to this browser and separate from per-lab history; no accounts, leaderboard, or cloud sync exists.
- No triplet, nearest-neighbour, or weight-dependent STDP variants; only the documented pair rule and all-to-all protocol are implemented.
- No Web Workers; all current runs complete synchronously.
- No clinical EEG, patient data, or diagnostic interpretation; artificial networks are not presented as models of the brain, drift-diffusion simulations are not data from participants, and NEUROPATH is not a model of Parkinson's disease.

---

## Technology stack

- **React 19** + **TypeScript 7** in strict mode
- **Vite 8** for development and production builds
- **Tailwind CSS v4** with CSS-first design tokens
- **React Router 7** (data router, lazy routes)
- **Zustand 5** for lightweight state (persisted preferences, persisted local experiment history, separate persisted DISCOVERY experiment library, ephemeral workspace state)
- **Three.js** + **React Three Fiber 9** for spatial visualizations, loaded only on demand
- **D3 scales** (`d3-scale`) for scientific plot axes
- **Fontsource**: Instrument Serif, DM Sans, IBM Plex Mono (self-hosted)
- **Vitest 5** + Testing Library for unit and integration tests
- **Playwright** + **@axe-core/playwright** (dev-only) for browser end-to-end tests and automated WCAG 2.2 A/AA accessibility regression scans (M0–M5 smoke/regression, M6–M13 expansion, responsive, keyboard, theme, and selected interactive states)

No runtime dependencies were added in M2–M13 or Phase 2. The final quality pass adds `@axe-core/playwright` as a development-only test dependency; it is not part of the browser bundle. The FFT, STFT spectrogram, filter, STDP rule, Hopfield network, artificial network and backpropagation, spiking network, rate/timing comparison, drift diffusion model, basal ganglia rate circuit, general rate-network circuit engine and its validation, release–clearance–occupancy model, the DISCOVERY experiment layer with research packages and two-parameter grids, the multichannel Signal Lab extensions, the canonical hash helpers, the NEUROGUIDE content layer, and the NEUROSCAPE region, connection, and anatomy-audit data are implemented in the project's own pure TypeScript modules (Three.js and React Three Fiber were already project dependencies and are reused by the lazy NEUROSCAPE viewer).

---

## Installation and development commands

Requirements: Node.js 20 or newer and npm.

```bash
npm install          # install dependencies
npm run dev          # start the dev server at http://localhost:5173
npm run build        # typecheck and build for production (output in dist/)
npm run preview      # serve the production build locally
npm run typecheck    # TypeScript strict check
npm test             # Vitest unit and integration tests
npm run test:e2e     # Playwright smoke tests (starts the dev server)
npm run test:e2e:preview  # Playwright E2E against the production preview (run build first)
npm run verify       # typecheck + unit tests + production build
```

Before the first browser test run, install Chromium once:

```bash
npx playwright install chromium
```

---

## Architecture

NEUROVERSE separates four layers. The engine never imports React or the DOM, and visualization never computes scientific results.

```
src/
  app/            Application layer: router, providers, layouts, pages
    bootstrap/    registerModels.ts registers all ten built-in models for tests and tooling
  components/
    ui/           Buttons, badges, icons, figure frame, drawer, error boundary
    navigation/   Site header/footer, theme toggle, lab switcher, mobile dock
    scientific/   ExperimentWorkspace regions, ReferenceList, LabNumberField, LabHistoryPanel, RunRecordCard
    visualization/ Neural field canvas, LifPlots, StdpPlots, HopfieldGrid, WavesPlots,
                   NeurosynthPlots, CognitionPlots, BasalGangliaPlots, NeurochemPlots,
                   schematics, 3D views (lazy: NeuronSpatialView, BrainViewer3D)
  engine/         Scientific engine (no React, no DOM)
    core/         SimulationModel, validation, experiment, reproducibility, reference types
    registry/     ModelRegistry and application-wide modelRegistry
    neurons/lif/  Leaky integrate-and-fire model, parameters, protocols, validation
    synapses/stdp/       Pair-based STDP rule, all-to-all protocol, validation, model contract
    networks/hopfield/   Hebbian associative memory, energy, retrieval, seeded corruption, model contract
    learning/artificial/ Feedforward network math, Xavier init, backprop, loss, decision boundary
    networks/spiking/    Current-based synapses driving LIF output neurons through the LIF engine
    networks/rate-coding/ Constructed spike trains, half-open window counts, firing-rate estimates
    cognition/ddm/       Drift diffusion model, Euler–Maruyama, Box–Muller, statistics, timeouts
    networks/basal-ganglia/ Reduced seven-population basal ganglia rate circuit, presets, validation, model contract
    synapses/neurochem/  Release–clearance–receptor occupancy model, presets, validation, model contract
    signals/waves/       Synthetic generator, radix-2 FFT, spectrum/PSD, peaks, bands, STFT, filter
    plasticity/ statistics/
                         Reserved for future model modules
  research/       Reference registry (36 entries), brainAnatomy.ts (NEUROSCAPE data), neurotransmitterProfiles.ts,
                  principles, roadmap
  experiments/    M5 DISCOVERY layer: experiment types, model adapters (catalog.ts), execute/recompute,
                  compatible comparison, versioned JSON import/export with validation, report builder
  neuroguide/     M5 NEUROGUIDE content layer: model guides, laboratory guides (curated data modules)
  laboratories/   Shared laboratory registry + neurogenesis/, memora/, neurosynth/, cognition/, waves/,
                  neuropath/, neuroscape/ (workspace + lazy BrainViewer3D), neurochem/ workspaces,
                  controls, notes, and per-lab model registration; discovery/ (Experiment Studio,
                  library, report view, parameter fields); neuroguide/ (Scientific Companion workspace,
                  NEUROSCAPE atlas guide, reference list)
  stores/         Preference store, shared experiment history store + historyCodecs.ts, separate
                  DISCOVERY experiment library store (neuroverse.experiments), workspace store
  services/       Theme resolution and document application
  hooks/          useTheme, useMediaQuery, useReducedMotion, usePageTitle
  types/          Shared domain types (laboratories)
  utils/          Deterministic PRNG (mulberry32), citation formatting, shared formatting helpers, class names
docs/
  architecture/   overview.md, model-extension-pattern.md
  design/         design-system.md
  experiments/    experiment-schema.md, reproducibility.md
  neuroguide/     scientific-companion.md
  science/        scientific-integrity.md, model-catalog.md, lif-neuron-model.md, stdp-model.md,
                  associative-memory.md, synthetic-neural-signals.md,
                  neurosynth-artificial-network.md, neurosynth-spiking-network.md,
                  rate-vs-spike-coding.md, drift-diffusion-model.md,
                  basal-ganglia-rate-model.md, brain-anatomy-connectivity.md,
                  neurotransmission-model.md
tests/
  unit/           LIF, STDP, Hopfield, WAVES, artificial network, spiking network, rate/timing, DDM,
                  basal ganglia, NEUROCHEM, brain anatomy, neurotransmitter profiles,
                  history codecs, registries, references, theme, experiments (catalog, import/export,
                  report), research packages, two-parameter sweeps, circuit builder,
                  multichannel Signal Lab, anatomy audit, NEUROGUIDE
  integration/    Routing, navigation, accessibility, mobile navigation, ten workspaces, research
                  packages, Parameter Lab phase 2, circuit builder, Signal Lab, storage warning
  e2e/            Playwright tests: smoke flows (desktop, mobile, responsive widths), M5
                  DISCOVERY/NEUROGUIDE, M6–M13 expansion, Phase 2 flows, expanded Phase 2 axe
                  state scans, final-audit dark-theme axe state scans (axe-dark.spec.ts), and
                  WebGL NEUROSCAPE hover/fallback checks
submission/       NeuroQuest submission package: README, PROJECT_OVERVIEW, SCIENTIFIC_METHODOLOGY,
                  FEATURES, ARCHITECTURE, LIMITATIONS, SCREENSHOT_GUIDE, 16 genuine 1440×1000
                  screenshots and assets/architecture-diagram.png
```

Key decisions:

- **One registry for laboratories.** Navigation, discovery, the mobile dock, and status pages all read the same definitions.
- **One experimental layer over the real engines.** DISCOVERY model adapters (`src/experiments/catalog.ts`) describe how to read each model's actual parameters, settings, seed, metrics, stored series, and interpretation rules. Execution and recomputation call the existing engine APIs; DISCOVERY adds no model equations. The experiment library (`neuroverse.experiments`, schema 1, 24 saved experiments) is separate from run history (`neuroverse.history`, schema 1, 12 per model, 36 total).
- **Grounded, deterministic guidance.** NEUROGUIDE content lives in typed data modules plus live imports of model metadata, NEUROSCAPE anatomy data, and the verified reference registry. It makes no network calls, uses no AI service, and never invents a reference or a result.
- **One sample, honest everywhere.** A laboratory is marked available only after its engine, numerical tests, documentation, references, workspace tests, and browser tests pass. Plots show computed samples only, and any control change marks old results outdated.
- **Contracts before engine.** The M0 `SimulationModel` contract is unchanged. M3 models were added as pure engine modules with typed helpers and compact summaries; the spiking network reuses the LIF engine rather than duplicating it.
- **Lazy per-laboratory registration and code splitting.** Each workspace registers its own models (`register<Lab>Models()`) when its lazy chunk loads. There is no shared `LaboratoryPage` chunk holding all workspaces; the shared registry chunk contains only the model registry, history codecs, and small parameter/validation modules. The `lif` chunk is shared between NEUROGENESIS and NEUROSYNTH. Opening one laboratory never loads another laboratory's workspace or simulation code; Three.js loads only when the NEUROGENESIS spatial reference view or the NEUROSCAPE 3D viewer mounts.
- **Rendering stays separate from computation.** Models are pure functions. Computation is synchronous because current runs are small; playback of the LIF trace is a separate, interruptible visual reveal.
- **Explicit randomness.** Only seeded `mulberry32` is used, only when a model needs randomness (Hopfield cue flips, WAVES noise, artificial Xavier initialisation, Poisson spike trains, DDM Gaussian increments). Deterministic modes draw nothing and say so.
- **One history store, many laboratories.** `historyCodecs.ts` validates every stored entry against its model and treats storage as untrusted; LIF, MEMORA, and WAVES history is preserved.
- **Lazy loading where it matters.** Every page except the landing page is lazy. Each laboratory workspace and its engine and visualization code lives in its own chunk.

Full details: [docs/architecture/overview.md](docs/architecture/overview.md), [docs/architecture/model-extension-pattern.md](docs/architecture/model-extension-pattern.md), and the model notes in [docs/science/](docs/science/).

---

## The scientific models in brief

### NEUROGENESIS — LIF neuron

For constant current \(I\), the membrane obeys \(\tau_m\,dV/dt = -(V - V_{\mathrm{rest}}) + RI\), with exact subthreshold update \(V(t+\Delta t) = V_\infty + (V(t) - V_\infty)e^{-\Delta t/\tau_m}\), interpolated threshold crossings, reset, and a half-open refractory clamp. Details: [docs/science/lif-neuron-model.md](docs/science/lif-neuron-model.md).

### MEMORA — pair-based STDP

With \(\Delta t = t_{\mathrm{post}} - t_{\mathrm{pre}}\): \(\Delta w = +A_+ e^{-\Delta t/\tau_+}\) for \(\Delta t > 0\), \(\Delta w = -A_- e^{\Delta t/\tau_-}\) for \(\Delta t < 0\), and \(\Delta w = 0\) for \(\Delta t = 0\); then \(w_{\mathrm{new}} = \operatorname{clip}(w + \Delta w, w_{\min}, w_{\max})\). The recorded protocol uses **all-to-all pairing**, ordered by the later spike with ties by pre then post, and clips after every pair. Defaults are illustrative: \(A_\pm = 0.05\), \(\tau_\pm = 20\) ms, \(w = 0.5\), bounds \([0, 1]\), pre `[10, 30, 50]` ms, post `[25, 45, 65]` ms; the default protocol has 9 pairs (6 potentiation, 3 depression) and ends at weight ≈ 0.4992. Details: [docs/science/stdp-model.md](docs/science/stdp-model.md).

### MEMORA — associative memory (Hopfield)

Bipolar states \(s_i \in \{-1, +1\}\), weights \(w_{ij} = (1/N)\sum_\mu x_i^\mu x_j^\mu\) for \(i \ne j\) with \(w_{ii} = 0\) and \(w_{ij} = w_{ji}\), local field \(h_i = \sum_j w_{ij} s_j\), update \(s_i \leftarrow \operatorname{sign}(h_i)\) with \(h_i = 0\) keeping the current state, and energy \(E = -\frac{1}{2}\sum_{i,j} w_{ij} s_i s_j\). Asynchronous updates never increase energy at a flip under the documented tie rule; synchronous updates have no such guarantee. Exact recall is reported only when the retrieved pattern equals the target bit for bit. This is a simplified computational associative memory, not a model of human memory. Details: [docs/science/associative-memory.md](docs/science/associative-memory.md).

### NEUROSYNTH — artificial feedforward network

Fully connected input → one hidden layer → output network with sigmoid or tanh activation \(a_j = f(\sum_i w_{ji} x_i + b_j)\) in both layers, explicit loss \(L = (1/(2N))\sum_n\sum_j (a_j - y_j)^2\), backpropagation gradients, and full-batch gradient descent \(w \leftarrow w - \eta\,\partial L/\partial w\), one update per epoch. Xavier-uniform weights \(w \sim U[-L, L]\) with \(L = \sqrt{6/(\mathrm{fanIn}+\mathrm{fanOut})}\) from `mulberry32(initSeed)` in the order hidden weights, output weights; biases start at 0. Default 2–4–1 tanh XOR, \(\eta = 0.5\), 800 epochs, seed 7; reaches 100 % accuracy on XOR. Details: [docs/science/neurosynth-artificial-network.md](docs/science/neurosynth-artificial-network.md).

### NEUROSYNTH — current-based spiking network

Three input spike trains (40, 80, 120 Hz by default) drive two LIF output neurons through current-based exponential synapses, \(\tau_s\,dI_s/dt = -I_s\) and \(I_s(t^+) = I_s(t^-) + w\) with \(\tau_s = 10\) ms and weights in nA. Per step \(I_k = I_{k-1}e^{-\Delta t/\tau_s} + \sum_{t_e \in (t_{k-1}, t_k]} w\,e^{-(t_k-t_e)/\tau_s}\) is evaluated at the step end and injected over the step ending at \(t_k\) into the shared LIF engine (rest −70 mV, threshold −55 mV, reset −75 mV, \(R = 10\) MΩ, \(\tau_m = 20\) ms, \(\tau_{\mathrm{ref}} = 2\) ms); sub-step spike timing is therefore approximate. Default regular 200 ms run: 8/16/24 input spikes, 14/0 output spikes, first output-1 spike ≈ 18.64 ms. Details: [docs/science/neurosynth-spiking-network.md](docs/science/neurosynth-spiking-network.md).

### NEUROSYNTH — rate versus timing

Rate is \(r = N/(T/1000)\) spikes counted in a half-open window \([t_{\mathrm{start}}, t_{\mathrm{start}}+T)\), while timing is the spike-time set \(S = \{t_1, \ldots, t_n\}\). Regular (25, 75, …, 375 ms) and bursty (20, 30, 40, 50, 300, 310, 320, 330 ms) trains each hold 8 spikes in 400 ms, so both read 20 Hz over the whole window. In 0–100 ms the regular train reads 2 spikes / 20 Hz and the bursty train 4 spikes / 40 Hz; in 200–300 ms the bursty train reads 0 Hz. The two descriptions are complementary, not mutually exclusive. Details: [docs/science/rate-vs-spike-coding.md](docs/science/rate-vs-spike-coding.md).

### COGNITION — drift diffusion model

Continuous process \(dx = v\,dt + \sigma\,dW_t\) with boundaries \(\pm a\) and starting evidence \(x(0) = (2z - 1)a\), approximated by Euler–Maruyama \(x_{k+1} = x_k + v\,\Delta t + \sigma\sqrt{\Delta t}\,\varepsilon_k\) with Box–Muller Gaussian draws from `mulberry32(seed)` (no draws when \(\sigma = 0\)). A trial ends at the first step with \(x \ge +a\) or \(x \le -a\) (decision time \(k\Delta t\)); reaction time is \(DT + t_{er}\); a trial that reaches no boundary by the maximum duration times out and is excluded from time statistics. Defaults: \(v = 1.2\) ev/s, \(\sigma = 1.5\) ev/√s, \(a = 1.2\) ev, \(z = 0.5\), \(t_{er} = 250\) ms, 100 trials, seed 42, \(\Delta t = 1\) ms, max 2000 ms; the default run gives 81 upper, 17 lower, 2 timeouts, mean DT 553.11 ms, mean RT 803.11 ms, trial 1 upper at DT 1256 ms / RT 1506 ms. Details: [docs/science/drift-diffusion-model.md](docs/science/drift-diffusion-model.md).

### NEUROPATH — reduced basal ganglia rate circuit

Seven populations with \(\tau_i\,dr_i/dt = -r_i + \max(0, \sum_j w_{ij} r_j + I_i)\), eleven sign-fixed connections, and five parameters: cortical input \(u\), direct gain \(g_{D1}\), indirect gain \(g_{D2}\), STN drive \(g_{STN}\), and effective dopamine modulation \(d\) (scaling cortical drive to direct striatum by \(d\) and to indirect striatum by \(1.5 - 0.5d\)). Explicit Euler with integer step counts. Defaults: \(u = g_{D1} = g_{D2} = g_{STN} = d = 1\), \(\Delta t = 1\) ms, 1000 ms, \(r(0) = 0\); the baseline settles at cortex 1.288, direct 0.902, indirect 0.770, GPe 0.330, STN 0.808, GPi/SNr 0.529, thalamus 0.577 a.u. The reduced-dopamine preset (\(d = 0.35\)) raises GPi/SNr output to ≈ 1.094 and lowers thalamus to ≈ 0.125. Deterministic, not a model of Parkinson's disease. Details: [docs/science/basal-ganglia-rate-model.md](docs/science/basal-ganglia-rate-model.md).

### NEUROSCAPE — bridge between anatomy labels and data

NEUROSCAPE has no equation and no model registration. It is a curated dataset (`BRAIN_REGIONS`, `BRAIN_CONNECTIONS`, `BRAIN_GUIDED_PATHS`) plus a lazy React Three Fiber viewer and an accessible list-based explorer. Connections are typed anatomical, simplified educational pathway, or functional association, and every entry states its limits. Details: [docs/science/brain-anatomy-connectivity.md](docs/science/brain-anatomy-connectivity.md).

### NEUROCHEM — release, clearance, and receptor occupancy

\(dC/dt = R(t) - k_c\,C\) with a half-open rectangular pulse \(R(t) = R\) on \([t_{on}, t_{on} + T_p)\) and \(\theta = C/(K_d + C)\). Each step is solved exactly, splitting intervals at pulse edges. Defaults: \(R = 2\) a.u./s, \(t_{on} = 100\) ms, \(T_p = 50\) ms, \(k_c = 2\) /s, \(K_d = 0.5\) a.u., \(\Delta t = 1\) ms, 2000 ms. Default run: peak 0.09516 a.u. at 150 ms, peak occupancy 15.99%, half-recovery 497 ms, final concentration 0.002353 a.u. All values are in arbitrary model units; the six neurotransmitter profiles and receptor guide are teaching content, not model parameters. Details: [docs/science/neurotransmission-model.md](docs/science/neurotransmission-model.md).

### WAVES — synthetic signals and spectral analysis

\(x(t_n) = \sum_k A_k \sin(2\pi f_k t_n + \phi_k) + \varepsilon(t_n)\) at \(t_n = n/f_s\) with \(N = f_s T\) a power of two, and optional seeded Gaussian noise from Box–Muller using `mulberry32`. A periodic window precedes a radix-2 FFT. The single-sided amplitude spectrum is \(c_k|X[k]|/(N\cdot\mathrm{CG})\), and the single-sided PSD is \(c_k|X[k]|^2/(f_s\sum w[n]^2)\) in mV²/Hz. The spectrogram is an STFT (Hann, 0.5 s window, 0.125 s hop). Every generated signal is synthetic and labeled **Synthetic signal · Educational model · Not clinical EEG**. Details: [docs/science/synthetic-neural-signals.md](docs/science/synthetic-neural-signals.md).

---

## Design system

NEUROVERSE uses **Scientific Editorialism**: a research-publication and scientific-instrument aesthetic built on warm paper (`#F3F0E8`), deep graphite (`#18252B`), neural jade (`#668C87`), and signal orange (`#E58A55`), with a separately designed dark theme. Typography pairs Instrument Serif (editorial display), DM Sans (interface), and IBM Plex Mono (measurements, equations, data). Lists and figures use hairline rules and whitespace instead of nested cards.

Full details: [docs/design/design-system.md](docs/design/design-system.md).

---

## Limitations and synthetic versus real data

- **Synthetic data are not recordings.** WAVES signals are sums of sinusoids plus optional seeded noise, not EEG or patient recordings. DDM trials are simulated evidence accumulation, not participant data. Artificial-network teaching sets and NeuroChallenges scores are constructed or computed, not human measurements.
- **Simplified models, not clinical or research-grade simulators.** LIF, STDP, Hopfield, artificial and spiking networks, rate-versus-timing, DDM, NEUROPATH, and NEUROCHEM each implement a deliberately narrow teaching model with documented assumptions. They must not be used for diagnosis, prognosis, treatment, or original scientific claims.
- **Schematic anatomy.** NEUROSCAPE is a simplified 3D schematic with 10 lumped regions and 18 typed curated connections. It is not an atlas, scan, connectome, or surgical reference, and lobe boundaries and deep volumes are display geometry only.
- **Arbitrary units.** NEUROCHEM concentrations, release magnitudes, and \(K_d\) are in arbitrary model units, not doses or measured concentrations. NEUROPATH reports normalised model activity, not firing rates or clinical measurements.
- **Reproducibility has a scope.** Seeded runs repeat with the same configuration and runtime, but bit-identical output across platforms, browsers, or engine versions is not guaranteed. Imported results remain stored data until explicitly recomputed.
- **Local-only state and no backend.** Histories, libraries, protocols, sweeps, preferences, and challenge progress live in browser storage. There are no accounts, cloud sync, leaderboards, or server-side computation. If browser storage is full or blocked, the app keeps working in memory and shows a persistent warning that changes are only held in memory, may be lost after a reload or when the browser closes, and can be exported from the library or sweep tools where supported. The warning retries failed writes on focus, visibility and storage events and through a manual button, and reports recovery when saving works again.
- **No AI generation.** NEUROGUIDE explanations are curated, deterministic, and local; no network call, API key, or language model is used.

---

## Scientific integrity

- Simulations are simplified models.
- Synthetic signals are not real patient EEG; WAVES shows **Synthetic signal · Educational model · Not clinical EEG** in every state.
- Artificial networks are inspired by biology but are not models of the brain; spiking networks and rate/timing examples are small hand-built circuits and constructed spike trains.
- Drift-diffusion parameters are fitted constructs, not direct measures of traits, and simulated trials are not data from participants. Timeouts are never forced to a boundary.
- Educational neurological models are not diagnostic tools. NEUROPATH is a reduced rate circuit, not a model of Parkinson's disease, and data from it are not patient data.
- NEUROSCAPE is a simplified schematic explorer, not an atlas, scan, connectome, or surgical reference; functional associations are labelled as not anatomical.
- NEUROCHEM concentrations, \(K_d\), and release magnitudes are in arbitrary model units, not measured doses or concentrations; nothing in NEUROCHEM is medical advice.
- Model limitations must be documented next to results.
- Scientific claims require credible references, checked before they are listed.
- Results must never be fabricated. No curve is shown before a run, and stale results are marked outdated.
- Converging to a pattern is not the same as recalling the target.

Full policy: [docs/science/scientific-integrity.md](docs/science/scientific-integrity.md).

---

## Milestones

| Milestone | Scope | Status |
|-----------|-------|--------|
| **M0** | Product foundation and application architecture | Complete |
| **M1** | NEUROGENESIS: leaky integrate-and-fire neuron with live plots, editable parameters, reproducibility record, and local history | Complete |
| **M2** | MEMORA (STDP studio, Hopfield associative memory, research notes) and WAVES (synthetic signals, FFT/PSD, bands, spectrogram, filtering) | Complete |
| **M3** | NEUROSYNTH (artificial feedforward network, current-based spiking network, rate vs timing) and COGNITION (drift diffusion model), documentation, local history for all M3 runs | Complete |
| **M4** | NEUROPATH (reduced basal ganglia rate circuit), NEUROSCAPE (3D brain anatomy and connectivity explorer), NEUROCHEM (release–clearance–occupancy model with neurotransmitter profiles and receptor guide), documentation, local history for both new models | Complete |
| **M5** | DISCOVERY (Experiment Studio, separate 24-record experiment library, compatible comparison, versioned JSON export/import with strict validation and archived unavailable versions, recomputation, Markdown and print-friendly A–G reports) and NEUROGUIDE (deterministic guides for all ten models and ten laboratories, NEUROSCAPE atlas notes, searchable verified references, contextual Guide links) | Complete |
| **M6** | Parameter Lab in DISCOVERY: allowlisted one-dimensional sweeps over all ten models, real engine execution, fixed or incrementing seed policy, finite-difference sensitivity, and a versioned sweep library | Complete |
| **M7** | Neural Network Playground in NEUROSYNTH: live architecture, forward pass, gradients, epoch training, and explicit comparison with spiking and rate/timing demonstrations | Complete |
| **M8** | Neural Signal Lab in WAVES: multi-channel synthetic signals, mixing, spectra, spectrogram comparison, filtering, noise experiments, and synthetic event-related averaging | Complete |
| **M9** | NeuroChallenges: eight objective-validated challenges with a local progress store and guided explanations | Complete |
| **M10** | Experiment Designer in DISCOVERY: versioned research protocols that prepopulate studio configurations without running models | Complete |
| **M11** | Comparison Studio in DISCOVERY: compatible experiment and sweep comparisons with refusal rules, derived statistics, and provenance warnings | Complete |
| **M12** | Research Report Studio in DISCOVERY: optional protocol, comparison, sweep, and analyst-note sections over the A–G report, with extended JSON export | Complete |
| **M13** | NEUROATLAS in NEUROSCAPE: keyboard region navigation, connection grouping and type filters, step-through guided tours, directional arrows, and contextual links | Complete |
| **Phase 2** | Reproducible research packages; multi-seed replicate statistics, uncertainty bands, and two-parameter grids in Parameter Lab; Signal Lab channel metadata, cross-correlation, JSON/CSV transfer, and packages; NEUROPATH circuit builder with library and packages; NEUROSCAPE structure classes, display-coordinate caveats, hover label, audit panel, and keyboard tour refinement | Complete |

---

## Documentation

- [README.md](README.md) — this file
- [docs/architecture/overview.md](docs/architecture/overview.md) — layers, routes, state, types, registries, testing
- [docs/architecture/model-extension-pattern.md](docs/architecture/model-extension-pattern.md) — how scientific models are added, with LIF, STDP, Hopfield, WAVES, the four M3 models, and both M4 models as worked examples (M5 adds no new model)
- [docs/design/design-system.md](docs/design/design-system.md) — visual identity, tokens, components, motion, accessibility
- [docs/science/scientific-integrity.md](docs/science/scientific-integrity.md) — scientific rules every laboratory must follow, reference verification table, M1–M5 compliance
- [docs/experiments/experiment-schema.md](docs/experiments/experiment-schema.md) — M5 experiment record schema, separate library storage, validation and provenance rules
- [docs/experiments/reproducibility.md](docs/experiments/reproducibility.md) — reproducibility rules, JSON export envelope, import safety, compatible comparison, report contents and print output
- [docs/experiments/research-packages.md](docs/experiments/research-packages.md) — reproducible research package schema, configuration hash, origin/recompute rules, import validation, limits, and tests
- [submission/README.md](submission/README.md) — NeuroQuest submission package entry point: overview, methodology, features, architecture, limitations, screenshot guide, 16 genuine screenshots and the architecture diagram
- [docs/neuroguide/scientific-companion.md](docs/neuroguide/scientific-companion.md) — NEUROGUIDE content sources, model and laboratory guides, NEUROSCAPE atlas notes, references policy
- [docs/science/model-catalog.md](docs/science/model-catalog.md) — all ten registered models at a glance: IDs, versions, equations, settings, outputs, guides
- [docs/science/lif-neuron-model.md](docs/science/lif-neuron-model.md) — LIF equations, numerical method, protocols, output format, history, tests, limitations
- [docs/science/stdp-model.md](docs/science/stdp-model.md) — pair-based STDP equations, defaults, pairing convention, clipping, reproducibility, tests, limitations
- [docs/science/associative-memory.md](docs/science/associative-memory.md) — Hopfield architecture, equations, energy guarantee, seeded corruption, metrics, limits vs human memory
- [docs/science/synthetic-neural-signals.md](docs/science/synthetic-neural-signals.md) — signal generation, FFT/PSD definitions, windows, peaks, bands, filter, STFT, validation, limitations
- [docs/science/neurosynth-artificial-network.md](docs/science/neurosynth-artificial-network.md) — architecture, forward pass, loss, backpropagation, Xavier initialisation, XOR and two-cluster sets, decision boundary, tests, limitations
- [docs/science/neurosynth-spiking-network.md](docs/science/neurosynth-spiking-network.md) — current-based synapses, LIF reuse, discrete recurrence, input trains, raster and traces, tests, limitations
- [docs/science/rate-vs-spike-coding.md](docs/science/rate-vs-spike-coding.md) — firing-rate definition, half-open windows, constructed trains, reference sweep, complementarity of rate and timing
- [docs/science/drift-diffusion-model.md](docs/science/drift-diffusion-model.md) — SDE, Euler–Maruyama, seeded Box–Muller, boundaries, starting point, non-decision time, timeouts, statistics, tests, limitations
- [docs/science/basal-ganglia-rate-model.md](docs/science/basal-ganglia-rate-model.md) — NEUROPATH equations, 7 populations, 11 connections, effective dopamine modulation, presets, defaults, verification, limits (not a Parkinson's model)
- [docs/science/brain-anatomy-connectivity.md](docs/science/brain-anatomy-connectivity.md) — NEUROSCAPE's 10 regions, 18 typed connections, 5 guided paths, 3D viewer, fallback navigator, assumptions and limits (not a simulation, no history)
- [docs/science/neurotransmission-model.md](docs/science/neurotransmission-model.md) — NEUROCHEM release–clearance–occupancy equations, exact step integration, parameters, presets, neurotransmitter profiles, receptor assumptions, limits

---

## Verification

NEUROVERSE 1.0, including the five Phase 2 research-expansion tracks and the final submission audit, was verified with the following final commands:

- `npm run verify` (exit 0): TypeScript strict typecheck; **480 Vitest tests across 65 files** (367 unit in 41 files, 113 integration in 24 files); production build with Vite 8.4.6 (269 modules, built in under 1 s). The only logged warning is Node's `THREE_CJS_DEPRECATED` deprecation warning during jsdom tests; the build emitted no warnings.
- `npx playwright test --reporter=line` (exit 0): **81 Chromium browser tests passed** across `tests/e2e/smoke.spec.ts` (23), `tests/e2e/m5.spec.ts` (11), `tests/e2e/m6-m13.spec.ts` (8), `tests/e2e/phase2.spec.ts` (6), `tests/e2e/axe.spec.ts` (21), `tests/e2e/axe-phase2.spec.ts` (6), `tests/e2e/axe-dark.spec.ts` (4), and `tests/e2e/neuroscape-hover.spec.ts` (2). Coverage includes desktop, mobile (390 × 844), responsive widths 360, 390, 430, 768, and 1280 px, keyboard and theme behaviour, lazy-chunk and Three.js isolation, synthetic labels, Phase 2 flows (research packages, parameter grids and multi-seed statistics, Signal Lab metadata/cross-correlation/packages, Circuit Builder, NEUROSCAPE structure/audit/tour keys), browser-level WebGL NEUROSCAPE hover labels, click selection, drag-to-rotate and the non-WebGL fallback, expanded Phase 2 and final-audit dark-theme accessibility state scans, and no horizontal page overflow.
- `npx playwright test --config playwright.preview.config.ts --reporter=line` (exit 0): **81 Chromium browser tests passed** against the production preview server serving the `dist/` build from `npm run verify`.
- Automated accessibility regression tests use `@axe-core/playwright` with WCAG 2.2 A/AA tags, no excludes and no rule suppressions. The three axe suites run **145 scans** (102 in `axe.spec.ts`, 37 in `axe-phase2.spec.ts`, 6 in `axe-dark.spec.ts`) across public pages, all ten laboratories, mobile layouts, the navigation drawer, keyboard-focused controls, validation errors, NEUROSCAPE selections, tab panels, a challenge result, experiment comparison, delete confirmation, a full report view, storage-write warnings, and expanded Phase 2 states: Research Packages (empty, populated, inspector, imported, archived, import error, delete dialog), Parameter Lab (1D multi-seed results, 2D completed grid, failed grid cell, delete dialog), Signal Lab (two- and four-channel configuration, results, import error), Circuit Builder (baseline, selected population, selected connection, validation error, results, delete dialog), and NEUROSCAPE (3D viewer, hover label, selected deep region, guided tour, audit panel, non-WebGL fallback) in light and dark themes. The final-audit `axe-dark.spec.ts` adds 6 dark-theme scans for states that lacked dark coverage: Research Packages populated library and original inspector; Signal Lab four-channel results and import error; Circuit Builder selected population and rejected-edit validation error; NEUROSCAPE selected region with audit panel. Final result: zero violations. These checks do not certify screen-reader support, and states outside the automated coverage were reviewed only through the other tests and manual spot checks.
- Responsive QA: a separate 360 px browser pass (14 states in light and dark, 28 captures: Research Packages empty, populated and inspector; Parameter Lab multi-seed 1D sweep and 2D grid; Signal Lab two-channel, four-channel and four-channel cross-correlation results; Circuit Builder baseline, selected node and results; NEUROSCAPE 3D viewer, guided tour and WebGL fallback) was captured and inspected manually: 0 px horizontal page overflow, no console errors, no genuine defects. Wide tables scroll inside labelled focusable regions, and long native select labels truncate visually.
- Build sizes: `DiscoveryWorkspace` 375.22 kB (gzip 90.33), `NeurosynthWorkspace` 150.55 (37.70), `NeuroguideWorkspace` 131.47 (39.16), `WavesWorkspace` 127.65 (32.86), shared `researchPackageStore` chunk 118.36 (32.72), `MemoraWorkspace` 107.66 (29.82), `NeuropathWorkspace` 93.87 (24.76), `NeuroChallengesWorkspace` 83.56 (26.33), `NeurogenesisWorkspace` 64.10 (18.27), `NeurochemWorkspace` 55.94 (15.48), `NeuroscapeWorkspace` 43.65 (11.36), `CognitionWorkspace` 42.30 (12.48), lazy `BrainViewer3D` 16.27 (6.37), shared `index` 401.41 (127.06), lazy Three.js/React Three Fiber chunk 924.66 (243.14), CSS 58.12 (11.50).

See `docs/architecture/overview.md` and the individual science notes for test coverage and numerical methods.

---

© 2026 NEUROVERSE. An independent student project for education and research. Not a medical device.
