/**
 * Speaker notes, alt text and metadata for the NEUROVERSE submission deck.
 * Consumed by build.cjs. Facts match submission/*.md and the repository.
 */

const DECK = {
  title: 'NEUROVERSE — The Science of Intelligence, Explored.',
  subject: 'NeuroQuest — Exploring the Science of the Mind · Submission presentation',
  author: 'NEUROVERSE',
  company: 'NEUROVERSE',
  repo: 'https://github.com/abdullahmohammed1234/NEUROVERSE',
};

const SLIDES = [
  {
    id: 'slide-01',
    title: 'Cover',
    bg: '101A1F',
    alt: 'Cover: NEUROVERSE — The Science of Intelligence, Explored. NeuroQuest — Exploring the Science of the Mind, hosted by GlobalInnovationLeague. Interactive Computational Neuroscience Laboratory. Dark slide with an original schematic brain connectome illustration and the repository URL.',
    notes: [
      'OPENING (~20 s)',
      'NEUROVERSE — The Science of Intelligence, Explored. An interactive computational neuroscience laboratory for NeuroQuest, hosted by GlobalInnovationLeague.',
      'Ten integrated laboratories share one pure scientific engine and one reproducibility model. Everything runs in the browser: no backend, no accounts and no AI service.',
      'Visual note: the brain on the right is an original schematic connectome illustration, not anatomical or experimental data.',
      'Repository: https://github.com/abdullahmohammed1234/NEUROVERSE',
    ].join('\n\n'),
  },
  {
    id: 'slide-02',
    title: 'The Inspiration',
    bg: 'F3F0E8',
    alt: 'The Inspiration: “The brain is a system, not a list of facts.” A short argument that static diagrams describe mechanisms but understanding grows when learners can change them. Four schematic illustrations connect neuron, synapse, memory and cognition; a note states they are not experimental data. Three points: complex by nature, static by default, interactive by design.',
    notes: [
      'THE PROBLEM (~40 s)',
      'Neuroscience is fascinating but complex. Static diagrams and equations describe mechanisms — ions crossing membranes, synapses changing strength, circuits settling, evidence accumulating — but they rarely let a learner change one assumption and see what happens.',
      'NEUROVERSE makes these concepts interactive through computational models: run a model, vary it, compare outcomes, and read what the model does not represent.',
      'The four illustrations are schematic drawings of model forms, not experimental data. They preview four scales of the platform: neuron (NEUROGENESIS), synapse (MEMORA), memory (MEMORA) and cognition (COGNITION).',
    ].join('\n\n'),
  },
  {
    id: 'slide-03',
    title: 'Introducing NEUROVERSE',
    bg: 'F3F0E8',
    alt: 'Introducing NEUROVERSE: ten laboratories in five groups — Neural foundations (NEUROGENESIS, NEUROSYNTH), Learning and memory (MEMORA), Cognition and circuits (COGNITION, NEUROPATH), Brain and signals (NEUROSCAPE, WAVES, NEUROCHEM), Research and guidance (DISCOVERY, NEUROGUIDE) — with one registry, one engine, one record and one guide.',
    notes: [
      'THE PLATFORM (~45 s)',
      'NEUROVERSE is an integrated computational neuroscience laboratory, not a collection of unrelated demonstrations. Every workspace shares one pure engine, one visual language and one reproducibility model.',
      'Ten laboratories in five groups: Neural foundations (NEUROGENESIS, NEUROSYNTH); Learning and memory (MEMORA); Cognition and circuits (COGNITION, NEUROPATH); Brain and signals (NEUROSCAPE, WAVES, NEUROCHEM); Research and guidance (DISCOVERY, NEUROGUIDE).',
      'Integration facts: all ten laboratories are open; NEUROSCAPE is an anatomy explorer and registers no simulation model; the other eight model laboratories register ten models in one registry (all model v1.0.0, engine spec 0.2.0). The spiking network in NEUROSYNTH reuses the LIF engine from NEUROGENESIS. The Circuit Builder’s basal ganglia preset reproduces NEUROPATH at baseline parameters. DISCOVERY and NEUROGUIDE read the same model metadata and the same 36 verified references.',
    ].join('\n\n'),
  },
  {
    id: 'slide-04',
    title: 'Exploring Neural Foundations',
    bg: 'F3F0E8',
    alt: 'Exploring neural foundations: NEUROGENESIS (leaky integrate-and-fire neuron), NEUROSYNTH (artificial feedforward network with backpropagation, Network Playground, spiking network, rate versus timing) and MEMORA (STDP and Hopfield associative memory), with three genuine application screenshots and the model equations.',
    notes: [
      'NEURAL FOUNDATIONS (~60 s)',
      'NEUROGENESIS — leaky integrate-and-fire neuron: τ_m dV/dt = −(V − V_rest) + R·I(t). Exact subthreshold integration, interpolated threshold crossing and a refractory clamp. Step or pulse current; every parameter is validated and an edit marks old results outdated. Outputs: computed V(t), injected current, spikes, firing rate and interval statistics.',
      'NEUROSYNTH — artificial and biological networks. The artificial network has one hidden layer (sigmoid or tanh), MSE loss, analytic backpropagation and full-batch gradient descent with Xavier-uniform initialisation. The Network Playground steps through real forward passes, gradients and weight updates. A current-based spiking network drives LIF output neurons through the same LIF engine. Rate versus timing compares two constructed spike trains: both read 20 Hz over the whole window, but their spike-time sets differ.',
      'MEMORA — STDP pair rule: Δw = +A+ exp(−Δt/τ+) for Δt > 0 and Δw = −A− exp(Δt/τ−) for Δt < 0, with an all-to-all protocol. Hopfield associative memory: w_ij = (1/N) Σ_μ x_i^μ x_j^μ, asynchronous sign updates, energy E, seeded cue flips and recall on 6–12 unit grids with up to 6 patterns.',
      'Screenshots are genuine captures from the production preview build (submission/screenshots/02, 05, 04).',
      'References: Abbott 1999; Gerstner et al. 2014; Rumelhart, Hinton & Williams 1986; Markram et al. 1997; Bi & Poo 1998; Caporale & Dan 2008; Hebb 1949; Hopfield 1982; Maass 1997; Destexhe et al. 1994. Full citations: REFERENCES.md.',
    ].join('\n\n'),
  },
  {
    id: 'slide-05',
    title: 'From Cognition to Brain Systems',
    bg: 'F3F0E8',
    alt: 'From cognition to brain systems: COGNITION (drift diffusion decision model), NEUROPATH (seven-population basal ganglia rate circuit with five presets and a general circuit builder) and NEUROSCAPE (3D schematic brain explorer with ten regions, eighteen connections and five guided paths). Genuine screenshots and a strip of stated limits: not participant data, not a disease model, not stereotaxic space.',
    notes: [
      'COGNITION TO BRAIN SYSTEMS (~55 s)',
      'COGNITION — drift diffusion model: dx = v·dt + σ·dW, starting at x(0) = (2z − 1)·a, decision at ±a. Euler–Maruyama integration with seeded Box–Muller noise, symmetric bounds and explicit timeouts. Defaults: v = 1.2 ev/s, σ = 1.5 ev/√s, a = 1.2 ev, 100 trials, seed 42. Simulated trials, not participant data.',
      'NEUROPATH — reduced basal ganglia rate circuit: 7 populations (cortex, direct striatum, indirect striatum, GPe, STN, GPi/SNr, thalamus), 11 sign-fixed connections, τ_i dr_i/dt = −r_i + max(0, Σ_j w_ij r_j + I_i), explicit Euler with at most 20,000 steps, five presets and effective dopamine modulation. It is an educational rate circuit — not a model of Parkinson’s disease.',
      'Circuit Builder — the same rate-equation form generalised to editable circuits (up to 10 populations, 24 signed connections); every edit is validated before it reaches the engine; undo/redo, presets, library, JSON transfer and research packages. The baseline preset reproduces NEUROPATH exactly at baseline parameters.',
      'NEUROSCAPE — schematic 3D anatomy explorer: 10 lumped regions, 18 typed connections (14 anatomical, 3 simplified educational pathways, 1 functional association) and 5 guided paths. The WebGL 3D view loads lazily; a DOM navigator, audit panel and complete non-WebGL fallback remain available. Display coordinates are schematic units, not MNI or Talairach space.',
      'Screenshots: submission/screenshots/06, 07, 08.',
      'References: Ratcliff 1978; Ratcliff & McKoon 2008; Gold & Shadlen 2007; Bogacz et al. 2006; Albin et al. 1989; DeLong 1990; Gerfen & Surmeier 2011; Kandel et al. 2021.',
    ].join('\n\n'),
  },
  {
    id: 'slide-06',
    title: 'Signals and Neurochemistry',
    bg: 'F3F0E8',
    alt: 'Signals and neurochemistry: WAVES (synthetic neural-like signals with Hann-windowed FFT, amplitude and PSD spectra, peaks, bands, STFT spectrogram and zero-phase filtering), Signal Lab (two to four channels, cross-correlation, JSON and CSV transfer) and NEUROCHEM (release, clearance, receptor occupancy), with genuine screenshots and equations.',
    notes: [
      'SIGNALS & NEUROCHEMISTRY (~55 s)',
      'WAVES — synthetic neural-like signals: a sum of sinusoids plus seeded noise, labelled synthetic and never presented as clinical EEG. Analysis: Hann window, radix-2 FFT, single-sided amplitude and PSD, peak detection, band-power summaries, STFT spectrogram and zero-phase filtering. Deterministic parameters of the signal settings are explicit.',
      'Signal Lab — 2–4 channels with names and optional metadata, weighted mixing, windowed spectral analysis, zero-phase filtering, seeded noise experiments, synthetic event-related averaging, and pairwise mean-centred normalized cross-correlation at integer lags with best lag, zero-lag coefficient and non-connectivity caveats. JSON/CSV transfer uses strict data-only import.',
      'NEUROCHEM — one compartment: dC/dt = R(t) − k_c·C with a rectangular release pulse, and equilibrium receptor occupancy θ = C/(K_d + C). Each step is solved exactly for constant R, splitting intervals at pulse edges. Outputs: release, concentration and occupancy panels. Five presets; arbitrary units; a teaching model, not a dose model and not medical advice.',
      'Screenshots: submission/screenshots/09, 13, 10.',
      'References: Cooley & Tukey 1965; Harris 1978; Oppenheim & Schafer 2010; Buzsáki & Draguhn 2004; Kandel et al. 2021; Destexhe et al. 1994.',
    ].join('\n\n'),
  },
  {
    id: 'slide-07',
    title: 'Experimentation and Reproducibility',
    bg: 'F3F0E8',
    alt: 'Experimentation and reproducibility: a six-step workflow (design, run and save, sweep, compare, package, recompute and report) with genuine screenshots of Experiment Studio, Parameter Lab, Research Packages and NEUROGUIDE. Facts cover the reproducibility record, 64-bit FNV-1a configuration hash (a checksum, not a signature), package limits, data-only import, origin labels and A–K reports.',
    notes: [
      'EXPERIMENT WORKFLOWS (~75 s)',
      'DISCOVERY is the research layer: Experiment Studio, experiment library, Experiment Designer, Parameter Lab, research packages, Comparison Studio and Report Studio. Typed adapters call the existing engines — DISCOVERY adds no equations. Run and Save are two explicit steps; changing a parameter marks old results outdated; reopening recomputes stored records and compares summaries.',
      'Parameter Lab — 1D sweeps over an approved parameter allowlist for all ten models (≤ 25 points): explicit seed policy, 1–5 seeded replicates, mean, sample SD, median, min/max and a descriptive 95 % t-interval, uncertainty bands, finite-difference sensitivity and ranked metrics. 2D grids: 2–8 points per axis, ≤ 25 cells, heatmaps, failed-cell hatching, marginal means, main-effect ranges and additive residuals for complete grids.',
      'Comparison — only experiments with the same model ID and version are compatible; the platform refuses incompatible pairs with an explanation and otherwise shows B−A deltas.',
      'Research packages — neuroverse.research-package schema 1 for saved experiments, Signal Lab configurations and circuits. The configuration hash is 64-bit FNV-1a over canonical JSON (16 hex characters): an integrity checksum, not a signature. Origin is Original, Imported, Recomputed or Archived. Import is data-only, validated, never auto-executes, and unsupported versions are archived. Recompute is explicit and reports whether fresh outputs match stored outputs. Limits: ≤ 240 points per series, ≤ 1,500,000 characters, 16 packages.',
      'Reports — sections A–G are generated from stored values; H–K (protocol, comparison, related sweeps, analyst notes) are added explicitly. Markdown copy/download, JSON export and print CSS are supported.',
      'NEUROGUIDE — deterministic local companion: 10 model guides, 10 laboratory guides, NEUROSCAPE atlas notes and 36 verified references; no AI service; deep links from every workspace. Screenshots: submission/screenshots/11, 12, 15, 16.',
      'Reproducibility record: model ID/version (v1.0.0), engine spec 0.2.0, app version 1.0.0, parameters, settings, seed, randomness policy (mulberry32; deterministic modes consume no randomness), status and timestamps.',
    ].join('\n\n'),
  },
  {
    id: 'slide-08',
    title: 'Engineering and Architecture',
    bg: '101A1F',
    alt: 'Engineering and architecture diagram: 01 Application and UI (React 19, TypeScript 7, React Router 7 lazy routes, Tailwind CSS 4, Zustand 5); 02 Research and experiments; 03 Storage and provenance; 04 Model registry (10 models, one contract); 05 pure scientific engine (no React, no DOM, pure functions, explicit seeds); a passive visualization layer that draws but never computes; browser-first with no backend, telemetry or AI service.',
    notes: [
      'ENGINEERING & ARCHITECTURE (~50 s)',
      'The diagram is a presentation-scale summary of the real architecture; the full editorial diagram is submission/assets/architecture-diagram.png and the written reference is submission/ARCHITECTURE.md.',
      'Application and UI: React 19, TypeScript 7, React Router 7 lazy routes (only the landing page loads at startup), Tailwind CSS 4, Zustand 5. Public pages, then ten lazily loaded laboratory workspaces, shared scientific components and NEUROGUIDE.',
      'Research and experiments: one typed adapter per model reads the model’s real parameters, settings, seed policy, metrics and interpretation rules. Parameter Lab, comparison, A–K reports and research packages sit on top of those adapters.',
      'Persistence: Zustand stores + localStorage libraries with schema versions and caps, validated hydration, and a storage-status layer that keeps pending writes in memory, warns and retries when writes fail.',
      'Model registry: 10 registered models, one versioned contract (parameters, validation, outputs, limitations, reference IDs). Models are registered once per workspace chunk.',
      'Pure scientific engine: no React, no DOM, pure functions, randomness only from explicit mulberry32 seeds. Registered: LIF neuron, STDP, Hopfield, ANN + backpropagation, spiking network (reuses LIF), rate vs timing, drift diffusion, basal ganglia, general circuit engine, WAVES FFT/PSD/STFT/filter, NEUROCHEM release–occupancy.',
      'Visualization is passive: hand-built SVG plots, 2D canvas, schematics and lazy Three.js + React Three Fiber (a separate chunk that loads only when a 3D view opens, with an error boundary and non-WebGL fallback). It draws computed outputs and stored series; it never calculates scientific results.',
      'Browser-first: no backend, accounts, telemetry or AI service. Static Vite build of 269 modules. Test tooling: Vitest, Playwright and axe-core are development-only.',
    ].join('\n\n'),
  },
  {
    id: 'slide-09',
    title: 'Engineering Quality and Challenges',
    bg: 'F3F0E8',
    alt: 'Engineering quality and challenges: 480/480 Vitest tests passing; 81/81 Playwright tests passing in development and 81/81 against the production preview; 145 accessibility scans with zero reported axe violations; 28 mobile 360 px screenshots inspected; five challenge-to-solution notes; a scope note that these verify engineering behaviour, not scientific validity.',
    notes: [
      'ENGINEERING QUALITY & CHALLENGES (~55 s)',
      'These are final-audit results from the repository. npm run verify = tsc --noEmit + vitest run + vite build.',
      '480 / 480 Vitest tests across 65 files (367 unit in 41 files, 113 integration in 24 files); strict TypeScript 7 check clean; production build 269 modules, Vite 8.4.6.',
      '81 / 81 Playwright Chromium tests in development and 81 / 81 against the Vite production preview, across 8 spec files, with 0 failed, 0 skipped and 0 flaky.',
      '145 axe-core accessibility scans with WCAG 2.2 A/AA tags, no excludes and no rule suppressions, 0 reported violations: 102 in axe.spec.ts, 37 in axe-phase2.spec.ts and 6 new dark-theme scans in axe-dark.spec.ts (Research Packages populated library and original inspector; Signal Lab four-channel results and import error; Circuit Builder selected population and rejected-edit error; NEUROSCAPE selected region with audit panel).',
      '28 mobile 360 px screenshots inspected: 14 states × light and dark (Research Packages empty/populated/inspector; Parameter Lab multi-seed sweep and 2D grid; Signal Lab two- and four-channel results; Circuit Builder baseline/selected/results; NEUROSCAPE 3D, guided tour and fallback), 0 px horizontal overflow, no console errors.',
      'Challenges and responses: (1) ten models, one platform → one registry and contract, typed adapters, engine reuse; (2) depth without intimidation → equations, assumptions and limits beside every run, metadata-driven NEUROGUIDE; (3) reproducibility across sessions → explicit seeds and provenance, canonical-JSON FNV-1a hash, data-only import, explicit recompute, storage-failure fallback; (4) readable science from 360 px to 1440 px → hand-built SVG plots with captions, labelled focusable scroll regions, 14 states checked at 360 px; (5) 3D must not be a single point of failure → lazy Three.js chunk behind an error boundary, DOM navigator, full non-WebGL fallback, pointer-level WebGL tests.',
      'Important: these metrics verify engineering behaviour; they are not scientific validation of the models.',
    ].join('\n\n'),
  },
  {
    id: 'slide-10',
    title: "Impact, Limitations and What's Next",
    bg: '101A1F',
    alt: 'Impact, limitations and what’s next: audiences (students, educators, developers, curious learners); future directions (more detailed models, interconnected experiments, learning paths, research workflows, references, accessibility and performance); a scientific qualification stating NEUROVERSE is an educational and experimentation environment, not a clinical diagnostic system or validated replacement for experimental neuroscience; closing lockup and GitHub URL.',
    notes: [
      'IMPACT, LIMITS & NEXT (~50 s)',
      'Audiences: students learning neuroscience; educators demonstrating neural mechanisms; developers exploring computational neuroscience; curious learners interested in biological intelligence.',
      'Next directions: more detailed biological models; more interconnected experiments; expanded educational learning paths; more advanced research workflows; expanded scientific references; continued accessibility and performance improvements.',
      'Scientific qualification: NEUROVERSE uses simplified computational representations of biological mechanisms. It is an educational and experimentation environment — not a clinical diagnostic system and not a validated replacement for experimental neuroscience. Synthetic signals are not clinical EEG. Models are teaching approximations, not patient data or medical advice. No peer-reviewed validation is claimed; the references ground the concepts, not this implementation. Data live in the browser: no accounts, no cloud sync, no telemetry.',
      'References: full list in REFERENCES.md, taken from the application’s reference registry (36 entries checked against publisher/DOI records). Selected works shown on the slide: Kandel et al., Principles of Neural Science (6th ed., 2021); Dayan & Abbott, Theoretical Neuroscience (2001); Gerstner et al., Neuronal Dynamics (2014); Hopfield (1982); Ratcliff (1978).',
      'Repository: https://github.com/abdullahmohammed1234/NEUROVERSE',
      'CLOSING: NEUROVERSE — The Science of Intelligence, Explored.',
    ].join('\n\n'),
  },
];

module.exports = { DECK, SLIDES };
