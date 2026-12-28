# NEUROVERSE

**The Science of Intelligence, Explored.**

NEUROVERSE is an interactive computational neuroscience and biological intelligence laboratory that runs in the browser. It is a serious environment for exploring neurons, neural networks, memory, learning, cognition, brain systems, neural signals, neurotransmitters, and biological intelligence. It is not a generic dashboard, an AI chatbot, or a set of disconnected educational pages.

> **Status: Milestone M4 — NEUPATH (NEUROPATH, NEUROSCAPE, NEUROCHEM).** Eight laboratories are open today. Five run registered scientific models in the browser: **NEUROGENESIS** (leaky integrate-and-fire neuron, `neurogenesis-lif` v1.0.0), **MEMORA** (pair-based STDP studio `memora-stdp` v1.0.0, Hopfield-style associative memory `memora-hopfield` v1.0.0, and shared memory research notes), **NEUROSYNTH** (artificial feedforward network `neurosynth-artificial-network` v1.0.0, current-based spiking network `neurosynth-spiking-network` v1.0.0, and rate-versus-timing comparison `neurosynth-rate-vs-timing` v1.0.0), **COGNITION** (drift diffusion model `cognition-ddm` v1.0.0), and **WAVES** (synthetic neural-like signals and spectral analysis, `waves-synthetic-spectrum` v1.0.0). **NEUPATH** adds **NEUROPATH** (reduced basal ganglia rate circuit, `neuropath-basal-ganglia` v1.0.0), **NEUROSCAPE** (a 3D brain anatomy and connectivity explorer that is not a simulation model and keeps no history), and **NEUROCHEM** (release–clearance–receptor occupancy model `neurochem-release-occupancy` v1.0.0 with six neurotransmitter profiles and a receptor guide). Every computational run keeps a reproducibility record and local history; reopening a run recomputes it and checks the result. The M0 foundation and the M1–M3 workspaces are preserved. DISCOVERY and NEUROGUIDE remain in development.

---

## The ten laboratories

All ten laboratories live in one shared registry (`src/laboratories/registry.ts`). Every entry declares its real availability.

| # | Laboratory | Scientific category | What it covers | Status |
|---|------------|---------------------|----------------|--------|
| 01 | **NEUROGENESIS** | Cellular & Circuit Neuroscience | Neurons, synapses, electrical activity, and neural networks | **Available · M1** — LIF neuron simulation, computed plots, history and comparison |
| 02 | **MEMORA** | Learning & Memory | Memory, learning, synaptic plasticity, and associative recall | **Available · M2** — STDP studio, Hopfield associative memory, research notes, history |
| 03 | **NEUROSYNTH** | Biological & Artificial Networks | Biological neural networks compared with artificial neural networks | **Available · M3** — artificial feedforward network, current-based spiking network, rate vs timing, history |
| 04 | **COGNITION** | Cognitive Neuroscience | Attention, perception, evidence accumulation, and decision-making | **Available · M3** — drift diffusion model, single trial and multi-trial statistics, history |
| 05 | **NEUROPATH** | Computational Neurology · Educational | Educational computational models of neurological conditions | **Available · M4** — reduced basal ganglia rate circuit, presets, effective connectivity, comparison, history |
| 06 | **NEUROSCAPE** | Neuroanatomy & Connectomics | Interactive exploration of brain anatomy and connectivity | **Available · M4** — 3D brain explorer: 10 regions, 18 typed connections, 5 guided paths (not a simulation, no history) |
| 07 | **WAVES** | Neural Signals & Electrophysiology | Neural signals, simulated EEG, and frequency analysis | **Available · M2** — synthetic signals, FFT/PSD, bands, spectrogram, filtering, history |
| 08 | **NEUROCHEM** | Molecular & Synaptic Neuroscience | Neurotransmitters, receptors, and synaptic communication | **Available · M4** — release–clearance–occupancy model, neurotransmitter profiles, receptor guide, history |
| 09 | **DISCOVERY** | Research Methods & Reproducibility | Experiment design, simulation configuration, and reproducible research | In development · M5 |
| 10 | **NEUROGUIDE** | Scientific Explanation & Reference | Scientific explanations, model interpretation, and research references | In development · M5 |

"Available" means the experiment runs a registered model today. "In development" means only planned scope exists; the route opens an honest status page, not a fake tool.

---

## What exists in M4

**NEUPATH — NEUROPATH, NEUROSCAPE, NEUROCHEM**

- **NEUROPATH — reduced basal ganglia rate circuit.** Seven populations (cortex, direct striatum, indirect striatum, GPe, STN, GPi/SNr, thalamus) with \(\tau_i\,dr_i/dt = -r_i + \max(0, \sum_j w_{ij} r_j + I_i)\), integrated by explicit Euler. Eleven sign-fixed connections; five parameters (cortical input \(u\), direct gain \(g_{D1}\), indirect gain \(g_{D2}\), STN drive \(g_{STN}\), effective dopamine modulation \(d\)); timestep and duration. Five presets: Baseline, Reduced dopamine modulation (\(d = 0.35\)), Stronger direct-pathway drive, Weaker direct-pathway drive, Stronger indirect-pathway drive. Figures: activity over time, effective connectivity from the run's parameters, and the selected population. Results: summary metrics, all-population table, reproducibility record, shared history with reopen and compare. Validated ranges (\(\Delta t\) 0.25–2 ms, duration 100–5000 ms, integer step count, ≤ 20,000 steps). Deterministic (`randomness: 'deterministic'`, seed 0 for schema compatibility). Default baseline settles at GPi/SNr output 0.529 a.u. and thalamus 0.577 a.u. It is an educational circuit model, **not** a model of Parkinson's disease and not for clinical use. Details: [docs/science/basal-ganglia-rate-model.md](docs/science/basal-ganglia-rate-model.md).
- **NEUROSCAPE — 3D brain anatomy and connectivity explorer.** Ten regions (four cortical lobes, cerebellum, brainstem, hippocampus, amygdala, thalamus, basal ganglia) drawn as simplified ellipsoids, two midline and eight bilateral, with locations, functions, nuance notes, and checked references. Eighteen connection entries in three explicit types: 14 anatomical, 3 simplified educational pathways, and 1 functional association (hippocampus · parietal lobe, explicitly not a direct anatomical edge). Five guided paths (basal ganglia loop, visual streams, cerebellar loop, hippocampal loop, amygdala network). Region search, group filter, region and connection lists, detail panel, lazy-loaded React Three Fiber viewer (Three.js only on demand), zoom and Reset view, highlighted connection tubes, rendering on demand, reduced-motion behaviour, light/dark themes, WebGL fallback, and a complete non-3D navigator. **NEUROSCAPE is not a simulation model:** it has no model-registry entry, computes no run, and stores no history. Details: [docs/science/brain-anatomy-connectivity.md](docs/science/brain-anatomy-connectivity.md).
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

**Preserved from M0–M3**

- NEUROGENESIS (LIF neuron), MEMORA (STDP studio, Hopfield associative memory, memory research notes), NEUROSYNTH (artificial network, spiking network, rate vs timing), COGNITION (DDM), and WAVES (synthetic signals, FFT/PSD, bands, spectrogram, filtering) are unchanged in behaviour.
- **One shared history store** (`localStorage['neuroverse.history']`, schema version 1): entries are discriminated by model and laboratory, validated with each model's own validators, and capped at **12 per model and 36 in total** (so eight open laboratories hold at most 12 records per each of the ten models, 36 total; NEUROSCAPE has no model and writes nothing). Existing LIF, MEMORA, NEUROSYNTH, COGNITION, and WAVES entries are preserved, including legacy entries without the discriminant fields.
- **Ten registered models** (all v1.0.0): `neurogenesis-lif`, `memora-stdp`, `memora-hopfield`, `neurosynth-artificial-network`, `neurosynth-spiking-network`, `neurosynth-rate-vs-timing`, `cognition-ddm`, `neuropath-basal-ganglia`, `neurochem-release-occupancy`, and `waves-synthetic-spectrum`. Models register themselves lazily from the workspace chunk that owns them (`register<Lab>Models()`), so opening NEUROGENESIS never downloads NEUROSYNTH, NEUROPATH, or NEUROCHEM code. NEUROSCAPE registers no model.
- **36 verified research references** (19 from M0, 8 added for M2, 5 added for M3, and 4 added and checked for M4: `albin-1989`, `delong-1990`, `gerfen-surmeier-2011`, and `purves-neuroscience`; M4 models and NEUROSCAPE also cite existing checked entries such as `kandel-2021`, `destexhe-1994`, `gerstner-2014`, and `dayan-abbott-2001`).
- The shared history panel header states the actual policy: **up to 12 kept per model · 36 total**.
- The MEMORA STDP pair table has a compact mobile list layout at widths below the `md` breakpoint; the desktop table is kept at `md` and wider. Both show the same pair information.
- M0 foundation retained: landing, discovery, workspace shell, laboratory switcher, theme control, mobile bottom dock, honest status pages for the two laboratories in development (DISCOVERY and NEUROGUIDE), science/research/about/documentation pages, draft legal pages, light/dark themes, reduced-motion support, and no horizontal page overflow at 360, 390, 430, 768, and 1280 px.

**Not built yet (by design)**

- DISCOVERY and NEUROGUIDE remain in development (planned for M5).
- No rhythmic-loop experiment, Parkinson's disease model, or clinical interpretation in NEUROPATH; M4 ships one reduced rate circuit with an educational scope and cautious wording.
- No learning or plasticity in the basal ganglia circuit, no spiking or oscillatory dynamics, and no anatomy or patient data.
- No connectome, scan viewer, or tractography in NEUROSCAPE; the explorer has 10 schematic regions and 18 typed curated connections, not whole-brain coverage.
- No drug, dose, pharmacokinetic, or receptor-kinetics model in NEUROCHEM; the transmission model is a single release pulse with first-order clearance and equilibrium occupancy in arbitrary units.
- No learning in spiking networks, coding-efficiency sweeps, competing evidence accumulators, or attention/gain modulation; these are planned for M6.
- No Jansen–Rit cortical column model, sampling/windowing sweeps, pattern-capacity sweeps, or excitatory–inhibitory circuits; these are planned for M6. The Jansen–Rit reference in the registry is tagged for that future WAVES model and is not used by WAVES today.
- No triplet, nearest-neighbour, or weight-dependent STDP variants; only the documented pair rule and all-to-all protocol are implemented.
- No export/import of records, accounts, cloud sync, backend, database, or external AI service.
- No Web Workers; all current runs complete synchronously.
- No clinical EEG, patient data, or diagnostic interpretation; artificial networks are not presented as models of the brain, drift-diffusion simulations are not data from participants, and NEUROPATH is not a model of Parkinson's disease.

---

## Technology stack

- **React 19** + **TypeScript 7** in strict mode
- **Vite 8** for development and production builds
- **Tailwind CSS v4** with CSS-first design tokens
- **React Router 7** (data router, lazy routes)
- **Zustand 5** for lightweight state (persisted preferences, persisted local experiment history, ephemeral workspace state)
- **Three.js** + **React Three Fiber 9** for spatial visualizations, loaded only on demand
- **D3 scales** (`d3-scale`) for scientific plot axes
- **Fontsource**: Instrument Serif, DM Sans, IBM Plex Mono (self-hosted)
- **Vitest 5** + Testing Library for unit and integration tests
- **Playwright** for browser smoke tests

No dependencies were added in M2, M3, or M4. The FFT, STFT spectrogram, filter, STDP rule, Hopfield network, artificial network and backpropagation, spiking network, rate/timing comparison, drift diffusion model, basal ganglia rate circuit, release–clearance–occupancy model, and the NEUROSCAPE region and connection data are implemented in the project's own pure TypeScript modules (Three.js and React Three Fiber were already project dependencies and are reused by the lazy NEUROSCAPE viewer).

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
  laboratories/   Shared laboratory registry + neurogenesis/, memora/, neurosynth/, cognition/, waves/,
                  neuropath/, neuroscape/ (workspace + lazy BrainViewer3D), neurochem/ workspaces,
                  controls, notes, and per-lab model registration
  stores/         Preference store, shared experiment history store + historyCodecs.ts, workspace store
  services/       Theme resolution and document application
  hooks/          useTheme, useMediaQuery, useReducedMotion, usePageTitle
  experiments/    Reserved for experiment definitions
  types/          Shared domain types (laboratories)
  utils/          Deterministic PRNG (mulberry32), citation formatting, class names
docs/
  architecture/   overview.md, model-extension-pattern.md
  design/         design-system.md
  science/        scientific-integrity.md, lif-neuron-model.md, stdp-model.md,
                  associative-memory.md, synthetic-neural-signals.md,
                  neurosynth-artificial-network.md, neurosynth-spiking-network.md,
                  rate-vs-spike-coding.md, drift-diffusion-model.md,
                  basal-ganglia-rate-model.md, brain-anatomy-connectivity.md,
                  neurotransmission-model.md
tests/
  unit/           LIF, STDP, Hopfield, WAVES, artificial network, spiking network, rate/timing, DDM,
                  basal ganglia, NEUROCHEM, brain anatomy, neurotransmitter profiles,
                  history codecs, registries, references, theme
  integration/    Routing, navigation, accessibility, mobile navigation, eight workspaces
  e2e/            Playwright smoke tests (desktop, mobile, responsive widths)
```

Key decisions:

- **One registry for laboratories.** Navigation, discovery, the mobile dock, and status pages all read the same definitions.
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

Three input spike trains (40, 80, 120 Hz by default) drive two LIF output neurons through current-based exponential synapses, \(\tau_s\,dI_s/dt = -I_s\) and \(I_s(t^+) = I_s(t^-) + w\) with \(\tau_s = 10\) ms and weights in nA. Per step \(I_k = I_{k-1}e^{-\Delta t/\tau_s} + \sum_{t_e \in (t_{k-1}, t_k]} w\,e^{-(t_k-t_e)/\tau_s}\) is held constant and injected into the shared LIF engine (rest −70 mV, threshold −55 mV, reset −75 mV, \(R = 10\) MΩ, \(\tau_m = 20\) ms, \(\tau_{\mathrm{ref}} = 2\) ms). Default regular 200 ms run: 8/16/24 input spikes, 14/0 output spikes, first output-1 spike ≈ 18.64 ms. Details: [docs/science/neurosynth-spiking-network.md](docs/science/neurosynth-spiking-network.md).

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
| **M4** | NEUPATH: NEUROPATH (reduced basal ganglia rate circuit), NEUROSCAPE (3D brain anatomy and connectivity explorer), NEUROCHEM (release–clearance–occupancy model with neurotransmitter profiles and receptor guide), documentation, local history for both new models | Complete |
| **M5** | DISCOVERY (experiment designer, export) and NEUROGUIDE (model notes, guided interpretation) | Planned |
| **M6** | Extended models: excitatory–inhibitory balance and recurrent spiking circuits in NEUROGENESIS, Jansen–Rit cortical column and alpha rhythm plus sampling/windowing sweeps in WAVES, pattern-capacity and interference sweeps in MEMORA, learning in spiking networks and coding-efficiency sweep in NEUROSYNTH, competing accumulators and attention/gain modulation in COGNITION | Planned |

---

## Documentation

- [README.md](README.md) — this file
- [docs/architecture/overview.md](docs/architecture/overview.md) — layers, routes, state, types, registries, testing
- [docs/architecture/model-extension-pattern.md](docs/architecture/model-extension-pattern.md) — how scientific models are added, with LIF, STDP, Hopfield, WAVES, the four M3 models, and both M4 models as worked examples
- [docs/design/design-system.md](docs/design/design-system.md) — visual identity, tokens, components, motion, accessibility
- [docs/science/scientific-integrity.md](docs/science/scientific-integrity.md) — scientific rules every laboratory must follow, reference verification table, M1–M4 compliance
- [docs/science/lif-neuron-model.md](docs/science/lif-neuron-model.md) — LIF equations, numerical method, protocols, output format, history, tests, limitations
- [docs/science/stdp-model.md](docs/science/stdp-model.md) — pair-based STDP equations, defaults, pairing convention, clipping, reproducibility, tests, limitations
- [docs/science/associative-memory.md](docs/science/associative-memory.md) — Hopfield architecture, equations, energy guarantee, seeded corruption, metrics, limits vs human memory
- [docs/science/synthetic-neural-signals.md](docs/science/synthetic-neural-signals.md) — signal generation, FFT/PSD definitions, windows, peaks, bands, filter, STFT, validation, limitations
- [docs/science/neurosynth-artificial-network.md](docs/science/neurosynth-artificial-network.md) — architecture, forward pass, loss, backpropagation, Xavier initialisation, XOR and two-cluster sets, decision boundary, tests, limitations
- [docs/science/neurosynth-spiking-network.md](docs/science/neurosynth-spiking-network.md) — current-based synapses, LIF reuse, discrete recurrence, input trains, raster and traces, tests, limitations
- [docs/science/rate-vs-spike-coding.md](docs/science/rate-vs-spike-coding.md) — firing-rate definition, half-open windows, constructed trains, reference sweep, complementarity of rate and timing
- [docs/science/drift-diffusion-model.md](docs/science/drift-diffusion-model.md) — SDE, Euler–Maruyama, seeded Box–Muller, boundaries, starting point, non-decision time, timeouts, statistics, tests, limitations
- [docs/science/basal-ganglia-rate-model.md](docs/science/basal-ganglia-rate-model.md) — NEUPATH equations, 7 populations, 11 connections, effective dopamine modulation, presets, defaults, verification, limits (not a Parkinson's model)
- [docs/science/brain-anatomy-connectivity.md](docs/science/brain-anatomy-connectivity.md) — NEUROSCAPE's 10 regions, 18 typed connections, 5 guided paths, 3D viewer, fallback navigator, assumptions and limits (not a simulation, no history)
- [docs/science/neurotransmission-model.md](docs/science/neurotransmission-model.md) — NEUROCHEM release–clearance–occupancy equations, exact step integration, parameters, presets, neurotransmitter profiles, receptor assumptions, limits

---

## Verification

M4 was verified with `npm run typecheck`, **295 Vitest unit and integration tests across 31 files** (228 unit in 20 files, 67 integration in 11 files), a production build, and **22 Playwright browser tests** at desktop (1280 × 900), mobile (390 × 844), and responsive widths 360, 390, 430, 768, and 1280 px (including console-error and horizontal-overflow checks for all eight open laboratories, lazy-chunk isolation, 3D viewer behaviour, and history wording). See `docs/architecture/overview.md` for the test inventory and the individual science notes for numerical test coverage.

---

© 2026 NEUROVERSE. An independent student project for education and research. Not a medical device.
